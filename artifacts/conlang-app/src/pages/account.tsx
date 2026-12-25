import { Layout } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@workspace/auth-web";
import { Link } from "wouter";
import { ProgressInsights } from "@/components/progress-insights";
import { Loader2, LogIn, LogOut, ShieldCheck, UserRound } from "lucide-react";


export default function AccountPage() {
  const { user, isLoading, isAuthenticated, login, logout } = useAuth();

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
          <h1 className="mt-1 font-serif text-3xl font-bold tracking-tight">Your account</h1>
          <p className="mt-2 text-muted-foreground">
            Your sign-in details, backup and public profile. Preferences live in Settings.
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

            <Card>
              <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div>
                  <h2 className="font-semibold">Privacy, backup and deleting your account</h2>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">Who can see your profile, languages and activity now lives in Settings, together with your backup.</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button asChild variant="outline"><Link href={`/u/${user.id}`}>Public profile</Link></Button>
                  <Button asChild><Link href="/settings">Open settings</Link></Button>
                </div>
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
