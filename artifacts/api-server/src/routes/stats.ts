import { Router, type IRouter } from "express";
import { sql, gte, count, desc } from "drizzle-orm";
import { db, questionsTable, cardProgressTable, practiceSessionsTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/stats/summary", async (_req, res): Promise<void> => {
  const now = new Date();

  // Total questions
  const [totalRow] = await db.select({ count: count() }).from(questionsTable);

  // Due today
  const [dueRow] = await db
    .select({ count: count() })
    .from(cardProgressTable)
    .where(sql`${cardProgressTable.nextReview} <= ${now}`);

  // Total reviews
  const [reviewRow] = await db
    .select({ total: sql<number>`COALESCE(SUM(${cardProgressTable.reviewCount}), 0)` })
    .from(cardProgressTable);

  // Mastered (interval >= 21 days)
  const [masteredRow] = await db
    .select({ count: count() })
    .from(cardProgressTable)
    .where(gte(cardProgressTable.interval, 21));

  // Learning (reviewed at least once, interval < 21)
  const [learningRow] = await db
    .select({ count: count() })
    .from(cardProgressTable)
    .where(sql`${cardProgressTable.reviewCount} > 0 AND ${cardProgressTable.interval} < 21`);

  // New (never reviewed)
  const [newRow] = await db
    .select({ count: count() })
    .from(cardProgressTable)
    .where(sql`${cardProgressTable.reviewCount} = 0`);

  // Accuracy
  const [accuracyRow] = await db
    .select({
      totalReviews: sql<number>`COALESCE(SUM(${cardProgressTable.reviewCount}), 0)`,
      totalCorrect: sql<number>`COALESCE(SUM(${cardProgressTable.correctCount}), 0)`,
    })
    .from(cardProgressTable);

  const accuracy =
    Number(accuracyRow.totalReviews) > 0
      ? Math.round((Number(accuracyRow.totalCorrect) / Number(accuracyRow.totalReviews)) * 100)
      : 0;

  // Streak calculation based on consecutive days with completed sessions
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
  // Allow the streak to remain alive if today hasn't been practiced yet
  // (start counting from yesterday in that case)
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
    totalQuestions: Number(totalRow.count),
    dueToday: Number(dueRow.count),
    totalReviews: Number(reviewRow.total),
    streakDays,
    practicedToday,
    sessionsToday: Number(todayRow.sessionsToday),
    correctToday: Number(todayRow.correctToday),
    masteredCount: Number(masteredRow.count),
    learningCount: Number(learningRow.count),
    newCount: Number(newRow.count),
    accuracy,
    recentSessions,
  });
});

router.get("/stats/tags", async (_req, res): Promise<void> => {
  // Get all questions with their progress grouped by tags
  const questionsWithProgress = await db
    .select({
      tags: questionsTable.tags,
      interval: cardProgressTable.interval,
      reviewCount: cardProgressTable.reviewCount,
      correctCount: cardProgressTable.correctCount,
    })
    .from(questionsTable)
    .leftJoin(cardProgressTable, sql`${questionsTable.id} = ${cardProgressTable.questionId}`);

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
