import express, { Router, type IRouter } from "express";
import { and, eq, sql } from "drizzle-orm";
import {
  db,
  imageUploadsTable,
  languageSourcesTable,
  languagesTable,
  libraryFoldersTable,
  libraryItemsTable,
  questionsTable,
  scriptCharactersTable,
} from "@workspace/db";
import { ExtractError, MAX_CONTENT, pageToText, pdfToText } from "../lib/extract";

const router: IRouter = Router();
const MAX_ITEMS = 300;
const MAX_SOURCES = 20;
const UPLOAD_RE = /^\/objects\/uploads\/[0-9a-f-]{36}$/i;

function kindOfType(t: string): "pdf" | "image" | "audio" | "font" | "file" {
  if (t === "application/pdf") return "pdf";
  if (t.startsWith("image/")) return "image";
  if (t.startsWith("audio/")) return "audio";
  if (t.startsWith("font/")) return "font";
  return "file";
}

function needUser(req: express.Request, res: express.Response): string | null {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to use your library." });
    return null;
  }
  return req.user.id;
}

/** True if a stored file is still used by a question, a writing system or a language font. */
async function fileInUse(path: string): Promise<boolean> {
  const [q] = await db.select({ id: questionsTable.id }).from(questionsTable).where(sql`${questionsTable.content}::text like ${"%" + path + "%"}`).limit(1);
  if (q) return true;
  const [s] = await db.select({ l: scriptCharactersTable.languageId }).from(scriptCharactersTable).where(eq(scriptCharactersTable.imagePath, path)).limit(1);
  if (s) return true;
  const [l] = await db.select({ id: languagesTable.id }).from(languagesTable).where(eq(languagesTable.fontPath, path)).limit(1);
  return !!l;
}

const fold = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// Search the titles and saved text (notes, web pages, PDF text) of the user's library.
router.get("/library/search", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store, private");
  const uid = needUser(req, res);
  if (!uid) return;
  const needle = fold(String(req.query.q ?? "").trim()).slice(0, 100);
  if (needle.length < 2) {
    res.json([]);
    return;
  }
  const rows = await db
    .select({ id: libraryItemsTable.id, kind: libraryItemsTable.kind, title: libraryItemsTable.title, content: libraryItemsTable.content, objectPath: libraryItemsTable.objectPath })
    .from(libraryItemsTable)
    .where(eq(libraryItemsTable.ownerId, uid));
  const hits: { id: number | null; key: string; kind: string; title: string; snippet: string; objectPath?: string }[] = [];
  const registeredPaths = new Set<string>();
  for (const r of rows) {
    if (r.objectPath) registeredPaths.add(r.objectPath);
    const inTitle = fold(r.title).includes(needle);
    let snippet = "";
    for (const line of r.content.split("\n")) {
      if (line.trim() && fold(line).includes(needle)) {
        snippet = line.trim().slice(0, 240);
        break;
      }
    }
    if (inTitle || snippet) hits.push({ id: r.id, key: `i${r.id}`, kind: r.kind, title: r.title, snippet });
  }
  // Files uploaded elsewhere (question pictures, audio, fonts) are in the library too
  const uploads = await db.select().from(imageUploadsTable).where(and(eq(imageUploadsTable.ownerId, uid), eq(imageUploadsTable.status, "ready")));
  for (const u of uploads) {
    if (!registeredPaths.has(u.objectPath) && fold(u.originalName).includes(needle)) {
      hits.push({ id: null, key: `u${u.objectPath.split("/").pop()}`, kind: kindOfType(u.contentType), title: u.originalName, snippet: "" });
    }
  }
  res.json(hits.slice(0, 30));
});

router.get("/library", async (req, res): Promise<void> => {
  const uid = needUser(req, res);
  if (!uid) return;
  const items = await db
    .select({
      id: libraryItemsTable.id,
      kind: libraryItemsTable.kind,
      title: libraryItemsTable.title,
      url: libraryItemsTable.url,
      objectPath: libraryItemsTable.objectPath,
      folderId: libraryItemsTable.folderId,
      chars: sql<number>`length(${libraryItemsTable.content})`,
      createdAt: libraryItemsTable.createdAt,
    })
    .from(libraryItemsTable)
    .where(eq(libraryItemsTable.ownerId, uid));
  const uploads = await db
    .select()
    .from(imageUploadsTable)
    .where(and(eq(imageUploadsTable.ownerId, uid), eq(imageUploadsTable.status, "ready")));
  const byPath = new Map(uploads.map((u) => [u.objectPath, u]));
  const registered = new Set(items.map((i) => i.objectPath).filter(Boolean));

  const out = [
    ...items.map((i) => {
      const up = i.objectPath ? byPath.get(i.objectPath) : undefined;
      return {
        key: `i${i.id}`,
        id: i.id,
        kind: i.kind === "file" ? kindOfType(up?.contentType ?? "") : i.kind,
        title: i.title,
        url: i.url,
        objectPath: i.objectPath,
        folderId: i.folderId,
        contentType: up?.contentType ?? null,
        size: up?.fileSize ?? null,
        chars: Number(i.chars),
        saved: true,
        createdAt: i.createdAt,
      };
    }),
    // Files uploaded elsewhere in the app (question pictures, audio, fonts) show up here too.
    ...uploads
      .filter((u) => !registered.has(u.objectPath))
      .map((u) => ({
        key: `u${u.objectPath.split("/").pop()}`,
        id: null as number | null,
        kind: kindOfType(u.contentType) as string,
        title: u.originalName,
        url: null as string | null,
        objectPath: u.objectPath,
        folderId: null as number | null,
        contentType: u.contentType as string | null,
        size: u.fileSize as number | null,
        chars: 0,
        saved: false,
        createdAt: u.createdAt,
      })),
  ].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));

  const folders = await db.select({ id: libraryFoldersTable.id, name: libraryFoldersTable.name }).from(libraryFoldersTable).where(eq(libraryFoldersTable.ownerId, uid)).orderBy(libraryFoldersTable.name);
  res.setHeader("Cache-Control", "no-store, private");
  res.json({ items: out, folders, usedBytes: uploads.reduce((n, u) => n + u.fileSize, 0), quotaBytes: 100 * 1024 * 1024 });
});

router.post("/library/preview-link", async (req, res): Promise<void> => {
  if (!needUser(req, res)) return;
  try {
    res.json(await pageToText(String(req.body?.url ?? "")));
  } catch (e) {
    res.status(400).json({ error: e instanceof ExtractError ? e.message : "Could not load that page." });
  }
});

router.post("/library/extract-pdf", express.raw({ type: "application/pdf", limit: "15mb" }), async (req, res): Promise<void> => {
  if (!needUser(req, res)) return;
  try {
    res.json(await pdfToText(Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)));
  } catch (e) {
    res.status(400).json({ error: e instanceof ExtractError ? e.message : "Could not read that PDF." });
  }
});

const MAX_FOLDERS = 30;
const folderName = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, 40) : "");

async function ownedFolder(uid: string, id: unknown): Promise<number | null | undefined> {
  if (id === null) return null;
  const n = Number(id);
  if (!Number.isInteger(n)) return undefined;
  const [f] = await db.select({ id: libraryFoldersTable.id }).from(libraryFoldersTable).where(and(eq(libraryFoldersTable.id, n), eq(libraryFoldersTable.ownerId, uid)));
  return f ? f.id : undefined;
}

router.post("/library/folders", async (req, res): Promise<void> => {
  const uid = needUser(req, res);
  if (!uid) return;
  const name = folderName(req.body?.name);
  if (!name) {
    res.status(400).json({ error: "Give the folder a name." });
    return;
  }
  const [n] = await db.select({ n: sql<number>`count(*)` }).from(libraryFoldersTable).where(eq(libraryFoldersTable.ownerId, uid));
  if (Number(n?.n ?? 0) >= MAX_FOLDERS) {
    res.status(400).json({ error: `You can have up to ${MAX_FOLDERS} folders.` });
    return;
  }
  const [row] = await db.insert(libraryFoldersTable).values({ ownerId: uid, name }).returning({ id: libraryFoldersTable.id });
  res.status(201).json({ id: row!.id });
});

router.patch("/library/folders/:id", async (req, res): Promise<void> => {
  const uid = needUser(req, res);
  if (!uid) return;
  const fid = await ownedFolder(uid, req.params.id);
  const name = folderName(req.body?.name);
  if (!fid || !name) {
    res.status(fid ? 400 : 404).json({ error: fid ? "Give the folder a name." : "Folder not found" });
    return;
  }
  await db.update(libraryFoldersTable).set({ name }).where(eq(libraryFoldersTable.id, fid));
  res.sendStatus(204);
});

// Deleting a folder keeps its items; they move back to the top level.
router.delete("/library/folders/:id", async (req, res): Promise<void> => {
  const uid = needUser(req, res);
  if (!uid) return;
  const fid = await ownedFolder(uid, req.params.id);
  if (!fid) {
    res.status(404).json({ error: "Folder not found" });
    return;
  }
  await db.update(libraryItemsTable).set({ folderId: null }).where(and(eq(libraryItemsTable.ownerId, uid), eq(libraryItemsTable.folderId, fid)));
  await db.delete(libraryFoldersTable).where(eq(libraryFoldersTable.id, fid));
  res.sendStatus(204);
});

async function roomFor(uid: string, res: express.Response) {
  const [n] = await db.select({ n: sql<number>`count(*)` }).from(libraryItemsTable).where(eq(libraryItemsTable.ownerId, uid));
  if (Number(n?.n ?? 0) >= MAX_ITEMS) {
    res.status(400).json({ error: `Your library can hold up to ${MAX_ITEMS} items.` });
    return false;
  }
  return true;
}

// A note or a saved link
router.post("/library", async (req, res): Promise<void> => {
  const uid = needUser(req, res);
  if (!uid) return;
  const kind = req.body?.kind === "link" ? "link" : req.body?.kind === "note" ? "note" : null;
  const title = typeof req.body?.title === "string" ? req.body.title.trim().slice(0, 120) : "";
  const content = typeof req.body?.content === "string" ? req.body.content.normalize("NFC") : "";
  let url: string | null = null;
  if (kind === "link") {
    try {
      const u = new URL(String(req.body?.url ?? ""));
      if (u.protocol === "http:" || u.protocol === "https:") url = u.toString().slice(0, 500);
    } catch {
      /* invalid */
    }
  }
  if (!kind || !title || content.length > MAX_CONTENT || (kind === "link" && !url) || (kind === "note" && !content.trim())) {
    res.status(400).json({ error: "Give it a title and, for a note, some text; for a link, a valid web address." });
    return;
  }
  if (!(await roomFor(uid, res))) return;
  const folderId = req.body?.folderId === undefined ? null : (await ownedFolder(uid, req.body.folderId)) ?? null;
  const [row] = await db.insert(libraryItemsTable).values({ ownerId: uid, kind, title, url, content, folderId }).returning({ id: libraryItemsTable.id });
  res.status(201).json({ id: row!.id });
});

// Register a file that was already uploaded through the storage flow
router.post("/library/files", async (req, res): Promise<void> => {
  const uid = needUser(req, res);
  if (!uid) return;
  const objectPath = String(req.body?.objectPath ?? "");
  const [up] = UPLOAD_RE.test(objectPath)
    ? await db.select().from(imageUploadsTable).where(and(eq(imageUploadsTable.objectPath, objectPath), eq(imageUploadsTable.ownerId, uid), eq(imageUploadsTable.status, "ready")))
    : [];
  if (!up) {
    res.status(404).json({ error: "Upload not found" });
    return;
  }
  const title = (typeof req.body?.title === "string" && req.body.title.trim() ? req.body.title.trim() : up.originalName).slice(0, 120);
  const content = up.contentType === "application/pdf" && typeof req.body?.content === "string" ? req.body.content.normalize("NFC").slice(0, MAX_CONTENT) : "";
  if (!(await roomFor(uid, res))) return;
  const [dupe] = await db.select({ id: libraryItemsTable.id }).from(libraryItemsTable).where(eq(libraryItemsTable.objectPath, objectPath));
  if (dupe) {
    res.status(200).json({ id: dupe.id });
    return;
  }
  const folderId = req.body?.folderId === undefined ? null : (await ownedFolder(uid, req.body.folderId)) ?? null;
  const [row] = await db.insert(libraryItemsTable).values({ ownerId: uid, kind: "file", title, objectPath, content, folderId }).returning({ id: libraryItemsTable.id });
  res.status(201).json({ id: row!.id });
});

async function ownItem(req: express.Request, res: express.Response) {
  const uid = needUser(req, res);
  if (!uid) return null;
  const id = Number(req.params.id);
  const [row] = Number.isInteger(id) ? await db.select().from(libraryItemsTable).where(and(eq(libraryItemsTable.id, id), eq(libraryItemsTable.ownerId, uid))) : [];
  if (!row) {
    res.status(404).json({ error: "Item not found" });
    return null;
  }
  return row;
}

router.get("/library/:id/content", async (req, res): Promise<void> => {
  const row = await ownItem(req, res);
  if (row) res.json({ content: row.content });
});

router.patch("/library/:id", async (req, res): Promise<void> => {
  const row = await ownItem(req, res);
  if (!row) return;
  const patch: { title?: string; content?: string; folderId?: number | null } = {};
  if (req.body?.folderId !== undefined) {
    const f = await ownedFolder(row.ownerId, req.body.folderId);
    if (f === undefined) {
      res.status(404).json({ error: "Folder not found" });
      return;
    }
    patch.folderId = f;
  }
  if (typeof req.body?.title === "string" && req.body.title.trim()) patch.title = req.body.title.trim().slice(0, 120);
  if (row.kind === "note" && typeof req.body?.content === "string" && req.body.content.trim() && req.body.content.length <= MAX_CONTENT) {
    patch.content = req.body.content.normalize("NFC");
  }
  if (!Object.keys(patch).length) {
    res.status(400).json({ error: "Nothing to change." });
    return;
  }
  await db.update(libraryItemsTable).set(patch).where(eq(libraryItemsTable.id, row.id));
  res.sendStatus(204);
});

/** Delete a stored file when nothing uses it any more (frees database space). */
async function dropFileIfUnused(path: string, uid: string): Promise<boolean> {
  if (await fileInUse(path)) return false;
  await db.delete(imageUploadsTable).where(and(eq(imageUploadsTable.objectPath, path), eq(imageUploadsTable.ownerId, uid)));
  return true;
}

router.delete("/library/:id", async (req, res): Promise<void> => {
  const row = await ownItem(req, res);
  if (!row) return;
  await db.delete(libraryItemsTable).where(eq(libraryItemsTable.id, row.id));
  if (row.objectPath) await dropFileIfUnused(row.objectPath, row.ownerId);
  res.sendStatus(204);
});

// A file uploaded elsewhere (not registered): remove it only if nothing uses it
router.delete("/library/uploads/:uuid", async (req, res): Promise<void> => {
  const uid = needUser(req, res);
  if (!uid) return;
  const path = `/objects/uploads/${req.params.uuid}`;
  if (!UPLOAD_RE.test(path)) {
    res.status(400).json({ error: "Invalid file" });
    return;
  }
  if (!(await dropFileIfUnused(path, uid))) {
    res.status(409).json({ error: "This file is used by a question, writing system or font. Remove it there first." });
    return;
  }
  res.sendStatus(204);
});

// Copy a note / link / PDF's text into a language's references
router.post("/library/:id/to-reference", async (req, res): Promise<void> => {
  const row = await ownItem(req, res);
  if (!row) return;
  if (!row.content.trim()) {
    res.status(400).json({ error: "This item has no text to use as a reference." });
    return;
  }
  const langId = Number(req.body?.languageId);
  const [lang] = Number.isInteger(langId) ? await db.select().from(languagesTable).where(and(eq(languagesTable.id, langId), eq(languagesTable.ownerId, row.ownerId))) : [];
  if (!lang) {
    res.status(404).json({ error: "Language not found" });
    return;
  }
  const [n] = await db.select({ n: sql<number>`count(*)` }).from(languageSourcesTable).where(eq(languageSourcesTable.languageId, lang.id));
  if (Number(n?.n ?? 0) >= MAX_SOURCES) {
    res.status(400).json({ error: `A language can have up to ${MAX_SOURCES} references.` });
    return;
  }
  const kind = row.kind === "link" ? "link" : row.kind === "note" ? "text" : "pdf";
  await db.insert(languageSourcesTable).values({ languageId: lang.id, kind, title: row.title, url: row.url, content: row.content });
  res.status(201).json({ ok: true });
});

export default router;
