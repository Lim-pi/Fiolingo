import express, { Router, type IRouter } from "express";
import { and, asc, eq, sql } from "drizzle-orm";
import { extractText, getDocumentProxy } from "unpdf";
import { db, languageSourcesTable, languagesTable } from "@workspace/db";
import { visibleLanguagesCondition } from "../lib/content-access";
import { FetchRefused, htmlToText, safeFetch } from "../lib/safe-fetch";

const router: IRouter = Router();
const MAX_CONTENT = 150_000;
const MAX_SOURCES = 20;

async function ownedLanguage(req: express.Request, res: express.Response) {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to edit a language." });
    return null;
  }
  const id = Number(req.params.id);
  const [lang] = Number.isInteger(id)
    ? await db.select().from(languagesTable).where(and(eq(languagesTable.id, id), eq(languagesTable.ownerId, req.user.id)))
    : [];
  if (!lang) {
    res.status(404).json({ error: "Language not found" });
    return null;
  }
  return lang;
}

/** Sources of a language, newest last. With `withContent` the text is included (for AI and export). */
export async function loadSources(languageId: number) {
  return db
    .select()
    .from(languageSourcesTable)
    .where(eq(languageSourcesTable.languageId, languageId))
    .orderBy(asc(languageSourcesTable.id));
}

router.get("/languages/:id/sources", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  const [lang] = Number.isInteger(id)
    ? await db.select().from(languagesTable).where(and(eq(languagesTable.id, id), visibleLanguagesCondition(req.user?.id)))
    : [];
  if (!lang) {
    res.status(404).json({ error: "Language not found" });
    return;
  }
  const rows = await db
    .select({
      id: languageSourcesTable.id,
      kind: languageSourcesTable.kind,
      title: languageSourcesTable.title,
      url: languageSourcesTable.url,
      chars: sql<number>`length(${languageSourcesTable.content})`,
      createdAt: languageSourcesTable.createdAt,
    })
    .from(languageSourcesTable)
    .where(eq(languageSourcesTable.languageId, id))
    .orderBy(asc(languageSourcesTable.id));
  res.setHeader("Cache-Control", "no-store, private");
  res.json({ sources: rows.map((r) => ({ ...r, chars: Number(r.chars) })), canEdit: !!req.user && lang.ownerId === req.user.id });
});

router.get("/languages/:id/sources/:sid", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  const sid = Number(req.params.sid);
  const [row] =
    Number.isInteger(id) && Number.isInteger(sid)
      ? await db
          .select({ s: languageSourcesTable })
          .from(languageSourcesTable)
          .innerJoin(languagesTable, eq(languageSourcesTable.languageId, languagesTable.id))
          .where(and(eq(languageSourcesTable.id, sid), eq(languageSourcesTable.languageId, id), visibleLanguagesCondition(req.user?.id)))
      : [];
  if (!row) {
    res.status(404).json({ error: "Source not found" });
    return;
  }
  res.json({ content: row.s.content });
});

// Fetch a web page and show what would be saved. Nothing is stored here.
router.post("/languages/:id/sources/preview-link", async (req, res): Promise<void> => {
  if (!(await ownedLanguage(req, res))) return;
  try {
    const page = await safeFetch(String(req.body?.url ?? "").trim());
    const type = page.contentType.toLowerCase();
    if (type.includes("pdf")) {
      res.status(400).json({ error: "That link is a PDF. Download it and upload the file instead." });
      return;
    }
    if (type && !/text\/|html|xml/.test(type)) {
      res.status(400).json({ error: "That link is not a web page or text file." });
      return;
    }
    const raw = page.body.toString("utf8");
    const { title, text } = /html|xml/.test(type) || /^\s*<(!doctype|html)/i.test(raw) ? htmlToText(raw) : { title: "", text: raw.normalize("NFC") };
    if (text.trim().length < 20) {
      res.status(400).json({ error: "No readable text found on that page." });
      return;
    }
    res.json({
      url: page.finalUrl,
      title: title || new URL(page.finalUrl).hostname,
      text: text.slice(0, MAX_CONTENT),
      truncated: text.length > MAX_CONTENT,
    });
  } catch (e) {
    if (e instanceof FetchRefused) {
      res.status(400).json({ error: e.message });
      return;
    }
    res.status(400).json({ error: "Could not load that page." });
  }
});

// Extract the text of an uploaded PDF (sent as the raw request body). Nothing is stored here.
router.post(
  "/languages/:id/sources/extract-pdf",
  express.raw({ type: "application/pdf", limit: "15mb" }),
  async (req, res): Promise<void> => {
    if (!(await ownedLanguage(req, res))) return;
    if (!Buffer.isBuffer(req.body) || req.body.length < 8 || req.body.subarray(0, 5).toString() !== "%PDF-") {
      res.status(400).json({ error: "That does not look like a PDF file." });
      return;
    }
    try {
      const pdf = await getDocumentProxy(new Uint8Array(req.body));
      const { text, totalPages } = await extractText(pdf, { mergePages: true });
      const clean = String(text).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").normalize("NFC").trim();
      if (clean.length < 20) {
        res.status(400).json({ error: "No text found. Scanned PDFs (pictures of pages) are not supported." });
        return;
      }
      res.json({ text: clean.slice(0, MAX_CONTENT), truncated: clean.length > MAX_CONTENT, pages: totalPages });
    } catch {
      res.status(400).json({ error: "Could not read that PDF." });
    }
  },
);

router.post("/languages/:id/sources", async (req, res): Promise<void> => {
  const lang = await ownedLanguage(req, res);
  if (!lang) return;
  const kind = ["text", "pdf", "link"].find((k) => k === req.body?.kind);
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
  if (!kind || !title || !content.trim() || content.length > MAX_CONTENT || (kind === "link" && !url)) {
    res.status(400).json({ error: `Give it a title and some text (up to ${MAX_CONTENT.toLocaleString()} characters).` });
    return;
  }
  const [count] = await db.select({ n: sql<number>`count(*)` }).from(languageSourcesTable).where(eq(languageSourcesTable.languageId, lang.id));
  if (Number(count?.n ?? 0) >= MAX_SOURCES) {
    res.status(400).json({ error: `A language can have up to ${MAX_SOURCES} extra references.` });
    return;
  }
  const [row] = await db.insert(languageSourcesTable).values({ languageId: lang.id, kind, title, url, content }).returning();
  res.status(201).json({ id: row!.id });
});

router.patch("/languages/:id/sources/:sid", async (req, res): Promise<void> => {
  const lang = await ownedLanguage(req, res);
  if (!lang) return;
  const patch: { title?: string; content?: string } = {};
  if (typeof req.body?.title === "string" && req.body.title.trim()) patch.title = req.body.title.trim().slice(0, 120);
  if (typeof req.body?.content === "string" && req.body.content.trim() && req.body.content.length <= MAX_CONTENT) {
    patch.content = req.body.content.normalize("NFC");
  }
  if (!Object.keys(patch).length) {
    res.status(400).json({ error: "Nothing to change." });
    return;
  }
  const updated = await db
    .update(languageSourcesTable)
    .set(patch)
    .where(and(eq(languageSourcesTable.id, Number(req.params.sid)), eq(languageSourcesTable.languageId, lang.id)))
    .returning({ id: languageSourcesTable.id });
  if (!updated.length) {
    res.status(404).json({ error: "Reference not found" });
    return;
  }
  res.sendStatus(204);
});

router.delete("/languages/:id/sources/:sid", async (req, res): Promise<void> => {
  const lang = await ownedLanguage(req, res);
  if (!lang) return;
  await db
    .delete(languageSourcesTable)
    .where(and(eq(languageSourcesTable.id, Number(req.params.sid)), eq(languageSourcesTable.languageId, lang.id)));
  res.sendStatus(204);
});

export default router;
