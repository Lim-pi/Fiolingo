import { Router, type IRouter } from "express";
import { eq, lte, asc, and } from "drizzle-orm";
import { db, questionsTable, cardProgressTable, practiceSessionsTable } from "@workspace/db";
import {
  GetDueCardsQueryParams,
  SubmitReviewBody,
  StartSessionBody,
  CompleteSessionParams,
  CompleteSessionBody,
} from "@workspace/api-zod";
import { sm2 } from "../lib/srs";

const router: IRouter = Router();

router.get("/practice/due", async (req, res): Promise<void> => {
  const query = GetDueCardsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const limit = query.data.limit ?? 20;
  const now = new Date();

  // languageId filter
  const langIdRaw = (req.query as Record<string, unknown>).languageId;
  const langId = langIdRaw !== undefined ? Number(langIdRaw) : null;

  const conditions = [lte(cardProgressTable.nextReview, now)];
  if (langId !== null && !isNaN(langId)) {
    conditions.push(eq(questionsTable.languageId, langId));
  }

  const dueCards = await db
    .select({
      question: {
        id: questionsTable.id,
        languageId: questionsTable.languageId,
        type: questionsTable.type,
        prompt: questionsTable.prompt,
        content: questionsTable.content,
        tags: questionsTable.tags,
        createdAt: questionsTable.createdAt,
      },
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
    .from(cardProgressTable)
    .innerJoin(questionsTable, eq(cardProgressTable.questionId, questionsTable.id))
    .where(and(...conditions))
    .orderBy(asc(cardProgressTable.nextReview))
    .limit(limit);

  res.json(dueCards);
});

router.post("/practice/review", async (req, res): Promise<void> => {
  const parsed = SubmitReviewBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { questionId, quality } = parsed.data;

  const [existing] = await db
    .select()
    .from(cardProgressTable)
    .where(eq(cardProgressTable.questionId, questionId))
    .limit(1);

  if (!existing) {
    res.status(404).json({ error: "Card progress not found" });
    return;
  }

  const { newInterval, newEaseFactor, newReviewCount, nextReviewDate } = sm2(
    quality,
    existing.interval,
    existing.easeFactor,
    existing.reviewCount,
  );

  const isCorrect = quality >= 3;

  const [updated] = await db
    .update(cardProgressTable)
    .set({
      interval: newInterval,
      easeFactor: newEaseFactor,
      reviewCount: newReviewCount,
      correctCount: isCorrect ? existing.correctCount + 1 : existing.correctCount,
      nextReview: nextReviewDate,
      lastReviewed: new Date(),
    })
    .where(eq(cardProgressTable.questionId, questionId))
    .returning();

  res.json(updated);
});

router.post("/practice/session", async (req, res): Promise<void> => {
  const parsed = StartSessionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [session] = await db
    .insert(practiceSessionsTable)
    .values({
      cardsReviewed: 0,
      correctCount: 0,
    })
    .returning();

  res.status(201).json(session);
});

router.patch("/practice/session/:id/complete", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = CompleteSessionParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = CompleteSessionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [session] = await db
    .update(practiceSessionsTable)
    .set({
      completedAt: new Date(),
      cardsReviewed: parsed.data.cardsReviewed,
      correctCount: parsed.data.correctCount,
    })
    .where(eq(practiceSessionsTable.id, params.data.id))
    .returning();

  if (!session) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  res.json(session);
});

export default router;
