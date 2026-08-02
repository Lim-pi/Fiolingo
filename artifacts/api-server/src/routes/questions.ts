import { Router, type IRouter } from "express";
import { eq, and, sql } from "drizzle-orm";
import { db, questionsTable, cardProgressTable } from "@workspace/db";
import {
  ListQuestionsQueryParams,
  CreateQuestionBody,
  GetQuestionParams,
  UpdateQuestionParams,
  DeleteQuestionParams,
} from "@workspace/api-zod";
import { z } from "zod/v4";

const router: IRouter = Router();

function questionSelect() {
  return {
    id: questionsTable.id,
    languageId: questionsTable.languageId,
    type: questionsTable.type,
    prompt: questionsTable.prompt,
    content: questionsTable.content,
    tags: questionsTable.tags,
    starred: questionsTable.isStarred,
    createdAt: questionsTable.createdAt,
    progress: {
      id: cardProgressTable.id,
      questionId: cardProgressTable.questionId,
      interval: cardProgressTable.interval,
      easeFactor: cardProgressTable.easeFactor,
      reviewCount: cardProgressTable.reviewCount,
      correctCount: cardProgressTable.correctCount,
      nextReview: cardProgressTable.nextReview,
      lastReviewed: cardProgressTable.lastReviewed,
    },
  };
}

// DELETE all — must be before /:id route
router.delete("/questions", async (req, res): Promise<void> => {
  await db.delete(questionsTable);
  res.sendStatus(204);
});

router.get("/questions", async (req, res): Promise<void> => {
  const query = ListQuestionsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const conditions = [];
  if (query.data.type) {
    conditions.push(eq(questionsTable.type, query.data.type));
  }
  if (query.data.tag) {
    conditions.push(sql`${query.data.tag} = ANY(${questionsTable.tags})`);
  }
  if (query.data.starred === true) {
    conditions.push(eq(questionsTable.isStarred, true));
  }
  // languageId filter: use raw query param since codegen may not have synced yet
  const langIdRaw = (req.query as Record<string, unknown>).languageId;
  if (langIdRaw !== undefined) {
    const langId = Number(langIdRaw);
    if (!isNaN(langId)) {
      conditions.push(eq(questionsTable.languageId, langId));
    }
  }

  const questions = await db
    .select(questionSelect())
    .from(questionsTable)
    .leftJoin(cardProgressTable, eq(questionsTable.id, cardProgressTable.questionId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(questionsTable.createdAt);

  res.json(questions);
});

router.post("/questions", async (req, res): Promise<void> => {
  const parsed = CreateQuestionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  // Accept languageId from body (may not be in generated types yet)
  const languageId = (req.body as Record<string, unknown>).languageId;
  const langId = typeof languageId === "number" ? languageId : null;

  const [question] = await db
    .insert(questionsTable)
    .values({
      languageId: langId,
      type: parsed.data.type,
      prompt: parsed.data.prompt,
      content: parsed.data.content,
      tags: parsed.data.tags ?? [],
      isStarred: false,
    })
    .returning();

  await db.insert(cardProgressTable).values({
    questionId: question.id,
    interval: 1,
    easeFactor: 2.5,
    reviewCount: 0,
    correctCount: 0,
    nextReview: new Date(),
  });

  const progress = await db
    .select()
    .from(cardProgressTable)
    .where(eq(cardProgressTable.questionId, question.id))
    .limit(1);

  res.status(201).json({ ...question, starred: question.isStarred, progress: progress[0] ?? null });
});

router.get("/questions/:id", async (req, res): Promise<void> => {
  const params = GetQuestionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const rows = await db
    .select(questionSelect())
    .from(questionsTable)
    .leftJoin(cardProgressTable, eq(questionsTable.id, cardProgressTable.questionId))
    .where(eq(questionsTable.id, params.data.id));

  if (!rows[0]) {
    res.status(404).json({ error: "Question not found" });
    return;
  }

  res.json(rows[0]);
});

router.patch("/questions/:id", async (req, res): Promise<void> => {
  const params = UpdateQuestionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = req.body as {
    prompt?: string;
    content?: Record<string, unknown>;
    tags?: string[];
    starred?: boolean;
    languageId?: number | null;
  };

  const updateData: Partial<typeof questionsTable.$inferInsert> = {};
  if (body.prompt !== undefined) updateData.prompt = body.prompt;
  if (body.content !== undefined) updateData.content = body.content;
  if (body.tags !== undefined) updateData.tags = body.tags;
  if (body.starred !== undefined) updateData.isStarred = body.starred;
  if ("languageId" in body) updateData.languageId = body.languageId ?? null;

  const [updated] = await db
    .update(questionsTable)
    .set(updateData)
    .where(eq(questionsTable.id, params.data.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Question not found" });
    return;
  }

  const progress = await db
    .select()
    .from(cardProgressTable)
    .where(eq(cardProgressTable.questionId, updated.id))
    .limit(1);

  res.json({ ...updated, starred: updated.isStarred, progress: progress[0] ?? null });
});

router.delete("/questions/:id", async (req, res): Promise<void> => {
  const params = DeleteQuestionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const deleted = await db
    .delete(questionsTable)
    .where(eq(questionsTable.id, params.data.id))
    .returning();

  if (!deleted[0]) {
    res.status(404).json({ error: "Question not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
