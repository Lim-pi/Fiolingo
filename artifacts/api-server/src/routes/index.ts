import { Router, type IRouter } from "express";
import healthRouter from "./health";
import languagesRouter from "./languages";
import questionsRouter from "./questions";
import practiceRouter from "./practice";
import statsRouter from "./stats";
import authRouter from "./auth";
import storageRouter from "./storage";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(storageRouter);
router.use(languagesRouter);
router.use(questionsRouter);
router.use(practiceRouter);
router.use(statsRouter);

export default router;
