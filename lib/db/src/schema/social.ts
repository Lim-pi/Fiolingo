import { boolean, index, integer, pgTable, primaryKey, serial, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";
import { usersTable } from "./auth";
import { languagesTable } from "./languages";

/** Achievement badges a user has earned (awarded lazily, never taken back). */
export const userBadgesTable = pgTable(
  "user_badges",
  {
    ownerId: varchar("owner_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    badgeId: text("badge_id").notNull(),
    earnedAt: timestamp("earned_at", { withTimezone: true }).notNull().defaultNow(),
  },
  t => [primaryKey({ columns: [t.ownerId, t.badgeId] })],
);

/** A friend request (status 'pending') or a friendship (status 'accepted'). */
export const friendshipsTable = pgTable(
  "friendships",
  {
    id: serial("id").primaryKey(),
    requesterId: varchar("requester_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    addresseeId: varchar("addressee_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  t => [
    uniqueIndex("friendships_pair_idx").on(t.requesterId, t.addresseeId),
    index("friendships_addressee_idx").on(t.addresseeId),
  ],
);

/** Per-user friend settings. The friend code is the only way to be found. */
export const friendSettingsTable = pgTable("friend_settings", {
  ownerId: varchar("owner_id").primaryKey().references(() => usersTable.id, { onDelete: "cascade" }),
  friendCode: varchar("friend_code").notNull().unique(),
  shareActivity: boolean("share_activity").notNull().default(true),
  /** When false, entering this person's friend code does nothing (it looks like an unknown code). */
  allowRequests: boolean("allow_requests").notNull().default(true),
});

/** One character of a language's writing system, with how it is read. */
export const scriptCharactersTable = pgTable(
  "script_characters",
  {
    id: serial("id").primaryKey(),
    languageId: integer("language_id").notNull().references(() => languagesTable.id, { onDelete: "cascade" }),
    glyph: text("glyph").notNull(),
    reading: text("reading").notNull(),
    note: text("note"),
    // what it means (words, logograms) and an uploaded picture for scripts that are not plain Unicode
    meaning: text("meaning"),
    imagePath: text("image_path"),
    position: integer("position").notNull().default(0),
  },
  t => [index("script_characters_language_idx").on(t.languageId, t.position)],
);

/** Extra reference material for a language: pasted text, an extracted PDF, or a saved web page. */
export const languageSourcesTable = pgTable(
  "language_sources",
  {
    id: serial("id").primaryKey(),
    languageId: integer("language_id").notNull().references(() => languagesTable.id, { onDelete: "cascade" }),
    // 'text' | 'pdf' | 'link'
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    url: text("url"),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  t => [index("language_sources_language_idx").on(t.languageId)],
);
