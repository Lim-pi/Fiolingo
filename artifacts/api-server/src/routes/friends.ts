import { Router, type IRouter } from "express";
import { randomInt } from "node:crypto";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { db, friendSettingsTable, friendshipsTable, userBadgesTable, usersTable } from "@workspace/db";
import { displayNameFor } from "../lib/display-name";
import { getStreak } from "../lib/streak";
import { parseTimeZone } from "../lib/timezone";
import { levelInfo, totalXp } from "../lib/xp";

/*
 * Friends — privacy design
 *  - Nobody can be searched for by name or email. You become friends by exchanging a
 *    private friend code, and the other person has to accept.
 *  - A friend only ever sees: first name + last initial, photo, level, XP this week,
 *    current streak and badges. Never languages, questions, answers or email.
 *  - Each person can switch off "share my activity" (friends then see only the name),
 *    reset their code, or remove a friend at any time.
 */

const router: IRouter = Router();
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no look-alikes (0/O, 1/I)

function newCode(): string {
  let c = "";
  for (let i = 0; i < 10; i++) c += ALPHABET[randomInt(ALPHABET.length)];
  return c;
}

export async function settingsFor(userId: string) {
  const [existing] = await db.select().from(friendSettingsTable).where(eq(friendSettingsTable.ownerId, userId));
  if (existing) return existing;
  for (let attempt = 0; attempt < 5; attempt++) {
    const [row] = await db
      .insert(friendSettingsTable)
      .values({ ownerId: userId, friendCode: newCode() })
      .onConflictDoNothing()
      .returning();
    if (row) return row;
    const [again] = await db.select().from(friendSettingsTable).where(eq(friendSettingsTable.ownerId, userId));
    if (again) return again;
  }
  throw new Error("Could not create a friend code");
}

// Guessing codes is the only way to probe, so slow it down: 10 tries a minute per user.
const attempts = new Map<string, number[]>();
function tooManyAttempts(userId: string): boolean {
  const now = Date.now();
  const recent = (attempts.get(userId) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  attempts.set(userId, recent);
  return recent.length > 10;
}

function requireAuth(req: Express.Request, res: import("express").Response): req is typeof req & { user: { id: string } } {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to use friends." });
    return false;
  }
  return true;
}

async function periodXp(userId: string, days: number): Promise<number> {
  const [row] = await db.execute(
    sql`SELECT COALESCE(SUM(amount), 0) AS n FROM xp_events WHERE owner_id = ${userId} AND created_at >= now() - make_interval(days => ${days})`,
  ).then((r) => r.rows as { n: string }[]);
  return Number(row?.n ?? 0);
}

async function card(user: typeof usersTable.$inferSelect, tz: string, shared: boolean) {
  const base = { userId: user.id, displayName: displayNameFor(user), profileImageUrl: user.profileImageUrl ?? null };
  if (!shared) return { ...base, shared: false as const };
  const [xp, week, month, streak, badges] = await Promise.all([
    totalXp(user.id),
    periodXp(user.id, 7),
    periodXp(user.id, 30),
    getStreak(user.id, tz),
    db.select({ id: userBadgesTable.badgeId }).from(userBadgesTable).where(eq(userBadgesTable.ownerId, user.id)),
  ]);
  return {
    ...base,
    shared: true as const,
    level: levelInfo(xp).level,
    weekXp: week,
    monthXp: month,
    allXp: xp,
    streakDays: streak.streakDays,
    badges: badges.map((b) => b.id),
  };
}

router.get("/friends", async (req, res): Promise<void> => {
  if (!requireAuth(req, res)) return;
  const me = req.user.id;
  const tz = parseTimeZone(req.query.tz);
  const settings = await settingsFor(me);
  const rows = await db
    .select()
    .from(friendshipsTable)
    .where(or(eq(friendshipsTable.requesterId, me), eq(friendshipsTable.addresseeId, me)));
  const otherIds = [...new Set(rows.map((r) => (r.requesterId === me ? r.addresseeId : r.requesterId)))];
  const users = otherIds.length ? await db.select().from(usersTable).where(inArray(usersTable.id, otherIds)) : [];
  const theirSettings = otherIds.length
    ? await db.select().from(friendSettingsTable).where(inArray(friendSettingsTable.ownerId, otherIds))
    : [];
  const userById = new Map(users.map((u) => [u.id, u]));
  const shareById = new Map(theirSettings.map((s) => [s.ownerId, s.shareActivity]));

  const friends = await Promise.all(
    rows
      .filter((r) => r.status === "accepted")
      .map(async (r) => {
        const other = userById.get(r.requesterId === me ? r.addresseeId : r.requesterId);
        if (!other) return null;
        return { friendshipId: r.id, since: r.createdAt, ...(await card(other, tz, shareById.get(other.id) ?? true)) };
      }),
  );
  const pending = rows
    .filter((r) => r.status === "pending")
    .map((r) => {
      const other = userById.get(r.requesterId === me ? r.addresseeId : r.requesterId);
      return other
        ? { friendshipId: r.id, displayName: displayNameFor(other), profileImageUrl: other.profileImageUrl ?? null, direction: r.requesterId === me ? "outgoing" : "incoming" }
        : null;
    })
    .filter((x) => x !== null);

  const [meUser] = await db.select().from(usersTable).where(eq(usersTable.id, me));
  res.setHeader("Cache-Control", "no-store, private");
  res.json({
    friendCode: settings.friendCode,
    shareActivity: settings.shareActivity,
    me: meUser ? await card(meUser, tz, true) : null,
    friends: friends.filter((f) => f !== null),
    requests: pending,
  });
});

router.post("/friends/request", async (req, res): Promise<void> => {
  if (!requireAuth(req, res)) return;
  const me = req.user.id;
  if (tooManyAttempts(me)) {
    res.status(429).json({ error: "Too many tries. Wait a minute and try again." });
    return;
  }
  const code = String(req.body?.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== 10) {
    res.status(400).json({ error: "A friend code has 10 letters and digits." });
    return;
  }
  const [target] = await db.select().from(friendSettingsTable).where(eq(friendSettingsTable.friendCode, code));
  if (!target || !target.allowRequests) {
    res.status(404).json({ error: "No one has that code." });
    return;
  }
  if (target.ownerId === me) {
    res.status(400).json({ error: "That's your own code." });
    return;
  }
  const [existing] = await db
    .select()
    .from(friendshipsTable)
    .where(
      or(
        and(eq(friendshipsTable.requesterId, me), eq(friendshipsTable.addresseeId, target.ownerId)),
        and(eq(friendshipsTable.requesterId, target.ownerId), eq(friendshipsTable.addresseeId, me)),
      ),
    );
  if (existing) {
    if (existing.status === "pending" && existing.addresseeId === me) {
      // They already asked you: entering their code accepts it.
      await db.update(friendshipsTable).set({ status: "accepted" }).where(eq(friendshipsTable.id, existing.id));
      res.json({ status: "accepted" });
      return;
    }
    res.status(409).json({ error: existing.status === "accepted" ? "You're already friends." : "You already sent a request." });
    return;
  }
  await db.insert(friendshipsTable).values({ requesterId: me, addresseeId: target.ownerId });
  res.json({ status: "pending" });
});

router.post("/friends/:id/accept", async (req, res): Promise<void> => {
  if (!requireAuth(req, res)) return;
  const id = Number(req.params.id);
  const updated = await db
    .update(friendshipsTable)
    .set({ status: "accepted" })
    .where(and(eq(friendshipsTable.id, id), eq(friendshipsTable.addresseeId, req.user.id), eq(friendshipsTable.status, "pending")))
    .returning({ id: friendshipsTable.id });
  if (!updated.length) {
    res.status(404).json({ error: "Request not found." });
    return;
  }
  res.sendStatus(204);
});

// Decline, cancel, or remove a friend: either side may end it.
router.delete("/friends/:id", async (req, res): Promise<void> => {
  if (!requireAuth(req, res)) return;
  const id = Number(req.params.id);
  const me = req.user.id;
  await db
    .delete(friendshipsTable)
    .where(and(eq(friendshipsTable.id, id), or(eq(friendshipsTable.requesterId, me), eq(friendshipsTable.addresseeId, me))));
  res.sendStatus(204);
});

router.put("/friends/settings", async (req, res): Promise<void> => {
  if (!requireAuth(req, res)) return;
  const settings = await settingsFor(req.user.id);
  const patch: Partial<typeof friendSettingsTable.$inferInsert> = {};
  if (typeof req.body?.shareActivity === "boolean") patch.shareActivity = req.body.shareActivity;
  if (typeof req.body?.allowRequests === "boolean") patch.allowRequests = req.body.allowRequests;
  if (req.body?.resetCode === true) patch.friendCode = newCode();
  if (Object.keys(patch).length) {
    await db.update(friendSettingsTable).set(patch).where(eq(friendSettingsTable.ownerId, req.user.id));
  }
  const [row] = await db.select().from(friendSettingsTable).where(eq(friendSettingsTable.ownerId, settings.ownerId));
  res.json({ friendCode: row!.friendCode, shareActivity: row!.shareActivity, allowRequests: row!.allowRequests });
});

export default router;
