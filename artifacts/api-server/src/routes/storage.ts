import crypto from 'crypto';
import {
  FinalizeImageUploadBody,
  FinalizeImageUploadResponse,
  GetStorageObjectParams,
  RequestUploadUrlBody,
  RequestUploadUrlResponse,
} from '@workspace/api-zod';
import { db, imageBlobsTable, imageUploadsTable } from '@workspace/db';
import { eq, sql } from 'drizzle-orm';
import express, { Router, type IRouter, type Request, type Response } from 'express';

// Images and short audio clips are stored in Postgres (table image_blobs). The three-step flow below
// (request a URL, PUT the bytes to it, finalize) is unchanged from the original
// object-storage version, so the web app did not need to change.

const router: IRouter = Router();

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_AUDIO_SIZE = 5 * 1024 * 1024;
const MAX_SVG_SIZE = 1024 * 1024;
const MAX_FONT_SIZE = 4 * 1024 * 1024;
const MAX_PDF_SIZE = 15 * 1024 * 1024;
const PDF_TYPE = 'application/pdf';
// Total stored per person (the free database is small)
const USER_QUOTA = 100 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/avif',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
]);
// SVG is allowed for scripts that are drawn rather than typed. It can carry script, so it is
// screened on upload and always served with a locked-down policy.
const SVG_TYPE = 'image/svg+xml';
const ALLOWED_FONT_TYPES = new Set(['font/ttf', 'font/otf', 'font/woff', 'font/woff2']);
const ALLOWED_AUDIO_TYPES = new Set([
  'audio/mpeg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/ogg',
  'audio/webm',
  'audio/wav',
  'audio/x-wav',
  'audio/flac',
]);

function maxSizeFor(contentType: string): number | null {
  if (ALLOWED_IMAGE_TYPES.has(contentType)) return MAX_IMAGE_SIZE;
  if (contentType === SVG_TYPE) return MAX_SVG_SIZE;
  if (contentType === PDF_TYPE) return MAX_PDF_SIZE;
  if (ALLOWED_FONT_TYPES.has(contentType)) return MAX_FONT_SIZE;
  if (ALLOWED_AUDIO_TYPES.has(contentType)) return MAX_AUDIO_SIZE;
  return null;
}

/** Reject SVG files that can run code or pull in other content. */
function svgIsSafe(buf: Buffer): boolean {
  const text = buf.toString('utf8');
  if (!/<svg[\s>]/i.test(text)) return false;
  return !/<\s*(script|foreignObject|iframe|embed|object|audio|video|use\b[^>]*href\s*=\s*["']?(?!#))|\son[a-z]+\s*=|javascript:|data:text\/html|<!ENTITY|@import|url\(\s*["']?(?!#|data:image\/)/i.test(text);
}

/** Check a font file's first bytes match what it claims to be. */
function fontMatches(buf: Buffer, type: string): boolean {
  const head = buf.subarray(0, 4).toString('latin1');
  if (type === 'font/woff') return head === 'wOFF';
  if (type === 'font/woff2') return head === 'wOF2';
  if (type === 'font/otf') return head === 'OTTO' || head === '\u0000\u0001\u0000\u0000';
  return head === '\u0000\u0001\u0000\u0000' || head === 'true' || head === 'ttcf';
}

function getOrigin(req: Request): string {
  return `${req.protocol}://${req.get('host')}`;
}

/**
 * POST /storage/uploads/request-url
 *
 * The client sends JSON metadata (name, size, contentType), not the file, and
 * gets back a URL to PUT the file to. Requires sign-in.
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
      const maxSize = maxSizeFor(contentType.toLowerCase());
      if (maxSize === null || size > maxSize || size <= 0) {
        res.status(400).json({
          error: 'Use a supported image (up to 10 MiB), SVG (up to 1 MiB), PDF (up to 15 MiB), audio (up to 5 MiB) or font file (up to 4 MiB)',
        });
        return;
      }
      const [used] = await db
        .select({ n: sql<number>`coalesce(sum(${imageUploadsTable.fileSize}), 0)` })
        .from(imageUploadsTable)
        .where(eq(imageUploadsTable.ownerId, req.user.id));
      if (Number(used?.n ?? 0) + size > USER_QUOTA) {
        res.status(400).json({ error: 'Your storage is full (100 MB). Delete files in your Library to make room.' });
        return;
      }

      const id = crypto.randomUUID();
      const objectPath = `/objects/uploads/${id}`;
      await db.insert(imageUploadsTable).values({
        objectPath,
        ownerId: req.user.id,
        originalName: name.slice(0, 255),
        contentType: contentType.toLowerCase(),
        fileSize: size,
      });

      res.json(
        RequestUploadUrlResponse.parse({
          uploadURL: `${getOrigin(req)}/api/storage/uploads/${id}/data`,
          objectPath,
          metadata: { name, size, contentType },
        }),
      );
    } catch (error) {
      req.log.error({ err: error }, 'Error preparing upload');
      res.status(500).json({ error: 'Failed to generate upload URL' });
    }
  },
);

/**
 * PUT /storage/uploads/:id/data
 *
 * Receives the raw image bytes for an upload created above. Only the user who
 * requested the upload can send bytes, and only once.
 */
router.put(
  '/storage/uploads/:id/data',
  express.raw({ type: () => true, limit: MAX_PDF_SIZE }),
  async (req: Request, res: Response): Promise<void> => {
    if (!req.isAuthenticated()) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const parsed = GetStorageObjectParams.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid upload id' });
      return;
    }
    const objectPath = `/objects/uploads/${parsed.data.id}`;

    try {
      const [upload] = await db
        .select()
        .from(imageUploadsTable)
        .where(eq(imageUploadsTable.objectPath, objectPath));
      if (!upload) {
        res.status(404).json({ error: 'Upload not found' });
        return;
      }
      if (upload.ownerId !== req.user.id) {
        res.status(403).json({ error: 'Upload belongs to another user' });
        return;
      }
      if (upload.status !== 'pending') {
        res.status(409).json({ error: 'Upload already completed' });
        return;
      }

      const body = req.body;
      const sentType = String(req.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase();
      if (
        !Buffer.isBuffer(body) ||
        body.length !== upload.fileSize ||
        sentType !== upload.contentType
      ) {
        res.status(400).json({ error: 'Uploaded file does not match the request' });
        return;
      }

      if (upload.contentType === SVG_TYPE && !svgIsSafe(body)) {
        res.status(400).json({ error: 'That SVG is invalid or contains scripts or external links. Export a plain SVG (paths and shapes only).' });
        return;
      }
      if (upload.contentType === PDF_TYPE && body.subarray(0, 5).toString('latin1') !== '%PDF-') {
        res.status(400).json({ error: 'That does not look like a PDF file.' });
        return;
      }
      if (ALLOWED_FONT_TYPES.has(upload.contentType) && !fontMatches(body, upload.contentType)) {
        res.status(400).json({ error: 'That does not look like a valid font file.' });
        return;
      }

      await db
        .insert(imageBlobsTable)
        .values({ objectPath, data: body })
        .onConflictDoNothing();
      res.status(200).json({ ok: true });
    } catch (error) {
      req.log.error({ err: error }, 'Error storing upload');
      res.status(500).json({ error: 'Failed to store image' });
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

    try {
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

      const [blob] = await db
        .select({ objectPath: imageBlobsTable.objectPath })
        .from(imageBlobsTable)
        .where(eq(imageBlobsTable.objectPath, upload.objectPath));
      if (!blob) {
        res.status(404).json({ error: 'Uploaded image not found' });
        return;
      }

      await db
        .update(imageUploadsTable)
        .set({ status: 'ready' })
        .where(eq(imageUploadsTable.objectPath, upload.objectPath));

      res.json(FinalizeImageUploadResponse.parse({ imagePath: upload.objectPath }));
    } catch (error) {
      req.log.error({ err: error }, 'Error finalizing image upload');
      res.status(500).json({ error: 'Failed to finalize image upload' });
    }
  },
);

/**
 * GET /storage/objects/uploads/:id
 *
 * Serves a finished upload. Published images are viewable by anyone, matching
 * the original behaviour (the URL is an unguessable UUID).
 */
router.get('/storage/objects/uploads/:id', async (req: Request, res: Response) => {
  const parsed = GetStorageObjectParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid object id' });
    return;
  }
  const objectPath = `/objects/uploads/${parsed.data.id}`;

  try {
    const [row] = await db
      .select({
        contentType: imageUploadsTable.contentType,
        status: imageUploadsTable.status,
        data: imageBlobsTable.data,
      })
      .from(imageUploadsTable)
      .innerJoin(imageBlobsTable, eq(imageBlobsTable.objectPath, imageUploadsTable.objectPath))
      .where(eq(imageUploadsTable.objectPath, objectPath));

    if (!row || row.status !== 'ready') {
      res.status(404).json({ error: 'Object not found' });
      return;
    }

    res.setHeader('Content-Type', row.contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (row.contentType === PDF_TYPE) res.setHeader('Content-Disposition', 'attachment');
    if (row.contentType === SVG_TYPE) {
      // Even if opened directly, an SVG may not run scripts or load anything.
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");
    }

    // Audio players (Safari especially) request byte ranges, so support them.
    const total = row.data.length;
    const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ''));
    if (range && (range[1] || range[2])) {
      let start: number;
      let end: number;
      if (range[1] === '') {
        // suffix range: last N bytes
        start = Math.max(0, total - Number(range[2]));
        end = total - 1;
      } else {
        start = Number(range[1]);
        end = range[2] === '' ? total - 1 : Math.min(Number(range[2]), total - 1);
      }
      if (start > end || start >= total) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`);
        res.end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(end - start + 1));
      res.end(row.data.subarray(start, end + 1));
      return;
    }

    res.setHeader('Content-Length', String(total));
    res.end(row.data);
  } catch (error) {
    req.log.error({ err: error }, 'Error serving object');
    res.status(500).json({ error: 'Failed to serve object' });
  }
});

export default router;
