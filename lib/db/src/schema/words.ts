import { integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { languagesTable } from "./languages";

/** The word list of a language: a form with its meaning, pronunciation and optional audio. */
export const wordsTable = pgTable(
  "words",
  {
    id: serial("id").primaryKey(),
    languageId: integer("language_id").notNull().references(() => languagesTable.id, { onDelete: "cascade" }),
    form: text("form").notNull(),
    // Summary of the senses, kept for searching and simple displays ("to be tall; tall").
    meaning: text("meaning").notNull().default(""),
    // Every translation of the word: [{ meaning, note? }], in order of importance.
    senses: jsonb("senses").$type<{ meaning: string; note?: string }[]>().notNull().default([]),
    pos: text("pos"),
    // Other spellings or inflected forms that should count as this word (hover hints, word checks).
    variants: text("variants").array().notNull().default([]),
    pronunciation: text("pronunciation"),
    audioPath: text("audio_path"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  t => [uniqueIndex("words_lang_form_idx").on(t.languageId, t.form)],
);
export type Word = typeof wordsTable.$inferSelect;
