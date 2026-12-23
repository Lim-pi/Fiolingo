import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Eye, RotateCcw, X } from "lucide-react";
import { getGetLanguageQueryKey, useGetLanguage } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

interface Char {
  glyph: string;
  reading: string;
  note: string | null;
}
interface ScriptResponse {
  characters: Char[];
  canEdit: boolean;
}
type Mode = "read" | "pick" | "write";

const MODES: { id: Mode; title: string; hint: string }[] = [
  { id: "read", title: "Read it", hint: "See a character, type how it is read." },
  { id: "pick", title: "Pick it", hint: "See a reading, choose the right character." },
  { id: "write", title: "Write it", hint: "See a reading, write the character on paper, then check." },
];

const strip = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** "glyph = reading | note" per line; also accepts a tab or the first space. */
export function parseScriptLines(text: string): Char[] {
  const out: Char[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const [main, ...noteParts] = line.split("|");
    const m = main!.match(/^(.+?)\s*(?:=|\t|;)\s*(.+)$/) ?? main!.match(/^(\S+)\s+(\S.*)$/);
    if (!m) continue;
    const note = noteParts.join("|").trim();
    out.push({ glyph: m[1]!.trim(), reading: m[2]!.trim(), note: note || null });
  }
  return out;
}
const toLines = (chars: Char[]) => chars.map((c) => `${c.glyph} = ${c.reading}${c.note ? ` | ${c.note}` : ""}`).join("\n");

function shuffle<T>(a: T[]): T[] {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j]!, r[i]!];
  }
  return r;
}

function Session({ chars, mode, count, onExit }: { chars: Char[]; mode: Mode; count: number; onExit: () => void }) {
  const [queue, setQueue] = useState<Char[]>(() => shuffle(chars).slice(0, count));
  const total = useMemo(() => queue.length, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [done, setDone] = useState(0);
  const [missed, setMissed] = useState<Char[]>([]);
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<null | { ok: boolean; picked?: string }>(null);
  const [revealed, setRevealed] = useState(false);
  const card = queue[0];

  const options = useMemo(() => {
    if (mode !== "pick" || !card) return [];
    const others = shuffle(chars.filter((c) => c.glyph !== card.glyph)).slice(0, 3);
    return shuffle([card, ...others]);
  }, [card, chars, mode]);

  const finish = (ok: boolean, picked?: string) => {
    setResult({ ok, picked });
    if (!ok && card) setMissed((m) => (m.some((x) => x.glyph === card.glyph) ? m : [...m, card]));
  };
  const next = () => {
    if (!card || !result) return;
    setQueue((q) => (result.ok ? q.slice(1) : [...q.slice(1), card]));
    if (result.ok) setDone((d) => d + 1);
    setResult(null);
    setTyped("");
    setRevealed(false);
  };

  const checkTyped = () => {
    if (!card || !typed.trim()) return;
    const accepted = card.reading.split("/").map((r) => strip(r));
    finish(accepted.includes(strip(typed)));
  };

  // Enter moves on once the answer is shown.
  useEffect(() => {
    if (!result) return;
    const h = (e: KeyboardEvent) => e.key === "Enter" && next();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  if (!card) {
    return (
      <div className="space-y-4 rounded-xl border bg-card p-8 text-center">
        <h2 className="font-serif text-2xl font-bold">Done!</h2>
        <p className="text-muted-foreground">
          {missed.length === 0 ? "No slips this time." : `${total - missed.length} of ${total} right the first time.`}
        </p>
        {missed.length > 0 && (
          <div className="flex flex-wrap justify-center gap-2">
            {missed.map((c) => (
              <span key={c.glyph} className="rounded-lg border px-3 py-1.5 text-sm">
                <span className="mr-2 text-xl">{c.glyph}</span>
                {c.reading}
              </span>
            ))}
          </div>
        )}
        <div className="flex justify-center gap-2">
          <Button onClick={onExit}>Back</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 rounded-xl border bg-card p-6">
      <div className="flex items-center gap-3">
        <Progress value={(done / total) * 100} className="h-2" />
        <button type="button" onClick={onExit} className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
          Stop
        </button>
      </div>

      <div className="py-4 text-center">
        {mode === "read" ? (
          <p className="text-7xl leading-tight" data-testid="prompt">{card.glyph}</p>
        ) : (
          <p className="font-serif text-4xl font-semibold" data-testid="prompt">{card.reading.split("/")[0]}</p>
        )}
      </div>

      {mode === "read" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!result) checkTyped();
          }}
          className="mx-auto flex max-w-xs gap-2"
        >
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} disabled={!!result} autoFocus autoComplete="off" autoCapitalize="none" placeholder="Reading" aria-label="Reading" />
          {!result && <Button type="submit">Check</Button>}
        </form>
      )}

      {mode === "pick" && (
        <div className="mx-auto grid max-w-sm grid-cols-2 gap-3">
          {options.map((o) => {
            const isRight = o.glyph === card.glyph;
            return (
              <button
                key={o.glyph}
                type="button"
                disabled={!!result}
                onClick={() => finish(isRight, o.glyph)}
                className={cn(
                  "cursor-pointer rounded-xl border-2 py-4 text-4xl transition-colors",
                  !result && "hover:border-primary/50",
                  result && isRight && "border-green-600 bg-green-600/10",
                  result && !isRight && result.picked === o.glyph && "border-destructive bg-destructive/10",
                )}
              >
                {o.glyph}
              </button>
            );
          })}
        </div>
      )}

      {mode === "write" && (
        <div className="space-y-4 text-center">
          {!revealed ? (
            <Button variant="outline" onClick={() => setRevealed(true)}><Eye className="mr-2 h-4 w-4" />Show the character</Button>
          ) : (
            <>
              <p className="text-7xl leading-tight">{card.glyph}</p>
              {!result && (
                <div className="flex justify-center gap-2">
                  <Button onClick={() => finish(true)}><Check className="mr-2 h-4 w-4" />I got it</Button>
                  <Button variant="outline" onClick={() => finish(false)}><X className="mr-2 h-4 w-4" />I missed it</Button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {result && (
        <div className="space-y-3 text-center">
          <p className={cn("font-medium", result.ok ? "text-green-700 dark:text-green-500" : "text-destructive")}>
            {result.ok ? "Correct" : "Not quite"}
            {!result.ok && mode !== "write" && (
              <span className="ml-2 font-normal text-foreground">
                {card.glyph} = {card.reading}
              </span>
            )}
          </p>
          {card.note && <p className="text-sm text-muted-foreground">{card.note}</p>}
          <Button onClick={next} autoFocus>Next</Button>
        </div>
      )}
    </div>
  );
}

export default function ScriptPage() {
  const params = useParams<{ id: string }>();
  const languageId = Number(params.id);
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: language } = useGetLanguage(languageId, {
    query: { enabled: !isNaN(languageId), queryKey: getGetLanguageQueryKey(languageId) },
  });
  const qkey = ["script", languageId];
  const { data, isLoading } = useQuery({ queryKey: qkey, queryFn: () => api<ScriptResponse>(`/languages/${languageId}/script`), enabled: !isNaN(languageId) });
  const [mode, setMode] = useState<Mode>("read");
  const [count, setCount] = useState(10);
  const [running, setRunning] = useState(false);
  const [showReadings, setShowReadings] = useState(true);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");

  useEffect(() => {
    if (data) setText(toLines(data.characters));
  }, [data]);

  const save = useMutation({
    mutationFn: (characters: Char[]) => api<ScriptResponse>(`/languages/${languageId}/script`, { method: "PUT", body: { characters } }),
    onSuccess: (r) => {
      qc.setQueryData(qkey, r);
      qc.invalidateQueries({ queryKey: ["badges"] });
      setEditing(false);
      toast({ title: `${r.characters.length} characters saved` });
    },
    onError: (e) => toast({ title: e instanceof Error ? e.message : "Could not save", variant: "destructive" }),
  });

  const chars = data?.characters ?? [];
  const parsed = useMemo(() => parseScriptLines(text), [text]);
  const needed = mode === "pick" ? 2 : 1;
  const canPractise = chars.length >= needed;

  if (isLoading || !language) {
    return (
      <Layout>
        <Skeleton className="h-40 w-full rounded-xl" />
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
          <h1 className="font-serif text-3xl font-bold tracking-tight">{language.name} writing system</h1>
          <p className="mt-2 text-muted-foreground">Learn to read and write the characters.</p>
        </header>

        {running && canPractise ? (
          <Session chars={chars} mode={mode} count={Math.min(count, chars.length)} onExit={() => setRunning(false)} />
        ) : (
          <>
            {chars.length === 0 ? (
              <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                {data?.canEdit ? "No characters yet. Add them below." : "The owner hasn't added a writing system yet."}
              </p>
            ) : (
              <section className="space-y-4 rounded-xl border bg-card p-5">
                <h2 className="font-semibold">Practise</h2>
                <div className="grid gap-2 sm:grid-cols-3">
                  {MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(m.id)}
                      aria-pressed={mode === m.id}
                      className={cn(
                        "cursor-pointer rounded-lg border-2 p-3 text-left transition-colors",
                        mode === m.id ? "border-primary bg-primary/5" : "border-border hover:border-primary/40",
                      )}
                    >
                      <p className="text-sm font-medium">{m.title}</p>
                      <p className="text-xs text-muted-foreground">{m.hint}</p>
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-sm text-muted-foreground">
                    Characters
                    <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="rounded-md border bg-background px-2 py-1 text-sm text-foreground">
                      {[5, 10, 20, 50].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </label>
                  <Button disabled={!canPractise} onClick={() => setRunning(true)}>Start</Button>
                  {!canPractise && <span className="text-xs text-muted-foreground">Add at least {needed} characters first.</span>}
                </div>
              </section>
            )}

            {chars.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold">Characters ({chars.length})</h2>
                  <button type="button" onClick={() => setShowReadings((v) => !v)} className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
                    {showReadings ? "Hide readings" : "Show readings"}
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                  {chars.map((c) => (
                    <div key={c.glyph} title={c.note ?? undefined} className="rounded-lg border bg-card py-2 text-center">
                      <p className="text-3xl leading-tight">{c.glyph}</p>
                      <p className={cn("truncate px-1 text-xs text-muted-foreground", !showReadings && "invisible")}>{c.reading}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {data?.canEdit && (
              <section className="space-y-3 rounded-xl border bg-card p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold">Edit characters</h2>
                  {!editing && <Button variant="outline" size="sm" onClick={() => setEditing(true)}>{chars.length ? "Edit" : "Add characters"}</Button>}
                </div>
                {editing && (
                  <>
                    <p className="text-sm text-muted-foreground">
                      One per line: <code>glyph = reading</code>, optionally <code>| note</code>. Several accepted readings: <code>ka/ca</code>.
                    </p>
                    <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={10} className="font-mono text-base" placeholder={"ᚠ = f | wealth\nᚢ = u\nᚦ = th/þ"} />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button onClick={() => save.mutate(parsed)} disabled={save.isPending}>Save {parsed.length} characters</Button>
                      <Button variant="ghost" onClick={() => { setEditing(false); setText(toLines(chars)); }}>
                        <RotateCcw className="mr-2 h-4 w-4" />Cancel
                      </Button>
                    </div>
                  </>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}
