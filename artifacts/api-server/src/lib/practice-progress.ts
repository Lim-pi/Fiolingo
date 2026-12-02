import { and, eq, sql } from "drizzle-orm";
import { db, cardProgressTable } from "@workspace/db";

export async function ensureUserProgress(userId: string, questionId: number) {
  const [existing] = await db
    .select()
    .from(cardProgressTable)
    .where(
      and(
        eq(cardProgressTable.ownerId, userId),
        eq(cardProgressTable.questionId, questionId),
      ),
    )
    .limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(cardProgressTable)
    .values({ ownerId: userId, questionId })
    .onConflictDoNothing()
    .returning();
  if (created) return created;

  const [afterConflict] = await db
    .select()
    .from(cardProgressTable)
    .where(
      and(
        eq(cardProgressTable.ownerId, userId),
        eq(cardProgressTable.questionId, questionId),
      ),
    )
    .limit(1);
  return afterConflict;
}

export async function ensureAllUserProgress(userId: string) {
  await db.execute(sql`
    INSERT INTO card_progress (question_id, owner_id)
    SELECT q.id, ${userId}
    FROM questions q
    LEFT JOIN card_progress cp
      ON cp.question_id = q.id
      AND cp.owner_id = ${userId}
    WHERE (q.owner_id IS NULL OR q.owner_id = ${userId})
      AND cp.id IS NULL
    ON CONFLICT DO NOTHING
  `);
}
