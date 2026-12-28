import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface Word {
  id: number;
  languageId: number;
  form: string;
  meaning: string;
  pronunciation: string | null;
  audioPath: string | null;
  notes: string | null;
}

export const wordsKey = (languageId: number) => ["words", languageId] as const;

export function useWords(languageId: number | null | undefined, enabled = true) {
  return useQuery({
    queryKey: wordsKey(languageId ?? 0),
    queryFn: () => api<Word[]>(`/languages/${languageId}/words`),
    enabled: enabled && !!languageId,
    staleTime: 60_000,
  });
}

/** Words as the word list sees them: letters (with marks), optionally joined by ' ’ or -. */
const WORD = /[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu;
export const normForm = (s: string) => s.normalize("NFC").toLowerCase();

export function tokenize(text: string): { text: string; word: boolean }[] {
  const out: { text: string; word: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(WORD)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index), word: false });
    out.push({ text: m[0], word: true });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), word: false });
  return out;
}

/** Distinct words in a text, in order. */
export const wordsIn = (text: string): string[] => {
  const seen = new Set<string>();
  return tokenize(text).filter((t) => t.word).map((t) => t.text).filter((w) => {
    const k = normForm(w);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

// "Word hints": hover or tap a known word in a question to see its meaning. On by default.
const HINTS_KEY = "fiolingo.wordHints";
export function wordHintsOn(): boolean {
  try { return localStorage.getItem(HINTS_KEY) !== "off"; } catch { return true; }
}
export function setWordHints(on: boolean) {
  try { localStorage.setItem(HINTS_KEY, on ? "on" : "off"); } catch { /* not critical */ }
  window.dispatchEvent(new Event("fiolingo-word-hints"));
}
