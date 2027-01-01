import { useMemo, useState } from "react";
import { Illustration } from "@/components/illustration";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Compass, Search } from "lucide-react";
import { api } from "@/lib/api";
import { CONLANG_TAGS, tagLabel } from "@/lib/conlang-tags";
import { useAuth } from "@workspace/auth-web";
import { getListLanguagesQueryKey, useListLanguages } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryError } from "@/components/query-error";
import { VisibilityChip } from "@/components/visibility-chip";
import { cn } from "@/lib/utils";

type Sort = "new" | "big" | "name";

/** Browse the languages other people made public. */
export default function DiscoverPage() {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useListLanguages({
    query: { queryKey: [...getListLanguagesQueryKey(), user?.id ?? "anonymous"], refetchOnMount: "always" },
  });
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("new");
  const [tag, setTag] = useState<string | null>(null);
  const { data: tagMap } = useQuery({ queryKey: ["language-tags"], queryFn: () => api<Record<string, string[]>>("/language-tags") });

  const list = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (data ?? [])
      .filter((l) => l.ownerId !== null && l.ownerId !== user?.id && l.isPublic)
      .filter((l) => !tag || (tagMap?.[l.id] ?? []).includes(tag))
      .filter((l) => !needle || `${l.name} ${l.description ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) =>
        sort === "name" ? a.name.localeCompare(b.name)
        : sort === "big" ? (b.questionCount ?? 0) - (a.questionCount ?? 0)
        : new Date(b.createdAt as unknown as string).getTime() - new Date(a.createdAt as unknown as string).getTime(),
      );
  }, [data, search, sort, tag, tagMap, user?.id]);

  return (
    <Layout>
      <div className="mx-auto max-w-4xl space-y-6">
        <header>
          <h1 className="flex items-center gap-2 font-serif text-3xl font-bold tracking-tight"><Compass className="h-7 w-7" aria-hidden /> Discover</h1>
          <p className="mt-2 text-muted-foreground">Languages that people have made public. Open one to look around, then add it to your workspace to practise.</p>
        </header>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-56 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search languages…" aria-label="Search public languages" className="pl-9" />
          </div>
          <div className="flex gap-1.5" role="group" aria-label="Sort">
            {([["new", "Newest"], ["big", "Biggest"], ["name", "A–Z"]] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={sort === id} onClick={() => setSort(id)} className={cn("cursor-pointer rounded-chip border px-3 py-1.5 text-sm", sort === id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-secondary")}>{label}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by kind">
          {CONLANG_TAGS.filter((t) => Object.values(tagMap ?? {}).some((tags) => tags.includes(t.id))).map((t) => (
            <button key={t.id} type="button" aria-pressed={tag === t.id} onClick={() => setTag(tag === t.id ? null : t.id)} className={cn("cursor-pointer rounded-chip border px-2.5 py-1 text-xs", tag === t.id ? "border-primary bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-secondary")}>{t.label}</button>
          ))}
        </div>
        {isError ? (
          <QueryError onRetry={() => refetch()} />
        ) : isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</div>
        ) : list.length === 0 ? (
          <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground"><Illustration name="globe" className="mb-3" />{search ? "No public language matches." : "Nothing published yet. Be the first: make a language Public in Settings."}</div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {list.map((l) => (
              <li key={l.id}>
                <Link href={`/languages/${l.id}`} className="block h-full rounded-2xl border bg-card/90 backdrop-blur-sm p-5 transition-colors hover:border-primary/50">
                  <h2 className="font-serif text-xl font-semibold">{l.name}</h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5"><VisibilityChip kind="public" />{(tagMap?.[l.id] ?? []).map((t) => <span key={t} className="rounded-chip bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">{tagLabel(t)}</span>)}</div>
                  <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{l.description || "No description yet."}</p>
                  <p className="mt-3 text-xs text-muted-foreground">{l.questionCount ?? 0} question{l.questionCount === 1 ? "" : "s"}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Layout>
  );
}
