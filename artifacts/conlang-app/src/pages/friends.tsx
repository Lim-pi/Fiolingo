import { useState } from "react";
import { Illustration } from "@/components/illustration";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@workspace/auth-web";
import { Check, Copy, Flame, Trophy, UserMinus, UserPlus, X, ShieldCheck, RefreshCw } from "lucide-react";
import { Layout } from "@/components/layout";
import { QueryError } from "@/components/query-error";
import { BadgeIcon } from "@/components/badge-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { browserTimeZone } from "@/components/daily-goal";
import { api } from "@/lib/api";
import { useConfirm } from "@/components/confirm-dialog";

type Card =
  | { userId: string; displayName: string; profileImageUrl: string | null; shared: false }
  | { userId: string; displayName: string; profileImageUrl: string | null; shared: true; level: number; weekXp: number; monthXp: number; allXp: number; streakDays: number; badges: string[] };
type Friend = Card & { friendshipId: number; since: string };
interface FriendsResponse {
  friendCode: string;
  shareActivity: boolean;
  me: Card | null;
  friends: Friend[];
  requests: { friendshipId: number; displayName: string; profileImageUrl: string | null; direction: "incoming" | "outgoing" }[];
}

const key = (id?: string) => ["friends", id ?? "anon"];

function Avatar({ name, src }: { name: string; src: string | null }) {
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return src ? (
    <img src={src} alt="" referrerPolicy="no-referrer" className="h-10 w-10 shrink-0 rounded-chip border object-cover" />
  ) : (
    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-chip bg-primary/10 text-sm font-semibold text-primary">
      {initials || "?"}
    </span>
  );
}

export default function FriendsPage() {
  const { user, isAuthenticated, isLoading: authLoading, login } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [code, setCode] = useState("");
  const [period, setPeriod] = useState<"week" | "month" | "all">("week");
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: key(user?.id),
    queryFn: () => api<FriendsResponse>(`/friends?tz=${encodeURIComponent(browserTimeZone())}`),
    enabled: isAuthenticated,
    refetchOnMount: "always",
  });
  const refresh = () => qc.invalidateQueries({ queryKey: key(user?.id) });
  const fail = (e: unknown) => toast({ title: e instanceof Error ? e.message : "Something went wrong", variant: "destructive" });

  const send = useMutation({
    mutationFn: () => api<{ status: string }>("/friends/request", { method: "POST", body: { code } }),
    onSuccess: (r) => {
      setCode("");
      toast({ title: r.status === "accepted" ? "You're now friends" : "Request sent" });
      refresh();
    },
    onError: fail,
  });
  const accept = useMutation({ mutationFn: (id: number) => api(`/friends/${id}/accept`, { method: "POST" }), onSuccess: refresh, onError: fail });
  const remove = useMutation({ mutationFn: (id: number) => api(`/friends/${id}`, { method: "DELETE" }), onSuccess: refresh, onError: fail });
  const settings = useMutation({
    mutationFn: (body: { shareActivity?: boolean; resetCode?: boolean }) => api("/friends/settings", { method: "PUT", body }),
    onSuccess: refresh,
    onError: fail,
  });

  if (!authLoading && !isAuthenticated) {
    return (
      <Layout>
        <div className="mx-auto max-w-md space-y-4 py-16 text-center">
          <h1 className="font-serif text-3xl font-bold">Friends</h1>
          <p className="text-muted-foreground">Sign in to add friends and compare progress.</p>
          <Button onClick={() => login("/friends")}>Sign in</Button>
        </div>
      </Layout>
    );
  }

  const board = [...(data?.me ? [{ ...data.me, isMe: true }] : []), ...(data?.friends ?? []).map((f) => ({ ...f, isMe: false }))]
    .map((c) => ({ c, xp: c.shared ? (period === "week" ? c.weekXp : period === "month" ? c.monthXp : c.allXp) : -1 }))
    .sort((a, b) => b.xp - a.xp);
  const incoming = data?.requests.filter((r) => r.direction === "incoming") ?? [];
  const outgoing = data?.requests.filter((r) => r.direction === "outgoing") ?? [];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data!.friendCode);
      toast({ title: "Code copied" });
    } catch {
      toast({ title: "Copy it by hand", description: data!.friendCode });
    }
  };

  return (
    <Layout>
      <div className="mx-auto max-w-3xl space-y-8">
        <header>
          <h1 className="font-serif text-3xl font-bold tracking-tight">Friends</h1>
          <p className="mt-2 text-muted-foreground">Compare XP and streaks with people you know. Nobody can look you up by name or email.</p>
        </header>

        {isError ? (
          <QueryError what="your friends" onRetry={() => refetch()} />
        ) : isLoading || !data ? (
          <Skeleton className="h-64 w-full rounded-xl" />
        ) : (
          <>
            <section className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-3 rounded-2xl border bg-card/90 backdrop-blur-sm p-5">
                <h2 className="font-semibold">Your friend code</h2>
                <div className="flex items-center gap-2">
                  <code className="flex-1 rounded-md bg-muted px-3 py-2 text-center font-mono text-lg tracking-widest" data-testid="friend-code">
                    {data.friendCode}
                  </code>
                  <Button variant="outline" size="icon" onClick={copy} aria-label="Copy code"><Copy className="h-4 w-4" /></Button>
                </div>
                <p className="text-xs text-muted-foreground">Share it only with people you want as friends. You approve every request.</p>
                <button
                  type="button"
                  onClick={() => settings.mutate({ resetCode: true })}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  <RefreshCw className="h-3 w-3" /> Make a new code (the old one stops working)
                </button>
              </div>
              <form
                className="space-y-3 rounded-2xl border bg-card/90 backdrop-blur-sm p-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (code.trim()) send.mutate();
                }}
              >
                <h2 className="font-semibold">Add a friend</h2>
                <div className="flex gap-2">
                  <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Their code" maxLength={14} className="font-mono uppercase tracking-widest" aria-label="Friend code" />
                  <Button type="submit" disabled={!code.trim() || send.isPending}><UserPlus className="mr-2 h-4 w-4" />Add</Button>
                </div>
                {outgoing.length > 0 && (
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {outgoing.map((r) => (
                      <li key={r.friendshipId} className="flex items-center justify-between">
                        <span>Waiting for {r.displayName}</span>
                        <button type="button" className="cursor-pointer hover:text-foreground" onClick={() => remove.mutate(r.friendshipId)}>Cancel</button>
                      </li>
                    ))}
                  </ul>
                )}
              </form>
            </section>

            {incoming.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-lg font-semibold">Requests</h2>
                {incoming.map((r) => (
                  <div key={r.friendshipId} className="flex items-center gap-3 rounded-2xl border bg-card/90 backdrop-blur-sm p-3">
                    <Avatar name={r.displayName} src={r.profileImageUrl} />
                    <p className="flex-1 font-medium">{r.displayName}</p>
                    <Button size="sm" onClick={() => accept.mutate(r.friendshipId)}><Check className="mr-1 h-4 w-4" />Accept</Button>
                    <Button size="sm" variant="ghost" onClick={() => remove.mutate(r.friendshipId)} aria-label="Decline"><X className="h-4 w-4" /></Button>
                  </div>
                ))}
              </section>
            )}

            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><Trophy className="h-5 w-5 text-hue-sun" />Leaderboard</h2>
              <div className="flex gap-1.5" role="group" aria-label="Period">
                {([["week", "This week"], ["month", "30 days"], ["all", "All time"]] as const).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={period === id} onClick={() => setPeriod(id)} className={`cursor-pointer rounded-chip border px-3 py-1 text-sm ${period === id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-secondary"}`}>{label}</button>
                ))}
              </div>
              {data.friends.length === 0 ? (
                <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground"><Illustration name="friends" className="mb-2" />No friends yet. Swap codes to add one.</div>
              ) : (
                <div className="divide-y rounded-2xl border bg-card/90 backdrop-blur-sm">
                  {board.map(({ c, xp }, i) => {
                    const friend = data.friends.find((f) => f.userId === c.userId);
                    return (
                      <div key={c.userId} className="flex items-center gap-3 p-3">
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${xp > 0 && i === 0 ? "bg-hue-sun/20 text-hue-sun" : xp > 0 && i === 1 ? "bg-hue-ocean/15 text-hue-ocean" : xp > 0 && i === 2 ? "bg-hue-coral/15 text-hue-coral" : "text-muted-foreground"}`}>{xp >= 0 ? i + 1 : "–"}</span>
                        <Avatar name={c.displayName} src={c.profileImageUrl} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{c.displayName}{c.userId === user?.id && <span className="ml-1 text-xs font-normal text-muted-foreground">(you)</span>}</p>
                          {c.shared ? (
                            <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                              <span>Level {c.level}</span>
                              <span className="inline-flex items-center gap-1"><Flame className="h-3 w-3" />{c.streakDays} day{c.streakDays === 1 ? "" : "s"}</span>
                            </p>
                          ) : (
                            <p className="text-xs text-muted-foreground">Keeps their activity private</p>
                          )}
                        </div>
                        {c.shared && c.badges.length > 0 && (
                          <div className="hidden gap-1 sm:flex" title={`${c.badges.length} badges`}>
                            {c.badges.slice(0, 4).map((b) => <BadgeIcon key={b} id={b} className="h-7 w-7 [&_svg]:h-3.5 [&_svg]:w-3.5" />)}
                          </div>
                        )}
                        {c.shared && <span className="w-20 text-right text-sm font-semibold">{xp} XP</span>}
                        {friend && (
                          <button
                            type="button"
                            aria-label={`Remove ${c.displayName}`}
                            title="Remove friend"
                            className="cursor-pointer text-muted-foreground hover:text-destructive"
                            onClick={async () => {
                              if (await confirm({ title: `Remove ${c.displayName} from your friends?`, confirmLabel: "Remove" })) remove.mutate(friend.friendshipId);
                            }}
                          >
                            <UserMinus className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="space-y-3 rounded-2xl border bg-card/90 backdrop-blur-sm p-5">
              <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5 text-primary" />Privacy</h2>
              <p className="text-sm text-muted-foreground">
                Friends see your first name and last initial, photo, level, XP, streak and badges. They never see your languages, questions, answers or email.
              </p>
              <label className="flex cursor-pointer items-center justify-between gap-4 text-sm">
                <span>Share my activity with friends<span className="block text-xs text-muted-foreground">Turn off to show only your name.</span></span>
                <Switch checked={data.shareActivity} onCheckedChange={(v) => settings.mutate({ shareActivity: v })} />
              </label>
            </section>
          </>
        )}
      </div>
      {confirmDialog}
    </Layout>
  );
}
