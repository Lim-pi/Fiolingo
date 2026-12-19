import type { AuthUser } from '@workspace/api-zod';
import { type NextFunction, type Request, type Response } from 'express';
import { fromNodeHeaders } from 'better-auth/node';

import { auth } from '../lib/auth';

declare global {
  namespace Express {
    interface User extends AuthUser {}

    interface Request {
      isAuthenticated(): this is AuthedRequest;

      user?: User | undefined;
    }

    export interface AuthedRequest {
      user: User;
    }
  }
}

/** Better Auth stores one display name; the app's AuthUser has first/last. */
function splitName(name: string | null | undefined) {
  const trimmed = (name ?? '').trim();
  if (!trimmed) return { firstName: null, lastName: null };
  const [first, ...rest] = trimmed.split(/\s+/);
  return { firstName: first ?? null, lastName: rest.length ? rest.join(' ') : null };
}

export async function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  req.isAuthenticated = function (this: Request) {
    return this.user != null;
  } as Request['isAuthenticated'];

  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });
    if (session?.user?.id) {
      const { firstName, lastName } = splitName(session.user.name);
      req.user = {
        id: session.user.id,
        email: session.user.email ?? null,
        firstName,
        lastName,
        profileImageUrl: session.user.image ?? null,
      };
    }
  } catch (err) {
    // A broken or expired session just means "not signed in".
    req.log?.warn({ err }, 'Could not read session');
  }

  next();
}
