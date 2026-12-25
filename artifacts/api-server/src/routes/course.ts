import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, languagesTable } from "@workspace/db";
import { courseUnits, type CourseMode } from "../lib/course";

const router: IRouter = Router();

// The course path of a language, as its owner (the learner) sees it.
router.get("/languages/:id/course", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store, private");
  if (!req.isAuthenticated()) {
    res.json({ mode: "off", units: [] });
    return;
  }
  const id = Number(req.params.id);
  const [lang] = Number.isInteger(id) ? await db.select().from(languagesTable).where(and(eq(languagesTable.id, id), eq(languagesTable.ownerId, req.user.id))) : [];
  if (!lang) {
    res.json({ mode: "off", units: [] });
    return;
  }
  const mode = lang.courseMode as CourseMode;
  res.json({ mode, units: await courseUnits(req.user.id, lang.id, mode) });
});

export default router;
