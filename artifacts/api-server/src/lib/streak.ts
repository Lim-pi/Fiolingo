import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { lastLocalDates, localDate } from "./timezone";

/** Consecutive practiced days ending today (or yesterday, if today is still open). */
export async function getStreak(userId: string, tz: string) {
  const rows = (
    await db.execute(sql`
      SELECT DISTINCT day FROM (
        SELECT to_char(reviewed_at AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day
          FROM review_logs WHERE owner_id = ${userId}
        UNION
        SELECT to_char(completed_at AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day
          FROM practice_sessions WHERE owner_id = ${userId} AND completed_at IS NOT NULL
      ) d ORDER BY day DESC LIMIT 400
    `)
  ).rows as { day: string }[];
  const days = new Set(rows.map((r) => r.day));
  const practicedToday = days.has(localDate(tz));
  const calendar = lastLocalDates(tz, 400).reverse();
  let streakDays = 0;
  for (let i = practicedToday ? 0 : 1; i < calendar.length; i++) {
    if (days.has(calendar[i]!)) streakDays++;
    else break;
  }
  return { streakDays, practicedToday };
}
