import { Router, type IRouter } from "express";
import { BADGES, evaluateBadges } from "../lib/badges";
import { parseTimeZone } from "../lib/timezone";

const router: IRouter = Router();

router.get("/me/badges", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to see your badges." });
    return;
  }
  const { stats, earned, newlyEarned } = await evaluateBadges(req.user.id, parseTimeZone(req.query.tz));
  const when = new Map(earned.map((e) => [e.badgeId, e.earnedAt]));
  res.setHeader("Cache-Control", "no-store, private");
  res.json({
    newlyEarned,
    badges: BADGES.map((b) => ({
      id: b.id,
      title: b.title,
      description: b.description,
      group: b.group,
      target: b.target,
      progress: Math.min(stats[b.stat], b.target),
      earnedAt: when.get(b.id) ?? null,
    })),
  });
});

export default router;
