import { boolean, integer, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./auth";

export const languagesTable = pgTable("languages", {
  id: serial("id").primaryKey(),
  ownerId: varchar("owner_id").references(() => usersTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  // Public languages can be opened and copied by anyone; private ones only by the owner.
  isPublic: boolean("is_public").notNull().default(false),
  // Letters that are hard to type, offered as buttons under answer boxes (space separated).
  specialChars: text("special_chars"),
  // Name of the language meanings are given in (shown as a hint in the question form and vocabulary list).
  // optional uploaded font so the language can be typed and shown in its own script
  fontPath: text("font_path"),
  // Course path: units unlock in order. off | completion (answer every question once) | accuracy (80% right)
  // Friends of the owner may open (read-only) and copy this language, without it being public.
  shareWithFriends: boolean("share_with_friends").notNull().default(false),
  // The language this one was copied from, so new questions can be pulled in later.
  sourceLanguageId: integer("source_language_id"),
  courseMode: text("course_mode").notNull().default("off"),
  nativeLanguage: text("native_language").notNull().default("English"),
  // Owner opted in to sending this language's reference and questions to an AI provider.
  aiEnabled: boolean("ai_enabled").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertLanguageSchema = createInsertSchema(languagesTable).omit({
  id: true,
  createdAt: true,
});
export type InsertLanguage = z.infer<typeof insertLanguageSchema>;
export type Language = typeof languagesTable.$inferSelect;
