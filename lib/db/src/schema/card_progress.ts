import { pgTable, serial, integer, real, timestamp, varchar, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { questionsTable } from "./questions";
import { usersTable } from "./auth";
import { sql } from "drizzle-orm";

export const cardProgressTable = pgTable(
  "card_progress",
  {
    id: serial("id").primaryKey(),
    questionId: integer("question_id")
      .notNull()
      .references(() => questionsTable.id, { onDelete: "cascade" }),
    ownerId: varchar("owner_id").references(() => usersTable.id, { onDelete: "cascade" }),
    interval: integer("interval").notNull().default(1),
    easeFactor: real("ease_factor").notNull().default(2.5),
    reviewCount: integer("review_count").notNull().default(0),
    correctCount: integer("correct_count").notNull().default(0),
    // Times a previously learned card was answered wrong again.
    lapses: integer("lapses").notNull().default(0),
    nextReview: timestamp("next_review", { withTimezone: true }).notNull().defaultNow(),
    lastReviewed: timestamp("last_reviewed", { withTimezone: true }),
  },
  table => [
    uniqueIndex("card_progress_owner_question_uidx")
      .on(table.ownerId, table.questionId)
      .where(sql`${table.ownerId} IS NOT NULL`),
  ],
);

export const insertCardProgressSchema = createInsertSchema(cardProgressTable).omit({
  id: true,
});
export type InsertCardProgress = z.infer<typeof insertCardProgressSchema>;
export type CardProgress = typeof cardProgressTable.$inferSelect;
