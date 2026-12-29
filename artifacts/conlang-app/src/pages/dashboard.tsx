import { GettingStarted } from "@/components/getting-started";
import { Layout } from "@/components/layout";
import { QueryError } from "@/components/query-error";
import { 
  useGetStatsSummary, 
  getGetStatsSummaryQueryKey,
  useGetTagBreakdown,
  getGetTagBreakdownQueryKey,
  useListQuestions,
  getListQuestionsQueryKey
} from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Flame, BrainCircuit, Library, CheckCircle2, Target, Star, Tag, Zap, RotateCcw } from "lucide-react";
import { WeeklySummary } from "@/components/weekly-summary";
import { DailyGoalCard, browserTimeZone } from "@/components/daily-goal";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { useAuth } from "@workspace/auth-web";

export default function Dashboard() {
  const { user } = useAuth();
  const userCacheScope = user?.id ?? "anonymous";
  const { data: stats, isLoading: statsLoading, isError: statsError, refetch: refetchStats } = useGetStatsSummary(
    { tz: browserTimeZone() },
    { query: { queryKey: [...getGetStatsSummaryQueryKey({ tz: browserTimeZone() }), userCacheScope], refetchOnMount: "always" } }
  );
  
  const { data: tags, isLoading: tagsLoading } = useGetTagBreakdown(
    {},
    { query: { queryKey: [...getGetTagBreakdownQueryKey(), userCacheScope], refetchOnMount: "always" } }
  );

  const { data: questions } = useListQuestions(
    {},
    { query: { queryKey: [...getListQuestionsQueryKey(), userCacheScope], refetchOnMount: "always" } }
  );

  const starredCount = questions?.filter(q => q.starred).length ?? 0;
  const allTags = [...new Set(questions?.flatMap(q => q.tags) ?? [])];

  return (
    <Layout>
      <div className="space-y-8 animate-in fade-in duration-500">
        {statsError && <QueryError what="your stats" onRetry={() => refetchStats()} />}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-4xl font-bold tracking-tight text-foreground">Dashboard</h1>
            <p className="text-muted-foreground mt-2 text-lg">Your linguistic command center.</p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {user && (
              <Link href="/practice?mistakes=true">
                <Button size="lg" variant="outline" className="w-full sm:w-auto bg-background">
                  <RotateCcw className="mr-2 h-5 w-5" />
                  Practice mistakes
                </Button>
              </Link>
            )}
            <Link href="/practice?srs=1">
              <Button size="lg" className="w-full sm:w-auto font-semibold shadow-sm hover:shadow-md transition-shadow duration-200">
                <BrainCircuit className="mr-2 h-5 w-5" />
                Start Practice
                {stats && stats.dueToday > 0 && (
                  <span className="ml-2 rounded-full bg-primary-foreground/20 px-2 py-0.5 text-xs font-medium">
                    {stats.dueToday} due
                  </span>
                )}
              </Button>
            </Link>
          </div>
        </header>

        {/* Quick practice filters */}
        {(starredCount > 0 || allTags.length > 0) && (
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-xs text-muted-foreground font-medium uppercase tracking-wide mr-1">Quick practice:</span>
            {starredCount > 0 && (
              <Link href="/practice?starred=true">
                <Badge variant="outline" className="cursor-pointer hover:bg-primary/10 hover:text-foreground hover:border-primary/50 transition-colors py-1 px-3 text-sm gap-1.5">
                  <Star className="h-3.5 w-3.5 fill-primary/30 stroke-primary" />
                  Starred ({starredCount})
                </Badge>
              </Link>
            )}
            {allTags.map(tag => (
              <Link key={tag} href={`/practice?tag=${encodeURIComponent(tag)}`}>
                <Badge variant="outline" className="cursor-pointer hover:bg-secondary transition-colors py-1 px-3 text-sm gap-1.5">
                  <Tag className="h-3 w-3" />
                  {tag}
                </Badge>
              </Link>
            ))}
          </div>
        )}

        {statsLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[1,2,3,4].map(i => <Skeleton key={i} className="h-32 rounded-xl" />)}
          </div>
        ) : stats ? (
          <>
          {user && stats.totalQuestions === 0 && <GettingStarted />}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {user && (
              <div className="col-span-2 lg:col-span-1 [&>*]:h-full">
                <DailyGoalCard userId={user.id} />
              </div>
            )}

            {(() => {
              const today = new Date().toISOString().split("T")[0];
              const practicedToday = (stats as { practicedToday?: boolean }).practicedToday ??
                (stats.recentSessions?.some(s =>
                  s.completedAt && new Date(s.completedAt as unknown as string).toISOString().split("T")[0] === today
                ) ?? false);
              const hasStreak = stats.streakDays > 0;
              return (
                <Card className={`border-l-4 shadow-sm ${practicedToday ? "border-l-hue-sun" : hasStreak ? "border-l-hue-sun/50" : "border-l-border"}`}>
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">Streak</CardTitle>
                    <Flame className={`h-4 w-4 ${practicedToday ? "text-hue-sun" : hasStreak ? "text-hue-sun/60" : "text-muted-foreground/40"}`} />
                  </CardHeader>
                  <CardContent>
                    <div className={`text-3xl font-bold ${practicedToday ? "text-foreground" : "text-muted-foreground"}`}>
                      {stats.streakDays}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {practicedToday
                        ? "consecutive days"
                        : hasStreak
                        ? "days — practice today to keep it!"
                        : "start your streak today!"}
                    </p>
                  </CardContent>
                </Card>
              );
            })()}

            <Card className="border-l-4 border-l-hue-sage shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Accuracy</CardTitle>
                <CheckCircle2 className="h-4 w-4 text-hue-sage" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-foreground">
                  {stats.accuracy !== undefined ? Math.round(stats.accuracy) : 0}%
                </div>
                <p className="text-xs text-muted-foreground mt-1">all-time retention</p>
              </CardContent>
            </Card>

            <Card className="col-span-2 lg:col-span-1 border-l-4 border-l-hue-ocean shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Collection</CardTitle>
                <Library className="h-4 w-4 text-hue-ocean" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-foreground">{stats.totalQuestions}</div>
                <p className="text-xs text-muted-foreground mt-1">total questions</p>
              </CardContent>
            </Card>
          </div>
          </>
        ) : null}

        {/* Today's activity strip */}
        {stats && (
          <Card className="shadow-sm border-l-4 border-l-hue-lavender">
            <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-3 py-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Zap className="h-4 w-4 text-hue-lavender shrink-0" />
                <span className="font-medium text-foreground uppercase tracking-wide text-xs">Today</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-2xl font-bold text-foreground">{stats.sessionsToday ?? 0}</span>
                <span className="text-sm text-muted-foreground">{(stats.sessionsToday ?? 0) === 1 ? "session" : "sessions"}</span>
              </div>
              <div className="h-6 w-px bg-border hidden sm:block" />
              <div className="flex items-center gap-1.5">
                <span className="text-2xl font-bold text-hue-sage">{stats.correctToday ?? 0}</span>
                <span className="text-sm text-muted-foreground">correct answers</span>
              </div>
              {(stats.sessionsToday ?? 0) === 0 && (
                <span className="text-xs text-muted-foreground italic ml-auto">No sessions yet today — start one!</span>
              )}
            </CardContent>
          </Card>
        )}

        {user && <WeeklySummary userId={user.id} />}

        <div className="grid gap-6 md:grid-cols-2">
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle>Learning Progress</CardTitle>
              <CardDescription>How well you know your collection</CardDescription>
            </CardHeader>
            <CardContent>
              {statsLoading ? (
                <div className="space-y-4"><Skeleton className="h-4 w-full"/><Skeleton className="h-4 w-3/4"/></div>
              ) : stats ? (
                <div className="space-y-6">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-foreground">Mastered ({stats.masteredCount})</span>
                      <span className="text-muted-foreground">{stats.totalQuestions > 0 ? Math.round((stats.masteredCount / stats.totalQuestions) * 100) : 0}%</span>
                    </div>
                    <Progress value={stats.totalQuestions > 0 ? (stats.masteredCount / stats.totalQuestions) * 100 : 0} className="h-2 [&>div]:bg-hue-sage" />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-foreground">Learning ({stats.learningCount})</span>
                      <span className="text-muted-foreground">{stats.totalQuestions > 0 ? Math.round((stats.learningCount / stats.totalQuestions) * 100) : 0}%</span>
                    </div>
                    <Progress value={stats.totalQuestions > 0 ? (stats.learningCount / stats.totalQuestions) * 100 : 0} className="h-2 [&>div]:bg-hue-ocean" />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-foreground">New ({stats.newCount})</span>
                      <span className="text-muted-foreground">{stats.totalQuestions > 0 ? Math.round((stats.newCount / stats.totalQuestions) * 100) : 0}%</span>
                    </div>
                    <Progress value={stats.totalQuestions > 0 ? (stats.newCount / stats.totalQuestions) * 100 : 0} className="h-2 [&>div]:bg-muted-foreground/30" />
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle>Tag Breakdown</CardTitle>
              <CardDescription>Performance across categories</CardDescription>
            </CardHeader>
            <CardContent>
              {tagsLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-8 w-full"/><Skeleton className="h-8 w-full"/>
                </div>
              ) : tags && tags.length > 0 ? (
                <div className="space-y-4">
                  {tags.map((tag) => (
                    <Link key={tag.tag} href={`/practice?tag=${encodeURIComponent(tag.tag)}`}>
                      <div className="flex items-center justify-between p-3 rounded-lg bg-secondary/50 border border-secondary hover:border-primary/40 transition-colors cursor-pointer">
                        <div className="flex items-center gap-3">
                          <Badge variant="outline" className="bg-background">{tag.tag}</Badge>
                          <span className="text-sm text-muted-foreground">{tag.total} items</span>
                        </div>
                        <div className="text-sm font-medium">
                          {Math.round(tag.accuracy)}% acc
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground text-sm bg-secondary/30 rounded-lg border border-dashed border-border">
                  No tags added to questions yet.
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {stats?.recentSessions && stats.recentSessions.length > 0 && (
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle>Recent Sessions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {stats.recentSessions.map(session => (
                  <div key={session.id} className="flex items-center justify-between p-4 rounded-lg border border-border bg-card">
                    <div>
                      <div className="font-medium text-foreground">{format(new Date(session.startedAt), 'MMM d, h:mm a')}</div>
                      <div className="text-sm text-muted-foreground">{session.cardsReviewed} cards reviewed</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-primary">
                        {session.cardsReviewed > 0 ? Math.round((session.correctCount / session.cardsReviewed) * 100) : 0}%
                      </div>
                      <div className="text-xs text-muted-foreground">score</div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </Layout>
  );
}
