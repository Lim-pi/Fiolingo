import { eq, isNull, or } from "drizzle-orm";
import { languagesTable, questionsTable } from "@workspace/db";

export function visibleLanguagesCondition(userId?: string) {
  return userId
    ? or(isNull(languagesTable.ownerId), eq(languagesTable.ownerId, userId))!
    : isNull(languagesTable.ownerId);
}

export function visibleQuestionsCondition(userId?: string) {
  return userId
    ? or(isNull(questionsTable.ownerId), eq(questionsTable.ownerId, userId))!
    : isNull(questionsTable.ownerId);
}
