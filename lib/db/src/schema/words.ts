import { integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { languagesTable } from "./languages";

/** The word list of a language: a form with its meaning, pronunciation and optional audio. */
export const wordsTable = pgTable(
  "words",
  {
    id: serial("id").primaryKey(),
    languageId: integer("language_id").notNull().references(() => languagesTable.id, { onDelete: "cascade" }),
    form: text("form").notNull(),
    meaning: text("meaning").notNull().default(""),
    pronunciation: text("pronunciation"),
    audioPath: text("audio_path"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  t => [uniqueIndex("words_lang_form_idx").on(t.languageId, t.form)],
);
export type Word = typeof wordsTable.$inferSelect;
