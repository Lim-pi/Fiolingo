export interface AnnotationCategory {
  id: string;
  name: string;
  color: string;
}

export interface AnnotationToken {
  text: string;
  wordIndex: number | null;
}

/** Keeps whitespace intact while assigning stable indexes to whitespace-separated words. */
export function splitAnnotationText(text: string): AnnotationToken[] {
  let wordIndex = 0;
  return text
    .split(/(\s+)/)
    .filter(Boolean)
    .map((part) => {
      if (/^\s+$/.test(part)) return { text: part, wordIndex: null };
      return { text: part, wordIndex: wordIndex++ };
    });
}
