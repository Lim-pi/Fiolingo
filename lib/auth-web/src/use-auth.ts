import { useCallback, useEffect, useState } from 'react';
import type { AuthUser } from '@workspace/api-client-react';

export type { AuthUser };

export type AuthProviderId = 'github' | 'google' | 'discord' | 'microsoft';

/** Better Auth's endpoints are mounted here by the API server. */
const IDENTITY_BASE = '/api/identity';

function safePath(value: string): string {
  return value.startsWith('/') && !value.startsWith('//') ? value : '/';
}

/** Which sign-in providers the server has credentials for. */
export async function fetchAuthProviders(): Promise<AuthProviderId[]> {
  const res = await fetch('/api/auth/providers', {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { providers: AuthProviderId[] };
  return data.providers;
}

/** Starts the OAuth flow; the browser is redirected to the provider. */
export async function signInWith(
  provider: AuthProviderId,
  returnTo = '/',
): Promise<void> {
  const res = await fetch(`${IDENTITY_BASE}/sign-in/social`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider,
      callbackURL: safePath(returnTo),
      errorCallbackURL: '/login?error=1',
    }),
  });
  const data = (await res.json().catch(() => null)) as { url?: string } | null;
  if (!res.ok || !data?.url) throw new Error('Could not start sign-in.');
  window.location.href = data.url;
}

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (returnTo?: string) => void;
  logout: () => void;
}

export function useAuth(): AuthState {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    fetch('/api/auth/user', { credentials: 'include', cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ user: AuthUser | null }>;
      })
      .then((data) => {
        if (!cancelled) {
          setUser(data.user ?? null);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUser(null);
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Sends the visitor to the sign-in page, which returns them to `returnTo`.
  const login = useCallback((returnTo = '/') => {
    window.location.href = `/login?returnTo=${encodeURIComponent(safePath(returnTo))}`;
  }, []);

  const logout = useCallback(() => {
    fetch(`${IDENTITY_BASE}/sign-out`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
      .catch(() => undefined)
      .finally(() => {
        window.location.href = '/';
      });
  }, []);

  return {
    user,
    isLoading,
    isAuthenticated: !!user,
    login,
    logout,
  };
}
