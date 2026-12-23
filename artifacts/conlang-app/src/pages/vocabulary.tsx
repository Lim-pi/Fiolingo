import { useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { ArrowLeft, Search } from "lucide-react";
import { getGetLanguageQueryKey, getListQuestionsQueryKey, useGetLanguage, useListQuestions } from "@workspace/api-client-react";
import type { Question } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { AudioClip } from "@/components/audio-clip";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

const appBase = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
const norm = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Pull a "word → meaning" pair out of the simple question types; other types have none. */
function entry(q: Question): { prompt: string; answer: string } | null {
  const c = q.content as Record<string, unknown>;
  if (q.type === "type_answer" && typeof c.answer === "string") {
    const variants = Array.isArray(c.acceptedVariants) ? (c.acceptedVariants as string[]) : [];
    return { prompt: q.prompt, answer: [c.answer, ...variants].join(" / ") };
  }
  if (q.type === "cloze" && typeof c.answer === "string") {
    const sentence = typeof c.sentence === "string" ? c.sentence.replace("___", `[${c.answer}]`) : c.answer;
    return { prompt: sentence, answer: typeof c.translation === "string" ? c.translation : c.answer };
  }
  if (q.type === "multiple_choice" && Array.isArray(c.options)) {
    const right = (c.options as string[])[Number(c.correctIndex)];
    return right ? { prompt: q.prompt, answer: right } : null;
  }
  return null;
}

export default function VocabularyPage() {
  const params = useParams<{ id: string }>();
  const languageId = Number(params.id);
  const [search, setSearch] = useState("");
  const { data: language, isLoading } = useGetLanguage(languageId, {
    query: { enabled: !isNaN(languageId), queryKey: getGetLanguageQueryKey(languageId) },
  });
  const listParams = { languageId };
  const { data: questions } = useListQuestions(listParams, {
    query: { enabled: !isNaN(languageId), queryKey: getListQuestionsQueryKey(listParams) },
  });

  const rows = useMemo(() => {
    const needle = norm(search.trim());
    return (questions ?? [])
      .map((q) => ({ q, e: entry(q) }))
      .filter((r): r is { q: Question; e: { prompt: string; answer: string } } => r.e !== null)
      .filter((r) => !needle || norm(`${r.e.prompt} ${r.e.answer}`).includes(needle))
      .sort((a, b) =>
        (a.q.unit ?? "\uffff").localeCompare(b.q.unit ?? "\uffff", undefined, { numeric: true }) ||
        a.e.prompt.localeCompare(b.e.prompt),
      );
  }, [questions, search]);

  if (isLoading) {
    return (
      <Layout>
        <Skeleton className="h-40 w-full rounded-xl" />
      </Layout>
    );
  }
  if (!language) {
    return (
      <Layout>
        <p className="text-muted-foreground">Language not found.</p>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link href={`/languages/${language.id}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> {language.name}
        </Link>
        <header>
          <h1 className="text-3xl font-bold tracking-tight">{language.name} vocabulary</h1>
          <p className="mt-2 text-muted-foreground">Every word and phrase from your typed-answer, fill-in and multiple-choice questions.</p>
        </header>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter…" className="pl-9" />
        </div>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing to show yet.</p>
        ) : (
          <div className="divide-y rounded-xl border bg-card">
            {rows.map(({ q, e }, i) => {
              const c = q.content as Record<string, unknown>;
              const audio = typeof c.audioPath === "string" && c.audioPath ? `${appBase}/api/storage${c.audioPath}` : "";
              const showUnit = q.unit && (i === 0 || rows[i - 1].q.unit !== q.unit);
              return (
                <div key={q.id}>
                  {showUnit && <p className="bg-muted/50 px-4 py-1.5 text-xs font-semibold text-muted-foreground">{q.unit}</p>}
                  <div className="flex items-center gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0 flex-1 sm:grid sm:grid-cols-2 sm:gap-4">
                      <p className="font-medium">{e.prompt}</p>
                      <p className="text-muted-foreground">{e.answer}</p>
                    </div>
                    {audio && <AudioClip src={audio} label={`Play ${e.prompt}`} className="shrink-0" />}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
}
