import { boolean, index, integer, pgTable, serial, timestamp, varchar } from "drizzle-orm/pg-core";
import { usersTable } from "./auth";
import { questionsTable } from "./questions";

/** One row per answered card, so progress over time and trouble spots can be shown. */
export const reviewLogsTable = pgTable(
  "review_logs",
  {
    id: serial("id").primaryKey(),
    ownerId: varchar("owner_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    questionId: integer("question_id")
      .notNull()
      .references(() => questionsTable.id, { onDelete: "cascade" }),
    correct: boolean("correct").notNull(),
    intervalAfter: integer("interval_after").notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    index("review_logs_owner_time_idx").on(table.ownerId, table.reviewedAt),
    index("review_logs_owner_question_idx").on(table.ownerId, table.questionId),
  ],
);

export type ReviewLog = typeof reviewLogsTable.$inferSelect;
