import { and, eq, isNull, or, sql } from "drizzle-orm";
import { languagesTable, questionsTable } from "@workspace/db";

/*
 * Who can see what
 *
 *  - Shared content has no owner (owner_id IS NULL): everyone sees it, nobody edits it.
 *  - Private content belongs to one user: only that user sees and edits it.
 *  - A language can be made public by its owner. Anyone may then open it, read its
 *    questions and copy it into their own workspace. It stays read-only for them, and
 *    it never feeds into their practice queue, dashboard or stats unless they copy it.
 */

/** Languages a visitor may open: shared, their own, or published by someone else. */
export function visibleLanguagesCondition(userId?: string) {
  return userId
    ? or(
        isNull(languagesTable.ownerId),
        eq(languagesTable.ownerId, userId),
        eq(languagesTable.isPublic, true),
      )!
    : or(isNull(languagesTable.ownerId), eq(languagesTable.isPublic, true))!;
}

/**
 * Languages a user may put their own questions into: shared ones or their own.
 * Never someone else's public language, or a private question would be exposed.
 */
export function attachableLanguagesCondition(userId?: string) {
  return userId
    ? or(isNull(languagesTable.ownerId), eq(languagesTable.ownerId, userId))!
    : isNull(languagesTable.ownerId);
}

/**
 * Questions that count for the user's own practice, dashboard and stats:
 * shared questions plus their own. Other people's public languages are excluded.
 */
export function visibleQuestionsCondition(userId?: string) {
  return userId
    ? or(isNull(questionsTable.ownerId), eq(questionsTable.ownerId, userId))!
    : isNull(questionsTable.ownerId);
}

/**
 * Questions that can be read while browsing a language: everything above, plus the
 * owner's own questions inside a language they made public.
 */
export function browsableQuestionsCondition(userId?: string) {
  return or(
    visibleQuestionsCondition(userId),
    sql`EXISTS (
      SELECT 1 FROM ${languagesTable}
      WHERE ${languagesTable.id} = ${questionsTable.languageId}
        AND ${languagesTable.isPublic} = true
        AND ${languagesTable.ownerId} = ${questionsTable.ownerId}
    )`,
  )!;
}

/** A language's questions as seen by the copy feature (the source owner's questions only). */
export function sourceQuestionsCondition(language: { ownerId: string | null }) {
  return language.ownerId === null
    ? isNull(questionsTable.ownerId)
    : and(eq(questionsTable.ownerId, language.ownerId))!;
}
