import { Router, type IRouter } from "express";
import { eq, and, sql } from "drizzle-orm";
import { db, questionsTable, cardProgressTable } from "@workspace/db";
import {
  ListQuestionsQueryParams,
  CreateQuestionBody,
  GetQuestionParams,
  UpdateQuestionParams,
  UpdateQuestionBody,
  DeleteQuestionParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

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

  const questions = await db
    .select({
      id: questionsTable.id,
      type: questionsTable.type,
      prompt: questionsTable.prompt,
      content: questionsTable.content,
      tags: questionsTable.tags,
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
    })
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

  const [question] = await db
    .insert(questionsTable)
    .values({
      type: parsed.data.type,
      prompt: parsed.data.prompt,
      content: parsed.data.content,
      tags: parsed.data.tags ?? [],
    })
    .returning();

  // Create initial card progress record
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

  res.status(201).json({ ...question, progress: progress[0] ?? null });
});

router.get("/questions/:id", async (req, res): Promise<void> => {
  const params = GetQuestionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const rows = await db
    .select({
      id: questionsTable.id,
      type: questionsTable.type,
      prompt: questionsTable.prompt,
      content: questionsTable.content,
      tags: questionsTable.tags,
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
    })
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

  const parsed = UpdateQuestionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Partial<typeof questionsTable.$inferInsert> = {};
  if (parsed.data.prompt !== undefined) updateData.prompt = parsed.data.prompt;
  if (parsed.data.content !== undefined) updateData.content = parsed.data.content;
  if (parsed.data.tags !== undefined) updateData.tags = parsed.data.tags;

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

  res.json({ ...updated, progress: progress[0] ?? null });
});

router.delete("/questions/:id", async (req, res): Promise<void> => {
  const params = DeleteQuestionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db
    .delete(questionsTable)
    .where(eq(questionsTable.id, params.data.id))
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Question not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
