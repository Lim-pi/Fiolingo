import { useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@workspace/auth-web";
import { getGetLanguageQueryKey, getListQuestionsQueryKey, useGetLanguage, useListQuestions } from "@workspace/api-client-react";
import { ArrowLeft, DownloadCloud, Pencil, Search, Trash2 } from "lucide-react";
import { Layout } from "@/components/layout";
import { AudioClip } from "@/components/audio-clip";
import { AudioRecorder } from "@/components/audio-recorder";
import { useConfirm } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Illustration } from "@/components/illustration";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { useConlangFont } from "@/lib/conlang-font";
import { fileUrl } from "@/lib/library";
import { uploadToStorage } from "@/lib/upload";
import { normForm, useWords, wordsKey, type Word } from "@/lib/words";
import { rowsFor } from "@/pages/vocabulary";

const norm = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
type Draft = { form: string; meaning: string; pronunciation: string; audioPath: string };
const EMPTY: Draft = { form: "", meaning: "", pronunciation: "", audioPath: "" };

function WordForm({ draft, onChange, onSubmit, onCancel, submitLabel, busy, font }: {
  draft: Draft; onChange: (d: Draft) => void; onSubmit: () => void; onCancel?: () => void; submitLabel: string; busy: boolean; font?: string;
}) {
  const { toast } = useToast();
  const [uploading, setUploading] = useState(false);
  const upload = async (file: File) => {
    setUploading(true);
    try {
      onChange({ ...draft, audioPath: await uploadToStorage(file, file.type || "audio/webm") });
    } catch (e) {
      toast({ title: "Audio upload failed", description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" });
    } finally { setUploading(false); }
  };
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <div className="grid gap-2 sm:grid-cols-3">
        <Input value={draft.form} onChange={(e) => onChange({ ...draft, form: e.target.value })} placeholder="Word" aria-label="Word" style={font ? { fontFamily: font } : undefined} maxLength={80} />
        <Input value={draft.meaning} onChange={(e) => onChange({ ...draft, meaning: e.target.value })} placeholder="Meaning" aria-label="Meaning" maxLength={300} />
        <Input value={draft.pronunciation} onChange={(e) => onChange({ ...draft, pronunciation: e.target.value })} placeholder="Pronunciation (optional)" aria-label="Pronunciation" maxLength={120} />
      </div>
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
          <Button type="submit" size="sm" disabled={!draft.form.trim() || busy || uploading}>{submitLabel}</Button>
        </div>
      </div>
    </form>
  );
}

/** The word list of a language: forms with meanings, pronunciation and audio. */
export default function WordsPage() {
  const params = useParams<{ id: string }>();
  const languageId = Number(params.id);
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [editing, setEditing] = useState<{ id: number; draft: Draft } | null>(null);
  const { data: language, isLoading: loadingLang } = useGetLanguage(languageId, { query: { enabled: !isNaN(languageId), queryKey: getGetLanguageQueryKey(languageId) } });
  const { data: words, isLoading } = useWords(languageId);
  const listParams = { languageId };
  const { data: questions } = useListQuestions(listParams, { query: { enabled: !isNaN(languageId), queryKey: getListQuestionsQueryKey(listParams) } });
  const font = useConlangFont(language?.fontPath, language?.id);
  const isOwner = !!user && !!language && language.ownerId === user.id;

  const refresh = () => qc.invalidateQueries({ queryKey: wordsKey(languageId) });
  const fail = (e: unknown) => toast({ title: "That didn't save", description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" });
  const add = useMutation({
    mutationFn: (d: Draft) => api(`/languages/${languageId}/words`, { method: "POST", body: d }),
    onSuccess: () => { setDraft(EMPTY); refresh(); }, onError: fail,
  });
  const update = useMutation({
    mutationFn: ({ id, d }: { id: number; d: Draft }) => api(`/words/${id}`, { method: "PATCH", body: d }),
    onSuccess: () => { setEditing(null); refresh(); }, onError: fail,
  });
  const remove = useMutation({ mutationFn: (id: number) => api(`/words/${id}`, { method: "DELETE" }), onSuccess: refresh, onError: fail });

  // Words that questions already mention but the list does not have yet (short conlang forms only).
  const suggestions = useMemo(() => {
    const have = new Set((words ?? []).map((w) => normForm(w.form)));
    const seen = new Set<string>();
    return (questions ?? []).flatMap(rowsFor)
      .filter((r) => r.known && r.conlang && r.native && r.conlang.split(/\s+/).length <= 2)
      .filter((r) => {
        const k = normForm(r.conlang);
        if (have.has(k) || seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .map((r) => ({ form: r.conlang, meaning: r.native, pronunciation: "", audioPath: "" }));
  }, [questions, words]);
  const importAll = useMutation({
    mutationFn: () => api<{ added: number }>(`/languages/${languageId}/words/bulk`, { method: "POST", body: { words: suggestions } }),
    onSuccess: (r) => { refresh(); toast({ title: `${r.added} word${r.added === 1 ? "" : "s"} added` }); }, onError: fail,
  });

  const shown = useMemo(() => {
    const needle = norm(search.trim());
    return (words ?? []).filter((w) => !needle || norm(`${w.form} ${w.meaning} ${w.pronunciation ?? ""}`).includes(needle));
  }, [words, search]);

  if (loadingLang) return <Layout><Skeleton className="h-40 w-full rounded-xl" /></Layout>;
  if (!language) return <Layout><p className="text-muted-foreground">Language not found.</p></Layout>;
  const toDraft = (w: Word): Draft => ({ form: w.form, meaning: w.meaning, pronunciation: w.pronunciation ?? "", audioPath: w.audioPath ?? "" });

  return (
    <Layout>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link href={`/languages/${language.id}`} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to {language.name}
        </Link>
        <header>
          <h1 className="font-serif text-3xl font-bold tracking-tight">Word list</h1>
          <p className="mt-2 text-muted-foreground">
            {language.name} words with meaning, pronunciation and audio. Known words show their meaning when you hover or tap them in questions.
          </p>
        </header>

        {isOwner && (
          <section className="space-y-3 rounded-xl border bg-card p-4">
            <h2 className="font-semibold">Add a word</h2>
            <WordForm draft={draft} onChange={setDraft} onSubmit={() => add.mutate(draft)} submitLabel="Add word" busy={add.isPending} font={font} />
            {suggestions.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm text-muted-foreground">
                <span>{suggestions.length} word{suggestions.length === 1 ? "" : "s"} from your questions {suggestions.length === 1 ? "is" : "are"} not in the list yet.</span>
                <Button type="button" size="sm" variant="outline" disabled={importAll.isPending} onClick={() => importAll.mutate()}>
                  <DownloadCloud className="mr-2 h-4 w-4" />Add them
                </Button>
              </div>
            )}
          </section>
        )}

        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search words…" aria-label="Search words" className="pl-9" />
        </div>

        {isLoading ? (
          <Skeleton className="h-40 w-full rounded-xl" />
        ) : shown.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            <Illustration name="library" className="mb-3" />
            {search ? "No word matches." : isOwner ? "No words yet. Add one above." : "No words yet."}
          </div>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {shown.map((w) => (
              <li key={w.id} className="p-3">
                {editing?.id === w.id ? (
                  <WordForm draft={editing.draft} onChange={(d) => setEditing({ id: w.id, draft: d })} onSubmit={() => update.mutate({ id: w.id, d: editing.draft })} onCancel={() => setEditing(null)} submitLabel="Save" busy={update.isPending} font={font} />
                ) : (
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate"><span className="text-lg font-medium" style={font ? { fontFamily: font } : undefined}>{w.form}</span>{w.pronunciation && <span className="ml-2 text-sm text-muted-foreground">/{w.pronunciation.replace(/^\/|\/$/g, "")}/</span>}</p>
                      <p className="truncate text-sm text-muted-foreground">{w.meaning || "No meaning yet"}</p>
                    </div>
                    {w.audioPath && <AudioClip src={fileUrl(w.audioPath)} label={`Hear ${w.form}`} compact />}
                    {isOwner && (
                      <>
                        <button type="button" aria-label={`Edit ${w.form}`} className="cursor-pointer rounded p-1.5 text-muted-foreground hover:text-foreground" onClick={() => setEditing({ id: w.id, draft: toDraft(w) })}><Pencil className="h-4 w-4" /></button>
                        <button type="button" aria-label={`Delete ${w.form}`} className="cursor-pointer rounded p-1.5 text-muted-foreground hover:text-destructive" onClick={async () => { if (await confirm({ title: `Delete “${w.form}”?`, confirmLabel: "Delete" })) remove.mutate(w.id); }}><Trash2 className="h-4 w-4" /></button>
                      </>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {confirmDialog}
    </Layout>
  );
}
