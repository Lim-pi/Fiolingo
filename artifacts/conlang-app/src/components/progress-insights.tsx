import { Link } from "wouter";
import {
  getGetStatsInsightsQueryKey,
  getGetStatsSummaryQueryKey,
  useGetStatsInsights,
  useGetStatsSummary,
} from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { RotateCcw } from "lucide-react";
import { Illustration } from "@/components/illustration";
import { ActivityHeatmap } from "@/components/activity-heatmap";
import { browserTimeZone } from "@/components/daily-goal";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Your own practice history: streak, last two weeks and the cards you miss most. */
export function ProgressInsights({ userId }: { userId: string }) {
  const tz = browserTimeZone();
  const params = { tz };
  const { data: insights, isLoading } = useGetStatsInsights(params, {
    query: { queryKey: [...getGetStatsInsightsQueryKey(params), userId], refetchOnMount: "always" },
  });
  const { data: stats } = useGetStatsSummary(params, {
    query: { queryKey: [...getGetStatsSummaryQueryKey(params), userId] },
  });

  if (isLoading || !insights) {
    return <Skeleton className="h-64 w-full rounded-xl" />;
  }

  const peak = Math.max(1, ...insights.activity.map((d) => d.reviews));
  const weekReviews = insights.activity.slice(-7).reduce((sum, d) => sum + d.reviews, 0);

  return (
    <Card>
      <CardContent className="space-y-6 p-5 sm:p-6">
        <div>
          <h2 className="font-semibold">Your progress</h2>
          <p className="mt-1 text-sm text-muted-foreground">Only you can see this.</p>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rings-corner [--rc:hsl(var(--primary)/0.3)] overflow-hidden rounded-xl bg-gradient-to-br from-primary/15 to-grad-2/10 p-3">
            <Illustration name="flame" compact className="mx-auto mb-1 h-11 w-11" />
            <div className="bg-gradient-to-r from-primary to-grad-2 bg-clip-text text-2xl font-bold text-transparent">{stats?.streakDays ?? 0}</div>
            <div className="text-xs text-muted-foreground">day streak</div>
          </div>
          <div className="rings-corner [--rc:hsl(var(--hue-ocean)/0.3)] overflow-hidden rounded-xl bg-gradient-to-br from-hue-ocean/15 to-grad-2/10 p-3">
            <Illustration name="spark" compact className="mx-auto mb-1 h-11 w-11" />
            <div className="bg-gradient-to-r from-hue-ocean to-grad-2 bg-clip-text text-2xl font-bold text-transparent">{weekReviews}</div>
            <div className="text-xs text-muted-foreground">answers this week</div>
          </div>
          <div className="rings-corner [--rc:hsl(var(--hue-sage)/0.3)] overflow-hidden rounded-xl bg-gradient-to-br from-hue-sage/15 to-hue-ocean/10 p-3">
            <Illustration name="target" compact className="mx-auto mb-1 h-11 w-11" />
            <div className="bg-gradient-to-r from-hue-sage to-hue-ocean bg-clip-text text-2xl font-bold text-transparent">{insights.activeDays}</div>
            <div className="text-xs text-muted-foreground">days practiced</div>
          </div>
        </div>

        <div>
          <h3 className="mb-2 text-sm font-medium">Last 14 days</h3>
          <div className="flex h-24 items-end gap-1" role="img" aria-label="Answers per day over the last 14 days">
            {insights.activity.map((day) => {
              const height = day.reviews === 0 ? 4 : Math.max(10, Math.round((day.reviews / peak) * 100));
              const label = new Date(`${day.date}T00:00:00Z`).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
                timeZone: "UTC",
              });
              return (
                <div
                  key={day.date}
                  title={`${label}: ${day.reviews} answers, ${day.correct} correct`}
                  className={cn("flex-1 rounded-sm", day.reviews === 0 ? "bg-muted" : "bg-primary/80")}
                  style={{ height: `${height}%` }}
                />
              );
            })}
          </div>
        </div>

        <div>
          <h3 className="mb-2 text-sm font-medium">Last 6 months</h3>
          <ActivityHeatmap
            history={insights.history}
            today={insights.activity[insights.activity.length - 1]?.date ?? new Date().toISOString().slice(0, 10)}
          />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <h3 className="text-sm font-medium">Needs more practice</h3>
            {insights.hardest.length > 0 && (
              <Button asChild size="sm" variant="outline">
                <Link href="/practice?mistakes=true">
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Practice mistakes
                </Link>
              </Button>
            )}
          </div>
          {insights.hardest.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing yet. Words you miss show up here.</p>
          ) : (
            <ul className="divide-y divide-border/60 rounded-lg border">
              {insights.hardest.map((card) => (
                <li key={card.questionId} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{card.prompt}</div>
                    {card.languageName && (
                      <Link
                        href={`/languages/${card.languageId}`}
                        className="text-xs text-muted-foreground hover:text-primary hover:underline"
                      >
                        {card.languageName}
                      </Link>
                    )}
                  </div>
                  <div className="shrink-0 text-right text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{card.misses}</span> missed · {card.accuracy}% right
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
