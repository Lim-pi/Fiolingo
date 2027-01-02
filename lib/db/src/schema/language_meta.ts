import { integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { languagesTable } from "./languages";

/** Conlang kind tags of a language (artlang, engelang, ...). One row per language that has any. */
export const languageMetaTable = pgTable("language_meta", {
  languageId: integer("language_id").primaryKey().references(() => languagesTable.id, { onDelete: "cascade" }),
  tags: text("tags").array().notNull().default([]),
  // Letters in dictionary order, space separated; a digraph such as "ng" is one letter.
  alphabet: text("alphabet"),
  // Sound inventory as JSON: { consonants: string[], vowels: string[], extra: string[] } of IPA symbols.
  phonology: text("phonology"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * "relatedLanguageId is a <relation> of languageId": parent (ancestor), child (descendant),
 * sibling or variant (the last two are symmetric).
 */
export const languageRelationsTable = pgTable(
  "language_relations",
  {
    id: serial("id").primaryKey(),
    languageId: integer("language_id").notNull().references(() => languagesTable.id, { onDelete: "cascade" }),
    relatedLanguageId: integer("related_language_id").notNull().references(() => languagesTable.id, { onDelete: "cascade" }),
    relation: text("relation").notNull(),
  },
  t => [uniqueIndex("language_relations_pair_idx").on(t.languageId, t.relatedLanguageId)],
);
