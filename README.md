# Lingua Trainer

A spaced-repetition practice app for constructed languages. Users create language workspaces, write questions
(multiple choice, cloze, type-answer, connect, arrange, paradigm, annotate) and practice them with an SM-2 style
scheduler.

## Stack

- pnpm workspaces, Node.js 22, TypeScript
- API: Express 5 (`artifacts/api-server`), which also serves the built web app in production
- Web: React + Vite + Tailwind (`artifacts/conlang-app`)
- DB: PostgreSQL via Drizzle ORM (`lib/db`), hosted on Neon
- Sign-in: [Better Auth](https://better-auth.com) with GitHub and Google, stored in the same database
- Images: stored in Postgres (`image_blobs`), up to 10 MiB each
- API contract: OpenAPI spec with Orval codegen (`lib/api-spec`, `lib/api-zod`, `lib/api-client-react`)

## Running locally

```bash
pnpm install
cp .env.example .env            # then fill it in (see comments in the file)
pnpm --filter @workspace/db run push        # create/update tables in your database

# terminal 1: API on :5000
pnpm --filter @workspace/api-server run dev
# terminal 2: web app on :5173 (proxies /api to the API)
pnpm --filter @workspace/conlang-app run dev
```

Open http://localhost:5173. For sign-in to work locally, register OAuth apps whose callback URL is
`http://localhost:5173/api/identity/callback/github` (and `/google`), and put their IDs in `.env`.

## Deploying to Render

`render.yaml` describes a single free web service. In Render choose **New > Blueprint**, pick this repo, and fill in
`DATABASE_URL` and the OAuth credentials. The public URL is detected automatically. Register OAuth callbacks as
`https://<your-service>.onrender.com/api/identity/callback/github` (and `/google`).

Free Render services sleep after about 15 minutes without traffic, so the first request afterwards is slow.

## Notes

- `artifacts/mockup-sandbox` is a leftover Replit design sandbox and is not part of the product; it can be deleted.
- Language export (a button on each language page) and import let you move your content between installs.
