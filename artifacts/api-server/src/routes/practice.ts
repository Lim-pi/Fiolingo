import { Router, type IRouter } from "express";
import { and, asc, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import {
  db,
  xpEventsTable,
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
import { parseTimeZone } from "../lib/timezone";
import { getStreak } from "../lib/streak";
import { lockedUnitsCondition } from "../lib/course";
import {
  awardXp,
  hasRecentXp,
  MIN_ANSWERS_FOR_SESSION_BONUS,
  STREAK_BONUS_MAX_DAYS,
  STREAK_BONUS_PER_DAY,
  XP_PER_CORRECT,
  XP_SESSION_BONUS,
} from "../lib/xp";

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
  if (query.data.unit) conditions.push(eq(questionsTable.unit, query.data.unit));
  if (req.user) {
    const locked = await lockedUnitsCondition(req.user.id);
    if (locked) conditions.push(locked);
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
        unit: questionsTable.unit,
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

router.get("/practice/mistakes", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to practice your mistakes." });
    return;
  }
  const userId = req.user.id;
  const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? "20"), 10) || 20, 1), 50);
  const languageId = req.query.languageId !== undefined ? parseInt(String(req.query.languageId), 10) : NaN;

  const lastMiss = sql<Date>`MAX(${reviewLogsTable.reviewedAt})`;
  const missed = await db
    .select({ questionId: reviewLogsTable.questionId, lastMiss })
    .from(reviewLogsTable)
    .innerJoin(questionsTable, eq(questionsTable.id, reviewLogsTable.questionId))
    .where(
      and(
        eq(reviewLogsTable.ownerId, userId),
        eq(reviewLogsTable.correct, false),
        sql`${reviewLogsTable.reviewedAt} > now() - interval '14 days'`,
        visibleQuestionsCondition(userId),
        ...(isNaN(languageId) ? [] : [eq(questionsTable.languageId, languageId)]),
      ),
    )
    .groupBy(reviewLogsTable.questionId)
    .orderBy(desc(lastMiss))
    .limit(limit);
  if (missed.length === 0) {
    res.json([]);
    return;
  }

  const ids = missed.map((m) => m.questionId);
  const cards = await db
    .select({
      question: {
        id: questionsTable.id,
        ownerId: questionsTable.ownerId,
        languageId: questionsTable.languageId,
        type: questionsTable.type,
        prompt: questionsTable.prompt,
        content: questionsTable.content,
        tags: questionsTable.tags,
        unit: questionsTable.unit,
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
      and(eq(questionStarsTable.questionId, questionsTable.id), eq(questionStarsTable.userId, userId)),
    )
    .where(and(eq(cardProgressTable.ownerId, userId), inArray(cardProgressTable.questionId, ids)));

  const order = new Map(ids.map((id, i) => [id, i]));
  cards.sort((a, b) => (order.get(a.question.id) ?? 0) - (order.get(b.question.id) ?? 0));
  res.json(cards);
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
    // XP for a correct answer, once per card per day so repeating one card can't be farmed.
    if (isCorrect && !(await hasRecentXp(req.user.id, "answer", 20, questionId))) {
      await awardXp(req.user.id, XP_PER_CORRECT, "answer", { questionId, sessionId: parsed.data.sessionId });
    }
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
  const [before] = await db
    .select({ completedAt: practiceSessionsTable.completedAt })
    .from(practiceSessionsTable)
    .where(and(eq(practiceSessionsTable.id, params.data.id), ownerCondition));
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

  // Bonuses only the first time a session is completed.
  if (req.user && before && before.completedAt === null && session.cardsReviewed >= MIN_ANSWERS_FOR_SESSION_BONUS) {
    await awardXp(req.user.id, XP_SESSION_BONUS, "session", { sessionId: session.id });
    if (!(await hasRecentXp(req.user.id, "streak", 20))) {
      const { streakDays } = await getStreak(req.user.id, parseTimeZone(parsed.data.tz));
      const bonus = Math.min(streakDays, STREAK_BONUS_MAX_DAYS) * STREAK_BONUS_PER_DAY;
      await awardXp(req.user.id, bonus, "streak", { sessionId: session.id });
    }
  }

  let xpEarned: number | undefined;
  if (req.user) {
    const [row] = await db
      .select({ total: sql<number>`COALESCE(SUM(${xpEventsTable.amount}), 0)` })
      .from(xpEventsTable)
      .where(and(eq(xpEventsTable.ownerId, req.user.id), eq(xpEventsTable.sessionId, session.id)));
    xpEarned = Number(row?.total ?? 0);
  }
  res.json({ ...session, ...(xpEarned !== undefined ? { xpEarned } : {}) });
});

export default router;
