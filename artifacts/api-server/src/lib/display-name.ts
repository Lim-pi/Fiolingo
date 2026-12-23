import type { usersTable } from "@workspace/db";

/** First name and last initial; never the email. */
export function displayNameFor(user: typeof usersTable.$inferSelect): string {
  const first = user.firstName?.trim();
  const last = user.lastName?.trim();
  if (first) return last ? `${first} ${last[0]!.toUpperCase()}.` : first;
  const name = user.name?.trim();
  if (name) {
    const [firstWord, ...rest] = name.split(/\s+/);
    const lastWord = rest[rest.length - 1];
    return lastWord ? `${firstWord} ${lastWord[0]!.toUpperCase()}.` : firstWord!;
  }
  return "Fiolingo learner";
}
