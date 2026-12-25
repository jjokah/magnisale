# Magnisale

One TypeScript monorepo for the Magnisale website, customer platform, API and background workers. The first product feature is **Profiler**: a business pours in what it already has about itself, and Profiler turns it into one structured company profile that people and AI tools can reuse.

```
apps/
  web/            Astro marketing site, magnisale.com (Cloudflare)
  platform/       React + Vite + TanStack Router, app.magnisale.com
  api/            Hono API, served at app.magnisale.com/api
  workers/        Background jobs on pg-boss, and the migrate step
packages/
  ui/             Design System 1.1: tokens, fonts, React components
  db/             Drizzle schema, migrations, row-level security, withCompany
  auth/           Better Auth, with organisations as companies
  profiler/       Profiler's domain logic ("." is browser-safe, "./server*" is not)
  validation/     Request schemas shared by the API and platform
  queue/          pg-boss setup and typed job definitions
  agent-core/     Any AI provider, behind one small interface
  integrations/   Third-party services: email, and fetching customer websites safely
  config/         TypeScript, ESLint and server build configuration
docker/           Dockerfiles, Caddyfile and compose files
infra/            Cloudflare and Google Cloud setup, and the hosting runbook
```

Closer stays in its own repo until after the Profiler pilot, then moves in here.

## Status

| Profiler milestone | State |
|---|---|
| 1. Foundations: accounts, companies, editable profile, data export and deletion | Done |
| 2. Input and extraction: website, files, interview, AI extraction | Website built, files and interview next |
| 3. Review and purge | |
| 4. Gaps and follow-ups | |
| 5. Export and handoff to Closer | |
| 6. Pilot | |

## Getting started

Requires Node 24, Docker and pnpm (`corepack enable`).

```bash
pnpm install
pnpm db:up      # Postgres on port 5433
pnpm dev        # migrates, then runs the API, workers and platform
```

Open <http://localhost:5173>. Vite proxies `/api` to the API on port 8080, so the browser sees one origin, as in production. No `.env` is needed for development; `.env.example` lists every setting.

Without SMTP configured, development prints the password reset link in the API log. Production logs a configuration warning and returns 503 for reset requests. The Google button appears once `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set.

For the website alone, run `pnpm dev:web` and see [apps/web/README.md](apps/web/README.md).

## Commands

```bash
pnpm dev            # API, workers and platform
pnpm dev:web        # the marketing site
pnpm test           # needs the database; uses a separate magnisale_test database
pnpm --filter @magnisale/web --filter @magnisale/platform test  # frontend tests without Postgres
pnpm typecheck
pnpm lint
pnpm build
pnpm db:generate    # write a migration after changing packages/db/src/schema
pnpm db:migrate     # apply migrations
```

## How it fits together

- **Business logic lives in packages**, so the API and workers share it. Routes and jobs stay thin. ESLint stops browser apps importing server code, and stops apps importing each other. The platform may import only *types* from the API, which is how its calls are type-checked end to end.
- **To add a profile field**, add it to `packages/profiler/src/fields.ts`. Validation and the profile page pick it up from there. Core sections must keep totalling a weight of 80 and flexible sections 20; a test checks this.
- **Tenant isolation is enforced by Postgres.** Tables with a `company_id` have row-level security, and the API and workers connect as `magnisale_app`, which cannot bypass it. Read and write them inside `withCompany(db, companyId, ...)`. Outside it, a query sees no rows. Give every new tenant table a `companyPolicy` and add it to a `FORCE ROW LEVEL SECURITY` migration.
- **Job data is IDs only.** pg-boss keeps finished jobs for a while, so customer content in a job would outlive the promise to delete raw input. `sendJob` refuses anything else.
- **Reading a website** starts with the owner's agreement in the API, which stores a `website_imports` row and queues its ID. The worker fetches up to six pages, asks the model for values and stores them in `profile_suggestions`. Page text lives only in the worker's memory. Accepting a suggestion writes it to the profile with source kind `website`. Accepting or rejecting deletes the suggestion.
- **Migrations run once**, in the `migrate` step, as the database owner. The API and workers wait for it.

## Security notes

- Session cookies are httpOnly and signed, so a database leak alone cannot produce a working session.
- State-changing `/api/v1` calls need `x-magnisale-csrf: 1`. When sent, the browser's `Origin` must match `APP_URL`. Set this to the platform origin, including the port in development. Better Auth checks the origin of its own routes in every environment.
- The server derives the organisation and role from the session. Only owners can edit profiles, manage logos, export or delete organisation data. The browser also supplies the expected company ID to guard against account changes in another tab.
- Keep `BETTER_AUTH_SECRET` stable across deploys. Better Auth encrypts newly stored OAuth access and refresh tokens. Previously stored tokens remain readable. Newly issued password reset identifiers are hashed, and a completed reset invalidates outstanding links for the account.
- The owner download includes the saved profile, member details and `assets.logo`. The latter is either null or the normalised PNG with `mime`, `dataBase64` and `updatedAt`. Treat the file as private.
- A Google sign-in never joins an existing account by email alone, which blocks pre-account hijacking.
- Fetch addresses that customers choose only through `createPageFetcher`. It refuses private and internal addresses on every connection and redirect, and connects to the address it checked. Website text is untrusted, and the model has no tools: its answer passes the same validation as an owner's typing.
- `AI_API_KEY` belongs to the workers alone. The website reader is off until it, `AI_PROVIDER` and `AI_MODEL` are set. The consent screen and privacy notice name the provider from the same settings. Set a spend limit with the provider as well, because the app only limits each company to five readings a day.
- `TRUST_PROXY` must name the real reverse proxy, as addresses, CIDRs or the presets `loopback`, `linklocal` and `uniquelocal`. If it is wrong, all visitors share one sign-in rate limit.
- Caddy takes the visitor's address from Cloudflare's `CF-Connecting-IP` and replaces any `X-Forwarded-For` a client sent.

## Deploying

The site runs on Cloudflare and the platform on a Google Cloud VM behind a Cloudflare Tunnel. A push to `main` runs the checks and deploys what changed. [infra/README.md](infra/README.md) has the first-time setup and day-to-day commands.

## Release checks

- Update the public notice in `apps/platform/src/content/privacy.ts` whenever data use changes. Set the effective date in `packages/validation/src/index.ts`. The notice and both onboarding flows share that version. Earlier consent records keep their original date.
- Check `/api/v1/meta` for the availability of Google sign-in and password reset email. Use the [hosting runbook](infra/README.md) for provider setup and verification.
- Practise restoring a VM snapshot to an isolated disk. The deployment provisions a daily schedule with 14-day retention.
