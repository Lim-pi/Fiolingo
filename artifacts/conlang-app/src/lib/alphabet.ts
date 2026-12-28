/** Dictionary order from a space-separated list of letters; a digraph such as "ng" counts as one letter. */
export function makeSorter(alphabet: string | undefined) {
  const letters = (alphabet ?? "").split(/\s+/).filter(Boolean).map((l) => l.normalize("NFC").toLowerCase());
  const byLength = [...letters.entries()].sort((a, b) => b[1].length - a[1].length);
  const fallback = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

  /** The letters of a word as positions in the alphabet (unknown characters sort after all known ones). */
  const keyOf = (word: string): { pos: number; label: string }[] => {
    const w = word.normalize("NFC").toLowerCase();
    const out: { pos: number; label: string }[] = [];
    for (let i = 0; i < w.length; ) {
      const hit = byLength.find(([, l]) => w.startsWith(l, i));
      if (hit) { out.push({ pos: hit[0], label: hit[1] }); i += hit[1].length; continue; }
      const ch = fallback(w[i]) || w[i];
      out.push({ pos: letters.length + ch.charCodeAt(0), label: ch });
      i += 1;
    }
    return out;
  };
  const active = letters.length > 0;
  const compare = (a: string, b: string): number => {
    if (!active) return fallback(a).localeCompare(fallback(b));
    const ka = keyOf(a), kb = keyOf(b);
    for (let i = 0; i < Math.min(ka.length, kb.length); i++) if (ka[i].pos !== kb[i].pos) return ka[i].pos - kb[i].pos;
    return ka.length - kb.length;
  };
  const firstLetter = (word: string): string => (active ? keyOf(word)[0]?.label : fallback(word).charAt(0))?.toUpperCase() || "#";
  return { compare, firstLetter, active };
}
