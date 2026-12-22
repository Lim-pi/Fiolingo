import { integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { languagesTable } from "./languages";

// Grammar notes, dictionary and other reference text for a language.
// Kept apart from `languages` so list queries stay small.
export const languageReferencesTable = pgTable("language_references", {
  languageId: integer("language_id")
    .primaryKey()
    .references(() => languagesTable.id, { onDelete: "cascade" }),
  content: text("content").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// How many AI requests a user has made per day (for the free daily allowance).
export const aiUsageTable = pgTable(
  "ai_usage",
  {
    ownerId: text("owner_id").notNull(),
    day: text("day").notNull(),
    count: integer("count").notNull().default(0),
  },
  t => [primaryKey({ columns: [t.ownerId, t.day] })],
);
