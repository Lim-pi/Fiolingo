import { Router, type IRouter } from "express";
import { sql, gte, count, desc, eq, and } from "drizzle-orm";
import { db, questionsTable, cardProgressTable, practiceSessionsTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/stats/summary", async (req, res): Promise<void> => {
  const now = new Date();

  // languageId filter
  const langIdRaw = (req.query as Record<string, unknown>).languageId;
  const langId = langIdRaw !== undefined ? Number(langIdRaw) : null;
  const hasLangFilter = langId !== null && !isNaN(langId);

  // Helper to join with languageId filter
  function withLangJoin(qb: ReturnType<typeof db.select>) {
    if (!hasLangFilter) return qb;
    // @ts-expect-error dynamic
    return qb.innerJoin(questionsTable, eq(cardProgressTable.questionId, questionsTable.id))
      .where(eq(questionsTable.languageId, langId!));
  }

  // Total questions
  let totalCount: number;
  if (hasLangFilter) {
    const [r] = await db.select({ count: count() }).from(questionsTable).where(eq(questionsTable.languageId, langId!));
    totalCount = Number(r.count);
  } else {
    const [r] = await db.select({ count: count() }).from(questionsTable);
    totalCount = Number(r.count);
  }

  // For progress-based stats we join questions when filtering by language
  const progressBase = () =>
    db.select({
      questionId: cardProgressTable.questionId,
      interval: cardProgressTable.interval,
      easeFactor: cardProgressTable.easeFactor,
      reviewCount: cardProgressTable.reviewCount,
      correctCount: cardProgressTable.correctCount,
      nextReview: cardProgressTable.nextReview,
    })
    .from(cardProgressTable)
    .$dynamic();

  let progressRows: Array<{
    questionId: number;
    interval: number;
    easeFactor: number;
    reviewCount: number;
    correctCount: number;
    nextReview: Date;
  }>;

  if (hasLangFilter) {
    progressRows = await db
      .select({
        questionId: cardProgressTable.questionId,
        interval: cardProgressTable.interval,
        easeFactor: cardProgressTable.easeFactor,
        reviewCount: cardProgressTable.reviewCount,
        correctCount: cardProgressTable.correctCount,
        nextReview: cardProgressTable.nextReview,
      })
      .from(cardProgressTable)
      .innerJoin(questionsTable, eq(cardProgressTable.questionId, questionsTable.id))
      .where(eq(questionsTable.languageId, langId!));
  } else {
    progressRows = await db
      .select({
        questionId: cardProgressTable.questionId,
        interval: cardProgressTable.interval,
        easeFactor: cardProgressTable.easeFactor,
        reviewCount: cardProgressTable.reviewCount,
        correctCount: cardProgressTable.correctCount,
        nextReview: cardProgressTable.nextReview,
      })
      .from(cardProgressTable);
  }

  let dueToday = 0;
  let masteredCount = 0;
  let learningCount = 0;
  let newCount = 0;
  let totalReviews = 0;
  let totalCorrect = 0;

  for (const row of progressRows) {
    if (row.nextReview <= now) dueToday++;
    if (row.interval >= 21) masteredCount++;
    else if (row.reviewCount > 0) learningCount++;
    else newCount++;
    totalReviews += row.reviewCount;
    totalCorrect += row.correctCount;
  }

  const accuracy =
    totalReviews > 0 ? Math.round((totalCorrect / totalReviews) * 100) : 0;

  // Streak calculation (global — not filtered by language)
  const recentSessionDays = await db
    .select({
      day: sql<string>`DATE(${practiceSessionsTable.completedAt} AT TIME ZONE 'UTC')`,
    })
    .from(practiceSessionsTable)
    .where(sql`${practiceSessionsTable.completedAt} IS NOT NULL`)
    .orderBy(desc(practiceSessionsTable.completedAt))
    .limit(100);

  const uniqueDays = [...new Set(recentSessionDays.map((r) => r.day))].sort().reverse();
  let streakDays = 0;
  const today = new Date().toISOString().split("T")[0];
  const practicedToday = uniqueDays.length > 0 && uniqueDays[0] === today;
  const startOffset = practicedToday ? 0 : 1;
  for (let i = 0; i < uniqueDays.length; i++) {
    const expected = new Date();
    expected.setDate(expected.getDate() - startOffset - i);
    const expectedStr = expected.toISOString().split("T")[0];
    if (uniqueDays[i] === expectedStr) {
      streakDays++;
    } else {
      break;
    }
  }

  // Recent sessions
  const recentSessions = await db
    .select()
    .from(practiceSessionsTable)
    .where(sql`${practiceSessionsTable.completedAt} IS NOT NULL`)
    .orderBy(desc(practiceSessionsTable.completedAt))
    .limit(5);

  // Today's activity
  const [todayRow] = await db
    .select({
      sessionsToday: sql<number>`COUNT(*)`,
      correctToday: sql<number>`COALESCE(SUM(${practiceSessionsTable.correctCount}), 0)`,
    })
    .from(practiceSessionsTable)
    .where(
      sql`DATE(${practiceSessionsTable.completedAt} AT TIME ZONE 'UTC') = CURRENT_DATE
          AND ${practiceSessionsTable.completedAt} IS NOT NULL`
    );

  res.json({
    totalQuestions: totalCount,
    dueToday,
    totalReviews,
    streakDays,
    practicedToday,
    sessionsToday: Number(todayRow.sessionsToday),
    correctToday: Number(todayRow.correctToday),
    masteredCount,
    learningCount,
    newCount,
    accuracy,
    recentSessions,
  });
});

router.get("/stats/tags", async (req, res): Promise<void> => {
  // languageId filter
  const langIdRaw = (req.query as Record<string, unknown>).languageId;
  const langId = langIdRaw !== undefined ? Number(langIdRaw) : null;
  const hasLangFilter = langId !== null && !isNaN(langId);

  let questionsWithProgress;

  if (hasLangFilter) {
    questionsWithProgress = await db
      .select({
        tags: questionsTable.tags,
        interval: cardProgressTable.interval,
        reviewCount: cardProgressTable.reviewCount,
        correctCount: cardProgressTable.correctCount,
      })
      .from(questionsTable)
      .where(eq(questionsTable.languageId, langId!))
      .leftJoin(cardProgressTable, sql`${questionsTable.id} = ${cardProgressTable.questionId}`);
  } else {
    questionsWithProgress = await db
      .select({
        tags: questionsTable.tags,
        interval: cardProgressTable.interval,
        reviewCount: cardProgressTable.reviewCount,
        correctCount: cardProgressTable.correctCount,
      })
      .from(questionsTable)
      .leftJoin(cardProgressTable, sql`${questionsTable.id} = ${cardProgressTable.questionId}`);
  }

  const tagMap = new Map<
    string,
    { total: number; mastered: number; totalReviews: number; totalCorrect: number }
  >();

  for (const row of questionsWithProgress) {
    for (const tag of row.tags ?? []) {
      if (!tagMap.has(tag)) {
        tagMap.set(tag, { total: 0, mastered: 0, totalReviews: 0, totalCorrect: 0 });
      }
      const entry = tagMap.get(tag)!;
      entry.total++;
      if ((row.interval ?? 0) >= 21) entry.mastered++;
      entry.totalReviews += row.reviewCount ?? 0;
      entry.totalCorrect += row.correctCount ?? 0;
    }
  }

  const result = Array.from(tagMap.entries()).map(([tag, data]) => ({
    tag,
    total: data.total,
    mastered: data.mastered,
    accuracy:
      data.totalReviews > 0 ? Math.round((data.totalCorrect / data.totalReviews) * 100) : 0,
  }));

  res.json(result);
});

export default router;
