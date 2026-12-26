# QUADRA Backend

QUADRA is a lifetime university platform. This repository is the production-shaped backend:
PostgreSQL + Express 5 + Socket.IO + Prisma, with strict per-university tenant isolation,
full IAM, live chat, and every roadmap module.

No Redis is used anywhere. Rate limiting, caching, and presence are in-process (single instance),
which keeps local setup to one PostgreSQL server.

## Stack

- **Runtime:** Node.js 22+ or Bun 1.2+ (Bun preferred; npm works too)
- **Language:** TypeScript, ESM, strict mode
- **API:** Express 5
- **Realtime:** Socket.IO 4
- **Database:** PostgreSQL 17, Prisma ORM 6
- **Auth:** Argon2id, JWT access tokens, rotating refresh sessions, TOTP MFA, RBAC, audit logs
- **Mail:** Nodemailer. Development uses a stream transport that writes `.eml` files into `.mail/`

## Quick start (Windows / PowerShell)

```powershell
# 1. Install PostgreSQL 17 locally (not Docker)
winget install -e --id PostgreSQL.PostgreSQL.17
# Add C:\Program Files\PostgreSQL\17\bin to PATH, then open a new terminal.

# 2. Install dependencies
npm install
# or, with Bun: bun install

# 3. One-command bootstrap
npm run bootstrap
# or: bun run bootstrap
```

`npm run bootstrap` will:

1. Create `.env` from `.env.example` (if missing) and generate cryptographic secrets.
2. Generate the Prisma client.
3. Create the `quadra` role and the `quadra` / `quadra_test` databases.
4. Apply migrations.
5. Seed two isolated demo universities and demo content.

If the database step fails, set `POSTGRES_ADMIN_URL` in `.env` to a superuser URL, for example:

```
POSTGRES_ADMIN_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/postgres
```

Then run `npm run db:setup:local` and `npm run bootstrap` again.

Start the API:

```powershell
npm run dev
# or: bun run dev:bun
```

- Health: <http://localhost:3000/health>
- API playground: <http://localhost:3000/app>
- OpenAPI JSON: <http://localhost:3000/api/v1/docs>

## Demo accounts

All seeded accounts use `SEED_PASSWORD` (default `QuadraDev!2026`).

| Role                     | Email                  | University             |
| ------------------------ | ---------------------- | ---------------------- |
| Platform administrator   | `admin@quadra.edu.pk`  | QUADRA Demo University |
| Student                  | `ayesha@quadra.edu.pk` | QUADRA Demo University |
| Student                  | `bilal@quadra.edu.pk`  | QUADRA Demo University |
| Alumni                   | `hamza@quadra.edu.pk`  | QUADRA Demo University |
| Faculty                  | `fatima@quadra.edu.pk` | QUADRA Demo University |
| University administrator | `admin@metro.edu.pk`   | Metro City University  |
| Student (other tenant)   | `usman@metro.edu.pk`   | Metro City University  |

`quadra.edu.pk` and `metro.edu.pk` are registered `.edu.pk` domains. Every user is tied to one
university for life, including after graduation.

## Scripts

### npm

```powershell
npm run dev               # tsx watch
npm run build             # tsc build to dist/
npm start                 # run built server
npm run typecheck         # tsc --noEmit
npm test                  # vitest unit tests
npm run test:coverage
npm run smoke             # end-to-end smoke test against the seeded DB
npm run bootstrap
npm run db:setup:local    # create local role + databases
npm run db:status         # connectivity and table counts
npm run db:generate
npm run db:push           # sync schema without migration history
npm run db:migrate        # create a migration (needs a reachable DB)
npm run db:seed
npm run db:reset
npm run db:studio
npm run db:test:setup     # reset + push schema to quadra_test
npm run secrets:gen       # write/rotate .env secrets
npm run university:domain:add -- cs.example.edu.pk example --subdomains --verify
npm run university:domain:verify -- example.edu.pk
npm run university:domain:list
```

### Bun equivalents

Every database, seed, bootstrap, smoke, and secret script has a `:bun` variant, e.g.
`bun run db:seed:bun`, `bun run bootstrap:bun`, `bun run dev:bun`.

## Tenant isolation model

- `University` is the tenant root.
- Every tenant-owned table carries `universityId`.
- Access tokens carry `universityId`, and every query filters on the authenticated user's tenant.
- Cross-tenant resource IDs return **404**, never 403, so existence is not leaked.
- Platform administrators may inspect across tenants; the flag is explicit and audited.
- Chat rooms and Socket.IO emits are namespaced by university (`u:<universityId>:...`).
- Alumni keep their original `universityId`; a verified personal email can add a sign-in method
  only after `alumniAt` is set.
- PostgreSQL row-level security can be layered on later; the application already enforces the
  same boundary and the schema is RLS-friendly.

## Modules

| Area                     | Endpoints                                                                                                               |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Auth / IAM               | `/auth/register`, `/auth/verify-email`, `/auth/login`, `/auth/mfa/*`, `/auth/refresh`, `/auth/logout`, `/auth/sessions` |
| Metadata                 | `/metadata/universities`, `/metadata/interests`, `/metadata/cohorts`                                                    |
| Users                    | `/users/me/*`, `/users/:id` (privacy-aware, tenant-scoped)                                                              |
| Groups & live chat       | `/groups/mine`, `/groups/hierarchy`, `/groups/:id/messages`, Socket.IO `message:send`, `typing:*`, `message:read`       |
| Feed & reels             | `/feed`, `/feed/reels`, posts, comments, reactions, bookmarks                                                           |
| Recommendations          | `/recommendations`, `/recommendations/trending`, preferences, feedback                                                  |
| Alumni                   | `/alumni`, `/alumni/:id`                                                                                                |
| Carpool                  | `/carpools`, `/carpools/:id/book`, `/carpools/mine`                                                                     |
| Marketplace & startups   | `/marketplace/listings`, `/marketplace/startups`, applications, support                                                 |
| Boosts / ads             | `/boosts/plans`, `/boosts`, `/boosts/active`, simulated delivery events                                                 |
| Societies                | `/societies`, join/leave, announcements, events, RSVPs                                                                  |
| Elections                | `/elections`, candidates, status, anonymous one-ID-one-vote, receipts                                                   |
| University / faculty hub | `/hub/notices`, `/hub/labs`, applications                                                                               |
| AI tools                 | `/ai/career`, `/ai/bio`, `/ai/study-plan`, `/ai/summarize`, `/ai/ask`                                                   |
| Notifications            | `/notifications`                                                                                                        |
| Moderation               | `/reports`, `/reports/flags`, resolve with optional takedown                                                            |
| Admin                    | `/admin/stats`, `/admin/audit`, `/admin/users`, `/admin/domains`                                                        |

## Security notes

- Passwords: Argon2id with a 12-character minimum and mixed character classes.
- Refresh tokens are opaque, hashed at rest, rotated on every refresh, and reuse revokes the family.
- Access tokens are short-lived (15 minutes) and bound to a session ID + `tokenVersion`.
- MFA: TOTP plus one-time recovery codes; the TOTP secret is AES-256-GCM encrypted at rest.
- CSRF: double-submit signed cookie required on refresh/logout.
- Helmet, strict CORS allowlist, request IDs, Pino logs with secret redaction.
- In-memory rate limits (global, auth, write, AI, upload). No Redis.
- Elections store an `ElectionVoter` receipt row and an unlinkable `ElectionVote` row, so a voter
  can verify participation without their ballot being traceable.
- Every sensitive action writes an `AuditLog` entry with actor, tenant, IP, and request ID.

## Testing

```powershell
npm test                     # unit tests (no database required)
npm run smoke                # requires seeded database + running server? No: drives the app directly
npm run db:test:setup        # create/reset quadra_test
$env:RUN_DB_TESTS="true"; npm test
```

The integration suite in `tests/integration` is skipped unless `RUN_DB_TESTS=true`. It verifies
cross-tenant 404s, feed isolation, group isolation, `.edu.pk` enforcement, and anonymous voting.

## Project layout

```
prisma/
  schema.prisma        # tenant-rooted data model (~45 models)
  seed.ts              # idempotent demo seed for two universities
scripts/
  bootstrap.ts         # one-command setup
  db-local-setup.ts    # create role + databases
  db-status.ts
  db-test-setup.ts
  gen-secrets.ts
  smoke.ts
  university-domain.ts
src/
  app.ts               # Express app + route mounting
  server.ts            # HTTP + Socket.IO + graceful shutdown
  config/env.ts        # Zod-validated environment
  db/prisma.ts
  lib/                 # crypto, jwt, password, mailer, moderation, pagination, audit...
  middleware/          # auth, csrf, validation, security, error handling
  modules/             # auth, users, feed, groups, alumni, carpools, marketplace, boosts,
                       # societies + elections, hub, ai, recommendations, notifications, admin
  sockets/             # Socket.IO server + tenant-scoped rooms
tests/
  unit/                # fast, no DB
  integration/         # RUN_DB_TESTS=true
```

## Environment

See `.env.example`. Important values:

- `DATABASE_URL` / `TEST_DATABASE_URL`
- `POSTGRES_ADMIN_URL` (only used by local setup)
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CSRF_SECRET`, `MFA_ENCRYPTION_KEY`, `VOTE_RECEIPT_SECRET`
- `UNIVERSITY_EMAIL_SUFFIX=.edu.pk`
- `MAIL_TRANSPORT=stream` (dev) or `smtp`
- `GEMINI_API_KEY` (optional; AI tools fall back to deterministic local guidance)
- `SEED_PASSWORD`

In production, all secrets must be at least 32 characters; the server refuses to boot with the
development defaults.

## Adding a university

```powershell
npm run university:domain:add -- newuniversity.edu.pk new-university --verify
```

The `University` row, registry entries, and domain must exist before any user can register.
Registration verifies that the `.edu.pk` address matches the university registry entry.
