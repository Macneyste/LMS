# Learnova

Learnova is a learning management system for administrators, teachers and
students. One npm workspace holds the web app, the mobile app, the API and the
packages they share.

| Part | Path | Stack |
| --- | --- | --- |
| Web app | `apps/web` | React 19, Vite, TypeScript, Tailwind CSS 4, React Router, TanStack Query, Zustand, React Hook Form, Zod, Recharts |
| Mobile app | `apps/mobile` | Expo SDK 58, Expo Router, NativeWind, TanStack Query, Zustand, SecureStore, expo-video, expo-notifications |
| API | `apps/api` | Express 5, TypeScript, Prisma 7, PostgreSQL 17, Socket.IO, BullMQ + Redis, Argon2id, JWT |
| Shared packages | `packages/*` | `shared-types`, `validation` (Zod schemas), `api-client`, `design-tokens`, `constants`, `config` (ESLint and TS presets) |

Other folders:

- `tests/` holds Playwright end-to-end tests and the screenshot suite.
- `infrastructure/` holds the Dockerfiles, the Nginx configuration and the backup scripts.
- `docs/` holds the documentation listed below.
- `legacy/` is the earlier Next.js build. Nothing uses it and it is kept for reference only.

## Requirements

- Node.js 22.12 or newer, with npm 11.
- Either Docker with Compose, or nothing else. Without Docker an embedded
  PostgreSQL 17 runs from npm, and Redis, S3, SMTP and LiveKit are optional in
  development.

## Quick start without Docker

```sh
npm ci
cp .env.example .env
```

Fill in `.env`:

- `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`: two different random strings.
  The command to generate them is in `.env.example`.
- `DATABASE_URL=postgresql://postgres:postgres@localhost:54329/learnova`
- `SEED_USER_PASSWORD`: a password of your choice for the development accounts.
- Leave `REDIS_URL`, `S3_ACCESS_KEY` and `SMTP_HOST` empty. Jobs then run in
  process, files are stored under `apps/api/.data/uploads`, and emails are
  written to the API log.

Then run each of these in its own terminal:

```sh
node apps/api/scripts/dev-db.mjs     # embedded PostgreSQL on port 54329; keep it running
npm run db:deploy && npm run db:seed # apply migrations, add development data
npm run dev                          # API on :4000 and web on :5173
```

Open http://localhost:5173 and sign in with one of the
[development accounts](docs/dev-accounts.md).

## Quick start with Docker Compose

```sh
cp .env.example .env                 # set the JWT secrets and SEED_USER_PASSWORD
sh infrastructure/scripts/dev-certs.sh
docker compose up -d --build
docker compose --profile seed run --rm seed
```

| Service | URL |
| --- | --- |
| Learnova, through Nginx with HTTPS | https://localhost |
| Mailpit inbox | http://localhost:8025 |
| MinIO console | http://localhost:9001 |
| API docs (Swagger UI) | https://localhost/api/docs |

The [deployment guide](docs/deployment.md) describes each service.

## Mobile app

```sh
npm run dev:mobile                   # Expo dev server; scan the QR code with Expo Go or a dev build
```

On a physical device, set `EXPO_PUBLIC_API_URL` to your computer's LAN address.
The [mobile guide](docs/mobile.md) covers EAS builds, push notifications and
Maestro flows.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | API and web app with reload |
| `npm run dev:mobile` | Expo dev server |
| `npm run build` | Build every workspace |
| `npm run typecheck` | TypeScript in every workspace |
| `npm run lint` | ESLint in every workspace |
| `npm test` | Unit and integration tests in every workspace |
| `npm run e2e` | Playwright against a running API and web app |
| `npm run db:migrate` | Create a migration from schema changes (development) |
| `npm run db:deploy` | Apply pending migrations |
| `npm run db:seed` | Add development data. It refuses to run in production or staging |
| `npm run db:studio` | Prisma Studio |
| `npm run openapi -w @learnova/api` | Regenerate `docs/api/openapi.json` |
| `npm run bootstrap:admin -w @learnova/api` | Create the first administrator from `ADMIN_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD` |

## Testing

- **API:** `npm test -w @learnova/api` uses Vitest and Supertest against a
  real PostgreSQL. It starts a disposable embedded database unless
  `TEST_DATABASE_URL` is set.
- **Web:** `npm test -w @learnova/web` uses Vitest and React Testing Library.
- **Mobile:** `npm test -w @learnova/mobile` uses Jest (jest-expo) and React
  Native Testing Library.
- **Packages:** `npm test -w @learnova/constants -w @learnova/validation`.
- **End to end:** with the API and web app running on seeded data, run
  `E2E_PASSWORD=<SEED_USER_PASSWORD> npm run e2e`. `tests/e2e/navigation.spec.ts`
  visits every page for every role. `tests/e2e/screens.spec.ts` checks eight
  viewports from 1440×900 to 360×800 for horizontal overflow and writes
  screenshots to `docs/screenshots/`.
- **Mobile flows:** Maestro flows are in `apps/mobile/maestro/`.

GitHub Actions runs typecheck, lint, the unit tests, the API tests against
PostgreSQL and the web build on every push. The Playwright job runs when started
manually.

## Documentation

- [Architecture](docs/architecture.md): authentication, authorization, realtime, storage, jobs
- [Database](docs/database.md): entity relationship diagram, migrations, backups
- [Deployment](docs/deployment.md): Docker images, Compose, HTTPS, production checklist
- [Mobile](docs/mobile.md): Expo, EAS builds, push notifications, Maestro
- [Development accounts](docs/dev-accounts.md)
- [API reference](docs/api/openapi.json): OpenAPI 3. Swagger UI is served at `/api/docs`
- [Progress checklist](docs/progress-checklist.md)
- [Verification report](docs/verification-report.md)

## Security rules the code enforces

- Secrets stay in the API. The web and mobile builds get only `VITE_*` and
  `EXPO_PUBLIC_*` values, and those hold no secrets.
- Passwords are hashed with Argon2id and never stored in plain text.
- Roles come from the database, never from the request. Only administrators
  change roles, and nobody can change their own.
- Teachers reach only the courses they are assigned to. Students reach only
  their own records and the courses they are enrolled in. Students cannot edit
  grades or attendance.
- Development accounts exist only through the seed, which refuses to run in
  production.
