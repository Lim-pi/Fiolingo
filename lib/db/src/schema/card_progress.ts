import { pgTable, serial, integer, real, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { questionsTable } from "./questions";

export const cardProgressTable = pgTable("card_progress", {
  id: serial("id").primaryKey(),
  questionId: integer("question_id")
    .notNull()
    .references(() => questionsTable.id, { onDelete: "cascade" }),
  interval: integer("interval").notNull().default(1),
  easeFactor: real("ease_factor").notNull().default(2.5),
  reviewCount: integer("review_count").notNull().default(0),
  correctCount: integer("correct_count").notNull().default(0),
  nextReview: timestamp("next_review", { withTimezone: true }).notNull().defaultNow(),
  lastReviewed: timestamp("last_reviewed", { withTimezone: true }),
});

export const insertCardProgressSchema = createInsertSchema(cardProgressTable).omit({
  id: true,
});
export type InsertCardProgress = z.infer<typeof insertCardProgressSchema>;
export type CardProgress = typeof cardProgressTable.$inferSelect;
