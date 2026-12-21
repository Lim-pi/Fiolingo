import { and, eq, gte, sql } from "drizzle-orm";
import { db, xpEventsTable } from "@workspace/db";

export const XP_PER_CORRECT = 10;
export const XP_SESSION_BONUS = 20;
export const MIN_ANSWERS_FOR_SESSION_BONUS = 5;
export const STREAK_BONUS_PER_DAY = 5;
export const STREAK_BONUS_MAX_DAYS = 7;

/** Level n starts at 50 * (n - 1)^2 XP: 0, 50, 200, 450, 800, ... */
export function levelInfo(totalXp: number) {
  const level = Math.floor(Math.sqrt(totalXp / 50)) + 1;
  const floor = 50 * (level - 1) ** 2;
  const next = 50 * level ** 2;
  return { totalXp, level, xpIntoLevel: totalXp - floor, xpForNextLevel: next - floor };
}

export async function totalXp(userId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`COALESCE(SUM(${xpEventsTable.amount}), 0)` })
    .from(xpEventsTable)
    .where(eq(xpEventsTable.ownerId, userId));
  return Number(row?.total ?? 0);
}

export async function awardXp(
  userId: string,
  amount: number,
  reason: "answer" | "session" | "streak",
  refs: { questionId?: number; sessionId?: number | null } = {},
) {
  if (amount <= 0) return;
  await db.insert(xpEventsTable).values({
    ownerId: userId,
    amount,
    reason,
    questionId: refs.questionId,
    sessionId: refs.sessionId ?? undefined,
  });
}

/** True when this user already got XP of this kind in the last `hours` hours. */
export async function hasRecentXp(
  userId: string,
  reason: "answer" | "session" | "streak",
  hours: number,
  questionId?: number,
): Promise<boolean> {
  const rows = await db
    .select({ id: xpEventsTable.id })
    .from(xpEventsTable)
    .where(
      and(
        eq(xpEventsTable.ownerId, userId),
        eq(xpEventsTable.reason, reason),
        gte(xpEventsTable.createdAt, sql`now() - ${hours} * interval '1 hour'`),
        ...(questionId !== undefined ? [eq(xpEventsTable.questionId, questionId)] : []),
      ),
    )
    .limit(1);
  return rows.length > 0;
}
