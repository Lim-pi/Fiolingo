import type React from "react";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Loader2 } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { Illustration } from "@/components/illustration";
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
  discord: "Continue with Discord",
  microsoft: "Continue with Microsoft",
};

function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.4a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.6-5.2 3.6-8.8Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.900H1.400v3.100A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.400 14.400a7.200 7.200 0 0 1 0-4.800V6.500H1.400a12 12 0 0 0 0 10.900l4-3Z" />
      <path fill="#EA4335" d="M12 4.800c1.800 0 3.300.6 4.600 1.800l3.400-3.400A12 12 0 0 0 1.400 6.500l4 3.100C6.300 6.900 8.900 4.800 12 4.800Z" />
    </svg>
  );
}
function GitHubLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="currentColor">
      <path d="M12 .5a11.500 11.500 0 0 0-3.640 22.410c.580.110.790-.250.790-.560v-2c-3.200.700-3.880-1.540-3.880-1.540-.520-1.330-1.280-1.690-1.280-1.690-1.040-.710.080-.700.080-.700 1.150.080 1.760 1.180 1.760 1.180 1.030 1.760 2.700 1.250 3.350.960.100-.750.400-1.250.730-1.540-2.550-.290-5.240-1.280-5.240-5.680 0-1.250.450-2.280 1.180-3.080-.120-.290-.510-1.460.110-3.040 0 0 .970-.310 3.170 1.180a11 11 0 0 1 5.780 0c2.200-1.490 3.170-1.180 3.170-1.180.630 1.580.230 2.750.110 3.040.740.800 1.180 1.830 1.180 3.080 0 4.410-2.690 5.380-5.250 5.660.410.360.780 1.060.780 2.140v3.170c0 .310.210.680.800.560A11.500 11.500 0 0 0 12 .5Z" />
    </svg>
  );
}
function DiscordLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="#5865F2">
      <path d="M20.300 4.400A19.800 19.800 0 0 0 15.400 2.900l-.230.450a18.400 18.400 0 0 0-5.500 0L9.400 2.900a19.700 19.700 0 0 0-4.900 1.500C1.400 9 .560 13.500.980 17.900a19.900 19.900 0 0 0 6 3l1.300-2.100c-.700-.260-1.400-.600-2-1l.500-.400a14.200 14.200 0 0 0 12.400 0l.500.400c-.650.400-1.300.740-2 1l1.300 2.100a19.900 19.900 0 0 0 6-3c.500-5.100-.850-9.600-3.700-13.500ZM8.500 15.200c-1.200 0-2.100-1.100-2.100-2.400s.930-2.400 2.100-2.400 2.100 1.100 2.100 2.400-.930 2.400-2.100 2.400Zm7 0c-1.200 0-2.100-1.100-2.100-2.400s.930-2.400 2.100-2.400 2.100 1.100 2.100 2.400-.930 2.400-2.100 2.400Z" />
    </svg>
  );
}
function MicrosoftLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <rect x="2" y="2" width="9.500" height="9.500" fill="#F25022" /><rect x="12.500" y="2" width="9.500" height="9.500" fill="#7FBA00" />
      <rect x="2" y="12.500" width="9.500" height="9.500" fill="#00A4EF" /><rect x="12.500" y="12.500" width="9.500" height="9.500" fill="#FFB900" />
    </svg>
  );
}
const PROVIDER_LOGOS: Record<AuthProviderId, () => React.ReactElement> = { github: GitHubLogo, google: GoogleLogo, discord: DiscordLogo, microsoft: MicrosoftLogo };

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
    <div className="practice-bg rings-deco rings-bl flex min-h-screen items-center justify-center p-4 text-foreground">
      <Card className="w-full max-w-sm bg-card/80 shadow-lg backdrop-blur-md">
        <CardContent className="space-y-6 p-6">
          <div className="flex items-center gap-3">
            <BrandMark className="h-9 w-9" />
            <span className="font-serif text-2xl font-bold tracking-tight">Fiolingo</span>
          </div>
          <Illustration name="globe" className="mb-4 h-28" />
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
                  className="h-11 w-full"
                  variant="outline"
                  disabled={busy !== null}
                  onClick={() => handleSignIn(provider)}
                >
                  {busy === provider ? <Loader2 className="h-5 w-5 animate-spin" /> : (() => { const Logo = PROVIDER_LOGOS[provider]; return <Logo />; })()}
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
