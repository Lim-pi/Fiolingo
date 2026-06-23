import { Layout } from "@/components/layout";
import { Link, useLocation } from "wouter";
import { 
  useListQuestions, 
  getListQuestionsQueryKey,
  useDeleteQuestion
} from "@workspace/api-client-react";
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
  ListFilter
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

export default function QuestionsList() {
  const [, setLocation] = useLocation();
  const [search, setSearch] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const { data: questions, isLoading } = useListQuestions(
    {},
    { query: { queryKey: getListQuestionsQueryKey() } }
  );

  const deleteQuestion = useDeleteQuestion();

  const handleDelete = (id: number) => {
    if (confirm("Are you sure you want to delete this question?")) {
      deleteQuestion.mutate({ id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListQuestionsQueryKey() });
          toast({
            title: "Question deleted",
            description: "The question has been removed from your collection."
          });
        }
      });
    }
  };

  const filteredQuestions = questions?.filter(q => 
    q.prompt.toLowerCase().includes(search.toLowerCase()) ||
    q.tags.some(t => t.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <Layout>
      <div className="space-y-6 animate-in fade-in duration-500">
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">Questions</h1>
            <p className="text-muted-foreground mt-1">Manage your vocabulary and grammar drills.</p>
          </div>
          <Link href="/questions/new">
            <Button className="shadow-sm">
              <Plus className="mr-2 h-4 w-4" />
              New Question
            </Button>
          </Link>
        </header>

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
          <Button variant="outline" size="icon" className="bg-card shadow-sm">
            <ListFilter className="h-4 w-4" />
          </Button>
        </div>

        <div className="grid gap-3">
          {isLoading ? (
            Array(5).fill(0).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-lg" />
            ))
          ) : filteredQuestions?.length === 0 ? (
            <div className="text-center py-12 px-4 border border-dashed rounded-lg bg-card/50">
              <div className="bg-secondary/50 w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4">
                <Search className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-medium text-foreground mb-1">No questions found</h3>
              <p className="text-muted-foreground mb-4">
                {search ? "No questions match your search criteria." : "Your collection is empty. Start adding questions."}
              </p>
              {!search && (
                <Link href="/questions/new">
                  <Button variant="outline">Create your first question</Button>
                </Link>
              )}
            </div>
          ) : (
            filteredQuestions?.map((q) => (
              <Card key={q.id} className="group hover:border-primary/50 transition-colors shadow-sm overflow-hidden flex flex-col sm:flex-row">
                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-center">
                  <div className="flex items-center gap-2 mb-2">
                    <Badge variant="secondary" className="bg-primary/10 text-primary hover:bg-primary/20 border-transparent font-medium">
                      {q.type.replace('_', ' ')}
                    </Badge>
                    {q.tags.map(tag => (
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
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => setLocation(`/questions/${q.id}/edit`)}>
                        <Pencil className="mr-2 h-4 w-4" /> Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => handleDelete(q.id)}>
                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </Layout>
  );
}
