import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Library, BookOpen, FileText, FileUp, Globe, Link2, Loader2, Pencil, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { useConfirm } from "@/components/confirm-dialog";
import { fetchLibrary, libraryKey, readTextFile } from "@/lib/library";

const MAX = 150000;
const base = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");

export interface Source {
  id: number;
  kind: "text" | "pdf" | "link";
  title: string;
  url: string | null;
  chars: number;
}
export interface SourcesResponse {
  sources: Source[];
  canEdit: boolean;
}
export const sourcesKey = (languageId: number) => ["sources", languageId];
export const useSources = (languageId: number) =>
  useQuery({ queryKey: sourcesKey(languageId), queryFn: () => api<SourcesResponse>(`/languages/${languageId}/sources`) });

const ICON = { text: FileText, pdf: FileUp, link: Globe } as const;

type Step = "choose" | "edit";
type Kind = "text" | "pdf" | "link";

function AddDialog({ languageId, mode, isPublic, onClose }: { languageId: number; mode: Kind | "file"; isPublic: boolean; onClose: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>(mode === "text" ? "edit" : "choose");
  const [kind, setKind] = useState<Kind>(mode === "file" ? "text" : mode);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const fail = (e: unknown) => toast({ title: e instanceof Error ? e.message : "Something went wrong", variant: "destructive" });

  const needsCheck = kind !== "text";

  const fetchLink = async () => {
    setBusy(true);
    try {
      const r = await api<{ url: string; title: string; text: string; truncated: boolean }>(`/languages/${languageId}/sources/preview-link`, {
        method: "POST",
        body: { url },
      });
      setUrl(r.url);
      setTitle(r.title);
      setText(r.text);
      setNote(r.truncated ? "The page was long, so only the first part is shown." : null);
      setKind("link");
      setStep("edit");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      if (isPdf) {
        if (file.size > 15 * 1024 * 1024) throw new Error("That PDF is larger than 15 MB.");
        const res = await fetch(`${base}/api/languages/${languageId}/sources/extract-pdf`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/pdf" },
          body: file,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error((data as { error?: string }).error ?? "Could not read that PDF.");
        setKind("pdf");
        setText(data.text);
        setNote(
          `Text extracted from ${data.pages} page${data.pages === 1 ? "" : "s"}.` +
            (data.truncated ? " It was long, so only the first part is kept." : "") +
            " Extraction can garble tables and unusual letters, so look it over.",
        );
      } else {
        if (file.size > MAX * 4) throw new Error("That file is too large (about 150,000 characters at most).");
        setKind("text");
        setText((await readTextFile(file)).slice(0, MAX));
        setNote(null);
      }
      setTitle(file.name.replace(/\.[^.]+$/, ""));
      setStep("edit");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const save = useMutation({
    mutationFn: () => api(`/languages/${languageId}/sources`, { method: "POST", body: { kind, title, url: kind === "link" ? url : undefined, content: text } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: sourcesKey(languageId) });
      toast({ title: "Reference added" });
      onClose();
    },
    onError: fail,
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "link" ? "Add a web page" : mode === "file" ? "Add a file" : "Write or paste text"}
          </DialogTitle>
          <DialogDescription>
            {step === "choose" ? (mode === "link" ? "We'll fetch the page's text so you can check it before it is saved." : "PDF, .txt or .md.") : "Check the text, then save."}
          </DialogDescription>
        </DialogHeader>

        {step === "choose" && mode === "link" && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (url.trim()) void fetchLink();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="src-url">Web address</Label>
              <Input id="src-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/my-language-grammar" inputMode="url" autoFocus />
            </div>
            <p className="flex gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Only add pages you trust. You will see the text before anything is saved, but web pages can contain misleading content or hidden instructions aimed at AI tools.</span>
            </p>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={busy || !url.trim()}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Fetch page
              </Button>
            </DialogFooter>
          </form>
        )}

        {step === "choose" && mode === "file" && (
          <div className="space-y-3">
            <input ref={fileRef} type="file" accept=".pdf,.txt,.md,.markdown,application/pdf,text/plain,text/markdown" className="hidden" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
            <Button type="button" variant="outline" className="h-24 w-full border-dashed" onClick={() => fileRef.current?.click()} disabled={busy}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileUp className="mr-2 h-4 w-4" />}
              {busy ? "Reading…" : "Choose a PDF, .txt or .md file"}
            </Button>
            <p className="text-xs text-muted-foreground">PDFs need real text. Scans (pictures of pages) are not supported.</p>
          </div>
        )}

        {step === "edit" && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="src-title">Title</Label>
              <Input id="src-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
            </div>
            {kind === "link" && <p className="truncate text-xs text-muted-foreground">Source: {url}</p>}
            {note && <p className="text-xs text-muted-foreground">{note}</p>}
            <div className="space-y-1.5">
              <Label htmlFor="src-text">Text</Label>
              <Textarea id="src-text" value={text} onChange={(e) => setText(e.target.value)} rows={12} className="font-mono text-sm" placeholder="Paste text here" />
              <p className={text.length > MAX ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{text.length.toLocaleString()} / {MAX.toLocaleString()}</p>
            </div>
            {isPublic && (
              <p className="text-xs text-muted-foreground">This language is public, so visitors will be able to read this text. Only add material you have the right to share.</p>
            )}
            {needsCheck && (
              <label className="flex cursor-pointer items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                <Checkbox checked={checked} onCheckedChange={(v) => setChecked(v === true)} className="mt-0.5" />
                <span>I have read this text and it is what I want to add. I understand it may be shown to visitors and sent to AI helpers.</span>
              </label>
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
              <Button type="button" disabled={save.isPending || !title.trim() || !text.trim() || text.length > MAX || (needsCheck && !checked)} onClick={() => save.mutate()}>
                {save.isPending ? "Saving…" : "Add reference"}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditDialog({ languageId, s, onClose }: { languageId: number; s: Source; onClose: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [title, setTitle] = useState(s.title);
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    api<{ content: string }>(`/languages/${languageId}/sources/${s.id}`).then((r) => setText(r.content), () => setText(""));
  }, [languageId, s.id]);
  const save = useMutation({
    mutationFn: () => api(`/languages/${languageId}/sources/${s.id}`, { method: "PATCH", body: { title, content: text } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: sourcesKey(languageId) });
      toast({ title: "Saved" });
      onClose();
    },
    onError: (e) => toast({ title: e instanceof Error ? e.message : "Could not save", variant: "destructive" }),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit reference</DialogTitle>
          <DialogDescription>Change the title or fix the text.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="edit-title">Title</Label>
            <Input id="edit-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-text">Text</Label>
            <Textarea id="edit-text" value={text ?? "Loading…"} disabled={text === null} onChange={(e) => setText(e.target.value)} rows={14} className="font-mono text-sm" />
            <p className={(text?.length ?? 0) > MAX ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{(text?.length ?? 0).toLocaleString()} / {MAX.toLocaleString()}</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || text === null || !title.trim() || !text.trim() || text.length > MAX}>
            {save.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SourceRow({ languageId, s, canEdit }: { languageId: number; s: Source; canEdit: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const Icon = ICON[s.kind];
  const del = useMutation({
    mutationFn: () => api(`/languages/${languageId}/sources/${s.id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: sourcesKey(languageId) }),
    onError: () => toast({ title: "Could not remove it", variant: "destructive" }),
  });
  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && content === null) {
      try {
        setContent((await api<{ content: string }>(`/languages/${languageId}/sources/${s.id}`)).content);
      } catch {
        setContent("Could not load this text.");
      }
    }
  };
  return (
    <li className="rounded-lg border bg-card">
      <div className="flex items-center gap-3 p-3">
        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
        <button type="button" onClick={toggle} className="min-w-0 flex-1 cursor-pointer text-left">
          <span className="block truncate text-sm font-medium">{s.title}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {s.kind === "link" && s.url ? s.url : s.kind === "pdf" ? "PDF" : "Text"} · {s.chars.toLocaleString()} characters
          </span>
        </button>
        {s.kind === "link" && s.url && (
          <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="text-muted-foreground hover:text-foreground" title="Open the original page (new tab)" onClick={async (e) => { e.preventDefault(); if (await confirm({ title: "Open this page in a new tab?", description: `${s.url} \u2014 only continue if you trust this site.`, confirmLabel: "Open" })) window.open(s.url!, "_blank", "noopener,noreferrer"); }}>
            <Link2 className="h-4 w-4" />
          </a>
        )}
        {canEdit && (
          <button type="button" aria-label={`Edit ${s.title}`} title="Edit" className="cursor-pointer text-muted-foreground hover:text-foreground" onClick={() => { setEditing(true); setContent(null); setOpen(false); }}>
            <Pencil className="h-4 w-4" />
          </button>
        )}
        {canEdit && (
          <button type="button" aria-label={`Remove ${s.title}`} className="cursor-pointer text-muted-foreground hover:text-destructive" onClick={async () => { if (await confirm({ title: `Remove “${s.title}”?`, description: "The text is no longer used for AI help. Your library copy, if any, stays.", confirmLabel: "Remove" })) del.mutate(); }}>
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
      {editing && <EditDialog languageId={languageId} s={s} onClose={() => setEditing(false)} />}
      {confirmDialog}
      {open && (
        <pre className="mx-3 mb-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-md bg-muted/50 p-3 font-sans text-sm">{content ?? "Loading…"}</pre>
      )}
    </li>
  );
}

/** Extra references (text, PDF, web pages) shown inside the language's reference card. */
export function LanguageSources({ languageId, isOwner, isPublic, extra }: { languageId: number; isOwner: boolean; isPublic: boolean; extra?: React.ReactNode }) {
  const { data } = useSources(languageId);
  const [adding, setAdding] = useState<Kind | "file" | null>(null);
  const [fromLibrary, setFromLibrary] = useState(false);
  const sources = data?.sources ?? [];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <BookOpen className="h-4 w-4 text-primary" /> References
          <span className="text-xs font-normal text-muted-foreground">grammar, dictionary, papers and notes</span>
        </h2>
        <div className="flex gap-2">
          {extra}
          {isOwner && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline"><Plus className="mr-2 h-4 w-4" />Add</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setAdding("text")}><FileText className="mr-2 h-4 w-4" />Write or paste text</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setAdding("file")}><FileUp className="mr-2 h-4 w-4" />PDF or text file</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setAdding("link")}><Globe className="mr-2 h-4 w-4" />Web page</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setFromLibrary(true)}><Library className="mr-2 h-4 w-4" />From your library</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
      {sources.length === 0 ? (
        <p className="text-sm text-muted-foreground">Add your grammar, dictionary or notes: type or paste them, or upload a PDF or save a web page. Visitors can read them, and AI help (if you turn it on) uses all of them.</p>
      ) : (
        <ul className="space-y-2">
          {sources.map((s) => <SourceRow key={s.id} languageId={languageId} s={s} canEdit={isOwner} />)}
        </ul>
      )}
      {fromLibrary && <LibraryPicker languageId={languageId} onClose={() => setFromLibrary(false)} />}
      {adding && <AddDialog languageId={languageId} mode={adding} isPublic={isPublic} onClose={() => setAdding(null)} />}
    </div>
  );
}


/** Pick notes, links and PDFs from the personal library and add them as references. */
function LibraryPicker({ languageId, onClose }: { languageId: number; onClose: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: libraryKey, queryFn: fetchLibrary });
  const usable = (data?.items ?? []).filter((i) => i.saved && i.id !== null && i.chars > 0);
  const add = useMutation({
    mutationFn: (id: number) => api(`/library/${id}/to-reference`, { method: "POST", body: { languageId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: sourcesKey(languageId) });
      toast({ title: "Reference added" });
      onClose();
    },
    onError: (e) => toast({ title: e instanceof Error ? e.message : "Could not add it", variant: "destructive" }),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add from your library</DialogTitle>
          <DialogDescription>Notes, saved web pages and PDFs with readable text.</DialogDescription>
        </DialogHeader>
        <div className="max-h-80 space-y-1 overflow-y-auto">
          {isLoading && <p className="py-6 text-center text-sm text-muted-foreground">Loading&hellip;</p>}
          {!isLoading && usable.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">Nothing here yet. Add notes, links or PDFs on the Library page first.</p>
          )}
          {usable.map((i) => (
            <button
              key={i.key}
              type="button"
              disabled={add.isPending}
              onClick={() => add.mutate(i.id!)}
              className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm hover:bg-secondary"
            >
              <span className="min-w-0 truncate font-medium">{i.title}</span>
              <span className="shrink-0 text-xs capitalize text-muted-foreground">{i.kind}</span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
