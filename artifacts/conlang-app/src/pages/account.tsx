import { Layout } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@workspace/auth-web";
import { Link } from "wouter";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { AiKeyCard } from "@/components/ai-key-card";
import { ProgressInsights } from "@/components/progress-insights";
import { Download, Loader2, LogIn, LogOut, ShieldCheck, UserRound } from "lucide-react";

/** Downloads every language the user owns (questions and reference) as one backup file. */
async function downloadBackup(userId: string): Promise<number> {
  const base = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const list = await (await fetch(`${base}/api/languages`)).json();
  const mine = (list as { id: number; ownerId: string | null }[]).filter(l => l.ownerId === userId);
  const languages = [];
  for (const l of mine) {
    const res = await fetch(`${base}/api/languages/${l.id}/export`);
    if (!res.ok) throw new Error("export failed");
    languages.push(await res.json());
  }
  const file = new File(
    [JSON.stringify({ app: "fiolingo", version: 1, exportedAt: new Date().toISOString(), languages }, null, 2)],
    `fiolingo-backup-${new Date().toISOString().slice(0, 10)}.json`,
    { type: "application/json" },
  );
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return mine.length;
}

export default function AccountPage() {
  const { user, isLoading, isAuthenticated, login, logout } = useAuth();
  const { toast } = useToast();
  const [backingUp, setBackingUp] = useState(false);

  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "Your account";
  const initials = [user?.firstName?.[0], user?.lastName?.[0]]
    .filter(Boolean)
    .join("")
    .toUpperCase() || "U";

  return (
    <Layout>
      <div className="mx-auto max-w-3xl space-y-6">
        <header>
          <p className="text-sm font-medium text-primary">Account</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Your account</h1>
          <p className="mt-2 text-muted-foreground">
            View your sign-in details and account access.
          </p>
        </header>

        {isLoading ? (
          <div className="flex min-h-48 items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-primary" aria-label="Loading account" />
          </div>
        ) : isAuthenticated && user ? (
          <>
            <Card>
              <CardContent className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
                {user.profileImageUrl ? (
                  <img
                    src={user.profileImageUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 rounded-full border border-border object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary"
                  >
                    {initials}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-xl font-semibold">{displayName}</h2>
                  <p className="mt-1 break-all text-sm text-muted-foreground">
                    {user.email || "No email provided"}
                  </p>
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Signed in
                  </div>
                </div>
                <Button variant="outline" onClick={logout} className="w-full sm:w-auto">
                  <LogOut className="mr-2 h-4 w-4" />
                  Sign out
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5 sm:p-6">
                <div className="flex items-start gap-3">
                  <UserRound className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <div>
                    <h2 className="font-semibold">Profile details</h2>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      Your name, email, and profile photo come from your sign-in provider.
                      They can’t be edited from Fiolingo yet.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <ProgressInsights userId={user.id} />

            <AiKeyCard />

            <Card>
              <CardContent className="p-5 sm:p-6">
                <h2 className="font-semibold">Back up your data</h2>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  Download all your languages, questions and reference texts as one file. You can load it again with
                  Import on the Languages page. Images and audio files are not included, only links to them.
                </p>
                <Button
                  variant="outline"
                  className="mt-3"
                  disabled={backingUp}
                  onClick={async () => {
                    setBackingUp(true);
                    try {
                      const n = await downloadBackup(user.id);
                      toast({ title: "Backup downloaded", description: `${n} language${n === 1 ? "" : "s"} saved.` });
                    } catch {
                      toast({ title: "Backup failed", variant: "destructive" });
                    } finally {
                      setBackingUp(false);
                    }
                  }}
                >
                  {backingUp ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                  Download backup
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5 sm:p-6">
                <h2 className="font-semibold">Your public profile</h2>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  Other people see your first name, last initial, photo and the languages you made public.
                  Your email, progress and private languages stay hidden.
                </p>
                <Button asChild variant="outline" className="mt-3">
                  <Link href={`/u/${user.id}`}>View public profile</Link>
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5 sm:p-6">
                <h2 className="font-semibold">Account access</h2>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  Your languages and questions are private by default. You can make a
                  language public so anyone can view and copy it; copies are always private
                  to whoever makes them. Shared and public material is read-only unless you copy it.
                </p>
              </CardContent>
            </Card>
          </>
        ) : (
          <Card>
            <CardContent className="flex flex-col items-start gap-4 p-5 sm:p-6">
              <div>
                <h2 className="font-semibold">Sign in to view your account</h2>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  Sign in to create a private language workspace, manage your own questions,
                  and copy shared material into your collection.
                </p>
              </div>
              <Button onClick={() => login("/account")}>
                <LogIn className="mr-2 h-4 w-4" />
                Sign in
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </Layout>
  );
}
