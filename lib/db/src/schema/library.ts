import { index, integer, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { usersTable } from "./auth";

/**
 * A personal library entry: a note, a link, or a stored file (PDF, image, audio ...).
 * Files themselves live in image_uploads/image_blobs; `objectPath` points at them.
 */
export const libraryItemsTable = pgTable(
  "library_items",
  {
    id: serial("id").primaryKey(),
    ownerId: varchar("owner_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // note | link | file
    title: text("title").notNull(),
    url: text("url"),
    objectPath: text("object_path"),
    /** Text of a note, a saved web page, or a PDF's extracted text. Empty for pictures and audio. */
    content: text("content").notNull().default(""),
    folderId: integer("folder_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  t => [index("library_items_owner_idx").on(t.ownerId)],
);

/** A user-made folder for organising library items (one level, no nesting). */
export const libraryFoldersTable = pgTable(
  "library_folders",
  {
    id: serial("id").primaryKey(),
    ownerId: varchar("owner_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  t => [index("library_folders_owner_idx").on(t.ownerId)],
);
