import { useConfirm } from "@/components/confirm-dialog";
import { NewQuestionButton } from "@/components/new-question-dialog";
import { Layout } from "@/components/layout";
import { QueryError } from "@/components/query-error";
import { Link, useLocation } from "wouter";
import { 
  useListQuestions, 
  getListQuestionsQueryKey,
  getListLanguagesQueryKey,
  getGetDueCardsQueryKey,
  useDeleteQuestion,
  useListLanguages,
  useCopyQuestion,
} from "@workspace/api-client-react";
import { useAuth } from "@workspace/auth-web";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Plus, 
  Search, 
  MoreVertical, 
  Pencil, 
  Trash2,
  Star,
  Trash,
  Copy,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { useEffect, useState } from "react";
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

function useDeleteAllQuestions() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async () => {
      const base = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
      const response = await fetch(`${base}/api/questions`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not delete your questions.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
      queryClient.invalidateQueries({ queryKey: getGetDueCardsQueryKey() });
    },
    onError: () => toast({ title: "Could not delete your questions", variant: "destructive" }),
  });
}

export default function QuestionsList() {
  const [, setLocation] = useLocation();
  const { user, isAuthenticated, login } = useAuth();
  const [search, setSearch] = useState("");
  const [selectedLanguageId, setSelectedLanguageId] = useState<number | null>(null);
  const [showDeleteAll, setShowDeleteAll] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const userCacheScope = user?.id ?? "anonymous";
  useEffect(() => {
    setSelectedLanguageId(null);
  }, [userCacheScope]);
  const { data: languages } = useListLanguages({
    query: {
      queryKey: [...getListLanguagesQueryKey(), userCacheScope],
      refetchOnMount: "always",
    },
  });

  const listParams = selectedLanguageId ? { languageId: selectedLanguageId } : {};
  const { data: questions, isLoading, isError, refetch } = useListQuestions(
    listParams,
    { query: { queryKey: [...getListQuestionsQueryKey(listParams), userCacheScope], refetchOnMount: "always" } }
  );

  const deleteQuestion = useDeleteQuestion();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const toggleStar = useToggleStar();
  const deleteAll = useDeleteAllQuestions();
  const copyQuestion = useCopyQuestion();

  const personalQuestions = questions?.filter((question) => question.ownerId !== null) ?? [];
  const sharedQuestions = questions?.filter((question) => question.ownerId === null) ?? [];

  const handleDelete = async (id: number) => {
    if (!(await confirm({ title: "Delete this question?", description: "Its review history is deleted too." }))) return;
    deleteQuestion.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListLanguagesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDueCardsQueryKey() });
        toast({ title: "Question deleted" });
      }
    });
  };

  const handleDeleteAll = () => {
    deleteAll.mutate(undefined, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListLanguagesQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDueCardsQueryKey() });
        toast({ title: "Your personal questions were deleted", variant: "destructive" });
        setShowDeleteAll(false);
      }
    });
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
          queryClient.invalidateQueries({ queryKey: getListLanguagesQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetDueCardsQueryKey() });
          toast({ title: "Question copied to your workspace" });
        },
        onError: (error) => {
          if ((error as { status?: number }).status === 401) {
            login(`${window.location.pathname}${window.location.search}`);
            return;
          }
          toast({ title: "Could not copy this question", variant: "destructive" });
        },
      },
    );
  };

  const filteredQuestions = questions?.filter(q => 
    q.prompt.toLowerCase().includes(search.toLowerCase()) ||
    q.tags.some(t => t.toLowerCase().includes(search.toLowerCase()))
  );
  const renderQuestionCards = (items: NonNullable<typeof filteredQuestions>) =>
    items.map((q) => {
      const isStarred = q.starred;
      const isPersonal = q.ownerId !== null;
      return (
        <Card key={q.id} className="group hover:border-primary/50 transition-colors shadow-sm overflow-hidden flex flex-col sm:flex-row">
          <div className="p-4 sm:p-5 flex-1 flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-2">
              <Badge variant="secondary" className="bg-primary/10 text-primary hover:bg-primary/20 border-transparent font-medium">
                {q.type.replace("_", " ")}
              </Badge>
              {!isPersonal && <Badge variant="outline">Shared</Badge>}
              {isStarred && (
                <Badge variant="outline" className="border-yellow-400/60 bg-yellow-50 dark:bg-yellow-950/50 text-yellow-700 dark:text-yellow-300 font-normal">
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
              {isAuthenticated && (
                <Button aria-label={isStarred ? "Unstar question" : "Star question"}
                  variant="ghost"
                  size="icon"
                  title={isStarred ? "Unstar" : "Star this question"}
                  className={cn(
                    "opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity",
                    isStarred && "opacity-100 text-yellow-500 hover:text-yellow-600",
                  )}
                  onClick={() => toggleStar.mutate({ id: q.id, starred: !isStarred })}
                >
                  <Star className={cn("h-4 w-4", isStarred && "fill-yellow-400 stroke-yellow-500")} />
                </Button>
              )}
              {isPersonal ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button aria-label="More actions" variant="ghost" size="icon" className="opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setLocation(`/questions/${q.id}/edit`)}>
                      <Pencil className="mr-2 h-4 w-4" /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => handleDelete(q.id)}>
                      <Trash2 className="mr-2 h-4 w-4" /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Button variant="outline" size="sm" onClick={() => handleCopyQuestion(q.id)} disabled={copyQuestion.isPending}>
                  <Copy className="mr-2 h-4 w-4" /> Copy
                </Button>
              )}
            </div>
          </div>
        </Card>
      );
    });

  return (
    <Layout>
      <div className="space-y-6 animate-in fade-in duration-500">
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="font-serif text-3xl font-bold tracking-tight text-foreground">Questions</h1>
            <p className="text-muted-foreground mt-1">Manage your vocabulary and grammar drills.</p>
          </div>
          <div className="flex items-center gap-2">
            {isAuthenticated && personalQuestions.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                className="text-destructive border-destructive/40 hover:bg-destructive/10"
                onClick={() => setShowDeleteAll(true)}
              >
                <Trash className="mr-2 h-4 w-4" /> Delete Mine
              </Button>
            )}
            <NewQuestionButton languageId={selectedLanguageId} className="shadow-sm" />
          </div>
        </header>

        {languages && languages.length > 0 && (
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-sm text-muted-foreground mr-1">Language:</span>
            <Badge
              variant={selectedLanguageId === null ? "default" : "outline"}
              className="cursor-pointer transition-colors px-3 py-1"
              onClick={() => setSelectedLanguageId(null)}
            >
              All
            </Badge>
            {languages.map((lang) => (
              <Badge
                key={lang.id}
                variant={selectedLanguageId === lang.id ? "default" : "outline"}
                className={cn(
                  "cursor-pointer transition-colors px-3 py-1",
                  selectedLanguageId === lang.id ? "bg-primary text-primary-foreground" : "hover:bg-secondary"
                )}
                onClick={() => setSelectedLanguageId(lang.id)}
              >
                {lang.name}
              </Badge>
            ))}
          </div>
        )}

        <div className="flex items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input 
              placeholder="Search questions or tags..." 
              className="pl-9 bg-card shadow-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {isError ? (
          <QueryError what="your questions" onRetry={() => refetch()} />
        ) : isLoading ? (
          <div className="grid gap-3">
            {Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-lg" />)}
          </div>
        ) : filteredQuestions?.length === 0 ? (
            <div className="text-center py-12 px-4 border border-dashed rounded-lg bg-card/50">
              <div className="bg-secondary/50 w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4">
                <Search className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-medium text-foreground mb-1">No questions found</h3>
              <p className="text-muted-foreground mb-4">
                {search ? "No questions match your search." : "No visible questions yet. Create a personal question or add one to your workspace."}
              </p>
              {!search && (
                <NewQuestionButton variant="outline">Create your first question</NewQuestionButton>
              )}
            </div>
        ) : (
          <div className="space-y-8">
            <section className="space-y-3">
              <div>
                <h2 className="text-xl font-semibold">Your workspace</h2>
                <p className="text-sm text-muted-foreground">Personal questions are visible only to you.</p>
              </div>
              {personalQuestions.length ? (
                <div className="grid gap-3">{renderQuestionCards(personalQuestions.filter((q) =>
                  q.prompt.toLowerCase().includes(search.toLowerCase()) ||
                  q.tags.some((tag) => tag.toLowerCase().includes(search.toLowerCase()))
                ))}</div>
              ) : <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">No personal questions match this search.</p>}
            </section>
            <section className="space-y-3">
              <div>
                <h2 className="text-xl font-semibold">Shared collection</h2>
                <p className="text-sm text-muted-foreground">Shared questions are read-only. Copy one to edit it in your workspace.</p>
              </div>
              {sharedQuestions.length ? (
                <div className="grid gap-3">{renderQuestionCards(sharedQuestions.filter((q) =>
                  q.prompt.toLowerCase().includes(search.toLowerCase()) ||
                  q.tags.some((tag) => tag.toLowerCase().includes(search.toLowerCase()))
                ))}</div>
              ) : <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">No shared questions match this search.</p>}
            </section>
          </div>
        )}
      </div>

      <AlertDialog open={showDeleteAll} onOpenChange={setShowDeleteAll}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your personal questions?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes {personalQuestions.length} of your questions and their practice history. Shared questions are not affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDeleteAll}
              disabled={deleteAll.isPending}
            >
              {deleteAll.isPending ? "Deleting..." : "Delete all"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {confirmDialog}
    </Layout>
  );
}
