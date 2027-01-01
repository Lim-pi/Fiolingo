import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@workspace/auth-web";
import { Illustration } from "@/components/illustration";
import { Layout } from "@/components/layout";
import { QueryError } from "@/components/query-error";
import { BadgeIcon } from "@/components/badge-icon";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { badgesKey, fetchBadges } from "@/lib/badges";

export default function BadgesPage() {
  const { user, isAuthenticated, isLoading: authLoading, login } = useAuth();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: badgesKey(user?.id),
    queryFn: fetchBadges,
    enabled: isAuthenticated,
    refetchOnMount: "always",
  });

  if (!authLoading && !isAuthenticated) {
    return (
      <Layout>
        <div className="mx-auto max-w-md space-y-4 py-16 text-center">
          <h1 className="font-serif text-3xl font-bold">Badges</h1>
          <p className="text-muted-foreground">Sign in to start collecting badges.</p>
          <Button onClick={() => login("/badges")}>Sign in</Button>
        </div>
      </Layout>
    );
  }

  const groups = [...new Set((data?.badges ?? []).map((b) => b.group))];
  const earned = (data?.badges ?? []).filter((b) => b.earnedAt).length;

  return (
    <Layout>
      <div className="mx-auto max-w-4xl space-y-8">
        <header className="relative">
          <Illustration name="trophy" className="absolute right-0 top-0 hidden h-24 sm:block" />
          <h1 className="font-serif text-3xl font-bold tracking-tight">Badges</h1>
          <p className="mt-2 text-muted-foreground">
            {data ? `${earned} of ${data.badges.length} earned.` : "\u00a0"} Badges are yours to keep, and friends can see which ones you have.
          </p>
        </header>
        {isError ? (
          <QueryError what="your badges" onRetry={() => refetch()} />
        ) : isLoading || !data ? (
          <Skeleton className="h-64 w-full rounded-xl" />
        ) : (
          groups.map((group) => (
            <section key={group} className="space-y-3">
              <h2 className="text-lg font-semibold">{group}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {data.badges
                  .filter((b) => b.group === group)
                  .map((b) => (
                    <div
                      key={b.id}
                      className={`flex items-center gap-4 rounded-2xl border bg-card/90 backdrop-blur-sm p-4 ${b.earnedAt ? "" : "opacity-80"}`}
                    >
                      <BadgeIcon id={b.id} earned={!!b.earnedAt} />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium leading-tight">{b.title}</p>
                        <p className="text-sm text-muted-foreground">{b.description}</p>
                        {b.earnedAt ? (
                          <p className="mt-1 text-xs text-primary">
                            Earned {new Date(b.earnedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
                          </p>
                        ) : (
                          <div className="mt-2 flex items-center gap-2">
                            <Progress value={(b.progress / b.target) * 100} className="h-1.5" />
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {b.progress}/{b.target}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </section>
          ))
        )}
      </div>
    </Layout>
  );
}
