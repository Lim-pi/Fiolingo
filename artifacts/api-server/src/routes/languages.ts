import { Router, type IRouter } from "express";
import { and, count, eq, isNull, ne, notInArray, or } from "drizzle-orm";
import { cleanScript } from "./script";
import { db, languagesTable, languageSourcesTable, scriptCharactersTable, unitNotesTable, languageMetaTable, wordsTable, questionsTable, cardProgressTable } from "@workspace/db";
import {
  CopyLanguageParams,
  CreateLanguageBody,
  DeleteLanguageParams,
  GetLanguageParams,
  GetLanguageReferenceParams,
  UpdateLanguageBody,
  UpdateLanguageParams,
} from "@workspace/api-zod";
import {
  browsableQuestionsCondition,
  sourceQuestionsCondition,
  visibleLanguagesCondition,
  friendSharedCondition,
} from "../lib/content-access";

const router: IRouter = Router();

function cleanNative(v: string | undefined): string {
  return (v ?? "").trim().slice(0, 40) || "English";
}

function cleanFont(v: string | null | undefined): string | null {
  if (typeof v !== "string") return null;
  return /^\/objects\/uploads\/[0-9a-f-]{36}$/i.test(v.trim()) ? v.trim() : null;
}

async function withCount(
  lang: typeof languagesTable.$inferSelect,
  userId?: string,
) {
  const [row] = await db
    .select({ count: count() })
    .from(questionsTable)
    .where(
      and(
        eq(questionsTable.languageId, lang.id),
        browsableQuestionsCondition(userId),
      ),
    );
  return { ...lang, questionCount: Number(row?.count ?? 0) };
}

/** Keep the special-character list to plain space-separated letters. */
function cleanSpecialChars(value: string | null | undefined): string | null {
  const chars = (value ?? "").normalize("NFC").split(/\s+/).filter(Boolean).slice(0, 60);
  const unique = [...new Set(chars.map((c) => c.slice(0, 4)))];
  return unique.length ? unique.join(" ") : null;
}

router.get("/languages", async (req, res): Promise<void> => {
  const langs = await db
    .select()
    .from(languagesTable)
    .where(visibleLanguagesCondition(req.user?.id))
    .orderBy(languagesTable.createdAt);
  res.json(await Promise.all(langs.map((lang) => withCount(lang, req.user?.id))));
});

router.post("/languages", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to create a personal language." });
    return;
  }

  const parsed = CreateLanguageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [lang] = await db
    .insert(languagesTable)
    .values({
      ownerId: req.user.id,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      isPublic: parsed.data.isPublic ?? false,
      shareWithFriends: parsed.data.shareWithFriends ?? false,
      specialChars: cleanSpecialChars(parsed.data.specialChars),
      aiEnabled: parsed.data.aiEnabled ?? false,
      nativeLanguage: cleanNative(parsed.data.nativeLanguage),
      fontPath: cleanFont(parsed.data.fontPath),
      courseMode: parsed.data.courseMode ?? "off",
    })
    .returning();
  res.status(201).json({ ...lang, questionCount: 0 });
});

// Export must come before /:id so "export" isn't parsed as an id.
router.get("/languages/:id/export", async (req, res): Promise<void> => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const [lang] = await db
    .select()
    .from(languagesTable)
    .where(and(eq(languagesTable.id, id), visibleLanguagesCondition(req.user?.id)));
  if (!lang) {
    res.status(404).json({ error: "Language not found" });
    return;
  }
  const questions = await db
    .select()
    .from(questionsTable)
    .where(
      and(
        eq(questionsTable.languageId, id),
        browsableQuestionsCondition(req.user?.id),
      ),
    );
  const script = await db
    .select({ glyph: scriptCharactersTable.glyph, reading: scriptCharactersTable.reading, note: scriptCharactersTable.note, meaning: scriptCharactersTable.meaning, imagePath: scriptCharactersTable.imagePath })
    .from(scriptCharactersTable)
    .where(eq(scriptCharactersTable.languageId, id))
    .orderBy(scriptCharactersTable.position, scriptCharactersTable.id);
  const sources = await db
    .select({ kind: languageSourcesTable.kind, title: languageSourcesTable.title, url: languageSourcesTable.url, content: languageSourcesTable.content })
    .from(languageSourcesTable)
    .where(eq(languageSourcesTable.languageId, id))
    .orderBy(languageSourcesTable.id);
  res.json({ language: lang, questions, script, sources });
});

router.post("/languages/import", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to import a personal language." });
    return;
  }

  const { language, questions, reference, script, sources } = req.body ?? {};
  if (!language?.name || !Array.isArray(questions)) {
    res.status(400).json({ error: "Invalid import data: expected { language: { name }, questions: [] }" });
    return;
  }

  let created: typeof languagesTable.$inferSelect | undefined;
  await db.transaction(async (tx) => {
    const [newLang] = await tx
      .insert(languagesTable)
      .values({
        ownerId: req.user.id,
        name: language.name,
        description: language.description ?? null,
        specialChars: cleanSpecialChars(typeof language.specialChars === "string" ? language.specialChars : null),
        nativeLanguage: cleanNative(typeof language.nativeLanguage === "string" ? language.nativeLanguage : undefined),
      })
      .returning();
    created = newLang;
    // Older backups kept one reference text; it becomes a "Notes" reference.
    if (typeof reference === "string" && reference.trim()) {
      await tx
        .insert(languageSourcesTable)
        .values({ languageId: newLang.id, kind: "text", title: "Notes", content: reference.slice(0, 150000) });
    }

    if (Array.isArray(sources)) {
      const rows = sources
        .slice(0, 20)
        .map((x: Record<string, unknown>) => ({
          languageId: newLang.id,
          kind: ["text", "pdf", "link"].includes(String(x?.kind)) ? String(x.kind) : "text",
          title: String(x?.title ?? "").trim().slice(0, 120),
          url: typeof x?.url === "string" && /^https?:\/\//.test(x.url) ? x.url.slice(0, 500) : null,
          content: String(x?.content ?? "").slice(0, 150000),
        }))
        .filter((r) => r.title && r.content.trim());
      if (rows.length) await tx.insert(languageSourcesTable).values(rows);
    }
    const importedScript = cleanScript(script) ?? [];
    if (importedScript.length) {
      await tx
        .insert(scriptCharactersTable)
        .values(importedScript.map((c, i) => ({ languageId: newLang.id, glyph: c.glyph, reading: c.reading, note: c.note, meaning: c.meaning, imagePath: c.imagePath, position: i })));
    }

    for (const q of questions) {
      const [newQuestion] = await tx
        .insert(questionsTable)
        .values({
          ownerId: req.user.id,
          type: q.type,
          prompt: q.prompt,
          content: q.content ?? {},
          tags: q.tags ?? [],
          unit: typeof q.unit === "string" ? q.unit.slice(0, 60) : null,
          isStarred: q.starred ?? q.isStarred ?? false,
          languageId: newLang.id,
        })
        .returning();
      await tx.insert(cardProgressTable).values({
        questionId: newQuestion.id,
        ownerId: req.user.id,
        interval: 1,
        easeFactor: 2.5,
        reviewCount: 0,
        correctCount: 0,
        nextReview: new Date(),
        lastReviewed: null,
      });
    }
  });
  res.status(201).json({ ...created!, questionCount: questions.length });
});

router.post("/languages/:id/copy", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to copy a shared language." });
    return;
  }
  const params = CopyLanguageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [source] = await db
    .select()
    .from(languagesTable)
    .where(
      and(
        eq(languagesTable.id, params.data.id),
        or(
          isNull(languagesTable.ownerId),
          and(
            or(eq(languagesTable.isPublic, true), friendSharedCondition(req.user.id)),
            ne(languagesTable.ownerId, req.user.id),
          ),
        ),
      ),
    );
  if (!source) {
    res.status(404).json({ error: "Public language not found" });
    return;
  }

  const sharedQuestions = await db
    .select()
    .from(questionsTable)
    .where(
      and(
        eq(questionsTable.languageId, source.id),
        sourceQuestionsCondition(source),
      ),
    );

  let copied: typeof languagesTable.$inferSelect | undefined;
  await db.transaction(async (tx) => {
    const [newLang] = await tx
      .insert(languagesTable)
      .values({
        ownerId: req.user.id,
        name: `${source.name} (copy)`,
        description: source.description,
        specialChars: source.specialChars,
        nativeLanguage: source.nativeLanguage,
        fontPath: source.fontPath,
        courseMode: source.courseMode,
        sourceLanguageId: source.id,
      })
      .returning();
    copied = newLang;

    const sourceExtras = await tx.select().from(languageSourcesTable).where(eq(languageSourcesTable.languageId, source.id));
    if (sourceExtras.length) {
      await tx.insert(languageSourcesTable).values(
        sourceExtras.map((x) => ({ languageId: newLang.id, kind: x.kind, title: x.title, url: x.url, content: x.content })),
      );
    }
    const sourceWords = await tx.select().from(wordsTable).where(eq(wordsTable.languageId, source.id));
    if (sourceWords.length) await tx.insert(wordsTable).values(sourceWords.map((w) => ({ languageId: newLang.id, form: w.form, meaning: w.meaning, senses: w.senses, pos: w.pos, variants: w.variants, pronunciation: w.pronunciation, audioPath: w.audioPath, notes: w.notes })));
    const [sourceMeta] = await tx.select().from(languageMetaTable).where(eq(languageMetaTable.languageId, source.id));
    if (sourceMeta && (sourceMeta.tags.length || sourceMeta.alphabet)) await tx.insert(languageMetaTable).values({ languageId: newLang.id, tags: sourceMeta.tags, alphabet: sourceMeta.alphabet });
    const sourceNotes = await tx.select().from(unitNotesTable).where(eq(unitNotesTable.languageId, source.id));
    if (sourceNotes.length) {
      await tx.insert(unitNotesTable).values(sourceNotes.map((n) => ({ languageId: newLang.id, unit: n.unit, body: n.body })));
    }
    const sourceScript = await tx
      .select()
      .from(scriptCharactersTable)
      .where(eq(scriptCharactersTable.languageId, source.id));
    if (sourceScript.length) {
      await tx.insert(scriptCharactersTable).values(
        sourceScript.map((c) => ({ languageId: newLang.id, glyph: c.glyph, reading: c.reading, note: c.note, meaning: c.meaning, imagePath: c.imagePath, position: c.position })),
      );
    }

    for (const question of sharedQuestions) {
      const [newQuestion] = await tx
        .insert(questionsTable)
        .values({
          ownerId: req.user.id,
          languageId: newLang.id,
          type: question.type,
          prompt: question.prompt,
          content: question.content,
          tags: question.tags,
          unit: question.unit,
          sourceQuestionId: question.id,
          isStarred: false,
        })
        .returning();
      await tx.insert(cardProgressTable).values({
        questionId: newQuestion.id,
        ownerId: req.user.id,
        interval: 1,
        easeFactor: 2.5,
        reviewCount: 0,
        correctCount: 0,
        nextReview: new Date(),
        lastReviewed: null,
      });
    }
  });
  res.status(201).json({ ...copied!, questionCount: sharedQuestions.length });
});

/** Source questions of a copied language that the copy does not have yet. */
async function pendingSyncQuestions(copy: typeof languagesTable.$inferSelect, userId: string) {
  if (copy.ownerId !== userId || copy.sourceLanguageId == null) return null;
  const [source] = await db
    .select()
    .from(languagesTable)
    .where(and(eq(languagesTable.id, copy.sourceLanguageId), visibleLanguagesCondition(userId)));
  if (!source || source.ownerId === userId) return null;
  const have = await db
    .select({ id: questionsTable.sourceQuestionId })
    .from(questionsTable)
    .where(eq(questionsTable.languageId, copy.id));
  const haveIds = have.map((r) => r.id).filter((x): x is number => x != null);
  const rows = await db
    .select()
    .from(questionsTable)
    .where(
      and(
        eq(questionsTable.languageId, source.id),
        sourceQuestionsCondition(source),
        haveIds.length ? notInArray(questionsTable.id, haveIds) : undefined,
      ),
    );
  return { source, rows };
}

async function ownCopy(req: any, res: any) {
  const id = Number(req.params.id);
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in first." });
    return null;
  }
  const [copy] = Number.isInteger(id)
    ? await db.select().from(languagesTable).where(and(eq(languagesTable.id, id), eq(languagesTable.ownerId, req.user!.id)))
    : [];
  if (!copy) {
    res.status(404).json({ error: "Language not found" });
    return null;
  }
  return copy as typeof languagesTable.$inferSelect;
}

router.get("/languages/:id/sync-status", async (req, res): Promise<void> => {
  const copy = await ownCopy(req, res);
  if (!copy) return;
  const pending = await pendingSyncQuestions(copy, req.user!.id);
  res.json({ available: pending?.rows.length ?? 0, sourceName: pending?.source.name ?? null });
});

router.post("/languages/:id/sync", async (req, res): Promise<void> => {
  const copy = await ownCopy(req, res);
  if (!copy) return;
  const pending = await pendingSyncQuestions(copy, req.user!.id);
  if (!pending) {
    res.status(404).json({ error: "The original language is no longer available." });
    return;
  }
  await db.transaction(async (tx) => {
    for (const q of pending.rows) {
      const [nq] = await tx
        .insert(questionsTable)
        .values({
          ownerId: req.user!.id,
          languageId: copy.id,
          type: q.type,
          prompt: q.prompt,
          content: q.content,
          tags: q.tags,
          unit: q.unit,
          sourceQuestionId: q.id,
          isStarred: false,
        })
        .returning();
      await tx.insert(cardProgressTable).values({
        questionId: nq.id,
        ownerId: req.user!.id,
        interval: 1,
        easeFactor: 2.5,
        reviewCount: 0,
        correctCount: 0,
        nextReview: new Date(),
        lastReviewed: null,
      });
    }
  });
  res.json({ added: pending.rows.length });
});

router.get("/languages/:id", async (req, res): Promise<void> => {
  const params = GetLanguageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [lang] = await db
    .select()
    .from(languagesTable)
    .where(
      and(
        eq(languagesTable.id, params.data.id),
        visibleLanguagesCondition(req.user?.id),
      ),
    );
  if (!lang) {
    res.status(404).json({ error: "Language not found" });
    return;
  }
  res.json(await withCount(lang, req.user?.id));
});

router.patch("/languages/:id", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to manage personal languages." });
    return;
  }
  const params = UpdateLanguageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateLanguageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Partial<typeof languagesTable.$inferInsert> = {};
  if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
  if ("description" in parsed.data) {
    updateData.description = parsed.data.description ?? null;
  }
  if (parsed.data.isPublic !== undefined) updateData.isPublic = parsed.data.isPublic;
  if (parsed.data.shareWithFriends !== undefined) updateData.shareWithFriends = parsed.data.shareWithFriends;
  if (parsed.data.nativeLanguage !== undefined) updateData.nativeLanguage = cleanNative(parsed.data.nativeLanguage);
  if (parsed.data.courseMode !== undefined) updateData.courseMode = parsed.data.courseMode;
  if (parsed.data.fontPath !== undefined) updateData.fontPath = cleanFont(parsed.data.fontPath);
  if (parsed.data.aiEnabled !== undefined) updateData.aiEnabled = parsed.data.aiEnabled;
  if (parsed.data.specialChars !== undefined) {
    updateData.specialChars = cleanSpecialChars(parsed.data.specialChars);
  }

  const [updated] = await db
    .update(languagesTable)
    .set(updateData)
    .where(
      and(
        eq(languagesTable.id, params.data.id),
        eq(languagesTable.ownerId, req.user.id),
      ),
    )
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Language not found" });
    return;
  }
  res.json(await withCount(updated, req.user.id));
});

router.delete("/languages/:id", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in to manage personal languages." });
    return;
  }
  const params = DeleteLanguageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [deleted] = await db
    .delete(languagesTable)
    .where(
      and(
        eq(languagesTable.id, params.data.id),
        eq(languagesTable.ownerId, req.user.id),
      ),
    )
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Language not found" });
    return;
  }
  res.sendStatus(204);
});


// ---- Reference text (grammar, dictionary, notes) ----

router.get("/languages/:id/reference", async (req, res): Promise<void> => {
  const params = GetLanguageReferenceParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [lang] = await db
    .select()
    .from(languagesTable)
    .where(and(eq(languagesTable.id, params.data.id), visibleLanguagesCondition(req.user?.id)));
  if (!lang) {
    res.status(404).json({ error: "Language not found" });
    return;
  }
  const sources = await db
    .select({ content: languageSourcesTable.content })
    .from(languageSourcesTable)
    .where(eq(languageSourcesTable.languageId, lang.id))
    .orderBy(languageSourcesTable.id);
  res.setHeader("Cache-Control", "no-store, private");
  res.json({
    content: sources.map((x) => x.content).join("\n\n"),
    canEdit: !!req.user && lang.ownerId === req.user.id,
    updatedAt: null,
  });
});

export default router;
