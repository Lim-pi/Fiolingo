import { Router, type IRouter } from "express";
import healthRouter from "./health";
import languagesRouter from "./languages";
import questionsRouter from "./questions";
import practiceRouter from "./practice";
import statsRouter from "./stats";
import authRouter from "./auth";
import storageRouter from "./storage";
import usersRouter from "./users";
import meRouter from "./me";
import aiRouter from "./ai";
import badgesRouter from "./badges";
import friendsRouter from "./friends";
import scriptRouter from "./script";
import sourcesRouter from "./sources";
import libraryRouter from "./library";
import privacyRouter from "./privacy";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(storageRouter);
router.use(languagesRouter);
router.use(questionsRouter);
router.use(practiceRouter);
router.use(statsRouter);
router.use(usersRouter);
router.use(meRouter);
router.use(aiRouter);
router.use(badgesRouter);
router.use(friendsRouter);
router.use(scriptRouter);
router.use(sourcesRouter);
router.use(libraryRouter);
router.use(privacyRouter);

export default router;
