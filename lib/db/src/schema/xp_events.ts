import { index, integer, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { usersTable } from "./auth";

/** Every XP award, so totals, levels and weekly summaries can be derived. */
export const xpEventsTable = pgTable(
  "xp_events",
  {
    id: serial("id").primaryKey(),
    ownerId: varchar("owner_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull(),
    // 'answer' | 'session' | 'streak'
    reason: text("reason").notNull(),
    questionId: integer("question_id"),
    sessionId: integer("session_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  table => [index("xp_events_owner_time_idx").on(table.ownerId, table.createdAt)],
);
