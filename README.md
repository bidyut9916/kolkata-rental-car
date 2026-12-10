# Kolkata Car Rental

Mobile-first car rental website for a single-owner fleet in Kolkata. Built with Next.js App Router, TypeScript, Tailwind CSS, and pnpm.

## Requirements

- Node.js 20.9 or newer
- pnpm 12 (the repository pins `pnpm@12.26.0`)

## Local development

1. Install dependencies: `pnpm install`
2. Copy `.env.example` to `.env.local` and fill in the required values for the services you use.
3. Start the app: `pnpm dev`
4. Open http://localhost:3000.

Cloudflare D1 credentials are required for database operations. D1 access is through the Cloudflare HTTPS API; local development does not use Worker bindings. Never commit `.env.local` or production secrets.

## Checks and database

- `pnpm lint` — ESLint
- `pnpm typecheck` — strict TypeScript check
- `pnpm test` — Vitest suite
- `pnpm db:generate` — generate Drizzle SQL migrations from `src/lib/db/schema.ts`
- `pnpm db:migrate` — apply generated migrations to the configured D1 database
- `pnpm db:migrate:local` — apply migrations to the local Wrangler D1 emulator (no Cloudflare account required)
- `pnpm db:seed:dev` — add sample cars and Kolkata pickup locations to the local Wrangler D1 emulator only

The local D1 emulator persists under `.wrangler/` and uses the placeholder database ID in `wrangler.toml`; that ID is not a Cloudflare database. Run `pnpm db:migrate:local` before `pnpm db:seed:dev`. The seed script requires an explicit development flag, refuses `NODE_ENV=production`, writes only to Wrangler's local SQLite database, and leaves existing sample rows unchanged. The `db:migrate` command uses the Cloudflare REST API, so configure a non-production D1 target in `.env.local` before using it.

See `docs/` for the product, architecture, security, schema, and implementation requirements. Use separate D1/R2 resources for local, preview, and production environments.
