import { useMemo } from "react";
import { Link, useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { getGetLanguageQueryKey, getListQuestionsQueryKey, useGetLanguage, useListQuestions } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useConlangFont } from "@/lib/conlang-font";
import { makeSorter } from "@/lib/alphabet";
import { sensesOf, useWords, POS_SHORT } from "@/lib/words";
import { useUnitNotes } from "@/components/unit-notes";

const appBase = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");

interface ScriptChar { glyph: string; reading: string; imagePath: string | null; meaning?: string | null }

/** A clean, printable dictionary of a language. Use the browser's Print > Save as PDF. */
export default function DictionaryPage() {
  const id = Number(useParams<{ id: string }>().id);
  const { data: language } = useGetLanguage(id, { query: { enabled: !isNaN(id), queryKey: getGetLanguageQueryKey(id) } });
  const font = useConlangFont(language?.fontPath, language?.id);
  const params = { languageId: id };
  const { data: questions } = useListQuestions(params, { query: { enabled: !isNaN(id), queryKey: getListQuestionsQueryKey(params) } });
  const { data: script } = useQuery({ queryKey: ["script-preview", id], queryFn: () => api<{ characters: ScriptChar[] }>(`/languages/${id}/script`), enabled: !isNaN(id) });
  const { data: notes = [] } = useUnitNotes(id, !isNaN(id));

  const { data: wordList } = useWords(id);
  const { data: meta } = useQuery({ queryKey: ["language-meta", id], queryFn: () => api<{ alphabet?: string }>(`/languages/${id}/meta`), enabled: !isNaN(id) });
  const words = useMemo(() => {
    const { compare } = makeSorter(meta?.alphabet);
    return [...(wordList ?? [])].sort((a, b) => compare(a.form, b.form));
  }, [wordList, meta?.alphabet]);
  const tables = (questions ?? []).filter((q) => q.type === "paradigm");

  if (!language) return <p className="p-8 text-sm text-muted-foreground">Loading…</p>;
  const chars = script?.characters ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-8 bg-background p-6 text-foreground print:max-w-none print:p-0">
      <div className="flex items-center justify-between print:hidden">
        <Link href={`/languages/${language.id}/words`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <Button onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" /> Print or save as PDF</Button>
      </div>

      <header className="border-b pb-4">
        <h1 className="font-serif text-4xl font-bold">{language.name}</h1>
        {language.description && <p className="mt-2 text-muted-foreground">{language.description}</p>}
        <p className="mt-2 text-xs text-muted-foreground">Dictionary made with Fiolingo · {words.length} entries</p>
      </header>

      {chars.length > 0 && (
        <section className="break-inside-avoid">
          <h2 className="mb-3 font-serif text-2xl font-semibold">Writing system</h2>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {chars.map((c, i) => (
              <div key={i} className="rounded-md border p-2 text-center">
                {c.imagePath ? <img src={`${appBase}/api/storage${c.imagePath}`} alt={c.reading} className="mx-auto h-10 w-10 object-contain" /> : <span className="text-2xl" style={{ fontFamily: font }}>{c.glyph}</span>}
                <p className="mt-1 text-xs text-muted-foreground">{c.reading}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {words.length > 0 && (
        <section>
          <h2 className="mb-3 font-serif text-2xl font-semibold">Words and phrases</h2>
          <dl className="columns-1 gap-8 sm:columns-2">
            {words.map((w) => (
              <div key={w.id} className="mb-2 break-inside-avoid">
                <dt>
                  <span className="font-semibold" style={{ fontFamily: font }}>{w.form}</span>
                  {w.pronunciation && <span className="ml-2 text-sm text-muted-foreground">/{w.pronunciation.replace(/^\/|\/$/g, "")}/</span>}
                  {w.pos && <span className="ml-2 text-xs italic text-muted-foreground">{POS_SHORT[w.pos] ?? w.pos}</span>}
                </dt>
                <dd className="text-sm text-muted-foreground">
                  {sensesOf(w).map((s, i, all) => <span key={i}>{all.length > 1 && `${i + 1}. `}{s.meaning}{s.note && ` (${s.note})`}{i < all.length - 1 && " "}</span>)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {tables.length > 0 && (
        <section>
          <h2 className="mb-3 font-serif text-2xl font-semibold">Tables</h2>
          <div className="space-y-5">
            {tables.map((q) => {
              const c = q.content as { title?: string; columns?: string[]; rows?: { label: string; answers?: string[]; answer?: string }[] };
              return (
                <div key={q.id} className="break-inside-avoid">
                  {c.title && <h3 className="mb-1 font-medium">{c.title}</h3>}
                  <table className="w-full border-collapse text-sm">
                    {c.columns?.some(Boolean) && (
                      <thead><tr><th className="border p-1.5" />{c.columns.map((h, i) => <th key={i} className="border p-1.5 text-left">{h}</th>)}</tr></thead>
                    )}
                    <tbody>
                      {(c.rows ?? []).map((r, i) => (
                        <tr key={i}>
                          <th className="border p-1.5 text-left font-medium">{r.label}</th>
                          {(r.answers ?? (r.answer != null ? [r.answer] : [])).map((a, k) => <td key={k} className="border p-1.5" style={{ fontFamily: font }}>{a}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {notes.length > 0 && (
        <section>
          <h2 className="mb-3 font-serif text-2xl font-semibold">Lessons</h2>
          <div className="space-y-4">
            {[...notes].sort((a, b) => a.unit.localeCompare(b.unit, undefined, { numeric: true })).map((n) => (
              <div key={n.unit} className="break-inside-avoid">
                <h3 className="font-medium">{n.unit}</h3>
                <p className="whitespace-pre-wrap text-sm text-muted-foreground">{n.body}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
