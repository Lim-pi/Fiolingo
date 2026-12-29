import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useQueries, useQuery } from "@tanstack/react-query";
import { BookOpen, LibraryBig, Search as SearchIcon } from "lucide-react";
import {
  getGetLanguageReferenceQueryKey,
  getLanguageReference,
  useListLanguages,
  useListQuestions,
} from "@workspace/api-client-react";
import { Illustration } from "@/components/illustration";
import { Layout } from "@/components/layout";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/api";

const norm = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export default function SearchPage() {
  const [q, setQ] = useState("");
  const { data: languages } = useListLanguages();
  const { data: questions } = useListQuestions();
  const langs = (languages ?? []).slice(0, 40);
  const refs = useQueries({
    queries: langs.map((l) => ({
      queryKey: getGetLanguageReferenceQueryKey(l.id),
      queryFn: () => getLanguageReference(l.id),
      staleTime: 60_000,
    })),
  });

  const needle = norm(q.trim());
  const { data: libHits } = useQuery({
    queryKey: ["library-search", needle],
    queryFn: () => api<{ id: number | null; key: string; kind: string; title: string; snippet: string }[]>(`/library/search?q=${encodeURIComponent(q.trim())}`),
    enabled: needle.length >= 2,
    retry: false,
  });
  const results = useMemo(() => {
    if (needle.length < 2) return null;
    const qs = (questions ?? [])
      .filter((x) => norm(`${x.prompt} ${JSON.stringify(x.content)} ${x.tags.join(" ")}`).includes(needle))
      .slice(0, 30);
    const refHits: { langId: number; name: string; line: string }[] = [];
    langs.forEach((l, i) => {
      const content = refs[i]?.data?.content ?? "";
      for (const line of content.split("\n")) {
        if (line.trim() && norm(line).includes(needle) && refHits.length < 40) {
          refHits.push({ langId: l.id, name: l.name, line: line.trim().slice(0, 240) });
        }
      }
    });
    return { qs, refHits };
  }, [needle, questions, langs, refs]);

  const langName = (id?: number | null) => languages?.find((l) => l.id === id)?.name;

  return (
    <Layout>
      <div className="mx-auto max-w-3xl space-y-6">
        <header>
          <h1 className="font-serif text-3xl font-bold tracking-tight">Search</h1>
          <p className="mt-2 text-muted-foreground">Look up a word across your questions, reference texts and library. Accents are ignored.</p>
        </header>
        <div className="relative">
          <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a word, rule or phrase…" className="pl-9" />
        </div>

        {!results && !q.trim() && <Illustration name="search" className="mt-6" />}
        {results && (
          <div className="space-y-6">
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-muted-foreground">Reference ({results.refHits.length})</h2>
              {results.refHits.length === 0 && <p className="text-sm text-muted-foreground">No matches in any reference.</p>}
              {results.refHits.map((h, i) => (
                <Link key={i} href={`/languages/${h.langId}`}>
                  <Card className="cursor-pointer p-3 text-sm hover:border-primary/50">
                    <p className="mb-0.5 flex items-center gap-1.5 text-xs font-medium text-primary"><BookOpen className="h-3.5 w-3.5" />{h.name}</p>
                    <p className="whitespace-pre-wrap">{h.line}</p>
                  </Card>
                </Link>
              ))}
            </section>
            {libHits && libHits.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-sm font-semibold text-muted-foreground">Library ({libHits.length})</h2>
                {libHits.map((h) => (
                  <Link key={h.key} href={`/library?q=${encodeURIComponent(q.trim())}`}>
                    <Card className="cursor-pointer p-3 text-sm hover:border-primary/50">
                      <p className="mb-0.5 flex items-center gap-1.5 text-xs font-medium text-primary"><LibraryBig className="h-3.5 w-3.5" />{h.title}</p>
                      {h.snippet && <p className="whitespace-pre-wrap">{h.snippet}</p>}
                    </Card>
                  </Link>
                ))}
              </section>
            )}
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-muted-foreground">Questions ({results.qs.length})</h2>
              {results.qs.length === 0 && <p className="text-sm text-muted-foreground">No matching questions.</p>}
              {results.qs.map((x) => (
                <Link key={x.id} href={`/questions/${x.id}/edit`}>
                  <Card className="cursor-pointer p-3 text-sm hover:border-primary/50">
                    <p className="mb-0.5 text-xs text-muted-foreground">{langName(x.languageId) ?? "No language"} · {x.type.replace("_", " ")}</p>
                    <p className="font-medium">{x.prompt}</p>
                  </Card>
                </Link>
              ))}
            </section>
          </div>
        )}
      </div>
    </Layout>
  );
}
