import { Router, type IRouter } from "express";
import { and, asc, eq, isNull, lte, sql } from "drizzle-orm";
import {
  db,
  questionsTable,
  cardProgressTable,
  practiceSessionsTable,
  questionStarsTable,
  reviewLogsTable,
} from "@workspace/db";
import {
  CompleteSessionBody,
  CompleteSessionParams,
  GetDueCardsQueryParams,
  StartSessionBody,
  SubmitReviewBody,
} from "@workspace/api-zod";
import { visibleQuestionsCondition } from "../lib/content-access";
import { ensureAllUserProgress, ensureUserProgress } from "../lib/practice-progress";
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
  if (req.isAuthenticated()) {
    await ensureAllUserProgress(req.user.id);
  }

  const conditions = [
    lte(cardProgressTable.nextReview, now),
    visibleQuestionsCondition(req.user?.id),
    req.user
      ? eq(cardProgressTable.ownerId, req.user.id)
      : isNull(cardProgressTable.ownerId),
  ];
  if (query.data.languageId !== undefined) {
    conditions.push(eq(questionsTable.languageId, query.data.languageId));
  }

  const dueCards = await db
    .select({
      question: {
        id: questionsTable.id,
        ownerId: questionsTable.ownerId,
        languageId: questionsTable.languageId,
        type: questionsTable.type,
        prompt: questionsTable.prompt,
        content: questionsTable.content,
        tags: questionsTable.tags,
        starred: sql<boolean>`COALESCE(${questionStarsTable.isStarred}, ${questionsTable.isStarred})`,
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
    .leftJoin(
      questionStarsTable,
      req.user
        ? and(
            eq(questionStarsTable.questionId, questionsTable.id),
            eq(questionStarsTable.userId, req.user.id),
          )
        : sql`false`,
    )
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
  const [question] = await db
    .select({ id: questionsTable.id })
    .from(questionsTable)
    .where(
      and(
        eq(questionsTable.id, questionId),
        visibleQuestionsCondition(req.user?.id),
      ),
    );
  if (!question) {
    res.status(404).json({ error: "Question not found" });
    return;
  }

  if (req.isAuthenticated()) {
    await ensureUserProgress(req.user.id, questionId);
  }

  const progressOwnerCondition = req.user
    ? eq(cardProgressTable.ownerId, req.user.id)
    : isNull(cardProgressTable.ownerId);
  const [existing] = await db
    .select()
    .from(cardProgressTable)
    .where(
      and(
        eq(cardProgressTable.questionId, questionId),
        progressOwnerCondition,
      ),
    )
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "Card progress not found" });
    return;
  }

  const { newInterval, newEaseFactor, newReviewCount, nextReviewDate, lapsed } = sm2(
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
      // Only count it as a lapse when a card the learner had already got right is missed.
      lapses: lapsed && existing.correctCount > 0 ? existing.lapses + 1 : existing.lapses,
      nextReview: nextReviewDate,
      lastReviewed: new Date(),
    })
    .where(
      and(
        eq(cardProgressTable.questionId, questionId),
        progressOwnerCondition,
      ),
    )
    .returning({
      id: cardProgressTable.id,
      questionId: cardProgressTable.questionId,
      interval: cardProgressTable.interval,
      easeFactor: cardProgressTable.easeFactor,
      reviewCount: cardProgressTable.reviewCount,
      correctCount: cardProgressTable.correctCount,
      nextReview: cardProgressTable.nextReview,
      lastReviewed: cardProgressTable.lastReviewed,
    });

  if (req.isAuthenticated()) {
    await db.insert(reviewLogsTable).values({
      ownerId: req.user.id,
      questionId,
      correct: isCorrect,
      intervalAfter: newInterval,
    });
  }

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
      ownerId: req.user?.id ?? null,
      cardsReviewed: 0,
      correctCount: 0,
    })
    .returning({
      id: practiceSessionsTable.id,
      startedAt: practiceSessionsTable.startedAt,
      completedAt: practiceSessionsTable.completedAt,
      cardsReviewed: practiceSessionsTable.cardsReviewed,
      correctCount: practiceSessionsTable.correctCount,
    });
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

  const ownerCondition = req.user
    ? eq(practiceSessionsTable.ownerId, req.user.id)
    : isNull(practiceSessionsTable.ownerId);
  const [session] = await db
    .update(practiceSessionsTable)
    .set({
      completedAt: new Date(),
      cardsReviewed: parsed.data.cardsReviewed,
      correctCount: parsed.data.correctCount,
    })
    .where(and(eq(practiceSessionsTable.id, params.data.id), ownerCondition))
    .returning({
      id: practiceSessionsTable.id,
      startedAt: practiceSessionsTable.startedAt,
      completedAt: practiceSessionsTable.completedAt,
      cardsReviewed: practiceSessionsTable.cardsReviewed,
      correctCount: practiceSessionsTable.correctCount,
    });
  if (!session) {
    res.status(404).json({ error: "Session not found" });
    return;
  }
  res.json(session);
});

export default router;
