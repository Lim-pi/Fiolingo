import { Router, type IRouter } from "express";
import { and, eq, sql } from "drizzle-orm";
import { SetDailyGoalBody } from "@workspace/api-zod";
import { db, reviewLogsTable, usersTable } from "@workspace/db";
import { parseTimeZone } from "../lib/timezone";

const router: IRouter = Router();

async function goalFor(userId: string, tz: string) {
  const [user] = await db
    .select({ dailyGoal: usersTable.dailyGoal })
    .from(usersTable)
    .where(eq(usersTable.id, userId));
  const [row] = await db
    .select({ today: sql<number>`COUNT(*)` })
    .from(reviewLogsTable)
    .where(
      and(
        eq(reviewLogsTable.ownerId, userId),
        sql`(${reviewLogsTable.reviewedAt} AT TIME ZONE ${tz})::date = (now() AT TIME ZONE ${tz})::date`,
      ),
    );
  return { dailyGoal: user?.dailyGoal ?? 20, today: Number(row?.today ?? 0) };
}

router.get("/me/goal", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to set a daily goal." });
    return;
  }
  res.setHeader("Cache-Control", "no-store, private");
  res.json(await goalFor(req.user.id, parseTimeZone(req.query.tz)));
});

router.put("/me/goal", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to set a daily goal." });
    return;
  }
  const parsed = SetDailyGoalBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Choose a goal between 1 and 500 answers." });
    return;
  }
  await db.update(usersTable).set({ dailyGoal: parsed.data.dailyGoal }).where(eq(usersTable.id, req.user.id));
  res.json(await goalFor(req.user.id, parseTimeZone(req.query.tz)));
});

export default router;
