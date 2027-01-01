import { useRef, useState } from "react";
import { AudioClip } from "@/components/audio-clip";
import { Illustration } from "@/components/illustration";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@workspace/auth-web";
import { useListLanguages } from "@workspace/api-client-react";
import { AudioLines, BookMarked, ExternalLink, File as FileIcon, FileText, FileUp, Globe, Image as ImageIcon, FolderInput, Folder as FolderIcon, FolderPlus, Loader2, MoreHorizontal, Pencil, Plus, Search, StickyNote, Trash2, Type } from "lucide-react";
import { Layout } from "@/components/layout";
import { QueryError } from "@/components/query-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { addFileToLibrary, fetchLibrary, fileUrl, formatSize, libraryKey, type LibraryFolder, type LibraryItem, type LibraryKind } from "@/lib/library";
import { useConfirm } from "@/components/confirm-dialog";
import { cn } from "@/lib/utils";

const FILTERS: { id: "all" | LibraryKind; label: string }[] = [
  { id: "all", label: "All" },
  { id: "note", label: "Notes" },
  { id: "link", label: "Links" },
  { id: "pdf", label: "PDFs" },
  { id: "image", label: "Images" },
  { id: "audio", label: "Audio" },
  { id: "font", label: "Fonts" },
];
const ICON: Record<LibraryKind, typeof FileText> = { note: StickyNote, link: Globe, pdf: FileText, image: ImageIcon, audio: AudioLines, font: Type, file: FileIcon };

function LinkDialog({ onClose }: { onClose: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const fail = (e: unknown) => toast({ title: e instanceof Error ? e.message : "Something went wrong", variant: "destructive" });

  const fetchPage = async () => {
    setBusy(true);
    try {
      const r = await api<{ url: string; title: string; text: string }>("/library/preview-link", { method: "POST", body: { url } });
      setUrl(r.url);
      if (!title) setTitle(r.title);
      setText(r.text);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const save = useMutation({
    mutationFn: () => api("/library", { method: "POST", body: { kind: "link", title: title.trim() || url, url, content: text } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: libraryKey });
      toast({ title: "Link saved" });
      onClose();
    },
    onError: fail,
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Save a link</DialogTitle>
          <DialogDescription>Keep the address, and optionally the page&rsquo;s text so you can use it as a reference later.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="lib-url">Web address</Label>
            <div className="flex gap-2">
              <Input id="lib-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" inputMode="url" />
              <Button type="button" variant="outline" onClick={fetchPage} disabled={busy || !/^https?:\/\//i.test(url)}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Fetch text"}
              </Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lib-ltitle">Title</Label>
            <Input id="lib-ltitle" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
          </div>
          {text && <p className="text-xs text-muted-foreground">{text.length.toLocaleString()} characters of page text will be saved. Only use pages you trust.</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || !/^https?:\/\//i.test(url)}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NoteDialog({ item, onClose }: { item: LibraryItem | null; onClose: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [title, setTitle] = useState(item?.title ?? "");
  const [text, setText] = useState("");
  const editable = !item || item.kind === "note";
  const { isLoading } = useQuery({
    queryKey: ["library-content", item?.id],
    queryFn: async () => {
      const r = await api<{ content: string }>(`/library/${item!.id}/content`);
      setText(r.content);
      return r;
    },
    enabled: !!item?.id,
    refetchOnMount: "always",
  });
  const save = useMutation({
    mutationFn: () =>
      item ? api(`/library/${item.id}`, { method: "PATCH", body: { title, content: text } }) : api("/library", { method: "POST", body: { kind: "note", title: title.trim(), content: text } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: libraryKey });
      toast({ title: "Saved" });
      onClose();
    },
    onError: (e) => toast({ title: e instanceof Error ? e.message : "Could not save", variant: "destructive" }),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{item ? (editable ? "Edit note" : item.title) : "Write a note"}</DialogTitle>
          <DialogDescription>{editable ? "Grammar notes, word lists, anything you want to keep." : "Text saved with this item."}</DialogDescription>
        </DialogHeader>
        {editable && <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" maxLength={120} aria-label="Title" />}
        <Textarea value={text} onChange={(e) => setText(e.target.value)} readOnly={!editable} rows={14} placeholder={isLoading ? "Loading\u2026" : "Write or paste text\u2026"} className="font-mono text-sm" aria-label="Text" />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{editable ? "Cancel" : "Close"}</Button>
          {editable && <Button onClick={() => save.mutate()} disabled={save.isPending || !title.trim() || !text.trim()}>Save</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function UseDialog({ item, userId, onClose }: { item: LibraryItem; userId: string | undefined; onClose: () => void }) {
  const { toast } = useToast();
  const { data: languages } = useListLanguages();
  const mine = (languages ?? []).filter((l) => l.ownerId === userId);
  const add = useMutation({
    mutationFn: (languageId: number) => api(`/library/${item.id}/to-reference`, { method: "POST", body: { languageId } }),
    onSuccess: () => {
      toast({ title: "Added to the language\u2019s references" });
      onClose();
    },
    onError: (e) => toast({ title: e instanceof Error ? e.message : "Could not add it", variant: "destructive" }),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Use &ldquo;{item.title}&rdquo; as a reference</DialogTitle>
          <DialogDescription>Pick one of your languages. A copy of the text is added to its references.</DialogDescription>
        </DialogHeader>
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {mine.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">You have no languages yet.</p>}
          {mine.map((l) => (
            <button key={l.id} type="button" disabled={add.isPending} onClick={() => add.mutate(l.id)} className="w-full cursor-pointer rounded-lg border px-3 py-2 text-left text-sm font-medium hover:bg-secondary">
              {l.name}
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function NameDialog({ title, initial, action, onSave, onClose }: { title: string; initial: string; action: string; onSave: (name: string) => Promise<void>; onClose: () => void }) {
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try { await onSave(name.trim()); onClose(); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <Input autoFocus value={name} maxLength={120} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} aria-label="Name" />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={busy || !name.trim()}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{action}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function LibraryPage() {
  const { user, isAuthenticated, isLoading: authLoading, login } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<"all" | LibraryKind>("all");
  const [needle, setNeedle] = useState(() => new URLSearchParams(window.location.search).get("q") ?? "");
  const [folder, setFolder] = useState<"all" | "none" | number>("all");
  const [naming, setNaming] = useState<null | { kind: "new-folder" } | { kind: "folder"; f: LibraryFolder } | { kind: "item"; i: LibraryItem }>(null);
  const [dialog, setDialog] = useState<"link" | "note" | null>(null);
  const [viewing, setViewing] = useState<LibraryItem | null>(null);
  const [using, setUsing] = useState<LibraryItem | null>(null);
  const [uploading, setUploading] = useState(false);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: libraryKey, queryFn: fetchLibrary, enabled: isAuthenticated, refetchOnMount: "always" });

  const remove = useMutation({
    mutationFn: (i: LibraryItem) => (i.id !== null ? api(`/library/${i.id}`, { method: "DELETE" }) : api(`/library/uploads/${i.objectPath!.split("/").pop()}`, { method: "DELETE" })),
    onSuccess: () => qc.invalidateQueries({ queryKey: libraryKey }),
    onError: (e) => toast({ title: e instanceof Error ? e.message : "Could not delete it", variant: "destructive" }),
  });

  const refresh = () => qc.invalidateQueries({ queryKey: libraryKey });
  const fail = (e: unknown) => toast({ title: e instanceof Error ? e.message : "Something went wrong", variant: "destructive" });
  /** Files uploaded elsewhere are not yet library entries; make one first so they can be renamed or filed. */
  const ensureId = async (i: LibraryItem): Promise<number> => {
    if (i.id !== null) return i.id;
    const r = await api<{ id: number }>("/library/files", { method: "POST", body: { objectPath: i.objectPath, title: i.title } });
    return r.id;
  };
  const renameItem = async (i: LibraryItem, title: string) => {
    try { const id = await ensureId(i); await api(`/library/${id}`, { method: "PATCH", body: { title } }); refresh(); } catch (e) { fail(e); throw e; }
  };
  const moveItem = async (i: LibraryItem, folderId: number | null) => {
    try { const id = await ensureId(i); await api(`/library/${id}`, { method: "PATCH", body: { folderId } }); refresh(); } catch (e) { fail(e); }
  };

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    let ok = 0;
    for (const f of Array.from(files)) {
      try {
        const note = await addFileToLibrary(f);
        ok++;
        if (note) toast({ title: note });
      } catch (e) {
        toast({ title: e instanceof Error ? e.message : `${f.name} could not be added`, variant: "destructive" });
      }
    }
    setUploading(false);
    if (ok) toast({ title: ok === 1 ? "Added to your library" : `${ok} files added` });
    qc.invalidateQueries({ queryKey: libraryKey });
  };

  if (!authLoading && !isAuthenticated) {
    return (
      <Layout>
        <div className="mx-auto max-w-md space-y-4 py-16 text-center">
          <h1 className="font-serif text-3xl font-bold">Library</h1>
          <p className="text-muted-foreground">Sign in to keep your files, links and notes in one place.</p>
          <Button onClick={() => login("/library")}>Sign in</Button>
        </div>
      </Layout>
    );
  }

  const q = needle.trim().toLowerCase();
  const folders = data?.folders ?? [];
  const inFolder = (i: LibraryItem) => folder === "all" || (folder === "none" ? i.folderId === null : i.folderId === folder);
  const items = (data?.items ?? []).filter((i) => inFolder(i) && (filter === "all" || i.kind === filter) && (!q || i.title.toLowerCase().includes(q)));
  const counts = new Map<string, number>();
  for (const i of data?.items ?? []) counts.set(i.kind, (counts.get(i.kind) ?? 0) + 1);
  const pct = data ? Math.min(100, Math.round((data.usedBytes / data.quotaBytes) * 100)) : 0;

  const open = (i: LibraryItem) => {
    if (i.kind === "link" && i.url) window.open(i.url, "_blank", "noopener,noreferrer");
    else if (i.objectPath) window.open(fileUrl(i.objectPath), "_blank", "noopener,noreferrer");
    else setViewing(i);
  };

  return (
    <Layout>
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-serif text-3xl font-bold tracking-tight">Library</h1>
            <p className="mt-2 max-w-xl text-muted-foreground">Everything you collect for your languages: notes, links, PDFs, pictures and audio. Files you add to questions show up here too.</p>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button disabled={uploading}>
                {uploading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Plus className="mr-1.5 h-4 w-4" />} Add
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => fileRef.current?.click()}><FileUp className="mr-2 h-4 w-4" />Upload files</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog("link")}><Globe className="mr-2 h-4 w-4" />Save a link</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog("note")}><StickyNote className="mr-2 h-4 w-4" />Write a note</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <input ref={fileRef} type="file" multiple className="hidden" accept=".pdf,.txt,.md,image/*,audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
        </header>

        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.filter((f) => f.id === "all" || counts.has(f.id)).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={cn("cursor-pointer rounded-full border px-3 py-1 text-sm transition-colors", filter === f.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-secondary")}
            >
              {f.label}
              {f.id !== "all" && <span className="ml-1.5 opacity-70">{counts.get(f.id)}</span>}
            </button>
          ))}
          <div className="relative ml-auto w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={needle} onChange={(e) => setNeedle(e.target.value)} placeholder="Search titles" className="pl-8" aria-label="Search library" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2" aria-label="Folders">
          <FolderIcon className="h-4 w-4 text-muted-foreground" aria-hidden />
          {([{ id: "all" as const, name: "All items" }, ...folders, ...(folders.length ? [{ id: "none" as const, name: "Not in a folder" }] : [])]).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFolder(f.id)}
              aria-pressed={folder === f.id}
              className={cn("cursor-pointer rounded-full border px-3 py-1 text-sm transition-colors", folder === f.id ? "border-foreground/60 bg-secondary font-medium" : "hover:bg-secondary")}
            >
              {f.name}
            </button>
          ))}
          <Button size="sm" variant="ghost" className="h-8 px-2 text-muted-foreground" onClick={() => setNaming({ kind: "new-folder" })}><FolderPlus className="mr-1.5 h-4 w-4" />New folder</Button>
          {typeof folder === "number" && folders.find((f) => f.id === folder) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Folder options"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={() => setNaming({ kind: "folder", f: folders.find((x) => x.id === folder)! })}><Pencil className="mr-2 h-4 w-4" />Rename folder</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive focus:bg-destructive/10 focus:text-destructive" onSelect={async () => {
                  const f = folders.find((x) => x.id === folder)!;
                  if (await confirm({ title: `Delete the folder "${f.name}"?`, description: "Its items are kept and move back to the top level." })) {
                    try { await api(`/library/folders/${f.id}`, { method: "DELETE" }); setFolder("all"); refresh(); } catch (e) { fail(e); }
                  }
                }}><Trash2 className="mr-2 h-4 w-4" />Delete folder</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {isError ? (
          <QueryError what="your library" onRetry={() => refetch()} />
        ) : isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2">{[0, 1, 2, 3].map((n) => <Skeleton key={n} className="h-24 rounded-xl" />)}</div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            <Illustration name="library" className="mb-3" />
            {data?.items.length ? "Nothing matches." : "Your library is empty. Add a PDF, a link or a note."}
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {items.map((i) => {
              const Icon = ICON[i.kind] ?? FileIcon;
              const hasText = i.saved && i.chars > 0;
              return (
                <li key={i.key} className="relative flex gap-3 rounded-2xl border bg-card/90 backdrop-blur-sm p-3">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="icon" variant="ghost" className="absolute right-1.5 top-1.5 h-7 w-7 text-muted-foreground" aria-label={`More for ${i.title}`}><MoreHorizontal className="h-4 w-4" /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setNaming({ kind: "item", i })}><Pencil className="mr-2 h-4 w-4" />Rename</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="flex items-center gap-2 text-xs font-normal text-muted-foreground"><FolderInput className="h-3.5 w-3.5" />Move to</DropdownMenuLabel>
                    {i.folderId !== null && <DropdownMenuItem onSelect={() => moveItem(i, null)}>Not in a folder</DropdownMenuItem>}
                    {folders.filter((f) => f.id !== i.folderId).map((f) => <DropdownMenuItem key={f.id} onSelect={() => moveItem(i, f.id)}>{f.name}</DropdownMenuItem>)}
                    <DropdownMenuItem onSelect={() => setNaming({ kind: "new-folder" })}><FolderPlus className="mr-2 h-4 w-4" />New folder…</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                      disabled={remove.isPending}
                      onSelect={async () => {
                        if (await confirm({ title: `Delete "${i.title}"?`, description: i.objectPath ? "If a question still uses this file, it is kept." : "This cannot be undone." })) remove.mutate(i);
                      }}
                    ><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                  <button type="button" onClick={() => open(i)} className="flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground" aria-label={`Open ${i.title}`}>
                    {i.kind === "image" && i.objectPath ? <img src={fileUrl(i.objectPath)} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Icon className="h-6 w-6" />}
                  </button>
                  <div className="min-w-0 flex-1 pr-7">
                    <button type="button" onClick={() => open(i)} className="block w-full cursor-pointer truncate text-left text-sm font-medium hover:underline">{i.title}</button>
                    <p className="truncate text-xs text-muted-foreground">
                      <span className="capitalize">{i.kind}</span>
                      {i.size ? ` \u00b7 ${formatSize(i.size)}` : ""}
                      {i.chars ? ` \u00b7 ${i.chars.toLocaleString()} characters` : ""}
                      {i.kind === "link" && i.url ? ` \u00b7 ${new URL(i.url).hostname}` : ""}
                    </p>
                    {i.kind === "audio" && i.objectPath && <div className="mt-2"><AudioClip src={fileUrl(i.objectPath)} label={i.title} compact /></div>}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      {hasText && (
                        <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setUsing(i)}>Use as reference</Button>
                      )}
                      {hasText && (
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setViewing(i)}>{i.kind === "note" ? "Edit" : "View text"}</Button>
                      )}
                      {i.kind === "link" && i.url && (
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => open(i)}><ExternalLink className="mr-1 h-3 w-3" />Open</Button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {data && (
          <div className="space-y-1.5 pt-2">
            <Progress value={pct} className="h-1.5" />
            <p className="text-xs text-muted-foreground">{formatSize(data.usedBytes)} of {formatSize(data.quotaBytes)} used. The space is free, so it is limited.</p>
          </div>
        )}
      </div>
      {dialog === "link" && <LinkDialog onClose={() => setDialog(null)} />}
      {dialog === "note" && <NoteDialog item={null} onClose={() => setDialog(null)} />}
      {viewing && <NoteDialog item={viewing} onClose={() => setViewing(null)} />}
      {naming?.kind === "new-folder" && <NameDialog title="New folder" initial="" action="Create" onClose={() => setNaming(null)} onSave={async (name) => { try { const r = await api<{ id: number }>("/library/folders", { method: "POST", body: { name } }); refresh(); setFolder(r.id); } catch (e) { fail(e); throw e; } }} />}
      {naming?.kind === "folder" && <NameDialog title="Rename folder" initial={naming.f.name} action="Save" onClose={() => setNaming(null)} onSave={async (name) => { try { await api(`/library/folders/${naming.f.id}`, { method: "PATCH", body: { name } }); refresh(); } catch (e) { fail(e); throw e; } }} />}
      {naming?.kind === "item" && <NameDialog title="Rename" initial={naming.i.title} action="Save" onClose={() => setNaming(null)} onSave={(name) => renameItem(naming.i, name)} />}
      {confirmDialog}
      {using && <UseDialog item={using} userId={user?.id} onClose={() => setUsing(null)} />}
    </Layout>
  );
}
