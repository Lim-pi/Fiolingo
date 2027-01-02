import { useMemo, useRef, useState } from "react";
import { Link, useParams } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@workspace/auth-web";
import { getGetLanguageQueryKey, getListQuestionsQueryKey, useGetLanguage, useListQuestions } from "@workspace/api-client-react";
import { ArrowLeft, Download, DownloadCloud, FileUp, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { Layout } from "@/components/layout";
import { AudioClip } from "@/components/audio-clip";
import { AudioRecorder } from "@/components/audio-recorder";
import { useConfirm } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { download, parseDictionaryFile, wordsToCsv, wordsToLift } from "@/lib/dictionary-exchange";
import { Skeleton } from "@/components/ui/skeleton";
import { Illustration } from "@/components/illustration";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { useConlangFont } from "@/lib/conlang-font";
import { fileUrl } from "@/lib/library";
import { uploadToStorage } from "@/lib/upload";
import { cn } from "@/lib/utils";
import { makeSorter } from "@/lib/alphabet";
import { normForm, POS_LIST, POS_SHORT, sensesOf, tokenize, useWords, wordsKey, type Sense, type Word } from "@/lib/words";
import { rowsFor, type Row } from "@/pages/vocabulary";
import { usePhonology } from "@/pages/phonology";

const fold = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

type Draft = { form: string; pos: string; pronunciation: string; senses: Sense[]; variants: string; audioPath: string };
const EMPTY: Draft = { form: "", pos: "", pronunciation: "", senses: [{ meaning: "" }], variants: "", audioPath: "" };
const toDraft = (w: Word): Draft => ({
  form: w.form, pos: w.pos ?? "", pronunciation: w.pronunciation ?? "",
  senses: sensesOf(w).length ? sensesOf(w).map((s) => ({ ...s })) : [{ meaning: "" }],
  variants: (w.variants ?? []).join(", "), audioPath: w.audioPath ?? "",
});
const toBody = (d: Draft) => ({
  form: d.form.trim(), pos: d.pos, pronunciation: d.pronunciation.trim(), audioPath: d.audioPath,
  senses: d.senses.filter((s) => s.meaning.trim()).map((s) => ({ meaning: s.meaning.trim(), note: s.note?.trim() || undefined })),
  variants: d.variants.split(/\s*,\s*/).map((v) => v.trim()).filter(Boolean),
});

const PRON_IGNORED = /[\s/.\[\]()|‖ˈˌːˑʰʲʷˠˤ\u0303\u0329\u032f\u0361\u035c\u02d0-]/g;
/** Symbols in a pronunciation that are not in the language's sound inventory (longest inventory symbols are matched first). */
function unknownSounds(pron: string, inventory: string[]): string[] {
  const syms = [...inventory].sort((a, b) => b.length - a.length);
  let rest = pron.replace(PRON_IGNORED, "");
  const unknown: string[] = [];
  while (rest) {
    const hit = syms.find((x) => rest.startsWith(x));
    if (hit) rest = rest.slice(hit.length);
    else { const ch = [...rest][0]!; unknown.push(ch); rest = rest.slice(ch.length); }
  }
  return [...new Set(unknown)];
}

function EntryForm({ draft, onChange, onSubmit, onCancel, submitLabel, busy, font, existing, ipa }: {
  ipa?: string[];
  draft: Draft; onChange: (d: Draft) => void; onSubmit: () => void; onCancel?: () => void; submitLabel: string; busy: boolean; font?: string; existing?: Word;
}) {
  const { toast } = useToast();
  const [uploading, setUploading] = useState(false);
  const upload = async (file: File) => {
    setUploading(true);
    try { onChange({ ...draft, audioPath: await uploadToStorage(file, file.type || "audio/webm") }); }
    catch (e) { toast({ title: "Audio upload failed", description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" }); }
    finally { setUploading(false); }
  };
  const setSense = (i: number, patch: Partial<Sense>) => onChange({ ...draft, senses: draft.senses.map((s, k) => (k === i ? { ...s, ...patch } : s)) });
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_9rem]">
        <Input value={draft.form} onChange={(e) => onChange({ ...draft, form: e.target.value })} placeholder="Word" aria-label="Word" style={font ? { fontFamily: font } : undefined} maxLength={80} />
        <Input value={draft.pronunciation} onChange={(e) => onChange({ ...draft, pronunciation: e.target.value })} placeholder="Pronunciation (IPA)" aria-label="Pronunciation (IPA)" maxLength={120} />
        <select value={draft.pos} onChange={(e) => onChange({ ...draft, pos: e.target.value })} aria-label="Part of speech" className="h-9 rounded-pill border border-input bg-background/80 px-2 text-sm">
          <option value="">Type…</option>
          {POS_LIST.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>
      {ipa && ipa.length > 0 && unknownSounds(draft.pronunciation, ipa).length > 0 && (
        <p className="text-xs text-muted-foreground">Not in this language’s sounds: {unknownSounds(draft.pronunciation, ipa).join(" ")}</p>
      )}
      {ipa && ipa.length > 0 && (
        <div className="flex flex-wrap gap-1" aria-label="Insert a sound">
          {ipa.map((s) => (
            <button key={s} type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => onChange({ ...draft, pronunciation: draft.pronunciation + s })} className="h-7 min-w-7 rounded-full border bg-background/80 px-1.5 text-sm hover:bg-accent">{s}</button>
          ))}
        </div>
      )}
      {existing && <p className="text-xs text-amber-600 dark:text-amber-400">“{draft.form}” is already in the list.</p>}
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Meanings</p>
        {draft.senses.map((s, i) => (
          <div key={i} className="flex gap-2">
            <span className="w-4 pt-2 text-right text-xs text-muted-foreground">{i + 1}</span>
            <Input value={s.meaning} onChange={(e) => setSense(i, { meaning: e.target.value })} placeholder={i === 0 ? "Main meaning" : "Another meaning"} aria-label={`Meaning ${i + 1}`} maxLength={200} />
            <Input value={s.note ?? ""} onChange={(e) => setSense(i, { note: e.target.value })} placeholder="When? (optional)" aria-label={`Note for meaning ${i + 1}`} className="max-w-48" maxLength={200} />
            {draft.senses.length > 1 && <button type="button" aria-label={`Remove meaning ${i + 1}`} className="cursor-pointer rounded p-1.5 text-muted-foreground hover:text-foreground" onClick={() => onChange({ ...draft, senses: draft.senses.filter((_, k) => k !== i) })}><X className="h-4 w-4" /></button>}
          </div>
        ))}
        {draft.senses.length < 12 && <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ ...draft, senses: [...draft.senses, { meaning: "" }] })}><Plus className="mr-1 h-3.5 w-3.5" />Add a meaning</Button>}
      </div>
      <Input value={draft.variants} onChange={(e) => onChange({ ...draft, variants: e.target.value })} placeholder="Other forms, separated by commas (inflections, spellings)" aria-label="Other forms" style={font ? { fontFamily: font } : undefined} />
      <div className="flex flex-wrap items-center gap-2">
        <AudioRecorder disabled={uploading} onRecorded={upload} onError={(m) => toast({ title: m, variant: "destructive" })} />
        {draft.audioPath && (
          <>
            <AudioClip src={fileUrl(draft.audioPath)} label="Recording" compact />
            <button type="button" className="cursor-pointer text-xs text-muted-foreground hover:text-foreground" onClick={() => onChange({ ...draft, audioPath: "" })}>Remove audio</button>
          </>
        )}
        <div className="ml-auto flex gap-2">
          {onCancel && <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>}
          <Button type="submit" size="sm" disabled={!draft.form.trim() || !draft.senses.some((s) => s.meaning.trim()) || busy || uploading}>{submitLabel}</Button>
        </div>
      </div>
    </form>
  );
}

/** Example rows (from questions) in which a word or one of its variants appears. */
function examplesFor(w: Word, rows: Row[]): Row[] {
  const keys = new Set([w.form, ...(w.variants ?? [])].map(normForm));
  return rows.filter((r) => r.known && tokenize(r.conlang).some((t) => t.word && keys.has(normForm(t.text))) && normForm(r.conlang) !== normForm(w.form));
}

/** The dictionary of a language: entries with several meanings, parts of speech, other forms and examples. */
export default function WordsPage() {
  const params = useParams<{ id: string }>();
  const languageId = Number(params.id);
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [search, setSearch] = useState("");
  const [reverse, setReverse] = useState(false);
  const [posFilter, setPosFilter] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [editing, setEditing] = useState<{ id: number; draft: Draft } | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const { data: language, isLoading: loadingLang } = useGetLanguage(languageId, { query: { enabled: !isNaN(languageId), queryKey: getGetLanguageQueryKey(languageId) } });
  const { data: words, isLoading } = useWords(languageId);
  const listParams = { languageId };
  const { data: questions } = useListQuestions(listParams, { query: { enabled: !isNaN(languageId), queryKey: getListQuestionsQueryKey(listParams) } });
  const font = useConlangFont(language?.fontPath, language?.id);
  const { data: phon } = usePhonology(Number(language?.id ?? NaN));
  const ipaList = phon ? [...phon.consonants, ...phon.vowels, ...phon.extra] : [];
  const isOwner = !!user && !!language && language.ownerId === user.id;
  const native = language?.nativeLanguage || "English";

  const refresh = () => qc.invalidateQueries({ queryKey: wordsKey(languageId) });
  const fail = (e: unknown) => toast({ title: "That didn't save", description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" });
  const add = useMutation({ mutationFn: (d: Draft) => api(`/languages/${languageId}/words`, { method: "POST", body: toBody(d) }), onSuccess: () => { setDraft(EMPTY); setAdding(false); refresh(); }, onError: fail });
  const update = useMutation({ mutationFn: ({ id, d }: { id: number; d: Draft }) => api(`/words/${id}`, { method: "PATCH", body: toBody(d) }), onSuccess: () => { setEditing(null); refresh(); }, onError: fail });
  const remove = useMutation({ mutationFn: (id: number) => api(`/words/${id}`, { method: "DELETE" }), onSuccess: refresh, onError: fail });

  const importFile = async (file: File | undefined) => {
    if (!file || !language) return;
    setImporting(true);
    try {
      const { readTextFile } = await import("@/lib/library");
      const list = parseDictionaryFile(file.name, await readTextFile(file), native);
      if (!list.length) { toast({ title: "No words found", description: "Use a CSV with a header row (form, meaning, …) or a LIFT file.", variant: "destructive" }); return; }
      let added = 0, skipped = 0;
      for (let i = 0; i < list.length; i += 500) {
        const r = await api<{ added: number; skipped: number }>(`/languages/${languageId}/words/bulk`, { method: "POST", body: { words: list.slice(i, i + 500) } });
        added += r.added; skipped += r.skipped;
      }
      refresh();
      toast({ title: `${added} ${added === 1 ? "word" : "words"} added`, description: skipped ? `${skipped} skipped (already in the list or the list is full).` : undefined });
    } catch (e) { fail(e); } finally { setImporting(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  const metaKey = ["language-meta", languageId];
  const { data: meta } = useQuery({ queryKey: metaKey, queryFn: () => api<{ alphabet?: string }>(`/languages/${languageId}/meta`), enabled: !isNaN(languageId) });
  const sorter = useMemo(() => makeSorter(meta?.alphabet), [meta?.alphabet]);
  const [alphaDraft, setAlphaDraft] = useState<string | null>(null);
  const saveAlphabet = useMutation({
    mutationFn: (alphabet: string) => api(`/languages/${languageId}/alphabet`, { method: "PUT", body: { alphabet } }),
    onSuccess: () => { setAlphaDraft(null); qc.invalidateQueries({ queryKey: metaKey }); }, onError: fail,
  });

  const allRows = useMemo(() => (questions ?? []).filter((q) => q.type !== "paradigm").flatMap(rowsFor), [questions]);

  // Words the questions mention but the dictionary lacks. "a/b" is two words; equal forms share their meanings.
  const suggestions = useMemo(() => {
    const have = new Set((words ?? []).flatMap((w) => [w.form, ...(w.variants ?? [])].map(normForm)));
    const found = new Map<string, { form: string; meanings: string[] }>();
    for (const r of allRows) {
      if (!r.known || !r.conlang || !r.native) continue;
      for (const form of r.conlang.split(/\s*\/\s*/).map((f) => f.trim()).filter(Boolean)) {
        if (form.split(/\s+/).length > 2) continue;
        const k = normForm(form);
        if (have.has(k)) continue;
        const e = found.get(k) ?? { form, meanings: [] };
        for (const m of r.native.split(/\s*[;/]\s*/).map((x) => x.trim()).filter(Boolean)) if (!e.meanings.includes(m)) e.meanings.push(m);
        found.set(k, e);
      }
    }
    return [...found.values()].map((e) => ({ form: e.form, meaning: e.meanings.join("; ") }));
  }, [allRows, words]);
  const importAll = useMutation({
    mutationFn: () => api<{ added: number }>(`/languages/${languageId}/words/bulk`, { method: "POST", body: { words: suggestions } }),
    onSuccess: (r) => { refresh(); toast({ title: `${r.added} word${r.added === 1 ? "" : "s"} added` }); }, onError: fail,
  });
  const unknownDirection = allRows.filter((r) => !r.known).length;

  const posUsed = useMemo(() => POS_LIST.filter((p) => (words ?? []).some((w) => w.pos === p)), [words]);
  const filtered = useMemo(() => {
    const needle = fold(search.trim());
    return (words ?? [])
      .filter((w) => !posFilter || w.pos === posFilter)
      .filter((w) => !needle || fold([w.form, w.pronunciation ?? "", ...(w.variants ?? []), ...sensesOf(w).flatMap((s) => [s.meaning, s.note ?? ""])].join(" ")).includes(needle));
  }, [words, search, posFilter]);

  // Entries grouped under a letter (forward) or an English headword (reverse).
  const groups = useMemo(() => {
    if (!reverse) {
      const sorted = [...filtered].sort((a, b) => sorter.compare(a.form, b.form));
      const m = new Map<string, Word[]>();
      for (const w of sorted) { const L = sorter.firstLetter(w.form); m.set(L, [...(m.get(L) ?? []), w]); }
      return [...m.entries()].map(([label, entries]) => ({ label, entries }));
    }
    const m = new Map<string, { gloss: string; words: { w: Word; note?: string }[] }>();
    for (const w of filtered) for (const s of sensesOf(w)) {
      const k = fold(s.meaning);
      const e = m.get(k) ?? { gloss: s.meaning, words: [] };
      if (!e.words.some((x) => x.w.id === w.id)) e.words.push({ w, note: s.note });
      m.set(k, e);
    }
    return [...m.values()].sort((a, b) => fold(a.gloss).localeCompare(fold(b.gloss))).map((e) => ({ label: e.gloss, reverse: e.words }));
  }, [filtered, reverse, sorter]);

  if (loadingLang) return <Layout><Skeleton className="h-40 w-full rounded-xl" /></Layout>;
  if (!language) return <Layout><p className="text-muted-foreground">Language not found.</p></Layout>;
  const dupe = adding ? (words ?? []).find((w) => normForm(w.form) === normForm(draft.form.trim())) : undefined;

  const entryView = (w: Word) => {
    const examples = open === w.id ? examplesFor(w, allRows).slice(0, 4) : [];
    const senses = sensesOf(w);
    return editing?.id === w.id ? (
      <EntryForm draft={editing.draft} onChange={(d) => setEditing({ id: w.id, draft: d })} onSubmit={() => update.mutate({ id: w.id, d: editing.draft })} onCancel={() => setEditing(null)} submitLabel="Save" busy={update.isPending} font={font} ipa={ipaList} />
    ) : (
      <div>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-lg font-semibold" style={font ? { fontFamily: font } : undefined}>{w.form}</span>
              {w.pronunciation && <span className="text-sm text-muted-foreground">/{w.pronunciation.replace(/^\/|\/$/g, "")}/</span>}
              {w.pos && <span className="text-xs italic text-muted-foreground">{POS_SHORT[w.pos] ?? w.pos}</span>}
            </p>
            {(w.variants ?? []).length > 0 && <p className="text-xs text-muted-foreground">also <span style={font ? { fontFamily: font } : undefined}>{w.variants.join(", ")}</span></p>}
            {senses.length === 1 ? (
              <p className="text-sm">{senses[0].meaning}{senses[0].note && <span className="text-muted-foreground"> ({senses[0].note})</span>}</p>
            ) : (
              <ol className="mt-0.5 list-decimal space-y-0.5 pl-5 text-sm">
                {senses.map((s, i) => <li key={i}>{s.meaning}{s.note && <span className="text-muted-foreground"> ({s.note})</span>}</li>)}
              </ol>
            )}
          </div>
          {w.audioPath && <AudioClip src={fileUrl(w.audioPath)} label={`Hear ${w.form}`} compact />}
          {isOwner && (
            <>
              <button type="button" aria-label={`Edit ${w.form}`} className="cursor-pointer rounded p-1.5 text-muted-foreground hover:text-foreground" onClick={() => setEditing({ id: w.id, draft: toDraft(w) })}><Pencil className="h-4 w-4" /></button>
              <button type="button" aria-label={`Delete ${w.form}`} className="cursor-pointer rounded p-1.5 text-muted-foreground hover:text-destructive" onClick={async () => { if (await confirm({ title: `Delete “${w.form}”?`, confirmLabel: "Delete" })) remove.mutate(w.id); }}><Trash2 className="h-4 w-4" /></button>
            </>
          )}
        </div>
        {examplesFor(w, allRows).length > 0 && (
          <button type="button" className="mt-1 cursor-pointer text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline" onClick={() => setOpen(open === w.id ? null : w.id)}>
            {open === w.id ? "Hide examples" : `Examples (${examplesFor(w, allRows).length})`}
          </button>
        )}
        {examples.length > 0 && (
          <ul className="mt-1 space-y-0.5 border-l-2 pl-3 text-sm">
            {examples.map((r) => <li key={r.key}><span style={font ? { fontFamily: font } : undefined}>{r.conlang}</span> <span className="text-muted-foreground">— {r.native}</span></li>)}
          </ul>
        )}
      </div>
    );
  };

  return (
    <Layout>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link href={`/languages/${language.id}`} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to {language.name}
        </Link>
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-serif text-3xl font-bold tracking-tight">Dictionary</h1>
            <p className="mt-2 text-muted-foreground">
              {words?.length ?? 0} {language.name} {words?.length === 1 ? "entry" : "entries"}. Known words show their meanings when you hover or tap them in questions.
            </p>
          </div>
          <div className="flex gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" size="sm" disabled={importing}><Download className="mr-2 h-4 w-4" />Import / export</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Export</DropdownMenuLabel>
                <DropdownMenuItem disabled={!words?.length} onSelect={() => download(`${language.name} dictionary.csv`, wordsToCsv(words ?? []), "text/csv")}>Spreadsheet (CSV)</DropdownMenuItem>
                <DropdownMenuItem disabled={!words?.length} onSelect={() => download(`${language.name} dictionary.lift`, wordsToLift(words ?? [], language.name, native), "application/xml")}>FLEx / LIFT (.lift)</DropdownMenuItem>
                <DropdownMenuItem asChild><Link href={`/languages/${language.id}/dictionary`}>Print or save as PDF</Link></DropdownMenuItem>
                {isOwner && (<>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Import</DropdownMenuLabel>
                  <DropdownMenuItem onSelect={() => fileRef.current?.click()}><FileUp className="mr-2 h-4 w-4" />CSV or LIFT file…</DropdownMenuItem>
                </>)}
              </DropdownMenuContent>
            </DropdownMenu>
            <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,.lift,.xml" className="hidden" onChange={(e) => importFile(e.target.files?.[0])} />
            {isOwner && <Button size="sm" onClick={() => { setAdding((a) => !a); setDraft(EMPTY); }}><Plus className="mr-2 h-4 w-4" />Add a word</Button>}
          </div>
        </header>

        {isOwner && adding && (
          <section className="space-y-3 rounded-2xl border bg-card/90 p-4">
            <EntryForm draft={draft} onChange={setDraft} onSubmit={() => add.mutate(draft)} onCancel={() => setAdding(false)} submitLabel="Add word" busy={add.isPending || !!dupe} font={font} existing={dupe} ipa={ipaList} />
          </section>
        )}
        {isOwner && suggestions.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed p-3 text-sm text-muted-foreground">
            <span>{suggestions.length} word{suggestions.length === 1 ? "" : "s"} from your questions {suggestions.length === 1 ? "is" : "are"} not in the dictionary yet.</span>
            <Button type="button" size="sm" variant="outline" disabled={importAll.isPending} onClick={() => importAll.mutate()}><DownloadCloud className="mr-2 h-4 w-4" />Add them</Button>
          </div>
        )}
        {isOwner && unknownDirection > 0 && (
          <p className="text-xs text-muted-foreground">{unknownDirection} question{unknownDirection === 1 ? "" : "s"} don&rsquo;t say which language their text is in, so they can&rsquo;t be imported. <Link href={`/languages/${language.id}/vocabulary`} className="underline">Set the direction</Link>.</p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-48 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Search in ${language.name} or ${native}…`} aria-label="Search the dictionary" className="pl-9" />
          </div>
          <div className="flex gap-1.5" role="group" aria-label="Direction">
            {([[false, `${language.name} → ${native}`], [true, `${native} → ${language.name}`]] as const).map(([r, label]) => (
              <button key={String(r)} type="button" aria-pressed={reverse === r} onClick={() => setReverse(r)} className={cn("cursor-pointer rounded-chip border px-3 py-1.5 text-sm", reverse === r ? "border-primary bg-primary text-primary-foreground" : "hover:bg-secondary")}>{label}</button>
            ))}
          </div>
        </div>
        {posUsed.length > 1 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by type">
            {posUsed.map((p) => (
              <button key={p} type="button" aria-pressed={posFilter === p} onClick={() => setPosFilter(posFilter === p ? null : p)} className={cn("cursor-pointer rounded-chip border px-2.5 py-1 text-xs", posFilter === p ? "border-primary bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-secondary")}>{p}</button>
            ))}
          </div>
        )}

        {isOwner && (
          <div className="text-xs text-muted-foreground">
            {alphaDraft === null ? (
              <button type="button" className="cursor-pointer underline-offset-2 hover:text-foreground hover:underline" onClick={() => setAlphaDraft(meta?.alphabet ?? "")}>
                {meta?.alphabet ? "Change the alphabet order" : "Set the alphabet order"}
              </button>
            ) : (
              <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); saveAlphabet.mutate(alphaDraft); }}>
                <Input value={alphaDraft} onChange={(e) => setAlphaDraft(e.target.value)} placeholder="a b c d e f g h i k l m n ng o p r s t u" aria-label="Alphabet order" className="h-8 min-w-64 flex-1" style={font ? { fontFamily: font } : undefined} autoFocus />
                <Button type="submit" size="sm" disabled={saveAlphabet.isPending}>Save</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setAlphaDraft(null)}>Cancel</Button>
                <span className="basis-full">Letters in order, separated by spaces. A digraph like “ng” counts as one letter. Used to sort the dictionary and the printed copy.</span>
              </form>
            )}
          </div>
        )}

        {isLoading ? (
          <Skeleton className="h-40 w-full rounded-xl" />
        ) : groups.length === 0 ? (
          <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            <Illustration name="blocks" className="mb-3" />
            {search || posFilter ? "No entry matches." : isOwner ? "The dictionary is empty. Add a word, or import the ones from your questions." : "No entries yet."}
          </div>
        ) : (
          <div className="space-y-5">
            {groups.map((g) => (
              <section key={g.label}>
                <h2 className={cn("mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground", reverse && "normal-case tracking-normal text-sm text-foreground")}>{g.label}</h2>
                <ul className="divide-y rounded-2xl border bg-card/90">
                  {"entries" in g
                    ? g.entries.map((w) => <li key={w.id} className="p-3">{entryView(w)}</li>)
                    : g.reverse.map(({ w, note }) => (
                        <li key={w.id} className="flex flex-wrap items-baseline gap-x-2 p-3">
                          <span className="text-lg font-semibold" style={font ? { fontFamily: font } : undefined}>{w.form}</span>
                          {w.pronunciation && <span className="text-sm text-muted-foreground">/{w.pronunciation.replace(/^\/|\/$/g, "")}/</span>}
                          {w.pos && <span className="text-xs italic text-muted-foreground">{POS_SHORT[w.pos] ?? w.pos}</span>}
                          {note && <span className="text-sm text-muted-foreground">({note})</span>}
                        </li>
                      ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
      {confirmDialog}
    </Layout>
  );
}
