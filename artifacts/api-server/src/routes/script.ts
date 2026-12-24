import { Router, type IRouter } from "express";
import { and, asc, eq } from "drizzle-orm";
import { db, languagesTable, scriptCharactersTable } from "@workspace/db";
import { visibleLanguagesCondition } from "../lib/content-access";

const router: IRouter = Router();
const MAX_CHARS = 600;

export type ScriptChar = { glyph: string; reading: string; note: string | null; meaning: string | null; imagePath: string | null };

/** Trim, drop blanks and exact-duplicate glyphs, cap lengths. */
export function cleanScript(raw: unknown): ScriptChar[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const out: ScriptChar[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const glyph = typeof r.glyph === "string" ? r.glyph.trim().slice(0, 20) : "";
    const reading = typeof r.reading === "string" ? r.reading.trim().slice(0, 60) : "";
    const note = typeof r.note === "string" && r.note.trim() ? r.note.trim().slice(0, 200) : null;
    const meaning = typeof r.meaning === "string" && r.meaning.trim() ? r.meaning.trim().slice(0, 120) : null;
    const imagePath = typeof r.imagePath === "string" && /^\/objects\/[\w\-/.]+$/.test(r.imagePath) ? r.imagePath.slice(0, 200) : null;
    // A character needs a reading and either text or a picture.
    if (!reading || (!glyph && !imagePath)) continue;
    const key = glyph || imagePath!;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ glyph, reading, note, meaning, imagePath });
    if (out.length >= MAX_CHARS) break;
  }
  return out;
}

router.get("/languages/:id/script", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const [lang] = await db
    .select()
    .from(languagesTable)
    .where(and(eq(languagesTable.id, id), visibleLanguagesCondition(req.user?.id)));
  if (!lang) {
    res.status(404).json({ error: "Language not found" });
    return;
  }
  const characters = await db
    .select({ glyph: scriptCharactersTable.glyph, reading: scriptCharactersTable.reading, note: scriptCharactersTable.note, meaning: scriptCharactersTable.meaning, imagePath: scriptCharactersTable.imagePath })
    .from(scriptCharactersTable)
    .where(eq(scriptCharactersTable.languageId, id))
    .orderBy(asc(scriptCharactersTable.position), asc(scriptCharactersTable.id));
  res.setHeader("Cache-Control", "no-store, private");
  res.json({ characters, canEdit: !!req.user && lang.ownerId === req.user.id });
});

router.put("/languages/:id/script", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to edit a language." });
    return;
  }
  const id = Number(req.params.id);
  const characters = cleanScript(req.body?.characters);
  if (!Number.isInteger(id) || !characters) {
    res.status(400).json({ error: "Invalid request." });
    return;
  }
  const [lang] = await db
    .select()
    .from(languagesTable)
    .where(and(eq(languagesTable.id, id), eq(languagesTable.ownerId, req.user.id)));
  if (!lang) {
    res.status(404).json({ error: "Language not found" });
    return;
  }
  await db.transaction(async (tx) => {
    await tx.delete(scriptCharactersTable).where(eq(scriptCharactersTable.languageId, id));
    if (characters.length) {
      await tx
        .insert(scriptCharactersTable)
        .values(characters.map((c, i) => ({ languageId: id, glyph: c.glyph, reading: c.reading, note: c.note, meaning: c.meaning, imagePath: c.imagePath, position: i })));
    }
  });
  res.json({ characters, canEdit: true });
});

export default router;
