import { Router, type IRouter } from "express";
import { and, count, eq } from "drizzle-orm";
import { db, languagesTable, questionsTable, usersTable } from "@workspace/db";

const router: IRouter = Router();

// A public profile only ever shows what the person chose to publish: a short display
// name (first name and last initial), their photo and their public languages.
function displayNameFor(user: typeof usersTable.$inferSelect): string {
  const first = user.firstName?.trim();
  const last = user.lastName?.trim();
  if (first) return last ? `${first} ${last[0]!.toUpperCase()}.` : first;
  const name = user.name?.trim();
  if (name) {
    const [firstWord, ...rest] = name.split(/\s+/);
    const lastWord = rest[rest.length - 1];
    return lastWord ? `${firstWord} ${lastWord[0]!.toUpperCase()}.` : firstWord!;
  }
  return "Fiolingo learner";
}

router.get("/users/:id/profile", async (req, res): Promise<void> => {
  const id = String(req.params.id);
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id));
  if (!user) {
    res.status(404).json({ error: "Profile not found" });
    return;
  }

  const languages = await db
    .select()
    .from(languagesTable)
    .where(and(eq(languagesTable.ownerId, id), eq(languagesTable.isPublic, true)))
    .orderBy(languagesTable.createdAt);

  const withCounts = await Promise.all(
    languages.map(async (language) => {
      const [row] = await db
        .select({ count: count() })
        .from(questionsTable)
        .where(and(eq(questionsTable.languageId, language.id), eq(questionsTable.ownerId, id)));
      return { ...language, questionCount: Number(row?.count ?? 0) };
    }),
  );

  res.json({
    id: user.id,
    displayName: displayNameFor(user),
    profileImageUrl: user.profileImageUrl ?? null,
    joinedAt: user.createdAt,
    languages: withCounts,
  });
});

export default router;
