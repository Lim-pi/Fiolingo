import { Router, type IRouter } from "express";
import { eq, count } from "drizzle-orm";
import { db, languagesTable, questionsTable } from "@workspace/db";
import {
  CreateLanguageBody,
  GetLanguageParams,
  UpdateLanguageParams,
  UpdateLanguageBody,
  DeleteLanguageParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

async function withCount(lang: typeof languagesTable.$inferSelect) {
  const [row] = await db
    .select({ count: count() })
    .from(questionsTable)
    .where(eq(questionsTable.languageId, lang.id));
  return { ...lang, questionCount: Number(row?.count ?? 0) };
}

router.get("/languages", async (_req, res): Promise<void> => {
  const langs = await db.select().from(languagesTable).orderBy(languagesTable.createdAt);
  const result = await Promise.all(langs.map(withCount));
  res.json(result);
});

router.post("/languages", async (req, res): Promise<void> => {
  const parsed = CreateLanguageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [lang] = await db
    .insert(languagesTable)
    .values({
      name: parsed.data.name,
      description: parsed.data.description ?? null,
    })
    .returning();
  res.status(201).json({ ...lang, questionCount: 0 });
});

router.get("/languages/:id", async (req, res): Promise<void> => {
  const params = GetLanguageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [lang] = await db
    .select()
    .from(languagesTable)
    .where(eq(languagesTable.id, params.data.id));
  if (!lang) {
    res.status(404).json({ error: "Language not found" });
    return;
  }
  res.json(await withCount(lang));
});

router.patch("/languages/:id", async (req, res): Promise<void> => {
  const params = UpdateLanguageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateLanguageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Partial<typeof languagesTable.$inferInsert> = {};
  if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
  if ("description" in parsed.data) updateData.description = (parsed.data.description as string | undefined) ?? null;

  const [updated] = await db
    .update(languagesTable)
    .set(updateData)
    .where(eq(languagesTable.id, params.data.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Language not found" });
    return;
  }
  res.json(await withCount(updated));
});

router.delete("/languages/:id", async (req, res): Promise<void> => {
  const params = DeleteLanguageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db
    .delete(languagesTable)
    .where(eq(languagesTable.id, params.data.id))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Language not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
