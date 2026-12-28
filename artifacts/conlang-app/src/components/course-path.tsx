import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { CheckCircle2, Lock, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

export interface CourseUnit {
  name: string;
  total: number;
  attempted: number;
  known: number;
  unlocked: boolean;
  needs: string | null;
}
export interface CourseResponse {
  mode: "off" | "completion" | "accuracy";
  units: CourseUnit[];
}

export const courseKey = (languageId: number, userId?: string) => ["course", languageId, userId];
export const useCourse = (languageId: number, userId: string | undefined, enabled: boolean) =>
  useQuery({
    queryKey: courseKey(languageId, userId),
    queryFn: () => api<CourseResponse>(`/languages/${languageId}/course`),
    enabled,
    refetchOnMount: "always",
  });

/** The units of a language as a path: finished, open, or locked behind the one before. */
export function CoursePath({ languageId, course }: { languageId: number; course: CourseResponse }) {
  if (course.mode === "off" || course.units.length === 0) return null;
  const rule = course.mode === "completion" ? "Answer every question in a unit to open the next." : "Get 80% of a unit right to open the next.";
  const done = (u: CourseUnit) => (course.mode === "completion" ? u.attempted >= u.total : u.known >= Math.ceil(u.total * 0.8));
  const finished = course.units.filter((u) => u.unlocked && done(u)).length;

  return (
    <section aria-labelledby="course-heading" className="space-y-3 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="course-heading" className="font-semibold">Course path</h2>
        <p className="text-sm text-muted-foreground">{finished} of {course.units.length} units finished. {rule}</p>
      </div>
      <ol className="space-y-2">
        {course.units.map((u) => {
          const isDone = u.unlocked && done(u);
          const pct = u.total ? Math.round((u.known / u.total) * 100) : 0;
          return (
            <li key={u.name} className={cn("flex items-center gap-3 rounded-lg border p-3", !u.unlocked && "bg-muted/40 text-muted-foreground")}>
              <span aria-hidden="true" className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", isDone ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : u.unlocked ? "bg-primary/15 text-primary" : "bg-muted")}>
                {isDone ? <CheckCircle2 className="h-4 w-4" /> : u.unlocked ? <Play className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{u.name}{!u.unlocked && <span className="sr-only"> (locked)</span>}</p>
                {u.unlocked ? (
                  <div className="mt-1.5 flex items-center gap-2">
                    <Progress value={pct} className="h-1.5 flex-1" aria-label={`${u.name} progress`} />
                    <span className="shrink-0 text-xs text-muted-foreground">{u.known}/{u.total} known</span>
                  </div>
                ) : (
                  <p className="mt-0.5 text-xs">{u.needs}</p>
                )}
              </div>
              {u.unlocked && (
                <Button asChild size="sm" variant={isDone ? "outline" : "default"} className="shrink-0">
                  <Link href={`/practice?languageId=${languageId}&unit=${encodeURIComponent(u.name)}`}>{isDone ? "Review" : "Practise"}</Link>
                </Button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
