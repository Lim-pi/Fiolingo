import { Router, type IRouter } from "express";
import { and, count, eq, isNull, lte, sql } from "drizzle-orm";
import { db, languagesTable, questionsTable, cardProgressTable, questionStarsTable, reviewLogsTable, scriptCharactersTable } from "@workspace/db";
import { visibleQuestionsCondition } from "../lib/content-access";
import { ensureAllUserProgress } from "../lib/practice-progress";
import { courseUnits, lockedUnitsCondition, type CourseMode } from "../lib/course";

const router: IRouter = Router();

/**
 * Everything the practice hub needs in one call: how many cards are due, how many mistakes
 * and starred questions there are, and the units, tags and question types to pick from.
 */
router.get("/practice/overview", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store, private");
  const userId = req.user?.id;
  if (userId) await ensureAllUserProgress(userId);
  const langRaw = req.query.languageId !== undefined ? Number(req.query.languageId) : NaN;
  const languageId = Number.isInteger(langRaw) ? langRaw : undefined;
  const inLanguage = languageId !== undefined ? [eq(questionsTable.languageId, languageId)] : [];
  const visible = and(visibleQuestionsCondition(userId), ...inLanguage);
  const owner = userId ? eq(cardProgressTable.ownerId, userId) : isNull(cardProgressTable.ownerId);
  const locked = userId ? await lockedUnitsCondition(userId) : undefined;

  // Questions by unit, with how many are due now.
  const unitRows = await db
    .select({ unit: questionsTable.unit, total: count(), due: sql<number>`count(*) FILTER (WHERE ${cardProgressTable.nextReview} <= now())::int` })
    .from(questionsTable)
    .leftJoin(cardProgressTable, and(eq(cardProgressTable.questionId, questionsTable.id), owner))
    .where(visible)
    .groupBy(questionsTable.unit);

  const [dueRow] = await db
    .select({ n: count() })
    .from(cardProgressTable)
    .innerJoin(questionsTable, eq(cardProgressTable.questionId, questionsTable.id))
    .where(and(lte(cardProgressTable.nextReview, new Date()), owner, visible, ...(locked ? [locked] : [])));

  let mistakes = 0;
  if (userId) {
    const [m] = await db
      .select({ n: sql<number>`count(DISTINCT ${reviewLogsTable.questionId})::int` })
      .from(reviewLogsTable)
      .innerJoin(questionsTable, eq(questionsTable.id, reviewLogsTable.questionId))
      .where(and(eq(reviewLogsTable.ownerId, userId), eq(reviewLogsTable.correct, false), sql`${reviewLogsTable.reviewedAt} > now() - interval '14 days'`, visible));
    mistakes = m?.n ?? 0;
  }

  const [starRow] = await db
    .select({ n: count() })
    .from(questionsTable)
    .leftJoin(questionStarsTable, userId ? and(eq(questionStarsTable.questionId, questionsTable.id), eq(questionStarsTable.userId, userId)) : sql`false`)
    .where(and(visible, sql`COALESCE(${questionStarsTable.isStarred}, ${questionsTable.isStarred}) = true`));

  const metaRows = await db.select({ type: questionsTable.type, tags: questionsTable.tags, content: questionsTable.content }).from(questionsTable).where(visible);
  const types = new Map<string, number>();
  const tags = new Map<string, number>();
  let reading = 0;
  for (const r of metaRows) {
    const ps = (r.content as Record<string, unknown> | null)?.passage;
    if (typeof ps === "string" && ps.trim()) reading++;
    types.set(r.type, (types.get(r.type) ?? 0) + 1);
    for (const t of r.tags ?? []) tags.set(t, (tags.get(t) ?? 0) + 1);
  }

  let units: { name: string; total: number; due: number; known: number; attempted: number; unlocked: boolean; needs: string | null }[] = [];
  let courseMode: CourseMode = "off";
  let hasScript = false;
  if (languageId !== undefined) {
    const [lang] = await db.select({ ownerId: languagesTable.ownerId, mode: languagesTable.courseMode }).from(languagesTable).where(eq(languagesTable.id, languageId));
    if (lang && userId && lang.ownerId === userId) courseMode = lang.mode as CourseMode;
    if (userId) {
      const dueBy = new Map(unitRows.filter((u) => u.unit).map((u) => [u.unit as string, u.due]));
      units = (await courseUnits(userId, languageId, courseMode)).map((u) => ({ ...u, due: dueBy.get(u.name) ?? 0 }));
    } else {
      units = unitRows.filter((u) => u.unit).map((u) => ({ name: u.unit as string, total: u.total, due: u.due, known: 0, attempted: 0, unlocked: true, needs: null }))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    }
    const [sc] = await db.select({ n: count() }).from(scriptCharactersTable).where(eq(scriptCharactersTable.languageId, languageId));
    hasScript = (sc?.n ?? 0) > 0;
  }

  res.json({
    due: dueRow?.n ?? 0,
    mistakes,
    starred: starRow?.n ?? 0,
    total: metaRows.length,
    reading,
    unassigned: unitRows.filter((u) => !u.unit).reduce((a, u) => a + u.total, 0),
    courseMode,
    hasScript,
    units,
    tags: [...tags.entries()].map(([tag, total]) => ({ tag, total })).sort((a, b) => b.total - a.total || a.tag.localeCompare(b.tag)),
    types: [...types.entries()].map(([type, total]) => ({ type, total })).sort((a, b) => b.total - a.total),
  });
});

export default router;
