import { Router, type IRouter } from "express";
import { and, count, desc, eq, isNull, sql } from "drizzle-orm";
import {
  db,
  questionsTable,
  cardProgressTable,
  languagesTable,
  practiceSessionsTable,
  reviewLogsTable,
  xpEventsTable,
} from "@workspace/db";
import { visibleQuestionsCondition } from "../lib/content-access";
import { lastLocalDates, localDate, parseTimeZone } from "../lib/timezone";
import { levelInfo, totalXp } from "../lib/xp";
import { ensureAllUserProgress } from "../lib/practice-progress";

const router: IRouter = Router();

function progressOwnerCondition(userId?: string) {
  return userId
    ? eq(cardProgressTable.ownerId, userId)
    : isNull(cardProgressTable.ownerId);
}

function sessionOwnerCondition(userId?: string) {
  return userId
    ? eq(practiceSessionsTable.ownerId, userId)
    : isNull(practiceSessionsTable.ownerId);
}

router.get("/stats/summary", async (req, res): Promise<void> => {
  if (req.isAuthenticated()) {
    await ensureAllUserProgress(req.user.id);
  }
  const now = new Date();
  const langIdRaw = (req.query as Record<string, unknown>).languageId;
  const langId = langIdRaw !== undefined ? Number(langIdRaw) : null;
  const questionFilters = [visibleQuestionsCondition(req.user?.id)];
  if (langId !== null && !isNaN(langId)) {
    questionFilters.push(eq(questionsTable.languageId, langId));
  }

  const [totalRow] = await db
    .select({ count: count() })
    .from(questionsTable)
    .where(and(...questionFilters));
  const totalCount = Number(totalRow?.count ?? 0);

  const progressFilters = [
    progressOwnerCondition(req.user?.id),
    visibleQuestionsCondition(req.user?.id),
  ];
  if (langId !== null && !isNaN(langId)) {
    progressFilters.push(eq(questionsTable.languageId, langId));
  }
  const progressRows = await db
    .select({
      interval: cardProgressTable.interval,
      reviewCount: cardProgressTable.reviewCount,
      correctCount: cardProgressTable.correctCount,
      nextReview: cardProgressTable.nextReview,
    })
    .from(cardProgressTable)
    .innerJoin(questionsTable, eq(cardProgressTable.questionId, questionsTable.id))
    .where(and(...progressFilters));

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
  const sessionFilter = and(
    sql`${practiceSessionsTable.completedAt} IS NOT NULL`,
    sessionOwnerCondition(req.user?.id),
  );
  const tz = parseTimeZone(req.query.tz);
  // A day counts as practiced when any answer was given or a session was finished.
  const dayRows: { day: string }[] = req.user
    ? (
        await db.execute(sql`
          SELECT DISTINCT day FROM (
            SELECT to_char(reviewed_at AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day
              FROM review_logs WHERE owner_id = ${req.user.id}
            UNION
            SELECT to_char(completed_at AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day
              FROM practice_sessions WHERE owner_id = ${req.user.id} AND completed_at IS NOT NULL
          ) d ORDER BY day DESC LIMIT 400
        `)
      ).rows as { day: string }[]
    : (
        await db
          .select({ day: sql<string>`to_char(${practiceSessionsTable.completedAt} AT TIME ZONE ${tz}, 'YYYY-MM-DD')` })
          .from(practiceSessionsTable)
          .where(sessionFilter)
          .orderBy(desc(practiceSessionsTable.completedAt))
          .limit(100)
      );

  const uniqueDays = [...new Set(dayRows.map((row) => row.day))].sort().reverse();
  const todayKey = localDate(tz);
  const practicedToday = uniqueDays[0] === todayKey;
  const calendar = lastLocalDates(tz, 400).reverse(); // today first
  let streakDays = 0;
  for (let i = practicedToday ? 0 : 1; i < calendar.length; i++) {
    if (uniqueDays.includes(calendar[i]!)) streakDays++;
    else break;
  }

  const recentSessions = await db
    .select({
      id: practiceSessionsTable.id,
      startedAt: practiceSessionsTable.startedAt,
      completedAt: practiceSessionsTable.completedAt,
      cardsReviewed: practiceSessionsTable.cardsReviewed,
      correctCount: practiceSessionsTable.correctCount,
    })
    .from(practiceSessionsTable)
    .where(sessionFilter)
    .orderBy(desc(practiceSessionsTable.completedAt))
    .limit(5);

  const [todayRow] = await db
    .select({
      sessionsToday: sql<number>`COUNT(*)`,
      correctToday: sql<number>`COALESCE(SUM(${practiceSessionsTable.correctCount}), 0)`,
    })
    .from(practiceSessionsTable)
    .where(
      and(
        sessionOwnerCondition(req.user?.id),
        sql`${practiceSessionsTable.completedAt} IS NOT NULL
          AND (${practiceSessionsTable.completedAt} AT TIME ZONE ${tz})::date = (now() AT TIME ZONE ${tz})::date`,
      ),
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
  if (req.isAuthenticated()) {
    await ensureAllUserProgress(req.user.id);
  }
  const langIdRaw = (req.query as Record<string, unknown>).languageId;
  const langId = langIdRaw !== undefined ? Number(langIdRaw) : null;
  const filters = [visibleQuestionsCondition(req.user?.id)];
  if (langId !== null && !isNaN(langId)) {
    filters.push(eq(questionsTable.languageId, langId));
  }

  const questionsWithProgress = await db
    .select({
      tags: questionsTable.tags,
      interval: cardProgressTable.interval,
      reviewCount: cardProgressTable.reviewCount,
      correctCount: cardProgressTable.correctCount,
    })
    .from(questionsTable)
    .leftJoin(
      cardProgressTable,
      and(
        eq(questionsTable.id, cardProgressTable.questionId),
        progressOwnerCondition(req.user?.id),
      ),
    )
    .where(and(...filters));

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

  res.json(
    Array.from(tagMap.entries()).map(([tag, data]) => ({
      tag,
      total: data.total,
      mastered: data.mastered,
      accuracy:
        data.totalReviews > 0
          ? Math.round((data.totalCorrect / data.totalReviews) * 100)
          : 0,
    })),
  );
});

router.get("/stats/insights", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to see your insights." });
    return;
  }
  const userId = req.user.id;
  const DAYS = 14;
  const HISTORY_DAYS = 182;
  const tz = parseTimeZone(req.query.tz);

  const dayExpr = sql<string>`to_char(${reviewLogsTable.reviewedAt} AT TIME ZONE ${tz}, 'YYYY-MM-DD')`;
  const rows = await db
    .select({
      day: dayExpr,
      reviews: sql<number>`COUNT(*)`,
      correct: sql<number>`COUNT(*) FILTER (WHERE ${reviewLogsTable.correct})`,
    })
    .from(reviewLogsTable)
    .where(
      and(
        eq(reviewLogsTable.ownerId, userId),
        sql`${reviewLogsTable.reviewedAt} >= now() - interval '${sql.raw(String(HISTORY_DAYS + 2))} days'`,
      ),
    )
    .groupBy(sql`1`);
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const toActivity = (date: string) => {
    const row = byDay.get(date);
    return { date, reviews: Number(row?.reviews ?? 0), correct: Number(row?.correct ?? 0) };
  };
  const activity = lastLocalDates(tz, DAYS).map(toActivity);
  const history = lastLocalDates(tz, HISTORY_DAYS).map(toActivity).filter((d) => d.reviews > 0);

  const [totals] = await db
    .select({
      totalReviews: sql<number>`COUNT(*)`,
      activeDays: sql<number>`COUNT(DISTINCT DATE(${reviewLogsTable.reviewedAt} AT TIME ZONE 'UTC'))`,
    })
    .from(reviewLogsTable)
    .where(eq(reviewLogsTable.ownerId, userId));

  const misses = sql<number>`(${cardProgressTable.reviewCount} - ${cardProgressTable.correctCount})`;
  const hardest = await db
    .select({
      questionId: questionsTable.id,
      prompt: questionsTable.prompt,
      languageId: questionsTable.languageId,
      languageName: languagesTable.name,
      misses,
      reviewCount: cardProgressTable.reviewCount,
      correctCount: cardProgressTable.correctCount,
    })
    .from(cardProgressTable)
    .innerJoin(questionsTable, eq(cardProgressTable.questionId, questionsTable.id))
    .leftJoin(languagesTable, eq(questionsTable.languageId, languagesTable.id))
    .where(
      and(
        eq(cardProgressTable.ownerId, userId),
        visibleQuestionsCondition(userId),
        sql`${misses} > 0`,
      ),
    )
    .orderBy(desc(misses), desc(cardProgressTable.lapses))
    .limit(5);

  res.json({
    activity,
    history,
    hardest: hardest.map((h) => ({
      questionId: h.questionId,
      prompt: h.prompt,
      languageId: h.languageId,
      languageName: h.languageName,
      misses: Number(h.misses),
      accuracy: h.reviewCount > 0 ? Math.round((h.correctCount / h.reviewCount) * 100) : 0,
    })),
    totalReviews: Number(totals?.totalReviews ?? 0),
    activeDays: Number(totals?.activeDays ?? 0),
  });
});

export async function weeklySummary(userId: string, tz: string) {
  const days = lastLocalDates(tz, 14); // oldest first: first 7 = last week, last 7 = this week

  const logDay = sql<string>`to_char(${reviewLogsTable.reviewedAt} AT TIME ZONE ${tz}, 'YYYY-MM-DD')`;
  const logRows = await db
    .select({
      day: logDay,
      answers: sql<number>`COUNT(*)`,
      correct: sql<number>`COUNT(*) FILTER (WHERE ${reviewLogsTable.correct})`,
    })
    .from(reviewLogsTable)
    .where(and(eq(reviewLogsTable.ownerId, userId), sql`${reviewLogsTable.reviewedAt} >= now() - interval '16 days'`))
    .groupBy(sql`1`);
  const xpDay = sql<string>`to_char(${xpEventsTable.createdAt} AT TIME ZONE ${tz}, 'YYYY-MM-DD')`;
  const xpRows = await db
    .select({ day: xpDay, xp: sql<number>`COALESCE(SUM(${xpEventsTable.amount}), 0)` })
    .from(xpEventsTable)
    .where(and(eq(xpEventsTable.ownerId, userId), sql`${xpEventsTable.createdAt} >= now() - interval '16 days'`))
    .groupBy(sql`1`);

  const logs = new Map(logRows.map((r) => [r.day, r]));
  const xps = new Map(xpRows.map((r) => [r.day, Number(r.xp)]));
  const totals = (range: string[]) => {
    let answers = 0;
    let correct = 0;
    let activeDays = 0;
    let xp = 0;
    for (const day of range) {
      const row = logs.get(day);
      answers += Number(row?.answers ?? 0);
      correct += Number(row?.correct ?? 0);
      if (row) activeDays++;
      xp += xps.get(day) ?? 0;
    }
    return { answers, correct, accuracy: answers > 0 ? Math.round((correct / answers) * 100) : 0, activeDays, xp };
  };

  const missCount = sql<number>`COUNT(*)`;
  const hardest = await db
    .select({
      questionId: questionsTable.id,
      prompt: questionsTable.prompt,
      languageId: questionsTable.languageId,
      languageName: languagesTable.name,
      misses: missCount,
    })
    .from(reviewLogsTable)
    .innerJoin(questionsTable, eq(reviewLogsTable.questionId, questionsTable.id))
    .leftJoin(languagesTable, eq(questionsTable.languageId, languagesTable.id))
    .where(
      and(
        eq(reviewLogsTable.ownerId, userId),
        eq(reviewLogsTable.correct, false),
        sql`${reviewLogsTable.reviewedAt} >= now() - interval '7 days'`,
      ),
    )
    .groupBy(questionsTable.id, languagesTable.name)
    .orderBy(desc(missCount))
    .limit(3);

  return {
    thisWeek: totals(days.slice(7)),
    lastWeek: totals(days.slice(0, 7)),
    hardest: hardest.map((h) => ({
      questionId: h.questionId,
      prompt: h.prompt,
      languageId: h.languageId,
      languageName: h.languageName,
      misses: Number(h.misses),
      accuracy: 0,
    })),
    level: levelInfo(await totalXp(userId)),
  };
}



router.get("/stats/weekly", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to see your weekly summary." });
    return;
  }
  res.json(await weeklySummary(req.user.id, parseTimeZone(req.query.tz)));
});

export default router;
