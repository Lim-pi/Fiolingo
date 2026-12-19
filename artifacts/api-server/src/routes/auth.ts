import { GetCurrentAuthUserResponse } from '@workspace/api-zod';
import { Router, type IRouter, type Request, type Response } from 'express';

import { configuredProviders } from '../lib/auth';

// Sign-in, OAuth callbacks and sign-out are handled by Better Auth itself,
// mounted at /api/identity (see app.ts). These two routes are the app's own.
const router: IRouter = Router();

router.get('/auth/user', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, private');
  res.json(
    GetCurrentAuthUserResponse.parse({
      user: req.isAuthenticated() ? req.user : null,
    }),
  );
});

/** Which sign-in buttons the login page should show. */
router.get('/auth/providers', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ providers: configuredProviders() });
});

export default router;
