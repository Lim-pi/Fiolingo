import { eq, sql, type SQL } from "drizzle-orm";
import { db, languagesTable } from "@workspace/db";

export type CourseMode = "off" | "completion" | "accuracy";
export const ACCURACY_NEEDED = 0.8;

export interface CourseUnit {
  name: string;
  total: number;
  attempted: number;
  known: number;
  unlocked: boolean;
  /** Why it is locked, for the learner. */
  needs: string | null;
}

const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** Progress per unit for one learner: a question is "known" when their latest answer to it was right. */
export async function courseUnits(userId: string, languageId: number, mode: CourseMode): Promise<CourseUnit[]> {
  const rows = (await db.execute(sql`
    SELECT q.unit AS name,
           count(*)::int AS total,
           count(l.correct)::int AS attempted,
           count(*) FILTER (WHERE l.correct)::int AS known
    FROM questions q
    LEFT JOIN LATERAL (
      SELECT r.correct FROM review_logs r
      WHERE r.owner_id = ${userId} AND r.question_id = q.id
      ORDER BY r.reviewed_at DESC LIMIT 1
    ) l ON true
    WHERE q.language_id = ${languageId} AND q.unit IS NOT NULL AND q.unit <> ''
    GROUP BY q.unit
  `)).rows as { name: string; total: number; attempted: number; known: number }[];

  rows.sort((a, b) => natural(a.name, b.name));
  const out: CourseUnit[] = [];
  let openSoFar: boolean = true;
  for (const r of rows) {
    const unlocked: boolean = mode === "off" || openSoFar;
    const prev = out[out.length - 1];
    out.push({
      ...r,
      unlocked,
      needs: unlocked || !prev ? null : mode === "completion" ? `Answer every question in “${prev.name}” first.` : `Get ${Math.round(ACCURACY_NEEDED * 100)}% of “${prev.name}” right first.`,
    });
    const done = mode === "completion" ? r.attempted >= r.total : r.known >= Math.ceil(r.total * ACCURACY_NEEDED);
    openSoFar = unlocked && done;
  }
  return out;
}

/** SQL that hides questions in locked units, for the practice queue. Undefined when nothing is locked. */
export async function lockedUnitsCondition(userId: string): Promise<SQL | undefined> {
  const langs = await db
    .select({ id: languagesTable.id, mode: languagesTable.courseMode })
    .from(languagesTable)
    .where(eq(languagesTable.ownerId, userId));
  const parts: SQL[] = [];
  for (const l of langs) {
    if (l.mode === "off") continue;
    const locked = (await courseUnits(userId, l.id, l.mode as CourseMode)).filter((u) => !u.unlocked).map((u) => u.name);
    if (locked.length) parts.push(sql`(questions.language_id = ${l.id} AND questions.unit IN (${sql.join(locked.map((n) => sql`${n}`), sql`, `)}))`);
  }
  return parts.length ? sql`NOT (${sql.join(parts, sql` OR `)})` : undefined;
}
