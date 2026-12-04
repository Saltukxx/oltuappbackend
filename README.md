# Oltu Belediyesi mobile backend

Node 20 + Express + Prisma (PostgreSQL 16). Read-only public API for the Oltu
Belediyesi iOS app (posts/news, places, duty pharmacy, contact, push device
registration) and a small password-protected admin API used by debug builds.

- **API reference:** [API.md](API.md)
- **Deployment, network, migrations, backups:** [DEPLOY.md](DEPLOY.md)
- Old planning notes and abandoned topologies: `docs/archive/` (not current)

## Layout

```
src/app.ts            Express app factory (routes, limits, trust proxy)
src/index.ts          server start, background jobs, graceful shutdown
src/routes/           public + admin routes
src/services/         posts, places, duty pharmacy scraper, contact config, push, view counter
src/validators/       zod schemas
src/lib/              prisma, cache, Turkish search folding, Istanbul time, asset URLs, config
src/seed/             development sample data (opt-in, dev only, empty DB only)
prisma/schema.prisma  data model;  prisma/migrations/ applied with `prisma migrate deploy`
scripts/              entrypoint, migrate.sh, deploy, backup, test runner, hash-password
config/               contact.example.json (real contact.json is not versioned)
test/                 node:test + supertest suite
```

## Local development

```bash
npm ci
docker run -d --name oltu-dev-pg -e POSTGRES_USER=oltu -e POSTGRES_PASSWORD=oltu_local_only \
  -e POSTGRES_DB=oltu_belediyesi -p 127.0.0.1:5432:5432 postgres:16-alpine
cp .env.example .env            # then edit
npm run db:deploy               # apply migrations
npm run db:seed                 # optional: labelled [Örnek] sample data, empty DB only
npm run dev                     # http://localhost:3001/v1/posts
```

## Commands

| Command | |
|---|---|
| `npm run dev` | watch mode (tsx) |
| `npm run build` / `npm start` | clean `dist/`, compile, run |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | starts a throwaway Postgres container on a random port, applies migrations, runs `test/*.test.ts`, removes the container (needs Docker) |
| `npm run db:migrate -- --name x` | create a migration (dev DB) |
| `npm run db:deploy` | apply migrations |
| `npm run db:seed` | sample data (refuses in production / on a non-empty DB) |
| `npm run hash-password` | bcrypt hash for `ADMIN_PASSWORD_HASH` (reads stdin) |

## Never commit

`.env*` (except examples), `secrets/` (APNs `.p8`), `*.local.txt`, `config/contact.json`,
`uploads/`, `backups/`, `dist/`, `prisma/dev.db` (a stale SQLite file from the early
prototype, untracked but kept on disk).
