import { Link } from "wouter";
import { getGetWeeklySummaryQueryKey, useGetWeeklySummary } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { browserTimeZone } from "@/components/daily-goal";
import { ArrowDown, ArrowUp, Minus, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

function Delta({ now, before, suffix = "" }: { now: number; before: number; suffix?: string }) {
  const diff = now - before;
  if (diff === 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground">
        <Minus className="h-3 w-3" /> same as last week
      </span>
    );
  }
  const up = diff > 0;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs", up ? "text-hue-sage" : "text-muted-foreground")}>
      {up ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
      {Math.abs(diff)}{suffix} vs last week
    </span>
  );
}

/** Level, XP and the last 7 days compared with the 7 before. */
export function WeeklySummary({ userId }: { userId: string }) {
  const params = { tz: browserTimeZone() };
  const { data, isLoading } = useGetWeeklySummary(params, {
    query: { queryKey: [...getGetWeeklySummaryQueryKey(params), userId], refetchOnMount: "always" },
  });

  if (isLoading || !data) return <Skeleton className="h-56 w-full rounded-xl" />;

  const { thisWeek, lastWeek, hardest, level } = data;
  const pct = Math.min(100, Math.round((level.xpIntoLevel / level.xpForNextLevel) * 100));

  return (
    <Card className="rings-corner shadow-sm">
      <CardContent className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-hue-lavender text-xl font-bold text-primary-foreground shadow-md">
              {level.level}
            </div>
            <div>
              <div className="flex items-center gap-1.5 font-semibold">
                <Sparkles className="h-4 w-4 text-primary" /> Level {level.level}
              </div>
              <div className="text-xs text-muted-foreground">{level.totalXp} XP total</div>
            </div>
          </div>
          <div className="flex-1">
            <div
              className="h-2.5 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progress to the next level"
            >
              <div className="h-full rounded-full bg-gradient-to-r from-primary to-hue-lavender/80 transition-all duration-700" style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {level.xpForNextLevel - level.xpIntoLevel} XP to level {level.level + 1}
            </div>
          </div>
        </div>

        <div>
          <h2 className="mb-3 font-semibold">Last 7 days</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg bg-secondary/50 p-3">
              <div className="text-2xl font-bold">{thisWeek.answers}</div>
              <div className="text-xs text-muted-foreground">answers</div>
              <Delta now={thisWeek.answers} before={lastWeek.answers} />
            </div>
            <div className="rounded-lg bg-secondary/50 p-3">
              <div className="text-2xl font-bold">{thisWeek.answers > 0 ? `${thisWeek.accuracy}%` : "–"}</div>
              <div className="text-xs text-muted-foreground">accuracy</div>
              {thisWeek.answers > 0 && lastWeek.answers > 0 && (
                <Delta now={thisWeek.accuracy} before={lastWeek.accuracy} suffix=" pts" />
              )}
            </div>
            <div className="rounded-lg bg-secondary/50 p-3">
              <div className="text-2xl font-bold">{thisWeek.activeDays}<span className="text-base font-medium text-muted-foreground"> / 7</span></div>
              <div className="text-xs text-muted-foreground">days practiced</div>
              <Delta now={thisWeek.activeDays} before={lastWeek.activeDays} />
            </div>
            <div className="rounded-lg bg-secondary/50 p-3">
              <div className="text-2xl font-bold">+{thisWeek.xp}</div>
              <div className="text-xs text-muted-foreground">XP earned</div>
              <Delta now={thisWeek.xp} before={lastWeek.xp} />
            </div>
          </div>
        </div>

        {hardest.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-medium">Missed most this week</h3>
            <ul className="divide-y divide-border/60 rounded-lg border text-sm">
              {hardest.map((card) => (
                <li key={card.questionId} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="min-w-0 truncate font-medium">{card.prompt}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {card.languageName && card.languageId ? (
                      <Link href={`/languages/${card.languageId}`} className="mr-2 hover:text-primary hover:underline">
                        {card.languageName}
                      </Link>
                    ) : null}
                    {card.misses}× missed
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
