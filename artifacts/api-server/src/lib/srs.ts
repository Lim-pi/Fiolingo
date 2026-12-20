/**
 * Spaced repetition scheduling (SM-2 with a short relearning step).
 *
 * quality: 0=blackout, 1=wrong, 2=wrong+recognized, 3=correct+hard, 4=correct, 5=perfect
 *
 * A wrong answer is a "lapse": the card goes back to a 1-day interval, loses some ease
 * (so it comes back more often later), and is due again in RELEARN_MINUTES instead of
 * waiting a whole day, so mistakes get another look the same session or soon after.
 */
export const RELEARN_MINUTES = 10;
const LAPSE_EASE_PENALTY = 0.2;

export function sm2(
  quality: number,
  interval: number,
  easeFactor: number,
  reviewCount: number,
): {
  newInterval: number;
  newEaseFactor: number;
  newReviewCount: number;
  nextReviewDate: Date;
  lapsed: boolean;
} {
  const newReviewCount = reviewCount + 1;
  const now = new Date();

  if (quality < 3) {
    return {
      newInterval: 1,
      newEaseFactor: Math.max(1.3, easeFactor - LAPSE_EASE_PENALTY),
      newReviewCount,
      nextReviewDate: new Date(now.getTime() + RELEARN_MINUTES * 60_000),
      lapsed: true,
    };
  }

  const newEaseFactor = Math.max(1.3, easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  let newInterval: number;
  if (reviewCount === 0) newInterval = 1;
  else if (reviewCount === 1) newInterval = 6;
  else newInterval = Math.round(interval * newEaseFactor);

  const nextReviewDate = new Date(now);
  nextReviewDate.setDate(nextReviewDate.getDate() + newInterval);

  return { newInterval, newEaseFactor, newReviewCount, nextReviewDate, lapsed: false };
}
