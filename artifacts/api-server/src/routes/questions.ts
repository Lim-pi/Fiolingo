import { Router, type IRouter } from "express";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, cardProgressTable, languagesTable, questionStarsTable, questionsTable } from "@workspace/db";
import {
  CopyQuestionParams,
  CreateQuestionBody,
  DeleteQuestionParams,
  GetQuestionParams,
  ListQuestionsQueryParams,
  UpdateQuestionBody,
  UpdateQuestionParams,
} from "@workspace/api-zod";
import {
  attachableLanguagesCondition,
  browsableQuestionsCondition,
  visibleQuestionsCondition,
} from "../lib/content-access";
import { ensureUserProgress } from "../lib/practice-progress";

const router: IRouter = Router();

/** Units are short free-text labels; empty means "no unit". */
function cleanUnit(v: string | null | undefined): string | null {
  const t = (v ?? "").trim().slice(0, 60);
  return t || null;
}

function questionSelect() {
  return {
    id: questionsTable.id,
    ownerId: questionsTable.ownerId,
    languageId: questionsTable.languageId,
    type: questionsTable.type,
    prompt: questionsTable.prompt,
    content: questionsTable.content,
    tags: questionsTable.tags,
    unit: questionsTable.unit,
    starred: sql<boolean>`COALESCE(${questionStarsTable.isStarred}, ${questionsTable.isStarred})`,
    createdAt: questionsTable.createdAt,
    progress: {
      id: cardProgressTable.id,
      questionId: cardProgressTable.questionId,
      interval: cardProgressTable.interval,
      easeFactor: cardProgressTable.easeFactor,
      reviewCount: cardProgressTable.reviewCount,
      correctCount: cardProgressTable.correctCount,
      nextReview: cardProgressTable.nextReview,
      lastReviewed: cardProgressTable.lastReviewed,
    },
  };
}

function questionProgressJoin(userId?: string) {
  return and(
    eq(questionsTable.id, cardProgressTable.questionId),
    userId
      ? eq(cardProgressTable.ownerId, userId)
      : isNull(cardProgressTable.ownerId),
  );
}

function questionStarJoin(userId?: string) {
  return and(
    eq(questionsTable.id, questionStarsTable.questionId),
    userId
      ? eq(questionStarsTable.userId, userId)
      : sql`false`,
  );
}

async function getVisibleQuestion(id: number, userId?: string) {
  const rows = await db
    .select(questionSelect())
    .from(questionsTable)
    .leftJoin(cardProgressTable, questionProgressJoin(userId))
    .leftJoin(questionStarsTable, questionStarJoin(userId))
    .where(
      and(
        eq(questionsTable.id, id),
        visibleQuestionsCondition(userId),
      ),
    )
    .limit(1);
  return rows[0];
}

router.delete("/questions", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to delete your personal questions." });
    return;
  }
  await db
    .delete(questionsTable)
    .where(eq(questionsTable.ownerId, req.user.id));
  res.sendStatus(204);
});

router.get("/questions", async (req, res): Promise<void> => {
  const query = ListQuestionsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  // Browsing a single language may also show questions of someone's public language;
  // the global list (practice-style views) only ever shows own + shared questions.
  const conditions = [
    query.data.languageId !== undefined
      ? browsableQuestionsCondition(req.user?.id)
      : visibleQuestionsCondition(req.user?.id),
  ];
  if (query.data.type) conditions.push(eq(questionsTable.type, query.data.type));
  if (query.data.tag) {
    conditions.push(sql`${query.data.tag} = ANY(${questionsTable.tags})`);
  }
  if (query.data.unit) conditions.push(eq(questionsTable.unit, query.data.unit));
  if (query.data.starred !== undefined) {
    conditions.push(
      eq(
        sql<boolean>`COALESCE(${questionStarsTable.isStarred}, ${questionsTable.isStarred})`,
        query.data.starred,
      ),
    );
  }
  if (query.data.languageId !== undefined) {
    conditions.push(eq(questionsTable.languageId, query.data.languageId));
  }

  const questions = await db
    .select(questionSelect())
    .from(questionsTable)
    .leftJoin(cardProgressTable, questionProgressJoin(req.user?.id))
    .leftJoin(questionStarsTable, questionStarJoin(req.user?.id))
    .where(and(...conditions))
    .orderBy(questionsTable.createdAt);

  res.json(questions);
});

/** Make one "type the form" question per filled cell of a paradigm table the user owns. */
router.post("/questions/:id/drills", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in first." });
    return;
  }
  const id = Number(req.params.id);
  const [src] = Number.isInteger(id)
    ? await db.select().from(questionsTable).where(and(eq(questionsTable.id, id), eq(questionsTable.ownerId, req.user.id)))
    : [];
  if (!src || src.type !== "paradigm") {
    res.status(404).json({ error: "Paradigm question not found" });
    return;
  }
  const c = (src.content ?? {}) as { title?: string; columns?: string[]; rows?: { label: string; answers: string[] }[] };
  const existing = await db
    .select({ prompt: questionsTable.prompt })
    .from(questionsTable)
    .where(and(eq(questionsTable.ownerId, req.user.id), eq(questionsTable.type, "type_answer"), src.languageId === null ? isNull(questionsTable.languageId) : eq(questionsTable.languageId, src.languageId)));
  const have = new Set(existing.map((e) => e.prompt));
  const title = c.title?.trim();
  let created = 0;
  let skipped = 0;
  await db.transaction(async (tx) => {
    for (const row of c.rows ?? []) {
      for (let k = 0; k < (row.answers?.length ?? 0); k++) {
        const answer = (row.answers[k] ?? "").trim();
        if (!answer) continue;
        const col = (c.columns?.[k] ?? "").trim();
        const prompt = `${title ? `${title}: ` : ""}${row.label}${col ? ` (${col})` : ""}`.slice(0, 300);
        if (have.has(prompt)) {
          skipped++;
          continue;
        }
        have.add(prompt);
        const [q] = await tx
          .insert(questionsTable)
          .values({
            ownerId: req.user!.id,
            languageId: src.languageId,
            type: "type_answer",
            prompt,
            content: { answer, acceptedVariants: [] },
            tags: [...new Set([...(src.tags ?? []), "drill"])],
            unit: src.unit,
            isStarred: false,
          })
          .returning({ id: questionsTable.id });
        await tx.insert(cardProgressTable).values({ questionId: q.id, ownerId: req.user!.id });
        created++;
      }
    }
  });
  res.status(201).json({ created, skipped });
});

router.post("/questions", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to create a personal question." });
    return;
  }
  const parsed = CreateQuestionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const languageId = parsed.data.languageId ?? null;
  if (languageId !== null) {
    const [language] = await db
      .select({ id: languagesTable.id })
      .from(languagesTable)
      .where(
        and(
          eq(languagesTable.id, languageId),
          attachableLanguagesCondition(req.user.id),
        ),
      );
    if (!language) {
      res.status(404).json({ error: "Language not found" });
      return;
    }
  }

  const [question] = await db
    .insert(questionsTable)
    .values({
      ownerId: req.user.id,
      languageId,
      type: parsed.data.type,
      prompt: parsed.data.prompt,
      content: parsed.data.content,
      tags: parsed.data.tags ?? [],
      unit: cleanUnit(parsed.data.unit),
      isStarred: false,
    })
    .returning();

  const [progress] = await db
    .insert(cardProgressTable)
    .values({ questionId: question.id, ownerId: req.user.id })
    .returning({
      id: cardProgressTable.id,
      questionId: cardProgressTable.questionId,
      interval: cardProgressTable.interval,
      easeFactor: cardProgressTable.easeFactor,
      reviewCount: cardProgressTable.reviewCount,
      correctCount: cardProgressTable.correctCount,
      nextReview: cardProgressTable.nextReview,
      lastReviewed: cardProgressTable.lastReviewed,
    });

  res.status(201).json({
    ...question,
    starred: false,
    progress,
  });
});

router.post("/questions/:id/copy", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to copy a shared question." });
    return;
  }
  const params = CopyQuestionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [source] = await db
    .select()
    .from(questionsTable)
    .where(
      and(
        eq(questionsTable.id, params.data.id),
        isNull(questionsTable.ownerId),
      ),
    );
  if (!source) {
    res.status(404).json({ error: "Shared question not found" });
    return;
  }
  if (source.languageId !== null) {
    const [language] = await db
      .select({ id: languagesTable.id })
      .from(languagesTable)
      .where(
        and(
          eq(languagesTable.id, source.languageId),
          attachableLanguagesCondition(req.user.id),
        ),
      );
    if (!language) {
      res.status(404).json({ error: "Shared question not found" });
      return;
    }
  }

  const [question] = await db
    .insert(questionsTable)
    .values({
      ownerId: req.user.id,
      languageId: source.languageId,
      type: source.type,
      prompt: source.prompt,
      content: source.content,
      tags: source.tags,
      unit: source.unit,
      isStarred: false,
    })
    .returning();
  const [progress] = await db
    .insert(cardProgressTable)
    .values({ questionId: question.id, ownerId: req.user.id })
    .returning({
      id: cardProgressTable.id,
      questionId: cardProgressTable.questionId,
      interval: cardProgressTable.interval,
      easeFactor: cardProgressTable.easeFactor,
      reviewCount: cardProgressTable.reviewCount,
      correctCount: cardProgressTable.correctCount,
      nextReview: cardProgressTable.nextReview,
      lastReviewed: cardProgressTable.lastReviewed,
    });

  res.status(201).json({ ...question, starred: false, progress });
});

router.get("/questions/:id", async (req, res): Promise<void> => {
  const params = GetQuestionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const question = await getVisibleQuestion(params.data.id, req.user?.id);
  if (!question) {
    res.status(404).json({ error: "Question not found" });
    return;
  }
  res.json(question);
});

router.patch("/questions/:id", async (req, res): Promise<void> => {
  const params = UpdateQuestionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateQuestionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to manage questions and stars." });
    return;
  }

  const [visibleQuestion] = await db
    .select()
    .from(questionsTable)
    .where(
      and(
        eq(questionsTable.id, params.data.id),
        visibleQuestionsCondition(req.user.id),
      ),
    );
  if (!visibleQuestion) {
    res.status(404).json({ error: "Question not found" });
    return;
  }

  const hasContentChanges =
    parsed.data.prompt !== undefined ||
    parsed.data.content !== undefined ||
    parsed.data.tags !== undefined ||
    parsed.data.unit !== undefined ||
    "languageId" in parsed.data;
  if (hasContentChanges && visibleQuestion.ownerId !== req.user.id) {
    res.status(404).json({ error: "Question not found" });
    return;
  }

  const languageId = parsed.data.languageId ?? null;
  if (hasContentChanges && languageId !== null) {
    const [language] = await db
      .select({ id: languagesTable.id })
      .from(languagesTable)
      .where(
        and(
          eq(languagesTable.id, languageId),
          attachableLanguagesCondition(req.user.id),
        ),
      );
    if (!language) {
      res.status(404).json({ error: "Language not found" });
      return;
    }
  }

  if (parsed.data.starred !== undefined) {
    await db
      .insert(questionStarsTable)
      .values({
        userId: req.user.id,
        questionId: params.data.id,
        isStarred: parsed.data.starred,
      })
      .onConflictDoUpdate({
        target: [questionStarsTable.userId, questionStarsTable.questionId],
        set: { isStarred: parsed.data.starred },
      });
  }

  if (hasContentChanges) {
    const updateData: Partial<typeof questionsTable.$inferInsert> = {};
    if (parsed.data.prompt !== undefined) updateData.prompt = parsed.data.prompt;
    if (parsed.data.content !== undefined) updateData.content = parsed.data.content;
    if (parsed.data.tags !== undefined) updateData.tags = parsed.data.tags;
    if (parsed.data.unit !== undefined) updateData.unit = cleanUnit(parsed.data.unit);
    if ("languageId" in parsed.data) updateData.languageId = languageId;

    await db
      .update(questionsTable)
      .set(updateData)
      .where(
        and(
          eq(questionsTable.id, params.data.id),
          eq(questionsTable.ownerId, req.user.id),
        ),
      );
  }

  const question = await getVisibleQuestion(params.data.id, req.user.id);
  if (!question) {
    res.status(404).json({ error: "Question not found" });
    return;
  }
  res.json(question);
});

router.delete("/questions/:id", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to delete personal questions." });
    return;
  }
  const params = DeleteQuestionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const deleted = await db
    .delete(questionsTable)
    .where(
      and(
        eq(questionsTable.id, params.data.id),
        eq(questionsTable.ownerId, req.user.id),
      ),
    )
    .returning();
  if (!deleted[0]) {
    res.status(404).json({ error: "Question not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
