import { LanguageShowcase } from "@/components/language-showcase";
import { LanguageTraits } from "@/components/language-traits";
import { Illustration } from "@/components/illustration";
import { questionsToAnki, questionsToCsv, saveText } from "@/lib/question-export";
import { CoursePath, useCourse } from "@/components/course-path";
import { SyncBanner } from "@/components/sync-banner";
import { UnitNotes } from "@/components/unit-notes";
import { useConfirm } from "@/components/confirm-dialog";
import { AudioLines, BookText, PenLine } from "lucide-react";
import { NewQuestionButton, NewQuestionDialog } from "@/components/new-question-dialog";
import { Layout } from "@/components/layout";
import { Link, useLocation, useParams } from "wouter";
import {
  useGetLanguage,
  getGetLanguageQueryKey,
  getListLanguagesQueryKey,
  useListQuestions,
  getListQuestionsQueryKey,
  getGetDueCardsQueryKey,
  useDeleteQuestion,
  useCopyLanguage,
  useCopyQuestion,
  useCreateQuestion,
  useGetUserProfile,
  getGetUserProfileQueryKey,
} from "@workspace/api-client-react";
import { useAuth } from "@workspace/auth-web";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { VisibilityChip } from "@/components/visibility-chip";
import { LanguageReference } from "@/components/language-reference";
import { BulkAdd } from "@/components/bulk-add";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Plus,
  Search,
  MoreVertical,
  Pencil,
  Trash2,
  Star,
  Globe,
  ArrowLeft,
  Play,
  MessageSquare,
  Download,
  Copy,
  Share2,
  ChevronDown,
  ListPlus,
  Lock,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useState } from "react";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

function useToggleStar() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ id, starred }: { id: number; starred: boolean }) => {
      const base = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
      const res = await fetch(`${base}/api/questions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ starred }),
      });
      if (!res.ok) throw new Error("Could not update this star.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDueCardsQueryKey() });
    },
    onError: () => toast({ title: "Could not update this star", variant: "destructive" }),
  });
}

export default function LanguageDetailPage() {
  const params = useParams();
  const languageId = parseInt(params.id as string, 10);
  const [, setLocation] = useLocation();
  const { user, isAuthenticated, login } = useAuth();
  const userCacheScope = user?.id ?? "anonymous";

  const [search, setSearch] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: language, isLoading: languageLoading } = useGetLanguage(languageId, {
    query: {
      enabled: !isNaN(languageId),
      queryKey: [...getGetLanguageQueryKey(languageId), userCacheScope],
      refetchOnMount: "always",
    },
  });

  const listParams = { languageId };
  const { data: questions, isLoading: questionsLoading } = useListQuestions(listParams, {
    query: {
      enabled: !isNaN(languageId),
      queryKey: [...getListQuestionsQueryKey(listParams), userCacheScope],
      refetchOnMount: "always",
    },
  });

  const authorId = language?.ownerId && language.ownerId !== user?.id ? language.ownerId : "";
  const { data: author } = useGetUserProfile(authorId, {
    query: { enabled: !!authorId, queryKey: getGetUserProfileQueryKey(authorId), retry: false },
  });

  const handleShare = async () => {
    const url = `${window.location.origin}${(import.meta.env.BASE_URL ?? "/").replace(/\/$/, "")}/languages/${languageId}`;
    try {
      if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) {
        await navigator.share({ title: language?.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast({ title: "Link copied", description: "Anyone with this link can view and copy the language." });
    } catch {
      toast({ title: "Could not copy the link", description: url, variant: "destructive" });
    }
  };

  const deleteQuestion = useDeleteQuestion();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const toggleStar = useToggleStar();
  const copyLanguage = useCopyLanguage();
  const copyQuestion = useCopyQuestion();

  const handleCopyLanguage = () => {
    if (!isAuthenticated) {
      login(`${window.location.pathname}${window.location.search}`);
      return;
    }
    copyLanguage.mutate(
      { id: languageId },
      {
        onSuccess: async (copy) => {
          await queryClient.invalidateQueries({ queryKey: getListLanguagesQueryKey() });
          queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetDueCardsQueryKey() });
          toast({ title: "Language copied to your workspace" });
          setLocation(`/languages/${copy.id}`);
        },
        onError: () => toast({ title: "Could not copy this language", variant: "destructive" }),
      },
    );
  };

  const createQuestion = useCreateQuestion();
  const handleDuplicate = (q: { type: string; prompt: string; content: Record<string, unknown>; tags: string[] }) => {
    createQuestion.mutate(
      { data: { type: q.type as never, prompt: q.prompt, content: q.content, tags: q.tags, languageId } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetLanguageQueryKey(languageId) });
          toast({ title: "Question duplicated" });
        },
        onError: () => toast({ title: "Could not duplicate", variant: "destructive" }),
      },
    );
  };

  const handleCopyQuestion = (id: number) => {
    if (!isAuthenticated) {
      login(`${window.location.pathname}${window.location.search}`);
      return;
    }
    copyQuestion.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetLanguageQueryKey(languageId) });
          queryClient.invalidateQueries({ queryKey: getGetDueCardsQueryKey() });
          toast({ title: "Question copied to your workspace" });
        },
        onError: () => toast({ title: "Could not copy this question", variant: "destructive" }),
      },
    );
  };

  const getExportFile = async () => {
    const base = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
    const res = await fetch(`${base}/api/languages/${languageId}/export`);
    if (!res.ok) throw new Error("Could not export this language.");
    const data = await res.json();
    const filename = `${(language?.name ?? "language").replace(/\s+/g, "-").toLowerCase()}.json`;
    return new File([JSON.stringify(data, null, 2)], filename, { type: "application/json" });
  };

  const downloadExportFile = (file: File) => {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExport = async () => {
    try {
      downloadExportFile(await getExportFile());
    } catch {
      toast({ title: "Export failed", variant: "destructive" });
    }
  };

  const handleDelete = async (id: number) => {
    if (!(await confirm({ title: "Delete this question?", description: "Its review history is deleted too." }))) return;
    deleteQuestion.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetLanguageQueryKey(languageId) });
          queryClient.invalidateQueries({ queryKey: getGetDueCardsQueryKey() });
          toast({ title: "Question deleted" });
        },
      }
    );
  };

  const filteredQuestions = questions
    ?.filter(
      (q) =>
        q.prompt.toLowerCase().includes(search.toLowerCase()) ||
        q.tags.some((t) => t.toLowerCase().includes(search.toLowerCase()))
    )
    // Units first (in natural order, so "2." comes before "10."), questions without a unit last.
    .sort((a, b) => {
      if (!a.unit && !b.unit) return 0;
      if (!a.unit) return 1;
      if (!b.unit) return -1;
      return a.unit.localeCompare(b.unit, undefined, { numeric: true });
    });
  const hasUnits = !!filteredQuestions?.some((q) => q.unit);
  const canPractice = !!user && (language?.ownerId === user.id || language?.ownerId === null);
  const { data: course } = useCourse(languageId, user?.id, canPractice && language?.ownerId === user?.id);
  const lockedUnits = new Set((course?.units ?? []).filter((u) => !u.unlocked).map((u) => u.name));

  if (languageLoading) {
    return (
      <Layout>
        <div className="space-y-6">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-32 w-full rounded-xl" />
          <div className="grid gap-3 pt-6">
            <Skeleton className="h-24 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        </div>
      </Layout>
    );
  }

  if (!language) {
    return (
      <Layout>
        <div className="text-center py-20">
          <Globe className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-50" />
          <h2 className="text-2xl font-bold text-foreground">Language not found</h2>
          <p className="text-muted-foreground mt-2">The language you're looking for doesn't exist.</p>
          <Button className="mt-6" onClick={() => setLocation("/languages")}>
            Back to Languages
          </Button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 animate-in fade-in duration-500">
        <Button variant="ghost" className="mb-2 -ml-4" onClick={() => setLocation("/languages")}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Languages
        </Button>

        {/* Computed inline so the page works for owned, shared and other people's public languages */}
        <Card className="rings-corner border-l-4 border-l-primary shadow-sm bg-card overflow-hidden relative">
          <div className="absolute top-0 right-0 hidden p-8 opacity-5 pointer-events-none md:block">
            <Globe className="w-48 h-48" />
          </div>
          <div className="p-6 md:p-8 relative z-10">
            <div className="flex flex-col gap-6">
              <div className="space-y-3 flex-1">
                <h1 className="text-4xl font-serif font-bold tracking-tight text-foreground">
                  {language.name}
                </h1>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {language.ownerId === null ? (
                    <VisibilityChip kind="shared" />
                  ) : language.ownerId === user?.id ? (
                    <VisibilityChip kind={language.isPublic ? "public" : "private"} />
                  ) : (
                    <VisibilityChip kind="public" />
                  )}
                  <span className="text-xs text-muted-foreground">
                    {language.ownerId === null
                      ? "Read-only source"
                      : language.ownerId === user?.id
                        ? language.isPublic
                          ? "Anyone can view and copy"
                          : "Only you can see this"
                        : "Read-only · copy it to practice"}
                  </span>
                </div>
                {author && (
                  <p className="text-sm text-muted-foreground">
                    By{" "}
                    <Link href={`/u/${author.id}`} className="font-medium text-foreground hover:text-primary hover:underline">
                      {author.displayName}
                    </Link>
                  </p>
                )}
                {language.description ? (
                  <p className="text-muted-foreground text-lg max-w-2xl">{language.description}</p>
                ) : null}
                {language.ownerId !== null && <LanguageTraits languageId={language.id} isOwner={language.ownerId === user?.id} />}
                <div className="flex items-center gap-4 pt-2">
                  <div className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground bg-secondary/50 px-3 py-1 rounded-md">
                    <MessageSquare className="h-4 w-4" />
                    <span>{language.questionCount || 0} {language.questionCount === 1 ? "question" : "questions"}</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 [&_button]:h-10">
                {(language.ownerId === null || language.ownerId === user?.id) && (
                  <Button
                    className="shadow-sm" disabled={!questions || questions.length === 0}
                    onClick={() => { try { localStorage.setItem("fiolingo.practiceLanguage", String(language.id)); } catch { /* not critical */ } setLocation("/practice"); }}
                  >
                    <Play className="mr-2 h-4 w-4" />
                    Practice
                  </Button>
                )}
                {(language.ownerId === null || language.ownerId === user?.id) && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="default" variant="outline" className="bg-background">
                        <Plus className="mr-2 h-4 w-4" />
                        Add
                        <ChevronDown className="ml-2 h-4 w-4 opacity-60" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuItem onSelect={() => setPickerOpen(true)}>
                        <Plus className="mr-2 h-4 w-4" /> Add a question
                      </DropdownMenuItem>
                      {language.ownerId === user?.id && (
                        <>
                        <DropdownMenuItem onSelect={() => setLocation(`/languages/${language.id}/words`)}>
                          <BookText className="mr-2 h-4 w-4" /> Add a dictionary word
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setBulkOpen(true)}>
                          <ListPlus className="mr-2 h-4 w-4" /> Add many words at once
                        </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                <Link href={`/languages/${language.id}/script`}>
                  <Button size="default" variant="outline" className="bg-background">
                    <PenLine className="mr-2 h-4 w-4" />
                    Writing system
                  </Button>
                </Link>
                <Link href={`/languages/${language.id}/sounds`}>
                  <Button size="default" variant="outline" className="bg-background">
                    <AudioLines className="mr-2 h-4 w-4" />
                    Sounds
                  </Button>
                </Link>
                <Link href={`/languages/${language.id}/words`}>
                  <Button size="default" variant="outline" className="bg-background">
                    <BookText className="mr-2 h-4 w-4" />
                    Dictionary
                  </Button>
                </Link>
                {language.ownerId === null && (
                  <Button
                    size="default"
                    variant="outline"
                    className="bg-background"
                    onClick={handleCopyLanguage}
                    disabled={copyLanguage.isPending}
                  >
                    <Copy className="mr-2 h-4 w-4" />
                    Copy to workspace
                  </Button>
                )}
              </div>
            </div>
          </div>
          {/* Quiet corner actions: icons only, a bit stronger on hover */}
          <div className="absolute right-3 top-3 z-20 flex gap-1 opacity-60 transition-opacity hover:opacity-100 focus-within:opacity-100">
            {language.isPublic && (
              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={handleShare} aria-label="Copy share link" title="Copy share link">
                <Share2 className="h-4 w-4" />
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Export language" title="Export">
                  <Download className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={handleExport}>Full backup (JSON)</DropdownMenuItem>
                <DropdownMenuItem disabled={!questions?.length} onSelect={() => saveText(`${language.name} questions.csv`, questionsToCsv(questions ?? []), "text/csv")}>Questions as spreadsheet (CSV)</DropdownMenuItem>
                <DropdownMenuItem disabled={!questions?.length} onSelect={() => {
                  const r = questionsToAnki(questions ?? []);
                  if (!r.count) { toast({ title: "Nothing to export", description: "Anki cards need single-answer questions (type the answer).", variant: "destructive" }); return; }
                  saveText(`${language.name} anki.txt`, r.text, "text/plain");
                  toast({ title: `${r.count} cards exported`, description: "In Anki: File → Import. Only type-the-answer questions are included." });
                }}>Anki cards (text file)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </Card>

        {language.ownerId !== null && language.ownerId !== user?.id && (
          <LanguageShowcase language={language} questions={questions ?? []} signedIn={!!user} copying={copyLanguage.isPending} onStart={handleCopyLanguage} />
        )}
        {language.ownerId === user?.id && language.sourceLanguageId != null && <SyncBanner languageId={language.id} />}
        <UnitNotes
          languageId={language.id}
          isOwner={!!user && language.ownerId === user.id}
          units={[...new Set((questions ?? []).map((q) => q.unit).filter((u): u is string => !!u))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))}
        />
        {course && <CoursePath languageId={language.id} course={course} />}

        <NewQuestionDialog open={pickerOpen} onOpenChange={setPickerOpen} languageId={language.id} />
        {language.ownerId === user?.id && (
          <BulkAdd languageId={language.id} open={bulkOpen} onOpenChange={setBulkOpen} />
        )}

        <LanguageReference
          languageId={language.id}
          isOwner={!!user && language.ownerId === user.id}
          aiEnabled={!!language.aiEnabled}
          hasQuestions={(questions?.length ?? 0) > 0}
          isPublic={!!language.isPublic}
        />

        <div className="pt-4 flex items-center justify-between gap-4">
          <h2 className="text-xl font-bold tracking-tight text-foreground">Questions</h2>
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search in this language..."
              className="pl-9 bg-card shadow-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="grid gap-3">
          {questionsLoading ? (
            Array(5)
              .fill(0)
              .map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-lg" />)
          ) : filteredQuestions?.length === 0 ? (
            <div className="text-center py-12 px-4 border border-dashed rounded-lg bg-card/50">
              <Illustration name="cards" className="mb-3" />
              <h3 className="text-lg font-medium text-foreground mb-1">{search ? "No questions found" : "No questions yet"}</h3>
              <p className="text-muted-foreground mb-4">
                {search ? "Nothing matches your search." : `Add the first question to ${language.name}.`}
              </p>
              {!search && (
                <NewQuestionButton languageId={language.id} variant="outline">Add the first question</NewQuestionButton>
              )}
            </div>
          ) : (
            filteredQuestions?.map((q, idx) => {
              const isStarred = !!(q as { starred?: boolean }).starred;
              const prevUnit = idx > 0 ? filteredQuestions[idx - 1].unit ?? null : undefined;
              const showHeader = hasUnits && (idx === 0 || (q.unit ?? null) !== prevUnit);
              return (
                <div key={q.id} className="space-y-3">
                  {showHeader && (
                    <div className="flex items-center justify-between gap-3 pt-3">
                      <h2 className="text-lg font-semibold tracking-tight">{q.unit ?? "No unit"}</h2>
                      {q.unit && canPractice && lockedUnits.has(q.unit) && (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Lock className="h-3.5 w-3.5" /> Locked</span>
                      )}
                      {q.unit && canPractice && !lockedUnits.has(q.unit) && (
                        <Link href={`/practice?languageId=${language.id}&unit=${encodeURIComponent(q.unit)}`}>
                          <Button size="sm" variant="outline" className="bg-background">
                            <Play className="mr-1.5 h-3.5 w-3.5" /> Practice unit
                          </Button>
                        </Link>
                      )}
                    </div>
                  )}
                <Card
                  className="group hover:border-primary/50 transition-colors shadow-sm overflow-hidden flex flex-col sm:flex-row"
                >
                  <div className="p-4 sm:p-5 flex-1 flex flex-col justify-center">
                    <div className="flex items-center gap-2 mb-2">
                      <Badge
                        variant="secondary"
                        className="bg-primary/10 text-primary hover:bg-primary/20 border-transparent font-medium"
                      >
                        {q.type.replace("_", " ")}
                      </Badge>
                      {q.ownerId === null && <Badge variant="outline">Shared</Badge>}
                      {isStarred && (
                        <Badge
                          variant="outline"
                          className="border-hue-sun/60 bg-hue-sun/12 text-hue-sun font-normal"
                        >
                          starred
                        </Badge>
                      )}
                      {q.tags.map((tag) => (
                        <Badge key={tag} variant="outline" className="text-muted-foreground font-normal">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                    <h3 className="font-serif text-lg font-medium text-foreground line-clamp-2">
                      {q.prompt || "[No prompt provided]"}
                    </h3>
                  </div>
                  <div className="px-4 py-3 sm:p-5 bg-secondary/20 border-t sm:border-t-0 sm:border-l border-border flex items-center justify-between sm:justify-end gap-4 min-w-[200px]">
                    <div className="text-sm">
                      <div className="text-muted-foreground">Reviews</div>
                      <div className="font-medium text-foreground">{q.progress?.reviewCount || 0}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      {isAuthenticated && (q.ownerId === null || q.ownerId === user?.id) && (
                        <Button aria-label={isStarred ? "Unstar question" : "Star question"}
                          variant="ghost"
                          size="icon"
                          title={isStarred ? "Unstar" : "Star this question"}
                          className={cn(
                            "opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity",
                            isStarred && "opacity-100 text-hue-sun hover:text-hue-sun"
                          )}
                          onClick={() => toggleStar.mutate({ id: q.id, starred: !isStarred })}
                        >
                          <Star className={cn("h-4 w-4", isStarred && "fill-hue-sun stroke-hue-sun")} />
                        </Button>
                      )}
                      {q.ownerId !== null && q.ownerId !== user?.id ? null : q.ownerId !== null ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button aria-label="More actions"
                              variant="ghost"
                              size="icon"
                              className="opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setLocation(`/questions/${q.id}/edit`)}>
                              <Pencil className="mr-2 h-4 w-4" /> Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleDuplicate(q)}>
                              <Copy className="mr-2 h-4 w-4" /> Duplicate
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => handleDelete(q.id)}
                            >
                              <Trash2 className="mr-2 h-4 w-4" /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleCopyQuestion(q.id)}
                          disabled={copyQuestion.isPending}
                        >
                          <Copy className="mr-2 h-4 w-4" /> Copy
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
                </div>
              );
            })
          )}
        </div>
      </div>
      {confirmDialog}
    </Layout>
  );
}
