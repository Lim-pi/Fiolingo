import { sql } from "drizzle-orm";
import { db, userBadgesTable } from "@workspace/db";
import { getStreak } from "./streak";
import { levelInfo, totalXp } from "./xp";

export interface BadgeDef {
  id: string;
  title: string;
  description: string;
  /** Which stat counts toward it, and the target. */
  stat: keyof BadgeStats;
  target: number;
  group: "Practice" | "Streaks" | "Levels" | "Creating" | "Community";
}

export interface BadgeStats {
  answers: number;
  correct: number;
  streak: number;
  level: number;
  sessions: number;
  perfectSessions: number;
  languages: number;
  questions: number;
  audioQuestions: number;
  publicLanguages: number;
  references: number;
  friends: number;
  scriptCharacters: number;
}

export const BADGES: BadgeDef[] = [
  { id: "first-answer", title: "First steps", description: "Answer your first question.", stat: "answers", target: 1, group: "Practice" },
  { id: "answers-100", title: "Hundred club", description: "Answer 100 questions.", stat: "answers", target: 100, group: "Practice" },
  { id: "answers-500", title: "Dedicated", description: "Answer 500 questions.", stat: "answers", target: 500, group: "Practice" },
  { id: "answers-1000", title: "Thousand words", description: "Answer 1,000 questions.", stat: "answers", target: 1000, group: "Practice" },
  { id: "first-session", title: "Session complete", description: "Finish a practice session.", stat: "sessions", target: 1, group: "Practice" },
  { id: "perfect-session", title: "Flawless", description: "Finish a session of at least 10 questions with no mistakes.", stat: "perfectSessions", target: 1, group: "Practice" },
  { id: "streak-3", title: "On a roll", description: "Practise 3 days in a row.", stat: "streak", target: 3, group: "Streaks" },
  { id: "streak-7", title: "A full week", description: "Practise 7 days in a row.", stat: "streak", target: 7, group: "Streaks" },
  { id: "streak-30", title: "Habit formed", description: "Practise 30 days in a row.", stat: "streak", target: 30, group: "Streaks" },
  { id: "level-5", title: "Level 5", description: "Reach level 5.", stat: "level", target: 5, group: "Levels" },
  { id: "level-10", title: "Level 10", description: "Reach level 10.", stat: "level", target: 10, group: "Levels" },
  { id: "first-language", title: "Language maker", description: "Create your own language.", stat: "languages", target: 1, group: "Creating" },
  { id: "questions-25", title: "Course author", description: "Write 25 questions.", stat: "questions", target: 25, group: "Creating" },
  { id: "questions-100", title: "Prolific", description: "Write 100 questions.", stat: "questions", target: 100, group: "Creating" },
  { id: "audio-5", title: "Voice actor", description: "Add audio to 5 questions.", stat: "audioQuestions", target: 5, group: "Creating" },
  { id: "reference", title: "Scholar", description: "Add a reference text (grammar, dictionary) to a language.", stat: "references", target: 1, group: "Creating" },
  { id: "script-10", title: "Scribe", description: "Add 10 characters to a writing system.", stat: "scriptCharacters", target: 10, group: "Creating" },
  { id: "public-language", title: "Open book", description: "Make a language public.", stat: "publicLanguages", target: 1, group: "Community" },
  { id: "first-friend", title: "Study buddy", description: "Add your first friend.", stat: "friends", target: 1, group: "Community" },
];

async function num(query: ReturnType<typeof sql>): Promise<number> {
  const rows = (await db.execute(query)).rows as { n: string | number }[];
  return Number(rows[0]?.n ?? 0);
}

export async function badgeStats(userId: string, tz: string): Promise<BadgeStats> {
  const [answers, correct, sessions, perfectSessions, languages, questions, audioQuestions, publicLanguages, references, friends, scriptCharacters, xp, streak] =
    await Promise.all([
      num(sql`SELECT COUNT(*) AS n FROM review_logs WHERE owner_id = ${userId}`),
      num(sql`SELECT COUNT(*) AS n FROM review_logs WHERE owner_id = ${userId} AND correct`),
      num(sql`SELECT COUNT(*) AS n FROM practice_sessions WHERE owner_id = ${userId} AND completed_at IS NOT NULL`),
      num(sql`SELECT COUNT(*) AS n FROM practice_sessions WHERE owner_id = ${userId} AND completed_at IS NOT NULL AND cards_reviewed >= 10 AND correct_count = cards_reviewed`),
      num(sql`SELECT COUNT(*) AS n FROM languages WHERE owner_id = ${userId}`),
      num(sql`SELECT COUNT(*) AS n FROM questions WHERE owner_id = ${userId}`),
      num(sql`SELECT COUNT(*) AS n FROM questions WHERE owner_id = ${userId} AND COALESCE(content->>'audioPath', '') <> ''`),
      num(sql`SELECT COUNT(*) AS n FROM languages WHERE owner_id = ${userId} AND is_public`),
      num(sql`SELECT COUNT(*) AS n FROM language_references r JOIN languages l ON l.id = r.language_id WHERE l.owner_id = ${userId} AND length(trim(r.content)) > 0`),
      num(sql`SELECT COUNT(*) AS n FROM friendships WHERE status = 'accepted' AND (requester_id = ${userId} OR addressee_id = ${userId})`),
      num(sql`SELECT COUNT(*) AS n FROM script_characters c JOIN languages l ON l.id = c.language_id WHERE l.owner_id = ${userId}`),
      totalXp(userId),
      getStreak(userId, tz),
    ]);
  return {
    answers,
    correct,
    streak: streak.streakDays,
    level: levelInfo(xp).level,
    sessions,
    perfectSessions,
    languages,
    questions,
    audioQuestions,
    publicLanguages,
    references,
    friends,
    scriptCharacters,
  };
}

/** Award every badge whose target is met; returns all earned rows and the ids that are new. */
export async function evaluateBadges(userId: string, tz: string) {
  const stats = await badgeStats(userId, tz);
  const met = BADGES.filter((b) => stats[b.stat] >= b.target).map((b) => b.id);
  const inserted = met.length
    ? await db
        .insert(userBadgesTable)
        .values(met.map((badgeId) => ({ ownerId: userId, badgeId })))
        .onConflictDoNothing()
        .returning({ badgeId: userBadgesTable.badgeId })
    : [];
  const earned = await db.select().from(userBadgesTable).where(sql`${userBadgesTable.ownerId} = ${userId}`);
  return { stats, earned, newlyEarned: inserted.map((r) => r.badgeId) };
}
