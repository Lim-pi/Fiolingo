import crypto from "node:crypto";
import { Router, type IRouter } from "express";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { mailConfigured, sendMail } from "../lib/mailer";
import { weeklySummary } from "./stats";
import { parseTimeZone } from "../lib/timezone";

const router: IRouter = Router();
const secret = () => process.env.BETTER_AUTH_SECRET ?? "";
const appUrl = () => (process.env.BETTER_AUTH_URL ?? "").replace(/\/$/, "");
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const unsubToken = (userId: string) => crypto.createHmac("sha256", secret()).update(`unsub:${userId}`).digest("hex");

router.get("/me/email", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store, private");
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in first." });
    return;
  }
  const [u] = await db.select({ weeklyEmail: usersTable.weeklyEmail, email: usersTable.email }).from(usersTable).where(eq(usersTable.id, req.user.id));
  res.json({ weeklyEmail: !!u?.weeklyEmail, available: mailConfigured(), hasEmail: !!u?.email });
});

router.put("/me/email", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in first." });
    return;
  }
  if (typeof req.body?.weeklyEmail !== "boolean") {
    res.status(400).json({ error: "weeklyEmail must be true or false." });
    return;
  }
  const tz = parseTimeZone(req.body?.tz);
  await db.update(usersTable).set({ weeklyEmail: req.body.weeklyEmail, weeklyEmailTz: tz }).where(eq(usersTable.id, req.user.id));
  res.json({ ok: true });
});

// One-click unsubscribe from the email itself (no sign-in needed; the link is signed).
router.get("/email/unsubscribe", async (req, res): Promise<void> => {
  const u = String(req.query.u ?? "");
  const t = String(req.query.t ?? "");
  const ok = u && t.length === 64 && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(unsubToken(u)));
  if (ok) await db.update(usersTable).set({ weeklyEmail: false }).where(eq(usersTable.id, u));
  res
    .status(ok ? 200 : 400)
    .type("html")
    .send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fiolingo</title><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem"><h1>${ok ? "You're unsubscribed" : "This link isn't valid"}</h1><p>${ok ? "You won't get the weekly summary any more. You can turn it back on in Settings." : "Open Settings in Fiolingo to change your email preferences."}</p><p><a href="${esc(appUrl() || "/")}">Back to Fiolingo</a></p></body>`);
});

/** Called by a scheduler (GitHub Actions) with `Authorization: Bearer $CRON_SECRET`. */
router.post("/internal/weekly-email", async (req, res): Promise<void> => {
  const expected = process.env.CRON_SECRET;
  const given = String(req.headers.authorization ?? "");
  if (!expected || expected.length < 16 || given.length !== `Bearer ${expected}`.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(`Bearer ${expected}`))) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  if (!mailConfigured()) {
    res.status(503).json({ error: "Email is not configured." });
    return;
  }
  const due = await db
    .select({ id: usersTable.id, email: usersTable.email, name: usersTable.name, tz: usersTable.weeklyEmailTz })
    .from(usersTable)
    .where(and(eq(usersTable.weeklyEmail, true), or(isNull(usersTable.weeklyEmailSentAt), lt(usersTable.weeklyEmailSentAt, new Date(Date.now() - 6 * 86_400_000)))))
    .limit(80);
  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (const u of due) {
    if (!u.email) { skipped++; continue; }
    try {
      const w = await weeklySummary(u.id, parseTimeZone(u.tz ?? "UTC"));
      // Nothing to report and nothing last week either: don't nag.
      if (w.thisWeek.answers === 0 && w.lastWeek.answers === 0) { skipped++; continue; }
      const unsub = `${appUrl()}/api/email/unsubscribe?u=${encodeURIComponent(u.id)}&t=${unsubToken(u.id)}`;
      const first = (u.name ?? "").split(" ")[0] || "there";
      const diff = w.thisWeek.answers - w.lastWeek.answers;
      const trend = w.lastWeek.answers === 0 ? "" : diff === 0 ? " Same as last week." : diff > 0 ? ` That's ${diff} more than last week.` : ` ${-diff} fewer than last week.`;
      const lines = [
        `Hi ${first},`,
        "",
        `This week you answered ${w.thisWeek.answers} question${w.thisWeek.answers === 1 ? "" : "s"} (${w.thisWeek.accuracy}% correct) on ${w.thisWeek.activeDays} day${w.thisWeek.activeDays === 1 ? "" : "s"}, earning ${w.thisWeek.xp} XP.${trend}`,
        `You're level ${w.level.level}.`,
        ...(w.hardest.length ? ["", "Trickiest this week:", ...w.hardest.map((h) => `- ${h.prompt} (${h.misses} miss${h.misses === 1 ? "" : "es"})`)] : []),
        "",
        `Practise: ${appUrl()}/practice`,
        "",
        `Unsubscribe: ${unsub}`,
      ];
      const html = `<div style="font-family:system-ui,sans-serif;max-width:32rem;margin:auto;color:#111827;line-height:1.55">
<h2 style="margin:0 0 .5rem">Your week in Fiolingo</h2>
<p>Hi ${esc(first)},</p>
<p>This week you answered <b>${w.thisWeek.answers}</b> question${w.thisWeek.answers === 1 ? "" : "s"} (<b>${w.thisWeek.accuracy}%</b> correct) on <b>${w.thisWeek.activeDays}</b> day${w.thisWeek.activeDays === 1 ? "" : "s"}, earning <b>${w.thisWeek.xp} XP</b>.${esc(trend)} You're level <b>${w.level.level}</b>.</p>
${w.hardest.length ? `<p style="margin-bottom:.25rem">Trickiest this week:</p><ul style="margin-top:0">${w.hardest.map((h) => `<li>${esc(h.prompt)} <span style="color:#6b7280">(${h.misses} miss${h.misses === 1 ? "" : "es"})</span></li>`).join("")}</ul>` : ""}
<p><a href="${esc(appUrl())}/practice" style="display:inline-block;background:#D9684F;color:#fff;padding:.6rem 1rem;border-radius:.5rem;text-decoration:none">Practise now</a></p>
<p style="color:#6b7280;font-size:.8rem">You get this because you turned on the weekly summary. <a href="${esc(unsub)}">Unsubscribe</a> or change it in Settings.</p></div>`;
      await sendMail({ to: u.email, subject: "Your week in Fiolingo", text: lines.join("\n"), html, unsubscribeUrl: unsub });
      await db.update(usersTable).set({ weeklyEmailSentAt: new Date() }).where(eq(usersTable.id, u.id));
      sent++;
    } catch (err) {
      failed++;
      console.error("[weekly-email] failed for a user:", err instanceof Error ? err.message : err);
    }
  }
  res.json({ sent, skipped, failed, remainingBatch: due.length === 80 });
});

export default router;
