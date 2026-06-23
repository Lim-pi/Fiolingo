/**
 * SM-2 Spaced Repetition Algorithm
 * quality: 0=blackout, 1=wrong, 2=wrong+recognized, 3=correct+hard, 4=correct, 5=perfect
 */
export function sm2(
  quality: number,
  interval: number,
  easeFactor: number,
  reviewCount: number,
): { newInterval: number; newEaseFactor: number; newReviewCount: number; nextReviewDate: Date } {
  let newEaseFactor = easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (newEaseFactor < 1.3) newEaseFactor = 1.3;

  let newInterval: number;
  const newReviewCount = reviewCount + 1;

  if (quality < 3) {
    newInterval = 1;
  } else if (reviewCount === 0) {
    newInterval = 1;
  } else if (reviewCount === 1) {
    newInterval = 6;
  } else {
    newInterval = Math.round(interval * newEaseFactor);
  }

  const nextReviewDate = new Date();
  nextReviewDate.setDate(nextReviewDate.getDate() + newInterval);

  return { newInterval, newEaseFactor, newReviewCount, nextReviewDate };
}
