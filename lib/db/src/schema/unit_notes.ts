import { integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { languagesTable } from "./languages";

/** A short lesson (plain text) shown before a unit is practised. */
export const unitNotesTable = pgTable(
  "unit_notes",
  {
    id: serial("id").primaryKey(),
    languageId: integer("language_id").notNull().references(() => languagesTable.id, { onDelete: "cascade" }),
    unit: text("unit").notNull(),
    body: text("body").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  t => [uniqueIndex("unit_notes_lang_unit_idx").on(t.languageId, t.unit)],
);
