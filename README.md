# Lingua Trainer

A spaced-repetition practice app for constructed languages. Users create language workspaces, write questions
(multiple choice, cloze, type-answer, connect, arrange, paradigm, annotate) and practice them with an SM-2 style
scheduler.

## Stack

- pnpm workspaces, Node.js, TypeScript
- API: Express 5 (`artifacts/api-server`)
- Web: React + Vite + Tailwind (`artifacts/conlang-app`)
- DB: PostgreSQL via Drizzle ORM (`lib/db`), hosted on Neon
- API contract: OpenAPI spec with Orval codegen (`lib/api-spec`, `lib/api-zod`, `lib/api-client-react`)

## Running locally

```bash
pnpm install
cp .env.example .env          # fill in DATABASE_URL (Neon connection string)
pnpm --filter @workspace/db run push   # create/update tables
pnpm --filter @workspace/api-server run dev
```

## Migration status (from Replit)

This project was exported from Replit. Two integrations are still Replit-specific and need replacing:

- **Authentication**: `artifacts/api-server/src/lib/auth.ts` and `routes/auth.ts` use Replit's OIDC provider.
- **Image uploads**: `artifacts/api-server/src/lib/objectStorage.ts` talks to Replit's object-storage sidecar.

Everything else (Express, Drizzle, Postgres) is portable.
