import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { normForm, sensesOf, useWords, wordIndex, wordsIn, wordsKey, type Word } from "@/lib/words";

/**
 * Checks the words of a question's text against the word list. Known words show their meaning;
 * missing ones can be added on the spot with a translation and pronunciation.
 */
export function WordCheck({ languageId, texts }: { languageId: number | null; texts: string[] }) {
  const qc = useQueryClient();
  const { data: words } = useWords(languageId);
  const [adding, setAdding] = useState<string | null>(null);
  const [meaning, setMeaning] = useState("");
  const [pron, setPron] = useState("");
  const save = useMutation({
    mutationFn: (form: string) => api<Word>(`/languages/${languageId}/words`, { method: "POST", body: { form, meaning, pronunciation: pron } }),
    onSuccess: () => { setAdding(null); setMeaning(""); setPron(""); qc.invalidateQueries({ queryKey: wordsKey(languageId!) }); },
  });
  const all = [...new Set(texts.flatMap(wordsIn).map((w) => normForm(w)))];
  if (!languageId || !words || all.length === 0) return null;
  const byForm = wordIndex(words);

  return (
    <div className="space-y-2 rounded-md border bg-muted/30 p-3" data-testid="word-check">
      <p className="text-xs font-medium text-muted-foreground">Words in your word list</p>
      <ul className="flex flex-wrap gap-1.5">
        {all.map((f) => {
          const w = byForm.get(f);
          return (
            <li key={f}>
              {w ? (
                <span className="inline-flex items-center gap-1 rounded-chip bg-hue-sage/12 px-2.5 py-0.5 text-xs text-hue-sage" title={w.meaning}>
                  <Check className="h-3 w-3" aria-hidden />{w.form}{w.meaning && <span className="text-muted-foreground">· {sensesOf(w).map((x) => x.meaning).join("; ")}</span>}
                </span>
              ) : (
                <button type="button" onClick={() => { setAdding(f); setMeaning(""); setPron(""); }} className="inline-flex cursor-pointer items-center gap-1 rounded-chip border border-dashed px-2.5 py-0.5 text-xs text-muted-foreground hover:border-primary hover:text-foreground">
                  <Plus className="h-3 w-3" aria-hidden />{f}<span>· not in list</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {adding && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); save.mutate(adding); }}>
          <span className="text-sm font-medium">{adding}</span>
          <Input value={meaning} onChange={(e) => setMeaning(e.target.value)} placeholder="Meaning (separate senses with ;)" aria-label="Meaning" className="h-8 min-w-32 flex-1" autoFocus />
          <Input value={pron} onChange={(e) => setPron(e.target.value)} placeholder="Pronunciation (optional)" aria-label="Pronunciation" className="h-8 min-w-32 flex-1" />
          <Button type="submit" size="sm" disabled={!meaning.trim() || save.isPending}>Add</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(null)}>Cancel</Button>
        </form>
      )}
    </div>
  );
}
