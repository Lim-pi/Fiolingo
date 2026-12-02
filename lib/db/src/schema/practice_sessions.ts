import { pgTable, serial, integer, timestamp, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./auth";

export const practiceSessionsTable = pgTable("practice_sessions", {
  id: serial("id").primaryKey(),
  ownerId: varchar("owner_id").references(() => usersTable.id, { onDelete: "cascade" }),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  cardsReviewed: integer("cards_reviewed").notNull().default(0),
  correctCount: integer("correct_count").notNull().default(0),
});

export const insertPracticeSessionSchema = createInsertSchema(practiceSessionsTable).omit({
  id: true,
  startedAt: true,
});
export type InsertPracticeSession = z.infer<typeof insertPracticeSessionSchema>;
export type PracticeSession = typeof practiceSessionsTable.$inferSelect;
