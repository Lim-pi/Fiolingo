import { useQuery } from "@tanstack/react-query";
import { Copy, Loader2, Play } from "lucide-react";
import { Link } from "wouter";
import type { Language, Question } from "@workspace/api-client-react";
import { AudioClip } from "@/components/audio-clip";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useConlangFont } from "@/lib/conlang-font";
import { fileUrl } from "@/lib/library";
import { rowsFor } from "@/pages/vocabulary";

interface ScriptChar {
  glyph: string;
  reading: string;
  imagePath: string | null;
}

/** The first thing a visitor sees on a public language: what it is, how big, a taste of it, and how to start. */
export function LanguageShowcase({
  language,
  questions,
  signedIn,
  copying,
  onStart,
}: {
  language: Language;
  questions: Question[];
  signedIn: boolean;
  copying: boolean;
  onStart: () => void;
}) {
  const font = useConlangFont(language.fontPath, language.id);
  const { data: script } = useQuery({
    queryKey: ["script-preview", language.id],
    queryFn: () => api<{ characters: ScriptChar[] }>(`/languages/${language.id}/script`),
    staleTime: 60_000,
  });

  const units = new Set(questions.map((q) => q.unit).filter(Boolean)).size;
  const withAudio = questions.filter((q) => typeof (q.content as Record<string, unknown>).audioPath === "string" && (q.content as Record<string, unknown>).audioPath).length;
  const chars = script?.characters ?? [];

  const rows = questions.flatMap((q) => rowsFor(q)).filter((r) => r.known && r.conlang && r.native);
  const audioOf = (q: Question) => {
    const p = (q.content as Record<string, unknown>).audioPath;
    return typeof p === "string" && p ? fileUrl(p) : "";
  };
  const samples = [...rows.filter((r) => audioOf(r.q)), ...rows.filter((r) => !audioOf(r.q))].slice(0, 5);

  const stats = [
    { n: questions.length, label: questions.length === 1 ? "question" : "questions" },
    ...(units ? [{ n: units, label: units === 1 ? "unit" : "units" }] : []),
    ...(chars.length ? [{ n: chars.length, label: chars.length === 1 ? "character" : "characters" }] : []),
    ...(withAudio ? [{ n: withAudio, label: withAudio === 1 ? "recording" : "recordings" }] : []),
  ];

  return (
    <section aria-label={`About ${language.name}`} className="space-y-5 rounded-2xl border bg-card/90 backdrop-blur-sm p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          {stats.map((s) => (
            <div key={s.label}>
              <dt className="sr-only">{s.label}</dt>
              <dd className="font-serif text-3xl font-bold leading-none">{s.n}<span className="ml-1.5 font-sans text-sm font-normal text-muted-foreground">{s.label}</span></dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onStart} disabled={copying || questions.length === 0}>
            {copying ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Copy className="mr-2 h-4 w-4" />}
            {signedIn ? "Start learning" : "Sign in to start learning"}
          </Button>
        </div>
      </div>

      {chars.length > 0 && (
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">Writing system</h2>
            <Link href={`/languages/${language.id}/script`} className="text-xs text-muted-foreground underline">See all</Link>
          </div>
          <ul className="flex flex-wrap gap-2" aria-label="Characters">
            {chars.slice(0, 16).map((c, i) => (
              <li key={`${c.glyph}-${i}`} className="flex h-12 min-w-12 items-center justify-center rounded-lg border bg-background px-2 text-2xl" title={c.reading || undefined}>
                {c.imagePath ? <img src={fileUrl(c.imagePath)} alt={c.reading || c.glyph} className="h-8 w-8 object-contain" /> : <span style={{ fontFamily: font }}>{c.glyph}</span>}
              </li>
            ))}
            {chars.length > 16 && <li className="flex h-12 items-center px-1 text-sm text-muted-foreground">+{chars.length - 16}</li>}
          </ul>
        </div>
      )}

      {samples.length > 0 && (
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">A taste</h2>
            <Link href={`/languages/${language.id}/words`} className="text-xs text-muted-foreground underline">Full word list</Link>
          </div>
          <ul className="divide-y rounded-lg border">
            {samples.map((r) => (
              <li key={r.key} className="flex items-center gap-3 px-3 py-2 text-sm">
                <div className="min-w-0 flex-1 sm:grid sm:grid-cols-2 sm:gap-4">
                  <p className="font-medium" style={{ fontFamily: font }}>{r.conlang}</p>
                  <p className="text-muted-foreground">{r.native}</p>
                </div>
                <div className="flex w-[4.5rem] shrink-0 justify-end">{audioOf(r.q) && <AudioClip compact src={audioOf(r.q)} label={`Play ${r.conlang}`} />}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-muted-foreground"><Play className="mr-1 inline h-3 w-3" />Starting makes your own copy, so your progress and edits stay yours.</p>
    </section>
  );
}
