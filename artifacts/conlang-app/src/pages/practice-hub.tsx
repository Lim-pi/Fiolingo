import { useEffect, useState } from "react";
import { Illustration, type IllustrationName } from "@/components/illustration";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@workspace/auth-web";
import { useListLanguages } from "@workspace/api-client-react";
import { CheckCircle2, Dices, Lock, PenLine, Play, RotateCcw, Shuffle, Star, Tag } from "lucide-react";
import { Layout } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { QUESTION_TYPES } from "@/components/new-question-dialog";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

interface Unit { name: string; total: number; due: number; known: number; attempted: number; unlocked: boolean; needs: string | null }
interface Overview {
  due: number; mistakes: number; starred: number; total: number; reading?: number; unassigned: number;
  courseMode: "off" | "completion" | "accuracy"; hasScript: boolean;
  units: Unit[]; tags: { tag: string; total: number }[]; types: { type: string; total: number }[];
}

const LIMITS = [{ v: 0, label: "All" }, { v: 10, label: "10" }, { v: 20, label: "20" }, { v: 50, label: "50" }];
const LANG_KEY = "fiolingo.practiceLanguage";
const readLang = (): string => { try { return localStorage.getItem(LANG_KEY) ?? ""; } catch { return ""; } };

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cn("cursor-pointer rounded-chip border px-3 py-1 text-sm transition-colors", active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-secondary")}>
      {children}
    </button>
  );
}

function Tile({ icon: Icon, art, tone, title, text, count, disabled, onClick }: { icon?: typeof Star; art?: IllustrationName; tone?: string; title: string; text: string; count?: number; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="flex cursor-pointer items-start gap-3 rounded-2xl border bg-card/90 p-4 text-left transition-colors hover:border-primary/50 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border">
      {art ? <Illustration name={art} compact className="h-14 w-14 shrink-0" /> : Icon ? <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", tone)}><Icon className="h-4.5 w-4.5" /></span> : null}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2"><span className="font-medium">{title}</span>{count !== undefined && <span className="text-sm text-muted-foreground">{count}</span>}</span>
        <span className="block text-sm text-muted-foreground">{text}</span>
      </span>
    </button>
  );
}

/** The practice menu: choose what to practise, then how. */
export default function PracticeHub() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { data: languages } = useListLanguages({ query: { queryKey: ["languages-for-hub", user?.id], staleTime: 60_000 } });
  const [languageId, setLanguageId] = useState<string>(readLang);
  const [types, setTypes] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const [limit, setLimit] = useState(0);
  const [shuffle, setShuffle] = useState(false);

  // Forget a language that is gone.
  useEffect(() => {
    if (languages && languageId && !languages.some((l) => String(l.id) === languageId)) setLanguageId("");
  }, [languages, languageId]);
  useEffect(() => { try { localStorage.setItem(LANG_KEY, languageId); } catch { /* not critical */ } }, [languageId]);
  // Question types belong to a language; start fresh when it changes.
  useEffect(() => setTypes([]), [languageId]);

  const { data: o } = useQuery({
    queryKey: ["practice-overview", user?.id ?? "anon", languageId],
    queryFn: () => api<Overview>(`/practice/overview${languageId ? `?languageId=${languageId}` : ""}`),
    refetchOnMount: "always",
  });
  const language = languages?.find((l) => String(l.id) === languageId);

  const go = (extra: Record<string, string> = {}) => {
    const p = new URLSearchParams();
    if (languageId) p.set("languageId", languageId);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    if (types.length) p.set("types", types.join(","));
    if (reading) p.set("reading", "1");
    if (limit) p.set("limit", String(limit));
    if (shuffle) p.set("shuffle", "1");
    setLocation(`/practice?${p}`);
  };
  const typeLabel = (id: string) => QUESTION_TYPES.find((t) => t.id === id)?.title ?? id;
  const done = (u: Unit) => (o?.courseMode === "completion" ? u.attempted >= u.total : u.known >= Math.ceil(u.total * 0.8));

  return (
    <Layout>
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-serif text-3xl font-bold tracking-tight">Practice</h1>
            <p className="mt-1 text-muted-foreground">Pick what to practise, then how.</p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Language</span>
            <select value={languageId} onChange={(e) => setLanguageId(e.target.value)} className="h-9 max-w-56 rounded-pill border border-input bg-background/80 px-2 text-sm" aria-label="Language">
              <option value="">All languages</option>
              {(languages ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </label>
        </header>

        {/* 1. Today */}
        <section className="rounded-2xl border bg-card p-5" aria-labelledby="today-h">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 id="today-h" className="text-sm font-medium uppercase tracking-wide text-muted-foreground">Today</h2>
              <p className="mt-1 text-2xl font-semibold">{o ? (o.due > 0 ? `${o.due} card${o.due === 1 ? "" : "s"} to review` : "All caught up") : "…"}</p>
              <p className="text-sm text-muted-foreground">{o && o.due > 0 ? "Cards come back when you are about to forget them, spread over the days." : "Nothing is due. Practise something else below."}</p>
            </div>
            <Button size="lg" disabled={!o || o.due === 0} onClick={() => go({ srs: "1" })} data-testid="start-due"><Play className="mr-2 h-4 w-4" />Start review</Button>
          </div>
        </section>

        {/* 2. Options that apply to everything below */}
        <section className="space-y-4 rounded-2xl border bg-card/70 p-5" aria-labelledby="opt-h">
          <div>
            <h2 id="opt-h" className="font-semibold">Session settings</h2>
            <p className="text-sm text-muted-foreground">These apply to every option on this page.</p>
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Question types</p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Question types">
              <Chip active={types.length === 0} onClick={() => setTypes([])}>All types</Chip>
              {(o?.types ?? []).map((t) => (
                <Chip key={t.type} active={types.includes(t.type)} onClick={() => setTypes(types.includes(t.type) ? types.filter((x) => x !== t.type) : [...types, t.type])}>
                  {typeLabel(t.type)} <span className="opacity-70">{t.total}</span>
                </Chip>
              ))}
              {(o?.reading ?? 0) > 0 && (
                <Chip active={reading} onClick={() => setReading(!reading)}>
                  Reading practice only <span className="opacity-70">{o?.reading}</span>
                </Chip>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Number of cards</p>
              <div className="flex gap-1.5" role="group" aria-label="Number of cards">
                {LIMITS.map((l) => <Chip key={l.v} active={limit === l.v} onClick={() => setLimit(l.v)}>{l.label}</Chip>)}
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={shuffle} onChange={(e) => setShuffle(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--primary))]" />
              Shuffle the order
            </label>
          </div>
        </section>

        {/* 3. What to practise */}
        <section className="space-y-3" aria-labelledby="what-h">
          <h2 id="what-h" className="font-semibold">Practise something specific</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Tile art="sprout" title="My mistakes" text="Questions you got wrong in the last two weeks." count={o?.mistakes} disabled={!o || o.mistakes === 0 || !user} onClick={() => go({ mistakes: "true" })} />
            <Tile art="star" title="Starred" text="The questions you marked with a star." count={o?.starred} disabled={!o || o.starred === 0} onClick={() => go({ starred: "true" })} />
            <Tile art="cards" title="Mixed practice" text="Everything, shuffled, with words asked in both directions." count={o?.total} disabled={!o || o.total === 0} onClick={() => go({ all: "true", mix: "1" })} />
            <Tile art="blocks" title="Everything in order" text="Go through all questions, whether due or not." count={o?.total} disabled={!o || o.total === 0} onClick={() => go({ all: "true" })} />
            {language && o?.hasScript && (
              <Link href={`/languages/${language.id}/script`} className="flex items-start gap-3 rounded-2xl border bg-card/90 p-4 transition-colors hover:border-primary/50 sm:col-span-2">
                <Illustration name="pen" compact className="h-14 w-14 shrink-0" />
                <span><span className="block font-medium">Writing system</span><span className="block text-sm text-muted-foreground">Read and write the characters of {language.name}.</span></span>
              </Link>
            )}
          </div>
        </section>

        {/* 4. Units */}
        <section className="space-y-3" aria-labelledby="units-h">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="units-h" className="font-semibold">Units</h2>
            {o && o.courseMode !== "off" && language && <p className="text-sm text-muted-foreground">{o.courseMode === "completion" ? "Answer every question in a unit to open the next." : "Get 80% of a unit right to open the next."}</p>}
          </div>
          {!language ? (
            <div className="rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground"><Illustration name="globe" className="mb-2 h-24" />Choose a language above to practise it unit by unit.</div>
          ) : !o || o.units.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground"><Illustration name="cards" className="mb-2 h-24" />{language.name} has no units yet. Give questions a unit in the question form to group them into lessons.</div>
          ) : (
            <ol className="space-y-2">
              {o.units.map((u, i) => {
                const finished = u.unlocked && done(u);
                const pct = u.total ? Math.round((u.known / u.total) * 100) : 0;
                return (
                  <li key={u.name} className={cn("flex items-center gap-3 rounded-xl border p-3", !u.unlocked ? "bg-muted/40 text-muted-foreground" : "bg-card")}>
                    <span aria-hidden className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-medium", finished ? "bg-hue-sage/15 text-hue-sage" : u.unlocked ? "bg-primary/15 text-primary" : "bg-muted")}>
                      {finished ? <CheckCircle2 className="h-4 w-4" /> : u.unlocked ? i + 1 : <Lock className="h-3.5 w-3.5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{u.name}{!u.unlocked && <span className="sr-only"> (locked)</span>}</p>
                      {u.unlocked ? (
                        <div className="mt-1.5 flex items-center gap-2">
                          <Progress value={pct} className="h-1.5 flex-1" aria-label={`${u.name} progress`} />
                          <span className="shrink-0 text-xs text-muted-foreground">{u.known}/{u.total} known{u.due > 0 && ` · ${u.due} due`}</span>
                        </div>
                      ) : <p className="mt-0.5 text-xs">{u.needs}</p>}
                    </div>
                    {u.unlocked && <Button size="sm" variant={finished ? "outline" : "default"} onClick={() => go({ unit: u.name, all: "true" })}>{finished ? "Review" : "Practise"}</Button>}
                  </li>
                );
              })}
            </ol>
          )}
          {o && o.unassigned > 0 && language && o.units.length > 0 && <p className="text-xs text-muted-foreground">{o.unassigned} question{o.unassigned === 1 ? " has" : "s have"} no unit.</p>}
        </section>

        {/* 5. Tags */}
        {o && o.tags.length > 0 && (
          <section className="space-y-3" aria-labelledby="tags-h">
            <h2 id="tags-h" className="flex items-center gap-2 font-semibold"><Tag className="h-4 w-4 text-muted-foreground" />Topics</h2>
            <div className="flex flex-wrap gap-2">
              {o.tags.map((t) => (
                <button key={t.tag} type="button" onClick={() => go({ tag: t.tag })} className="cursor-pointer rounded-chip border bg-card px-3 py-1.5 text-sm transition-colors hover:border-primary/50">
                  {t.tag} <span className="text-muted-foreground">{t.total}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </Layout>
  );
}
