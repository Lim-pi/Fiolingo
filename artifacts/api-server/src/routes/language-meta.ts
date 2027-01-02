import { Router, type IRouter } from "express";
import { and, eq, inArray, or } from "drizzle-orm";
import { db, languagesTable, languageMetaTable, languageRelationsTable } from "@workspace/db";
import { visibleLanguagesCondition } from "../lib/content-access";

const router: IRouter = Router();

export const CONLANG_TAGS = ["artlang", "engelang", "auxlang", "loglang", "a-priori", "a-posteriori", "naturalistic", "worldbuilding", "relex", "experimental"] as const;
const RELATIONS = ["parent", "child", "sibling", "variant"] as const;
type Relation = (typeof RELATIONS)[number];
const INVERSE: Record<Relation, Relation> = { parent: "child", child: "parent", sibling: "sibling", variant: "variant" };

async function visibleLanguage(id: number, userId?: string) {
  if (!Number.isInteger(id)) return undefined;
  const [lang] = await db.select({ id: languagesTable.id, name: languagesTable.name, ownerId: languagesTable.ownerId })
    .from(languagesTable).where(and(eq(languagesTable.id, id), visibleLanguagesCondition(userId)));
  return lang;
}

async function ownLanguage(id: number, userId: string) {
  if (!Number.isInteger(id)) return undefined;
  const [lang] = await db.select({ id: languagesTable.id }).from(languagesTable).where(and(eq(languagesTable.id, id), eq(languagesTable.ownerId, userId)));
  return lang;
}

// Tags of every language the visitor can see, for filtering lists: { "<languageId>": ["artlang", ...] }.
router.get("/language-tags", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store, private");
  const rows = await db.select({ id: languageMetaTable.languageId, tags: languageMetaTable.tags })
    .from(languageMetaTable)
    .innerJoin(languagesTable, eq(languagesTable.id, languageMetaTable.languageId))
    .where(visibleLanguagesCondition(req.user?.id));
  const out: Record<string, string[]> = {};
  for (const r of rows) if (r.tags.length) out[r.id] = r.tags;
  res.json(out);
});

// Custom alphabet orders of every language the visitor can see (used to sort the special-letter buttons)
router.get("/language-alphabets", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store, private");
  const rows = await db.select({ id: languageMetaTable.languageId, alphabet: languageMetaTable.alphabet })
    .from(languageMetaTable)
    .innerJoin(languagesTable, eq(languagesTable.id, languageMetaTable.languageId))
    .where(visibleLanguagesCondition(req.user?.id));
  const out: Record<string, string> = {};
  for (const r of rows) if (r.alphabet) out[r.id] = r.alphabet;
  res.json(out);
});

// Tags and related languages of one language. Related languages the visitor cannot open are left out.
router.get("/languages/:id/meta", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store, private");
  const id = Number(req.params.id);
  if (!(await visibleLanguage(id, req.user?.id))) {
    res.status(404).json({ error: "Language not found" });
    return;
  }
  const [meta] = await db.select({ tags: languageMetaTable.tags, alphabet: languageMetaTable.alphabet }).from(languageMetaTable).where(eq(languageMetaTable.languageId, id));
  const rels = await db.select().from(languageRelationsTable)
    .where(or(eq(languageRelationsTable.languageId, id), eq(languageRelationsTable.relatedLanguageId, id)));
  const items = rels.map((r) => r.languageId === id
    ? { otherId: r.relatedLanguageId, relation: r.relation as Relation }
    : { otherId: r.languageId, relation: INVERSE[r.relation as Relation] ?? "sibling" });
  const ids = [...new Set(items.map((i) => i.otherId))];
  const visible = ids.length
    ? await db.select({ id: languagesTable.id, name: languagesTable.name, ownerId: languagesTable.ownerId, isPublic: languagesTable.isPublic })
        .from(languagesTable).where(and(inArray(languagesTable.id, ids), visibleLanguagesCondition(req.user?.id)))
    : [];
  const byId = new Map(visible.map((l) => [l.id, l]));
  res.json({
    tags: meta?.tags ?? [],
    alphabet: meta?.alphabet ?? "",
    related: items.filter((i) => byId.has(i.otherId)).map((i) => ({ id: i.otherId, name: byId.get(i.otherId)!.name, relation: i.relation })),
  });
});

router.put("/languages/:id/alphabet", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Sign in first." }); return; }
  const id = Number(req.params.id);
  if (!(await ownLanguage(id, req.user.id))) { res.status(404).json({ error: "Language not found" }); return; }
  const raw = typeof req.body?.alphabet === "string" ? req.body.alphabet : "";
  const alphabet = [...new Set(raw.split(/[\s,]+/).map((l: string) => l.trim().slice(0, 6)).filter(Boolean))].slice(0, 200).join(" ");
  await db.insert(languageMetaTable).values({ languageId: id, alphabet })
    .onConflictDoUpdate({ target: languageMetaTable.languageId, set: { alphabet, updatedAt: new Date() } });
  res.json({ alphabet });
});

router.put("/languages/:id/tags", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Sign in first." }); return; }
  const id = Number(req.params.id);
  if (!(await ownLanguage(id, req.user.id))) { res.status(404).json({ error: "Language not found" }); return; }
  const raw: unknown[] = Array.isArray(req.body?.tags) ? req.body.tags : [];
  const tags = [...new Set(raw.filter((t): t is string => typeof t === "string" && (CONLANG_TAGS as readonly string[]).includes(t)))];
  await db.insert(languageMetaTable).values({ languageId: id, tags })
    .onConflictDoUpdate({ target: languageMetaTable.languageId, set: { tags, updatedAt: new Date() } });
  res.json({ tags });
});

// Link one of your languages to another language you can open (yours or public).
router.post("/languages/:id/related", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Sign in first." }); return; }
  const id = Number(req.params.id);
  const otherId = Number(req.body?.relatedId);
  const relation = req.body?.relation as Relation;
  if (!(RELATIONS as readonly string[]).includes(relation) || id === otherId) { res.status(400).json({ error: "Pick a different language and a relation." }); return; }
  if (!(await ownLanguage(id, req.user.id))) { res.status(404).json({ error: "Language not found" }); return; }
  if (!(await visibleLanguage(otherId, req.user.id))) { res.status(404).json({ error: "That language was not found." }); return; }
  // One link per pair, whichever side it was made from.
  const existing = await db.select({ id: languageRelationsTable.id }).from(languageRelationsTable).where(or(
    and(eq(languageRelationsTable.languageId, id), eq(languageRelationsTable.relatedLanguageId, otherId)),
    and(eq(languageRelationsTable.languageId, otherId), eq(languageRelationsTable.relatedLanguageId, id)),
  ));
  if (existing.length) await db.delete(languageRelationsTable).where(inArray(languageRelationsTable.id, existing.map((e) => e.id)));
  await db.insert(languageRelationsTable).values({ languageId: id, relatedLanguageId: otherId, relation });
  res.json({ ok: true });
});

router.delete("/languages/:id/related/:otherId", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Sign in first." }); return; }
  const id = Number(req.params.id);
  const otherId = Number(req.params.otherId);
  if (!(await ownLanguage(id, req.user.id))) { res.status(404).json({ error: "Language not found" }); return; }
  await db.delete(languageRelationsTable).where(or(
    and(eq(languageRelationsTable.languageId, id), eq(languageRelationsTable.relatedLanguageId, otherId)),
    and(eq(languageRelationsTable.languageId, otherId), eq(languageRelationsTable.relatedLanguageId, id)),
  ));
  res.json({ ok: true });
});

const cleanList = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, 8)).filter(Boolean))].slice(0, 300) : [];

// The sound inventory (IPA symbols) of a language.
router.get("/languages/:id/phonology", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store, private");
  const id = Number(req.params.id);
  const lang = await visibleLanguage(id, req.user?.id);
  if (!lang) { res.status(404).json({ error: "Language not found" }); return; }
  const [meta] = await db.select({ phonology: languageMetaTable.phonology }).from(languageMetaTable).where(eq(languageMetaTable.languageId, id));
  let data: { consonants?: unknown; vowels?: unknown; extra?: unknown } = {};
  try { data = meta?.phonology ? JSON.parse(meta.phonology) : {}; } catch { data = {}; }
  res.json({ canEdit: !!req.user && lang.ownerId === req.user.id, consonants: cleanList(data.consonants), vowels: cleanList(data.vowels), extra: cleanList(data.extra) });
});

router.put("/languages/:id/phonology", async (req, res): Promise<void> => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Sign in first." }); return; }
  const id = Number(req.params.id);
  if (!(await ownLanguage(id, req.user.id))) { res.status(404).json({ error: "Language not found" }); return; }
  const out = { consonants: cleanList(req.body?.consonants), vowels: cleanList(req.body?.vowels), extra: cleanList(req.body?.extra) };
  const phonology = JSON.stringify(out);
  await db.insert(languageMetaTable).values({ languageId: id, phonology })
    .onConflictDoUpdate({ target: languageMetaTable.languageId, set: { phonology, updatedAt: new Date() } });
  res.json({ canEdit: true, ...out });
});

export default router;
