import { Router, type IRouter } from "express";
import { and, asc, eq } from "drizzle-orm";
import { db, languagesTable, wordsTable } from "@workspace/db";
import { visibleLanguagesCondition } from "../lib/content-access";

const router: IRouter = Router();
const MAX_WORDS = 5000;

const clip = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const optional = (v: unknown, max: number): string | null => clip(v, max) || null;

const POS = ["noun", "verb", "adjective", "adverb", "pronoun", "adposition", "conjunction", "particle", "numeral", "interjection", "affix", "phrase", "other"];

type Sense = { meaning: string; note?: string };

function parseSenses(body: Record<string, unknown> | undefined): Sense[] {
  const raw = Array.isArray(body?.senses)
    ? (body!.senses as unknown[]).map((s) => ({ meaning: clip((s as Sense)?.meaning, 200), note: clip((s as Sense)?.note, 200) }))
    // A plain "meaning" text may list several translations: "to be tall; tall".
    : clip(body?.meaning, 400).split(/\s*[;\/]\s*/).map((m) => ({ meaning: m, note: "" }));
  return raw.filter((s) => s.meaning).slice(0, 12).map((s) => (s.note ? { meaning: s.meaning, note: s.note } : { meaning: s.meaning }));
}

function wordValues(body: Record<string, unknown> | undefined) {
  const senses = parseSenses(body);
  const pos = clip(body?.pos, 30).toLowerCase();
  const variants = Array.isArray(body?.variants)
    ? [...new Set((body!.variants as unknown[]).map((v) => clip(v, 80)).filter(Boolean))].slice(0, 20)
    : [];
  return {
    form: clip(body?.form, 80),
    meaning: senses.map((s) => s.meaning).join("; "),
    senses,
    pos: POS.includes(pos) ? pos : null,
    variants,
    pronunciation: optional(body?.pronunciation, 120),
    audioPath: optional(body?.audioPath, 300),
    notes: optional(body?.notes, 1000),
  };
}

async function ownLanguage(id: number, userId: string) {
  if (!Number.isInteger(id)) return undefined;
  const [l] = await db.select({ id: languagesTable.id }).from(languagesTable).where(and(eq(languagesTable.id, id), eq(languagesTable.ownerId, userId)));
  return l;
}

// The word list is readable by anyone who can open the language.
router.get("/languages/:id/words", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store, private");
  const id = Number(req.params.id);
  const [lang] = Number.isInteger(id)
    ? await db.select({ id: languagesTable.id }).from(languagesTable).where(and(eq(languagesTable.id, id), visibleLanguagesCondition(req.user?.id)))
    : [];
  if (!lang) { res.status(404).json({ error: "Language not found" }); return; }
  res.json(await db.select().from(wordsTable).where(eq(wordsTable.languageId, id)).orderBy(asc(wordsTable.form)));
});

router.post("/languages/:id/words", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Sign in first." }); return; }
  const id = Number(req.params.id);
  if (!(await ownLanguage(id, req.user.id))) { res.status(404).json({ error: "Language not found" }); return; }
  const v = wordValues(req.body);
  if (!v.form) { res.status(400).json({ error: "A word needs a form." }); return; }
  const count = (await db.select({ id: wordsTable.id }).from(wordsTable).where(eq(wordsTable.languageId, id))).length;
  if (count >= MAX_WORDS) { res.status(400).json({ error: "This word list is full." }); return; }
  const [row] = await db.insert(wordsTable).values({ ...v, languageId: id }).onConflictDoNothing().returning();
  if (!row) { res.status(409).json({ error: "That word is already in the list." }); return; }
  res.status(201).json(row);
});

// Many words at once (for example from the questions). Words already in the list are left alone.
router.post("/languages/:id/words/bulk", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Sign in first." }); return; }
  const id = Number(req.params.id);
  if (!(await ownLanguage(id, req.user.id))) { res.status(404).json({ error: "Language not found" }); return; }
  const input: unknown[] = Array.isArray(req.body?.words) ? req.body.words.slice(0, 500) : [];
  const values = input.map((w) => wordValues(w as Record<string, unknown>)).filter((w) => w.form);
  const existing = await db.select({ id: wordsTable.id }).from(wordsTable).where(eq(wordsTable.languageId, id));
  const room = Math.max(0, MAX_WORDS - existing.length);
  const rows = values.slice(0, room).map((v) => ({ ...v, languageId: id }));
  const added = rows.length ? await db.insert(wordsTable).values(rows).onConflictDoNothing().returning({ id: wordsTable.id }) : [];
  res.json({ added: added.length, skipped: values.length - added.length });
});

router.patch("/words/:wordId", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Sign in first." }); return; }
  const wordId = Number(req.params.wordId);
  const [word] = Number.isInteger(wordId) ? await db.select().from(wordsTable).where(eq(wordsTable.id, wordId)) : [];
  if (!word || !(await ownLanguage(word.languageId, req.user.id))) { res.status(404).json({ error: "Word not found" }); return; }
  const v = wordValues(req.body);
  if (!v.form) { res.status(400).json({ error: "A word needs a form." }); return; }
  try {
    const [row] = await db.update(wordsTable).set(v).where(eq(wordsTable.id, wordId)).returning();
    res.json(row);
  } catch {
    res.status(409).json({ error: "Another word already has that form." });
  }
});

router.delete("/words/:wordId", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Sign in first." }); return; }
  const wordId = Number(req.params.wordId);
  const [word] = Number.isInteger(wordId) ? await db.select().from(wordsTable).where(eq(wordsTable.id, wordId)) : [];
  if (!word || !(await ownLanguage(word.languageId, req.user.id))) { res.status(404).json({ error: "Word not found" }); return; }
  await db.delete(wordsTable).where(eq(wordsTable.id, wordId));
  res.json({ ok: true });
});

export default router;
