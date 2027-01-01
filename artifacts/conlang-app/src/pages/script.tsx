import { DrawPad } from "@/components/draw-pad";
import { Illustration } from "@/components/illustration";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useConlangFont } from "@/lib/conlang-font";
import { Link, useParams } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Eye, ImagePlus, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { getGetLanguageQueryKey, useGetLanguage } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LangInput } from "@/components/lang-input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { IMAGE_TYPES, uploadToStorage } from "@/lib/upload";
import { cn } from "@/lib/utils";

interface Char {
  glyph: string;
  reading: string;
  note: string | null;
  meaning: string | null;
  imagePath: string | null;
}
const appBase = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
const keyOf = (c: Char) => c.glyph || c.imagePath || "";

const FontCtx = createContext<string | undefined>(undefined);

/** A character as text, or as its uploaded picture. */
function Glyph({ c, size = "lg" }: { c: Char; size?: "sm" | "lg" | "xl" }) {
  const img = { sm: "h-9", lg: "h-16", xl: "h-24" }[size];
  const txt = { sm: "text-3xl", lg: "text-5xl", xl: "text-7xl" }[size];
  const font = useContext(FontCtx);
  return c.imagePath ? (
    <img src={`${appBase}/api/storage${c.imagePath}`} alt={c.glyph || c.reading} className={cn(img, "mx-auto max-w-full object-contain")} />
  ) : (
    <span className={cn(txt, "leading-tight")} style={{ fontFamily: font }}>{c.glyph}</span>
  );
}
interface ScriptResponse {
  characters: Char[];
  canEdit: boolean;
}
type Mode = "read" | "pick" | "write" | "meaning";

const MODES: { id: Mode; title: string; hint: string }[] = [
  { id: "read", title: "Read it", hint: "How is this pronounced? Type the reading." },
  { id: "meaning", title: "What does it say?", hint: "See a character or word, type its meaning." },
  { id: "pick", title: "Pick it", hint: "See a reading, choose the right character." },
  { id: "write", title: "Write it", hint: "See a reading, draw the character, then compare it with the real one." },
];

const strip = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** "glyph = reading | meaning | note" per line; also accepts a tab or the first space. */
export function parseScriptLines(text: string): Char[] {
  const out: Char[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const [main, ...noteParts] = line.split("|");
    const m = main!.match(/^(.+?)\s*(?:=|\t|;)\s*(.+)$/) ?? main!.match(/^(\S+)\s+(\S.*)$/);
    if (!m) continue;
    const [meaning, ...rest] = noteParts;
    out.push({ glyph: m[1]!.trim(), reading: m[2]!.trim(), meaning: meaning?.trim() || null, note: rest.join("|").trim() || null, imagePath: null });
  }
  return out;
}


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
    const others = shuffle(chars.filter((c) => keyOf(c) !== keyOf(card))).slice(0, 3);
    return shuffle([card, ...others]);
  }, [card, chars, mode]);

  const finish = (ok: boolean, picked?: string) => {
    setResult({ ok, picked });
    if (!ok && card) setMissed((m) => (m.some((x) => keyOf(x) === keyOf(card)) ? m : [...m, card]));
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
    const accepted = (mode === "meaning" ? card.meaning ?? "" : card.reading).split("/").map((r) => strip(r));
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
      <div className="space-y-4 rounded-2xl border bg-card/90 backdrop-blur-sm p-8 text-center">
        <h2 className="font-serif text-2xl font-bold">Done!</h2>
        <p className="text-muted-foreground">
          {missed.length === 0 ? "No slips this time." : `${total - missed.length} of ${total} right the first time.`}
        </p>
        {missed.length > 0 && (
          <div className="flex flex-wrap justify-center gap-2">
            {missed.map((c) => (
              <span key={keyOf(c)} className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm">
                <span className="w-10"><Glyph c={c} size="sm" /></span>
                {c.reading}{c.meaning ? ` · ${c.meaning}` : ""}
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
    <div className="space-y-5 rounded-2xl border bg-card/90 backdrop-blur-sm p-6">
      <div className="flex items-center gap-3">
        <Progress value={(done / total) * 100} className="h-2" />
        <button type="button" onClick={onExit} className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
          Stop
        </button>
      </div>

      <div className="py-4 text-center">
        {mode === "read" || mode === "meaning" ? (
          <div data-testid="prompt"><Glyph c={card} size="xl" /></div>
        ) : (
          <p className="font-serif text-4xl font-semibold" data-testid="prompt">{card.reading.split("/")[0]}</p>
        )}
        <p className="mt-2 text-sm text-muted-foreground">
          {mode === "read" ? "How is this pronounced?" : mode === "meaning" ? "What does this say?" : mode === "pick" ? "Which one is this?" : "Write this character"}
        </p>
      </div>

      {(mode === "read" || mode === "meaning") && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!result) checkTyped();
          }}
          className="mx-auto flex max-w-xs gap-2"
        >
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} disabled={!!result} autoFocus autoComplete="off" autoCapitalize="none" placeholder={mode === "meaning" ? "Meaning" : "Reading"} aria-label={mode === "meaning" ? "Meaning" : "Reading"} />
          {!result && <Button type="submit">Check</Button>}
        </form>
      )}

      {mode === "pick" && (
        <div className="mx-auto grid max-w-sm grid-cols-2 gap-3">
          {options.map((o) => {
            const isRight = keyOf(o) === keyOf(card);
            return (
              <button
                key={keyOf(o)}
                type="button"
                disabled={!!result}
                onClick={() => finish(isRight, keyOf(o))}
                className={cn(
                  "cursor-pointer rounded-xl border-2 py-4 text-4xl transition-colors",
                  !result && "hover:border-primary/50",
                  result && isRight && "border-hue-sage bg-hue-sage/10",
                  result && !isRight && result.picked === keyOf(o) && "border-destructive bg-destructive/10",
                )}
              >
                <Glyph c={o} size="lg" />
              </button>
            );
          })}
        </div>
      )}

      {mode === "write" && (
        <div className="space-y-4 text-center">
          <DrawPad key={`${done}-${card.reading}-${card.glyph}`} reference={<Glyph c={card} size="xl" />} revealed={revealed} />
          {!revealed ? (
            <Button variant="outline" onClick={() => setRevealed(true)}><Eye className="mr-2 h-4 w-4" />Show the character</Button>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Your drawing is in red over the character. How close was it?</p>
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
          <p className={cn("font-medium", result.ok ? "text-hue-sage" : "text-destructive")}>
            {result.ok ? "Correct" : "Not quite"}
            {!result.ok && (mode === "read" || mode === "meaning") && (
              <span className="ml-2 font-normal text-foreground">
                {mode === "meaning" ? card.meaning : card.reading}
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

const EMPTY: Char = { glyph: "", reading: "", note: null, meaning: null, imagePath: null };

function RowEditor({ rows, onChange, conlang, native }: { rows: Char[]; onChange: (r: Char[]) => void; conlang: string; native: string }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState<number | null>(null);
  const font = useContext(FontCtx);
  const set = (i: number, patch: Partial<Char>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const upload = async (i: number, file: File | undefined) => {
    if (!file) return;
    if (!IMAGE_TYPES.has(file.type.toLowerCase()) || file.size > 10 * 1024 * 1024) {
      toast({ title: "Choose an image under 10 MiB", description: "AVIF, GIF, JPEG, PNG, SVG or WebP.", variant: "destructive" });
      return;
    }
    setBusy(i);
    try {
      set(i, { imagePath: await uploadToStorage(file, file.type) });
    } catch (e) {
      toast({ title: e instanceof Error ? e.message : "Upload failed", variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[3.5rem_1fr_auto] items-start gap-2 rounded-lg border p-2 sm:grid-cols-[4rem_1fr_1fr_1fr_auto]">
          <div className="row-span-2 flex flex-col items-center gap-1 sm:row-span-1">
            {r.imagePath ? (
              <button type="button" title="Remove picture" onClick={() => set(i, { imagePath: null })} className="cursor-pointer">
                <img src={`${appBase}/api/storage${r.imagePath}`} alt="" className="h-12 w-12 rounded border object-contain" />
              </button>
            ) : (
              <Input value={r.glyph} onChange={(e) => set(i, { glyph: e.target.value })} aria-label="Character" placeholder="ᚠ" className="h-12 px-1 text-center text-2xl" style={{ fontFamily: font }} maxLength={20} />
            )}
            <label className="cursor-pointer text-[10px] text-muted-foreground hover:text-foreground" title="Use a picture instead of text">
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { upload(i, e.target.files?.[0]); e.target.value = ""; }} />
              <span className="inline-flex items-center gap-0.5"><ImagePlus className="h-3 w-3" />{busy === i ? "…" : r.imagePath ? "change" : "picture"}</span>
            </label>
          </div>
          <LangInput compact lang={conlang} value={r.reading} onChange={(e) => set(i, { reading: e.target.value })} aria-label="Reading" placeholder="Reading, e.g. th/þ" />
          <LangInput compact lang={native} value={r.meaning ?? ""} onChange={(e) => set(i, { meaning: e.target.value || null })} aria-label="Meaning" placeholder="Meaning (optional)" className="col-start-2 sm:col-start-auto" />
          <LangInput compact lang={native} value={r.note ?? ""} onChange={(e) => set(i, { note: e.target.value || null })} aria-label="Note" placeholder="Note (optional)" className="col-start-2 sm:col-start-auto" />
          <Button type="button" variant="ghost" size="icon" className="col-start-3 row-start-1 h-9 w-9 sm:col-start-auto" aria-label="Remove row" onClick={() => onChange(rows.filter((_, j) => j !== i))}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, { ...EMPTY }])}>
        <Plus className="mr-2 h-4 w-4" />Add a character
      </Button>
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
  const scriptFont = useConlangFont(language?.fontPath, language?.id);
  const qkey = ["script", languageId];
  const { data, isLoading } = useQuery({ queryKey: qkey, queryFn: () => api<ScriptResponse>(`/languages/${languageId}/script`), enabled: !isNaN(languageId) });
  const [mode, setMode] = useState<Mode>("read");
  const [count, setCount] = useState(10);
  const [running, setRunning] = useState(false);
  const [showReadings, setShowReadings] = useState(true);
  const [editing, setEditing] = useState(false);
  const [rows, setRows] = useState<Char[]>([]);
  const [paste, setPaste] = useState("");

  useEffect(() => {
    if (data && !editing) setRows(data.characters);
  }, [data, editing]);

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

  const all = data?.characters ?? [];
  const chars = mode === "meaning" ? all.filter((c) => c.meaning) : all;
  const needed = mode === "pick" ? 2 : 1;
  const canPractise = chars.length >= needed;
  const hasMeanings = all.some((c) => c.meaning);

  if (isLoading || !language) {
    return (
      <Layout>
        <Skeleton className="h-40 w-full rounded-xl" />
      </Layout>
    );
  }

  const addPasted = () => {
    const extra = parseScriptLines(paste);
    if (extra.length) setRows((r) => [...r.filter((x) => x.glyph || x.imagePath || x.reading), ...extra]);
    setPaste("");
  };

  return (
    <Layout>
      <FontCtx.Provider value={scriptFont}>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link href={`/languages/${language.id}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> {language.name}
        </Link>
        <header>
          <h1 className="font-serif text-3xl font-bold tracking-tight">{language.name} writing system</h1>
          <p className="mt-2 text-muted-foreground">Learn to read and write the characters, words or symbols.</p>
        </header>

        {running && canPractise ? (
          <Session chars={chars} mode={mode} count={Math.min(count, chars.length)} onExit={() => setRunning(false)} />
        ) : (
          <>
            {all.length === 0 ? (
              <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                <Illustration name="pen" className="mb-3" />
                {data?.canEdit ? "No characters yet. Add them below." : "The owner hasn't added a writing system yet."}
              </div>
            ) : (
              <section className="space-y-4 rounded-2xl border bg-card/90 backdrop-blur-sm p-5">
                <h2 className="font-semibold">Practise</h2>
                <div className="grid gap-2 sm:grid-cols-2">
                  {MODES.filter((m) => m.id !== "meaning" || hasMeanings).map((m) => (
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
                    Items
                    <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="rounded-pill border border-input bg-background/80 px-2 py-1 text-sm text-foreground">
                      {[5, 10, 20, 50].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </label>
                  <Button disabled={!canPractise} onClick={() => setRunning(true)}>Start</Button>
                  {!canPractise && <span className="text-xs text-muted-foreground">Add at least {needed} {mode === "meaning" ? "with a meaning" : "characters"} first.</span>}
                </div>
              </section>
            )}

            {all.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold">Characters ({all.length})</h2>
                  <button type="button" onClick={() => setShowReadings((v) => !v)} className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
                    {showReadings ? "Hide readings" : "Show readings"}
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                  {all.map((c) => (
                    <div key={keyOf(c)} title={[c.meaning, c.note].filter(Boolean).join(" — ") || undefined} className="rounded-lg border bg-card py-2 text-center">
                      <Glyph c={c} size="sm" />
                      <p className={cn("truncate px-1 text-xs text-muted-foreground", !showReadings && "invisible")}>{c.reading}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {data?.canEdit && (
              <section className="space-y-3 rounded-2xl border bg-card/90 backdrop-blur-sm p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold">Edit characters</h2>
                  {!editing && <Button variant="outline" size="sm" onClick={() => { setRows(all.length ? all : [{ ...EMPTY }]); setEditing(true); }}>{all.length ? "Edit" : "Add characters"}</Button>}
                </div>
                {editing && (
                  <>
                    <p className="text-sm text-muted-foreground">
                      Type the character, or upload a picture for scripts your device can&rsquo;t display (a conscript, logograms, whole words). Give several accepted readings with a slash, like <code>th/þ</code>. Add a meaning to unlock the &ldquo;What does it say?&rdquo; practice.
                    </p>
                    <RowEditor rows={rows} onChange={setRows} conlang={language.name} native={language.nativeLanguage || "English"} />
                    <details className="text-sm">
                      <summary className="cursor-pointer text-primary hover:underline">Paste a list instead</summary>
                      <div className="mt-2 space-y-2">
                        <Textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={5} className="font-mono text-base" placeholder={"ᚠ = f | wealth\nᚢ = u | aurochs | note"} />
                        <p className="text-xs text-muted-foreground">One per line: <code>glyph = reading | meaning | note</code></p>
                        <Button type="button" variant="outline" size="sm" onClick={addPasted} disabled={!paste.trim()}>Add these rows</Button>
                      </div>
                    </details>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button onClick={() => save.mutate(rows.filter((r) => r.reading.trim() && (r.glyph.trim() || r.imagePath)))} disabled={save.isPending}>
                        Save
                      </Button>
                      <Button variant="ghost" onClick={() => { setEditing(false); setRows(all); }}>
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
      </FontCtx.Provider>
    </Layout>
  );
}
