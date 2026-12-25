import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { aiUsageTable, db, usersTable } from "@workspace/db";
import { settingsFor } from "./friends";

const router: IRouter = Router();

router.get("/me/privacy", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to see your settings." });
    return;
  }
  const [user] = await db.select({ profilePublic: usersTable.profilePublic }).from(usersTable).where(eq(usersTable.id, req.user.id));
  const friends = await settingsFor(req.user.id);
  res.setHeader("Cache-Control", "no-store, private");
  res.json({
    profilePublic: user?.profilePublic ?? true,
    allowFriendRequests: friends.allowRequests,
    shareActivity: friends.shareActivity,
    friendCode: friends.friendCode,
  });
});

router.put("/me/privacy", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to change your settings." });
    return;
  }
  if (typeof req.body?.profilePublic === "boolean") {
    await db.update(usersTable).set({ profilePublic: req.body.profilePublic }).where(eq(usersTable.id, req.user.id));
  }
  res.sendStatus(204);
});

// Permanently delete the account and everything it owns. Related rows are removed by the
// database (languages, questions, progress, uploads, friendships, library, badges ...).
router.delete("/me", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in first." });
    return;
  }
  if (req.body?.confirm !== "DELETE") {
    res.status(400).json({ error: 'Type DELETE to confirm.' });
    return;
  }
  const id = req.user.id;
  await db.transaction(async (tx) => {
    await tx.delete(aiUsageTable).where(eq(aiUsageTable.ownerId, id));
    await tx.delete(usersTable).where(eq(usersTable.id, id));
  });
  for (const name of ["better-auth.session_token", "__Secure-better-auth.session_token", "better-auth.session_data", "__Secure-better-auth.session_data"]) {
    res.clearCookie(name, { path: "/" });
  }
  res.sendStatus(204);
});

export default router;
