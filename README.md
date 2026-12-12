# Viralyz App

Seller Creative Studio: sellers confirm their brand and products, pick a reference ad, and get batches of ready-to-post ad creatives, each with a pre-flight check. Results imports close the loop by comparing those checks with real impressions and clicks.

## Stack

- **Next.js 16** (App Router) + TypeScript + Tailwind CSS v4
- **Prisma 7** + Postgres (Neon in production)
- Auth: email/password cookie sessions **or** Clerk SSO
- Access: invite-only signup (`INVITE_ONLY`), waitlist and admin invites
- Copy: Anthropic (`ANTHROPIC_API_KEY`). Images: fal.ai (`FAL_KEY`)
- Storage: S3, then Vercel Blob, then Postgres in production, else `public/uploads/`
- Jobs: resumed inline and by `/api/cron/studio`, **or** BullMQ + Redis (`npm run worker`)
- Email: Resend (console mock when unset)

## Quick start

```bash
cp .env.example .env      # set DATABASE_URL and SESSION_SECRET (32+ characters)
npm install
npx prisma migrate deploy
npm run db:seed           # admin, demo seller and tester accounts; prints any generated password
npm run dev
```

Open [http://localhost:3000/login](http://localhost:3000/login). Set `DEMO_LOGIN=true` for a one-click sign-in as the seeded demo seller, which has a brand, references, creatives and a results import, so every screen works without API keys.

## Screens

| Route | What it does |
|-------|--------------|
| `/brand` | Import a brand from a store URL, confirm colours, voice and product |
| `/discover` | Browse reference ads (Meta Ad Library, samples, your own uploads) |
| `/studio` | Brief a batch (product, reference, angles, placements) and review the proofs |
| `/creatives` | Every ad made, filtered by placement and check verdict; rewrite wording, export |
| `/results` | Import a performance CSV and see how the checks lined up with real clicks |
| `/account`, `/admin` | Account settings; invites, roles and credits for admins |

## API

All routes need a session except auth, waitlist, health and cron.

- Auth: `POST /api/login`, `/api/signup`, `/api/logout`, `/api/password-reset`, `/api/password-reset/confirm`, `/api/claim-invite`
- Brand: `GET|POST /api/brand`, `POST /api/brand/import`
- References: `/api/references`, `/api/references/[id]`, `/api/references/upload`, `/api/references/sample`
- Studio: `POST /api/studio/generate`, `GET /api/studio/creatives/[id]`, `.../download`, `POST .../fix` (rate limited)
- Results: `POST /api/results/import`, `GET /api/results/calibration`
- Admin: `/api/admin/{accounts,credits,invites,roles,waitlist}`
- Ops: `GET /api/health` (which backends are active), `GET /api/cron/studio` (Vercel cron, `CRON_SECRET`)

## Production adapters

Every adapter falls back to a local implementation when its env vars are empty. `curl http://localhost:3000/api/health` shows which are active. See `.env.example` for the full list.

| Concern | Env | Local default |
|---------|-----|---------------|
| SSO | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Email/password cookies |
| Invites | `INVITE_ONLY`, `ADMIN_EMAILS`, `SUPER_ADMIN_EMAILS` | Invite-only on |
| Email | `RESEND_API_KEY`, `RESEND_FROM` | Console mock |
| Queue | `REDIS_URL` | Inline, resumed on read and by cron |
| Storage | `S3_*` or `BLOB_READ_WRITE_TOKEN` | `public/uploads/` |
| Copy | `ANTHROPIC_API_KEY` | Studio switched off |
| Images | `FAL_KEY`, `IMAGE_PROVIDER` | Studio switched off |
| Discover ingest | `META_AD_LIBRARY_TOKEN` | Samples and uploads only |

### Local services (optional)

```bash
docker compose up -d   # Postgres, Redis, MinIO
npm run worker         # Studio and Meta ingest jobs from Redis
```

## Environments

| Env | Config |
|-----|--------|
| **local / prod** | Postgres `DATABASE_URL` (Neon recommended) |
| **local + services** | `docker compose up -d` + `npm run worker` |
| **Auth** | `GET /api/login` → redirects to `/login`; `POST /api/login` signs in |

## Docs

- `docs/superpowers/` — the Seller Creative Studio spec, build plan and handoff
- `reference/HANDOFF.md` — design tokens
- `docs/archive/creator-backend-spec.md` — the retired creator-product backend spec, kept for history

## Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Dev server |
| `npm run build` | Prisma generate, `migrate deploy`, production build |
| `npm run check` | Type check, lint (no warnings) and tests |
| `npm test` | Tests only (need a real Postgres) |
| `npm run worker` | BullMQ Studio and ingest worker (requires `REDIS_URL`) |
| `npm run ingest:meta` | One-off Meta Ad Library ingest |
| `npm run db:migrate` | Migrations |
| `npm run db:seed` | Admin, demo seller and tester seed (refuses in production) |
| `npm run db:reset` | Reset DB + seed |
| `npm run lint` | ESLint |
