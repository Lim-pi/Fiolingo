import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@workspace/auth-web";
import { useToast } from "@/hooks/use-toast";
import { Link, useParams } from "wouter";
import { ArrowLeft, Search } from "lucide-react";
import { useConlangFont } from "@/lib/conlang-font";
import { getGetLanguageQueryKey, getListQuestionsQueryKey, useGetLanguage, useListQuestions, useUpdateQuestion } from "@workspace/api-client-react";
import type { Question } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { AudioClip } from "@/components/audio-clip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

const appBase = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
const norm = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

type Side = "conlang" | "native";

export interface Row {
  key: string;
  q: Question;
  /** Texts oriented as conlang / native when `known`; otherwise as source / answer. */
  conlang: string;
  native: string;
  known: boolean;
}

const asSide = (v: unknown): Side | null => (v === "conlang" || v === "native" ? v : null);

/** Orient a pair of texts using which language the first one is written in. */
function orient(first: string, second: string, firstIs: Side | null, q: Question, key: string): Row {
  if (firstIs === "conlang") return { key, q, conlang: first, native: second, known: true };
  if (firstIs === "native") return { key, q, conlang: second, native: first, known: true };
  return { key, q, conlang: first, native: second, known: false };
}

/** Turn a question into vocabulary rows (some types give several). Annotate has none. */
export function rowsFor(q: Question): Row[] {
  const c = q.content as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const source = str(c.source);
  const sourceLang = asSide(c.sourceLang);

  if (q.type === "type_answer" && typeof c.answer === "string") {
    if (!source) return [];
    const variants = Array.isArray(c.acceptedVariants) ? (c.acceptedVariants as string[]) : [];
    return [orient(source, [c.answer, ...variants].join(" / "), sourceLang, q, `${q.id}`)];
  }
  if (q.type === "multiple_choice" && Array.isArray(c.options)) {
    const right = (c.options as string[])[Number(c.correctIndex)];
    if (!source || !right) return [];
    return [orient(source, right, sourceLang, q, `${q.id}`)];
  }
  if (q.type === "arrange" && Array.isArray(c.answer)) {
    if (!source) return [];
    return [orient(source, (c.answer as string[]).join(" "), sourceLang, q, `${q.id}`)];
  }
  if (q.type === "cloze" && typeof c.answer === "string") {
    const sentence = typeof c.sentence === "string" ? c.sentence.replace("___", c.answer) : c.answer;
    return [{ key: `${q.id}`, q, conlang: sentence, native: str(c.translation), known: true }];
  }
  if (q.type === "connect" && Array.isArray(c.pairs)) {
    const leftLang = asSide(c.leftLang);
    return (c.pairs as { left: string; right: string }[]).map((p, i) =>
      orient(p.left, p.right, leftLang, q, `${q.id}-${i}`),
    );
  }
  if (q.type === "paradigm" && Array.isArray(c.rows)) {
    const title = str(c.title);
    return (c.rows as { label: string; answer?: string; answers?: string[] }[])
      .map((r, i) => {
        const forms = (r.answers ?? (r.answer != null ? [r.answer] : [])).filter(Boolean).join(", ");
        return {
          key: `${q.id}-${i}`,
          q,
          conlang: forms,
          native: [title, r.label].filter(Boolean).join(" · "),
          known: true,
        };
      })
      .filter((r) => r.conlang);
  }
  return [];
}

export default function VocabularyPage() {
  const params = useParams<{ id: string }>();
  const languageId = Number(params.id);
  const [search, setSearch] = useState("");
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const updateQuestion = useUpdateQuestion();
  const { data: language, isLoading } = useGetLanguage(languageId, {
    query: { enabled: !isNaN(languageId), queryKey: getGetLanguageQueryKey(languageId) },
  });
  const conlangFont = useConlangFont(language?.fontPath, language?.id);
  const listParams = { languageId };
  const { data: questions } = useListQuestions(listParams, {
    query: { enabled: !isNaN(languageId), queryKey: getListQuestionsQueryKey(listParams) },
  });

  const { known, unknown } = useMemo(() => {
    const needle = norm(search.trim());
    const all = (questions ?? [])
      .flatMap(rowsFor)
      .filter((r) => !needle || norm(`${r.conlang} ${r.native}`).includes(needle))
      .sort(
        (a, b) =>
          (a.q.unit ?? "\uffff").localeCompare(b.q.unit ?? "\uffff", undefined, { numeric: true }) ||
          a.conlang.localeCompare(b.conlang),
      );
    return { known: all.filter((r) => r.known), unknown: all.filter((r) => !r.known) };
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

  const native = language.nativeLanguage || "English";
  const isOwner = !!user && language.ownerId === user.id;

  // Mark every question in the "direction not set" list: first column is written in `side`.
  const fixAll = async (side: Side) => {
    const seen = new Set<number>();
    const targets = unknown.map((r) => r.q).filter((q) => (seen.has(q.id) ? false : (seen.add(q.id), true)));
    try {
      await Promise.all(
        targets.map((q) => {
          const c = q.content as Record<string, unknown>;
          const content = q.type === "connect" ? { ...c, leftLang: side } : { ...c, sourceLang: side };
          return updateQuestion.mutateAsync({ id: q.id, data: { content } });
        }),
      );
      await queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey(listParams) });
      toast({ title: `Updated ${targets.length} question${targets.length === 1 ? "" : "s"}` });
    } catch {
      toast({ title: "Could not update every question", variant: "destructive" });
    }
  };

  const renderRows = (rows: Row[]) => (
    <div className="divide-y rounded-2xl border bg-card/90 backdrop-blur-sm">
      {rows.map((r, i) => {
        const c = r.q.content as Record<string, unknown>;
        const audio = typeof c.audioPath === "string" && c.audioPath ? `${appBase}/api/storage${c.audioPath}` : "";
        const showUnit = r.q.unit && (i === 0 || rows[i - 1].q.unit !== r.q.unit);
        return (
          <div key={r.key}>
            {showUnit && <p className="bg-muted/50 px-4 py-1.5 text-xs font-semibold text-muted-foreground">{r.q.unit}</p>}
            <div className="flex items-center gap-3 px-4 py-3 text-sm">
              <div className="min-w-0 flex-1 sm:grid sm:grid-cols-2 sm:gap-4">
                <p className="font-medium" style={{ fontFamily: conlangFont }}>{r.conlang}</p>
                <p className="text-muted-foreground">{r.native || "\u2014"}</p>
              </div>
              <div className="flex w-[4.5rem] shrink-0 justify-end">{audio && <AudioClip compact src={audio} label={`Play ${r.conlang}`} />}</div>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <Layout>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link href={`/languages/${language.id}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> {language.name}
        </Link>
        <header>
          <Button asChild variant="outline" size="sm" className="float-right ml-3"><Link href={`/languages/${language.id}/dictionary`}>Printable dictionary</Link></Button>
          <h1 className="font-serif text-3xl font-bold tracking-tight">{language.name} vocabulary</h1>
          <p className="mt-2 text-muted-foreground">
            Words, phrases and forms from your typed-answer, multiple-choice, fill-in, matching, word-order and paradigm questions.
          </p>
        </header>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter…" className="pl-9" />
        </div>
        {known.length === 0 && unknown.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing to show yet.</p>
        ) : (
          <>
            {known.length > 0 && (
              <div className="space-y-2">
                <div className="hidden px-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:grid sm:grid-cols-2 sm:gap-4">
                  <span>{language.name}</span>
                  <span>{native}</span>
                </div>
                {renderRows(known)}
              </div>
            )}
            {unknown.length > 0 && (
              <section className="space-y-3">
                <div>
                  <h2 className="text-lg font-semibold">Direction not set</h2>
                  <p className="text-sm text-muted-foreground">
                    For these questions it isn&rsquo;t recorded which language is which. Columns below are the source (or left column) and the answer (or right column).
                  </p>
                  {isOwner && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="text-sm text-muted-foreground">The first column is written in</span>
                      <Button size="sm" variant="outline" disabled={updateQuestion.isPending} onClick={() => fixAll("conlang")}>
                        {language.name}
                      </Button>
                      <Button size="sm" variant="outline" disabled={updateQuestion.isPending} onClick={() => fixAll("native")}>
                        {native}
                      </Button>
                    </div>
                  )}
                </div>
                {renderRows(unknown)}
              </section>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}
