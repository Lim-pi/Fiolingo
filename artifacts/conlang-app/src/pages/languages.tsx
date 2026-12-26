import { Layout } from "@/components/layout";
import { QueryError } from "@/components/query-error";
import { Link, useLocation } from "wouter";
import {
  useListLanguages,
  getListLanguagesQueryKey,
  useCreateLanguage,
  useCopyLanguage,
  useUpdateLanguage,
  useDeleteLanguage,
  getListQuestionsQueryKey,
  getGetDueCardsQueryKey,
  Language,
  listQuestions,
} from "@workspace/api-client-react";
import { useAuth } from "@workspace/auth-web";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Plus,
  Search,
  MoreVertical,
  Pencil,
  Trash2,
  Globe,
  MessageSquare,
  Loader2,
  Upload,
  Copy,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useState, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { uploadToStorage } from "@/lib/upload";
import { fontTypeFor } from "@/lib/conlang-font";
import { useToast } from "@/hooks/use-toast";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { VisibilityChip } from "@/components/visibility-chip";

export default function LanguagesPage() {
  const [, setLocation] = useLocation();
  const { user, isAuthenticated, login } = useAuth();
  const [search, setSearch] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingLanguage, setEditingLanguage] = useState<Language | null>(null);
  const [deletingLanguage, setDeletingLanguage] = useState<Language | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  const [fontBusy, setFontBusy] = useState(false);
  const [formData, setFormData] = useState({ name: "", description: "", isPublic: false, specialChars: "", aiEnabled: false, nativeLanguage: "English", fontPath: "", courseMode: "off" as "off" | "completion" | "accuracy" });

  const { data: languages, isLoading, isError, refetch } = useListLanguages({
    query: {
      queryKey: [...getListLanguagesQueryKey(), user?.id ?? "anonymous"],
      refetchOnMount: "always",
    },
  });

  const createLanguage = useCreateLanguage();
  const copyLanguage = useCopyLanguage();
  const updateLanguage = useUpdateLanguage();
  const deleteLanguage = useDeleteLanguage();

  const filteredLanguages = languages?.filter(
    (l) =>
      l.name.toLowerCase().includes(search.toLowerCase()) ||
      (l.description && l.description.toLowerCase().includes(search.toLowerCase()))
  );
  const isMine = (language: Language) => !!user && language.ownerId === user.id;
  const personalLanguages = filteredLanguages?.filter(isMine) ?? [];
  const sharedLanguages = filteredLanguages?.filter((language) => !isMine(language)) ?? [];

  const handleOpenCreate = () => {
    if (!isAuthenticated) {
      login(`${window.location.pathname}${window.location.search}`);
      return;
    }
    setFormData({ name: "", description: "", isPublic: false, specialChars: "", aiEnabled: false, nativeLanguage: "English", fontPath: "", courseMode: "off" as "off" | "completion" | "accuracy" });
    setIsCreateOpen(true);
  };

  const handleOpenEdit = (lang: Language) => {
    setFormData({ name: lang.name, description: lang.description || "", isPublic: !!lang.isPublic, specialChars: lang.specialChars ?? "", aiEnabled: !!lang.aiEnabled, nativeLanguage: lang.nativeLanguage || "English", fontPath: lang.fontPath ?? "", courseMode: (lang.courseMode ?? "off") as "off" | "completion" | "accuracy" });
    setEditingLanguage(lang);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast({ title: "Name is required", variant: "destructive" });
      return;
    }

    if (editingLanguage) {
      updateLanguage.mutate(
        { id: editingLanguage.id, data: { name: formData.name.trim(), description: formData.description.trim(), isPublic: formData.isPublic, specialChars: formData.specialChars, aiEnabled: formData.aiEnabled, nativeLanguage: formData.nativeLanguage.trim() || "English", fontPath: formData.fontPath || null, courseMode: formData.courseMode } },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListLanguagesQueryKey() });
            toast({ title: "Language updated" });
            setEditingLanguage(null);
          },
          onError: () => toast({ title: "Failed to update language", variant: "destructive" }),
        }
      );
    } else {
      createLanguage.mutate(
        { data: { name: formData.name.trim(), description: formData.description.trim(), isPublic: formData.isPublic, specialChars: formData.specialChars, aiEnabled: formData.aiEnabled, nativeLanguage: formData.nativeLanguage.trim() || "English", fontPath: formData.fontPath || null, courseMode: formData.courseMode } },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListLanguagesQueryKey() });
            toast({ title: "Language created" });
            setIsCreateOpen(false);
          },
          onError: () => toast({ title: "Failed to create language", variant: "destructive" }),
        }
      );
    }
  };

  const handleDelete = () => {
    if (!deletingLanguage) return;
    deleteLanguage.mutate(
      { id: deletingLanguage.id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListLanguagesQueryKey() });
            queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
            queryClient.invalidateQueries({ queryKey: getGetDueCardsQueryKey() });
          toast({ title: "Language deleted" });
          setDeletingLanguage(null);
        },
        onError: () => toast({ title: "Failed to delete language", variant: "destructive" }),
      }
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isAuthenticated) {
      login(`${window.location.pathname}${window.location.search}`);
      e.target.value = "";
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setIsImporting(true);
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      // A single-language export, or a backup holding several languages.
      const items: { language?: { name?: string }; questions?: unknown[] }[] = Array.isArray(data?.languages) ? data.languages : [data];
      if (!items.length || items.some(i => !i?.language?.name || !Array.isArray(i?.questions))) {
        toast({ title: "Invalid file", description: "This doesn't look like a Fiolingo export.", variant: "destructive" });
        return;
      }
      const base = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
      let firstId: number | null = null;
      let questionTotal = 0;
      for (const item of items) {
        const res = await fetch(`${base}/api/languages/import`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item),
        });
        if (!res.ok) { toast({ title: "Import failed", description: `Stopped at "${item.language?.name}".`, variant: "destructive" }); break; }
        const created = await res.json();
        firstId ??= created.id;
        questionTotal += item.questions!.length;
      }
      await queryClient.invalidateQueries({ queryKey: getListLanguagesQueryKey() });
      if (firstId !== null) {
        toast({
          title: items.length === 1 ? `Imported "${items[0].language!.name}"` : `Imported ${items.length} languages`,
          description: `${questionTotal} questions added.`,
        });
        if (items.length === 1) setLocation(`/languages/${firstId}`);
      }
    } catch {
      toast({ title: "Import failed", description: "Could not parse the file.", variant: "destructive" });
    } finally {
      setIsImporting(false);
    }
  };

  const handleCopy = (lang: Language, event: React.MouseEvent) => {
    event.stopPropagation();
    if (!isAuthenticated) {
      login(`${window.location.pathname}${window.location.search}`);
      return;
    }
    copyLanguage.mutate(
      { id: lang.id },
      {
        onSuccess: async (copy) => {
          await queryClient.invalidateQueries({ queryKey: getListLanguagesQueryKey() });
          toast({ title: `Copied "${lang.name}" to your languages` });
          setLocation(`/languages/${copy.id}`);
        },
        onError: (error) => {
          if ((error as { status?: number }).status === 401) {
            login(`${window.location.pathname}${window.location.search}`);
            return;
          }
          toast({ title: "Could not copy this language", variant: "destructive" });
        },
      },
    );
  };

  const [isSuggesting, setIsSuggesting] = useState(false);

  // Find letters outside plain A-Z in the language's questions, most frequent first.
  const suggestSpecialChars = async () => {
    if (!editingLanguage) return;
    setIsSuggesting(true);
    try {
      const questions = await listQuestions({ languageId: editingLanguage.id });
      const skip = new Set(["imagePath", "imageUrl", "imageAlt", "audioPath"]);
      const counts = new Map<string, number>();
      const walk = (value: unknown, key = ""): void => {
        if (skip.has(key)) return;
        if (typeof value === "string") {
          for (const ch of value.normalize("NFC")) {
            if (/\p{L}/u.test(ch) && !/[A-Za-z]/.test(ch)) {
              const lower = ch.toLowerCase();
              counts.set(lower, (counts.get(lower) ?? 0) + 1);
            }
          }
        } else if (Array.isArray(value)) value.forEach((v) => walk(v));
        else if (value && typeof value === "object") {
          Object.entries(value).forEach(([k, v]) => walk(v, k));
        }
      };
      questions.forEach((q) => walk(q.content));
      const found = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([ch]) => ch);
      if (found.length === 0) {
        toast({ title: "No special letters found", description: "All answers use plain A-Z so far." });
        return;
      }
      const existing = formData.specialChars.split(/\s+/).filter(Boolean);
      setFormData({ ...formData, specialChars: [...new Set([...existing, ...found])].join(" ") });
      toast({ title: `Added ${found.length} letters from your questions` });
    } catch {
      toast({ title: "Could not read your questions", variant: "destructive" });
    } finally {
      setIsSuggesting(false);
    }
  };

  const isSubmitting = createLanguage.isPending || updateLanguage.isPending;
  const renderLanguageCards = (items: Language[]) => (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {items.map((lang) => (
        <Card
          key={lang.id}
          className="group hover:border-primary/50 transition-all duration-200 shadow-sm overflow-hidden flex flex-col hover:shadow-md cursor-pointer"
          onClick={() => setLocation(`/languages/${lang.id}`)}
        >
          <div className="p-5 flex-1 flex flex-col">
            <div className="flex justify-between items-start mb-2">
              <div>
                <h3 className="font-serif text-xl font-semibold text-foreground group-hover:text-primary transition-colors">
                  {lang.name}
                </h3>
                <div className="mt-1.5">
                  {lang.ownerId === null ? (
                    <VisibilityChip kind="shared" />
                  ) : isMine(lang) ? (
                    <VisibilityChip kind={lang.isPublic ? "public" : lang.shareWithFriends ? "friends" : "private"} />
                  ) : (
                    <VisibilityChip kind={lang.isPublic ? "public" : "friends"} label={lang.isPublic ? undefined : "Shared by a friend"} />
                  )}
                </div>
              </div>
              {isMine(lang) ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button aria-label="More actions"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 -mr-2 -mt-2 opacity-0 group-hover:opacity-100 transition-opacity focus:opacity-100"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()}>
                    <DropdownMenuItem onClick={() => handleOpenEdit(lang)}>
                      <Pencil className="mr-2 h-4 w-4" /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => setDeletingLanguage(lang)}
                    >
                      <Trash2 className="mr-2 h-4 w-4" /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={(event) => handleCopy(lang, event)}
                  disabled={copyLanguage.isPending}
                >
                  <Copy className="mr-2 h-4 w-4" />
                  Copy
                </Button>
              )}
            </div>
            {lang.description && (
              <p className="text-sm text-muted-foreground line-clamp-2 mb-4 flex-1">
                {lang.description}
              </p>
            )}
            <div className="mt-auto pt-4 flex items-center gap-4 text-xs text-muted-foreground border-t border-border/50">
              <div className="flex items-center gap-1.5">
                <MessageSquare className="h-3.5 w-3.5" />
                <span className="font-medium text-foreground">{lang.questionCount || 0}</span> {lang.questionCount === 1 ? "question" : "questions"}
              </div>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );

  return (
    <Layout>
      <div className="space-y-6 animate-in fade-in duration-500">
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="font-serif text-3xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <Globe className="h-8 w-8 text-primary" />
              Languages
            </h1>
            <p className="text-muted-foreground mt-1">Manage your constructed languages and vocabulary groups.</p>
          </div>
          <div className="flex gap-2">
            <input
              ref={importInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={handleImportFile}
            />
            <Button variant="outline" onClick={() => importInputRef.current?.click()} disabled={isImporting}>
              {isImporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
              Import
            </Button>
            <Button className="shadow-sm" onClick={handleOpenCreate}>
              <Plus className="mr-2 h-4 w-4" />
              New Language
            </Button>
          </div>
        </header>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search languages..."
              className="pl-9 bg-card shadow-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {isError ? (
          <QueryError what="your languages" onRetry={() => refetch()} />
        ) : isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-32 w-full rounded-xl" />)}
          </div>
        ) : filteredLanguages?.length === 0 ? (
          <div className="text-center py-12 px-4 border border-dashed rounded-lg bg-card/50">
            <div className="bg-secondary/50 w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4">
              <Globe className="h-6 w-6 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-medium text-foreground mb-1">No languages found</h3>
            <p className="text-muted-foreground mb-4">
              {search ? "No languages match your search." : "Your workspace is empty. Shared languages remain available below once they match your search."}
            </p>
            {!search && (
              <Button variant="outline" onClick={handleOpenCreate}>
                Create your first language
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-8">
            <section className="space-y-3">
              <div>
                <h2 className="text-xl font-semibold">Your workspace</h2>
                <p className="text-sm text-muted-foreground">Only you can manage these. Private languages are visible only to you; public ones can be viewed and copied by anyone.</p>
              </div>
              {personalLanguages.length > 0 ? renderLanguageCards(personalLanguages) : (
                <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">
                  No personal languages yet. Create one or copy a public language to get started.
                </p>
              )}
            </section>
            <section className="space-y-3">
              <div>
                <h2 className="text-xl font-semibold">Public &amp; shared languages</h2>
                <p className="text-sm text-muted-foreground">These are read-only until you copy them to your workspace. Your copy is private.</p>
              </div>
              {sharedLanguages.length > 0 ? renderLanguageCards(sharedLanguages) : (
                <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">
                  No public languages match this search.
                </p>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Create / Edit Dialog */}
      <Dialog
        open={isCreateOpen || !!editingLanguage}
        onOpenChange={(open) => {
          if (!open) {
            setIsCreateOpen(false);
            setEditingLanguage(null);
          }
        }}
      >
        <DialogContent>
          <form onSubmit={handleSave}>
            <DialogHeader>
              <DialogTitle>{editingLanguage ? "Edit Language" : "New Language"}</DialogTitle>
              <DialogDescription>
                {editingLanguage
                  ? "Update the details for this language."
                  : "Add a new language to organize your questions."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="name">Language Name</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. High Valyrian"
                  autoFocus
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">
                  Description <span className="text-muted-foreground font-normal">(optional)</span>
                </Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Brief notes about this language's grammar or purpose..."
                  rows={3}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="nativeLanguage">Meanings are written in</Label>
                <Input
                  id="nativeLanguage"
                  value={formData.nativeLanguage}
                  maxLength={40}
                  onChange={(e) => setFormData({ ...formData, nativeLanguage: e.target.value })}
                  placeholder="English"
                />
                <p className="text-xs text-muted-foreground">The language you translate to and from. Used for hints in the question form and the vocabulary list.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="courseMode">Course path</Label>
                <select
                  id="courseMode"
                  value={formData.courseMode}
                  onChange={(e) => setFormData({ ...formData, courseMode: e.target.value as "off" | "completion" | "accuracy" })}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="off">Off: all units are open</option>
                  <option value="completion">Unlock the next unit after answering every question</option>
                  <option value="accuracy">Unlock the next unit at 80% correct</option>
                </select>
                <p className="text-xs text-muted-foreground">Units follow their names in order, so number them: &ldquo;1. Greetings&rdquo;, &ldquo;2. Family&rdquo;. Locked units stay out of your practice queue.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="fontFile">Font for your writing system (optional)</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id="fontFile"
                    type="file"
                    accept=".ttf,.otf,.woff,.woff2"
                    disabled={fontBusy}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      const type = fontTypeFor(file.name);
                      if (!type || file.size > 4 * 1024 * 1024) {
                        toast({ title: "Choose a TTF, OTF, WOFF or WOFF2 font under 4 MiB", variant: "destructive" });
                        return;
                      }
                      setFontBusy(true);
                      try {
                        const path = await uploadToStorage(file, type);
                        setFormData((f) => ({ ...f, fontPath: path }));
                      } catch (err) {
                        toast({ title: err instanceof Error ? err.message : "Upload failed", variant: "destructive" });
                      } finally {
                        setFontBusy(false);
                      }
                    }}
                  />
                  {formData.fontPath && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setFormData({ ...formData, fontPath: "" })}>
                      Remove font
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {formData.fontPath ? "Font added. Save to apply it." : "Upload a conscript font and your language's text is shown and typed in it across the app."} Only upload fonts you have the right to share if the language is public.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="specialChars">
                  Special characters <span className="text-muted-foreground font-normal">(optional)</span>
                </Label>
                <Input
                  id="specialChars"
                  value={formData.specialChars}
                  onChange={(e) => setFormData({ ...formData, specialChars: e.target.value })}
                  placeholder="e.g. ā ē ī ō ū þ ð ŋ"
                  className="text-lg"
                />
                <p className="text-xs text-muted-foreground">
                  Letters that are hard to type. They show as buttons under the answer box in practice. Separate them with spaces.
                </p>
                {editingLanguage && (
                  <Button type="button" variant="outline" size="sm" onClick={suggestSpecialChars} disabled={isSuggesting}>
                    {isSuggesting ? "Looking…" : "Add letters from my questions"}
                  </Button>
                )}
              </div>
              <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
                <div className="space-y-0.5">
                  <Label htmlFor="isPublic">Make this language public</Label>
                  <p className="text-xs text-muted-foreground">
                    {formData.isPublic
                      ? "Anyone can view this language and copy it. They get their own private copy; your original stays yours."
                      : "Only you can see this language. You can publish it later."}
                  </p>
                </div>
                <Switch
                  id="isPublic"
                  checked={formData.isPublic}
                  onCheckedChange={(checked) => setFormData({ ...formData, isPublic: checked })}
                />
              </div>
              <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
                <div className="space-y-0.5">
                  <Label htmlFor="aiEnabled">Allow AI help</Label>
                  <p className="text-xs text-muted-foreground">
                    {formData.aiEnabled
                      ? "On: when you or a visitor uses AI features here, this language's reference text and the question being asked about are sent to an AI provider (Mistral or Google, depending on the setup). On free plans they may use it to improve their products, so don't put anything personal in them."
                      : "Off: nothing from this language is ever sent to an AI service. Turn it on to get explanations and question drafts."}
                  </p>
                </div>
                <Switch
                  id="aiEnabled"
                  checked={formData.aiEnabled}
                  onCheckedChange={(checked) => setFormData({ ...formData, aiEnabled: checked })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setIsCreateOpen(false);
                  setEditingLanguage(null);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingLanguage ? "Save Changes" : "Create Language"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deletingLanguage} onOpenChange={(open) => !open && setDeletingLanguage(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deletingLanguage?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this language. Its questions will NOT be deleted, but they will be unassigned from any language.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDelete}
              disabled={deleteLanguage.isPending}
            >
              {deleteLanguage.isPending ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Layout>
  );
}
