import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, languagesTable, unitNotesTable } from "@workspace/db";
import { visibleLanguagesCondition } from "../lib/content-access";

const router: IRouter = Router();

// Lesson notes of a language: readable by anyone who can open it.
router.get("/languages/:id/unit-notes", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store, private");
  const id = Number(req.params.id);
  const [lang] = Number.isInteger(id)
    ? await db.select({ id: languagesTable.id }).from(languagesTable).where(and(eq(languagesTable.id, id), visibleLanguagesCondition(req.user?.id)))
    : [];
  if (!lang) {
    res.status(404).json({ error: "Language not found" });
    return;
  }
  const rows = await db.select({ unit: unitNotesTable.unit, body: unitNotesTable.body }).from(unitNotesTable).where(eq(unitNotesTable.languageId, id));
  res.json(rows);
});

// Only the owner writes them. An empty body removes the note.
router.put("/languages/:id/unit-notes", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in first." });
    return;
  }
  const id = Number(req.params.id);
  const unit = typeof req.body?.unit === "string" ? req.body.unit.trim().slice(0, 60) : "";
  const body = typeof req.body?.body === "string" ? req.body.body.trim().slice(0, 8000) : "";
  const [lang] = Number.isInteger(id)
    ? await db.select({ id: languagesTable.id }).from(languagesTable).where(and(eq(languagesTable.id, id), eq(languagesTable.ownerId, req.user.id)))
    : [];
  if (!lang || !unit) {
    res.status(404).json({ error: "Language or unit not found" });
    return;
  }
  if (!body) {
    await db.delete(unitNotesTable).where(and(eq(unitNotesTable.languageId, id), eq(unitNotesTable.unit, unit)));
  } else {
    await db
      .insert(unitNotesTable)
      .values({ languageId: id, unit, body })
      .onConflictDoUpdate({ target: [unitNotesTable.languageId, unitNotesTable.unit], set: { body, updatedAt: new Date() } });
  }
  res.json({ ok: true });
});

export default router;
