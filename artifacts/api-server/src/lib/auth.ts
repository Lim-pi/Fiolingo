import {
  authAccountsTable,
  authSessionsTable,
  authVerificationsTable,
  db,
  usersTable,
} from '@workspace/db';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';

/** Where Better Auth's own endpoints live (sign-in, callbacks, sign-out). */
export const AUTH_BASE_PATH = '/api/identity';

// Public address of the site. Render provides RENDER_EXTERNAL_URL automatically.
const baseURL =
  process.env.BETTER_AUTH_URL ??
  process.env.RENDER_EXTERNAL_URL ??
  'http://localhost:5173';

if (!process.env.BETTER_AUTH_SECRET && process.env.NODE_ENV === 'production') {
  throw new Error('BETTER_AUTH_SECRET must be set in production.');
}

const githubConfigured =
  !!process.env.GITHUB_CLIENT_ID && !!process.env.GITHUB_CLIENT_SECRET;
const googleConfigured =
  !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET;

const discordConfigured =
  !!process.env.DISCORD_CLIENT_ID && !!process.env.DISCORD_CLIENT_SECRET;
const microsoftConfigured =
  !!process.env.MICROSOFT_CLIENT_ID && !!process.env.MICROSOFT_CLIENT_SECRET;

export type AuthProviderId = 'github' | 'google' | 'discord' | 'microsoft';

export function configuredProviders(): AuthProviderId[] {
  const providers: AuthProviderId[] = [];
  if (githubConfigured) providers.push('github');
  if (googleConfigured) providers.push('google');
  if (discordConfigured) providers.push('discord');
  if (microsoftConfigured) providers.push('microsoft');
  return providers;
}

export const auth = betterAuth({
  baseURL,
  basePath: AUTH_BASE_PATH,
  secret: process.env.BETTER_AUTH_SECRET ?? 'dev-only-secret-change-me-in-production-00000',
  trustedOrigins: (process.env.TRUSTED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: usersTable,
      session: authSessionsTable,
      account: authAccountsTable,
      verification: authVerificationsTable,
    },
  }),
  user: {
    // The existing `users` table calls this column profile_image_url.
    fields: { image: 'profileImageUrl' },
  },
  // `users.id` is a varchar holding UUIDs, so let Better Auth mint UUIDs.
  advanced: { database: { generateId: 'uuid' } },
  // Sign in only through GitHub, Google, Discord or Microsoft; there are no passwords to manage.
  emailAndPassword: { enabled: false },
  account: {
    // If someone signs in with GitHub and later with Google using the same
    // verified email, link both to the same user instead of creating a second one.
    accountLinking: { enabled: true, trustedProviders: ['github', 'google'] },
  },
  socialProviders: {
    ...(githubConfigured && {
      github: {
        clientId: process.env.GITHUB_CLIENT_ID!,
        clientSecret: process.env.GITHUB_CLIENT_SECRET!,
      },
    }),
    ...(googleConfigured && {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      },
    }),
    ...(discordConfigured && {
      discord: {
        clientId: process.env.DISCORD_CLIENT_ID!,
        clientSecret: process.env.DISCORD_CLIENT_SECRET!,
      },
    }),
    ...(microsoftConfigured && {
      microsoft: {
        clientId: process.env.MICROSOFT_CLIENT_ID!,
        clientSecret: process.env.MICROSOFT_CLIENT_SECRET!,
        tenantId: 'common',
      },
    }),
  },
});
