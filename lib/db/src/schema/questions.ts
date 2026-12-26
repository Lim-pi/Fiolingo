import { pgTable, serial, text, jsonb, timestamp, boolean, integer, varchar, primaryKey } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { languagesTable } from "./languages";
import { usersTable } from "./auth";

export const questionsTable = pgTable("questions", {
  id: serial("id").primaryKey(),
  ownerId: varchar("owner_id").references(() => usersTable.id, { onDelete: "cascade" }),
  languageId: integer("language_id").references(() => languagesTable.id, { onDelete: "set null" }),
  type: text("type").notNull(), // multiple_choice | cloze | type_answer | connect | arrange | paradigm | annotate | gloss
  prompt: text("prompt").notNull(),
  content: jsonb("content").notNull(),
  tags: text("tags").array().notNull().default([]),
  // Optional course unit, e.g. "2. Food". Units sort by name, so number them to set the order.
  unit: text("unit"),
  // The question this one was copied from (for syncing new questions from the source language).
  sourceQuestionId: integer("source_question_id"),
  isStarred: boolean("is_starred").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const questionStarsTable = pgTable(
  "question_stars",
  {
    userId: varchar("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    questionId: integer("question_id").notNull().references(() => questionsTable.id, { onDelete: "cascade" }),
    isStarred: boolean("is_starred").notNull(),
  },
  table => [primaryKey({ columns: [table.userId, table.questionId] })],
);

export const insertQuestionSchema = createInsertSchema(questionsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertQuestion = z.infer<typeof insertQuestionSchema>;
export type Question = typeof questionsTable.$inferSelect;
