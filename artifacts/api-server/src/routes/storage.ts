import { Readable } from 'stream';
import {
  FinalizeImageUploadBody,
  FinalizeImageUploadResponse,
  GetStorageObjectParams,
  RequestUploadUrlBody,
  RequestUploadUrlResponse,
} from '@workspace/api-zod';
import { Router, type IRouter, type Request, type Response } from 'express';
import { eq } from 'drizzle-orm';
import { db, imageUploadsTable } from '@workspace/db';

import { ObjectPermission } from '../lib/objectAcl';
import {
  ObjectNotFoundError,
  ObjectStorageService,
} from '../lib/objectStorage';

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/avif',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

/**
 * POST /storage/uploads/request-url
 *
 * Request a presigned URL for file upload.
 * The client sends JSON metadata (name, size, contentType) — NOT the file.
 * Then uploads the file directly to the returned presigned URL.
 * Requires auth middleware so public callers cannot mint write-capable URLs.
 */
router.post(
  '/storage/uploads/request-url',
  async (req: Request, res: Response) => {
    if (!req.isAuthenticated()) {
      res.status(401).json({ error: 'Unauthorized' });

      return;
    }

    const parsed = RequestUploadUrlBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Missing or invalid required fields' });
      return;
    }

    try {
      const { name, size, contentType } = parsed.data;
      if (size > MAX_IMAGE_SIZE || !ALLOWED_IMAGE_TYPES.has(contentType.toLowerCase())) {
        res.status(400).json({ error: 'Use a supported image type smaller than 10 MiB' });
        return;
      }

      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      const objectPath =
        objectStorageService.normalizeObjectEntityPath(uploadURL);
      if (!objectPath.startsWith('/objects/uploads/')) {
        throw new Error('Generated upload path is not an object upload path');
      }
      await db.insert(imageUploadsTable).values({
        objectPath,
        ownerId: req.user.id,
        originalName: name.slice(0, 255),
        contentType: contentType.toLowerCase(),
        fileSize: size,
      });

      res.json(
        RequestUploadUrlResponse.parse({
          uploadURL,
          objectPath,
          metadata: { name, size, contentType },
        }),
      );
    } catch (error) {
      req.log.error({ err: error }, 'Error generating upload URL');
      res.status(500).json({ error: 'Failed to generate upload URL' });
    }
  },
);

router.post(
  '/storage/uploads/finalize',
  async (req: Request, res: Response): Promise<void> => {
    if (!req.isAuthenticated()) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const parsed = FinalizeImageUploadBody.safeParse(req.body);
    if (!parsed.success || !parsed.data.objectPath.startsWith('/objects/uploads/')) {
      res.status(400).json({ error: 'Invalid upload path' });
      return;
    }

    const [upload] = await db
      .select()
      .from(imageUploadsTable)
      .where(eq(imageUploadsTable.objectPath, parsed.data.objectPath));
    if (!upload) {
      res.status(404).json({ error: 'Upload not found' });
      return;
    }
    if (upload.ownerId !== req.user.id) {
      res.status(403).json({ error: 'Upload belongs to another user' });
      return;
    }
    if (upload.status === 'ready') {
      res.json(FinalizeImageUploadResponse.parse({ imagePath: upload.objectPath }));
      return;
    }

    try {
      const objectFile = await objectStorageService.getObjectEntityFile(upload.objectPath);
      const [metadata] = await objectFile.getMetadata();
      const actualType = String(metadata.contentType ?? '').toLowerCase();
      const actualSize = Number(metadata.size ?? 0);
      if (
        !ALLOWED_IMAGE_TYPES.has(actualType) ||
        actualType !== upload.contentType ||
        actualSize !== upload.fileSize ||
        actualSize > MAX_IMAGE_SIZE
      ) {
        res.status(400).json({ error: 'Uploaded image metadata does not match the request' });
        return;
      }

      await objectStorageService.trySetObjectEntityAclPolicy(upload.objectPath, {
        owner: req.user.id,
        visibility: 'public',
      });
      await db
        .update(imageUploadsTable)
        .set({ status: 'ready' })
        .where(eq(imageUploadsTable.objectPath, upload.objectPath));

      res.json(FinalizeImageUploadResponse.parse({ imagePath: upload.objectPath }));
    } catch (error) {
      if (error instanceof ObjectNotFoundError) {
        res.status(404).json({ error: 'Uploaded image not found' });
        return;
      }
      req.log.error({ err: error }, 'Error finalizing image upload');
      res.status(500).json({ error: 'Failed to finalize image upload' });
    }
  },
);

/**
 * GET /storage/public-objects/*
 *
 * Serve public assets from PUBLIC_OBJECT_SEARCH_PATHS.
 * These are unconditionally public — no authentication or ACL checks.
 * IMPORTANT: Always provide this endpoint when object storage is set up.
 */
router.get(
  '/storage/public-objects/*filePath',
  async (req: Request, res: Response) => {
    try {
      const raw = req.params.filePath;
      const filePath = Array.isArray(raw) ? raw.join('/') : raw;
      const file = await objectStorageService.searchPublicObject(filePath);
      if (!file) {
        res.status(404).json({ error: 'File not found' });
        return;
      }

      const response = await objectStorageService.downloadObject(file);

      res.status(response.status);
      response.headers.forEach((value, key) => res.setHeader(key, value));

      if (response.body) {
        const nodeStream = Readable.fromWeb(
          response.body as ReadableStream<Uint8Array>,
        );
        nodeStream.pipe(res);
      } else {
        res.end();
      }
    } catch (error) {
      req.log.error({ err: error }, 'Error serving public object');
      res.status(500).json({ error: 'Failed to serve public object' });
    }
  },
);

/**
 * GET /storage/objects/*
 *
 * Serve object entities from PRIVATE_OBJECT_DIR.
 * These are served from a separate path from /public-objects and can optionally
 * be protected with authentication or ACL checks based on the use case.
 */
router.get('/storage/objects/uploads/:id', async (req: Request, res: Response) => {
  try {
    const parsed = GetStorageObjectParams.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid object id' });
      return;
    }
    const objectPath = `/objects/uploads/${parsed.data.id}`;
    const objectFile =
      await objectStorageService.getObjectEntityFile(objectPath);

    const canAccess = await objectStorageService.canAccessObjectEntity({
      userId: req.isAuthenticated() ? req.user.id : undefined,
      objectFile,
      requestedPermission: ObjectPermission.READ,
    });
    if (!canAccess) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const response = await objectStorageService.downloadObject(objectFile);

    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));

    if (response.body) {
      const nodeStream = Readable.fromWeb(
        response.body as ReadableStream<Uint8Array>,
      );
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  } catch (error) {
    if (error instanceof ObjectNotFoundError) {
      req.log.warn({ err: error }, 'Object not found');
      res.status(404).json({ error: 'Object not found' });
      return;
    }
    req.log.error({ err: error }, 'Error serving object');
    res.status(500).json({ error: 'Failed to serve object' });
  }
});

export default router;
