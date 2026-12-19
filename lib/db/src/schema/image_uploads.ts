import { integer, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { bytea, usersTable } from "./auth";

export const imageUploadsTable = pgTable("image_uploads", {
  objectPath: text("object_path").primaryKey(),
  ownerId: varchar("owner_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  originalName: text("original_name").notNull(),
  contentType: text("content_type").notNull(),
  fileSize: integer("file_size").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Image bytes live in Postgres, in their own table so listing uploads stays cheap. */
export const imageBlobsTable = pgTable("image_blobs", {
  objectPath: text("object_path")
    .primaryKey()
    .references(() => imageUploadsTable.objectPath, { onDelete: "cascade" }),
  data: bytea("data").notNull(),
});
