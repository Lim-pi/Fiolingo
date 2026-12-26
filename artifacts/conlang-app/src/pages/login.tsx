import { useEffect, useState } from "react";
import { Link } from "wouter";
import { BookOpen, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  fetchAuthProviders,
  signInWith,
  useAuth,
  type AuthProviderId,
} from "@workspace/auth-web";

const PROVIDER_LABELS: Record<AuthProviderId, string> = {
  github: "Continue with GitHub",
  google: "Continue with Google",
};

function getReturnTo(): string {
  const value = new URLSearchParams(window.location.search).get("returnTo") ?? "/";
  return value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

export default function LoginPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [providers, setProviders] = useState<AuthProviderId[] | null>(null);
  const [busy, setBusy] = useState<AuthProviderId | null>(null);
  const [error, setError] = useState<string | null>(
    new URLSearchParams(window.location.search).has("error")
      ? "Sign-in did not complete. Please try again."
      : null,
  );

  useEffect(() => {
    fetchAuthProviders()
      .then(setProviders)
      .catch(() => {
        setProviders([]);
        setError("Could not load sign-in options.");
      });
  }, []);

  // Already signed in: nothing to do here.
  useEffect(() => {
    if (!authLoading && isAuthenticated) window.location.replace(getReturnTo());
  }, [authLoading, isAuthenticated]);

  const handleSignIn = async (provider: AuthProviderId) => {
    setBusy(provider);
    setError(null);
    try {
      await signInWith(provider, getReturnTo());
    } catch (err) {
      setBusy(null);
      setError(err instanceof Error ? err.message : "Could not start sign-in.");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
      <Card className="w-full max-w-sm">
        <CardContent className="space-y-6 p-6">
          <div className="flex items-center gap-3">
            <BookOpen className="h-6 w-6 text-primary" />
            <span className="font-serif text-xl font-bold tracking-tight">Fiolingo</span>
          </div>
          <div>
            <h1 className="text-xl font-semibold">Sign in</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Sign in to keep your own languages and practice progress.
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              By continuing you agree to the <Link href="/privacy" className="underline">privacy notice</Link> and <Link href="/terms" className="underline">terms</Link>.
            </p>
          </div>

          {providers === null ? (
            <div className="flex justify-center py-4">
              <Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Loading" />
            </div>
          ) : providers.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No sign-in methods are configured on this server yet.
            </p>
          ) : (
            <div className="space-y-3">
              {providers.map((provider) => (
                <Button
                  key={provider}
                  className="w-full"
                  variant="outline"
                  disabled={busy !== null}
                  onClick={() => handleSignIn(provider)}
                >
                  {busy === provider && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {PROVIDER_LABELS[provider]}
                </Button>
              ))}
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
