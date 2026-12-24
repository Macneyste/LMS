# Deployment

This guide builds and runs Learnova with Docker. Nothing in this repository
deploys to a server or publishes to an app store automatically. Each release
needs an explicit decision by the project owner.

## Images

| Image | Dockerfile | Contents |
| --- | --- | --- |
| API | `infrastructure/docker/api.Dockerfile` | Node 24 (Debian slim). The `build` stage compiles the API and runs migrations and the seed. The `runtime` stage holds production dependencies only, runs as user `node`, exposes 4000 and checks `/health` |
| Web | `infrastructure/docker/web.Dockerfile` | Vite build served by Nginx 1.29. It falls back to `index.html` for client routes, caches `/assets/` as immutable and checks `/healthz` |

The web image takes one build argument, `VITE_API_URL`. Leave it empty when the
proxy serves the web app and the API from the same origin. The web image never
receives a secret.

```sh
docker build -f infrastructure/docker/api.Dockerfile --target runtime -t learnova-api .
docker build -f infrastructure/docker/web.Dockerfile -t learnova-web .
```

Build from the repository root. `.dockerignore` keeps `.env`, `node_modules`,
local data, certificates and backups out of the build context.

## Compose stack

`docker-compose.yml` runs the whole system on one machine:

| Service | Role | Ports on the host |
| --- | --- | --- |
| `postgres` | PostgreSQL 17 | 127.0.0.1:5432 |
| `redis` | Redis 7 with append-only persistence, for BullMQ and the Socket.IO adapter | 127.0.0.1:6379 |
| `minio` + `minio-init` | S3-compatible storage. `minio-init` creates a private bucket | 127.0.0.1:9000, console :9001 |
| `mailpit` | Development SMTP server and inbox | 127.0.0.1:1025, inbox :8025 |
| `livekit` | LiveKit development server | 7880, 7881, 7882/udp |
| `clamav` | Optional malware scanner (profile `scan`) | 127.0.0.1:3310 |
| `migrate` | Runs `prisma migrate deploy` once, then exits | none |
| `seed` | Development data (profile `seed`). It refuses `NODE_ENV=production` | none |
| `api` | REST API and Socket.IO | none (through the proxy) |
| `worker` | BullMQ worker: notifications, email, push, reminders | none |
| `web` | Static web app | none (through the proxy) |
| `proxy` | Nginx with TLS in front of `api` and `web` | 80, 443 |

```sh
cp .env.example .env                       # JWT secrets, SEED_USER_PASSWORD, ...
sh infrastructure/scripts/dev-certs.sh     # self-signed certificate for localhost
docker compose up -d --build
docker compose --profile seed run --rm seed   # optional development data
docker compose --profile scan up -d clamav    # optional; also set CLAMAV_HOST=clamav in .env
```

The `x-api-env` block in the Compose file points the API and worker at the
container hostnames: `postgres`, `redis`, `minio`, `mailpit` and `livekit`.
Browsers cannot resolve those names. Two settings give browsers addresses they
can reach instead:

- `S3_PUBLIC_ENDPOINT` signs file URLs with a public host.
- `LIVEKIT_PUBLIC_URL` is the LiveKit address that clients connect to.

Data lives in four named volumes: `pgdata`, `redisdata`, `miniodata` and
`uploads`. `docker compose down` keeps them. **`docker compose down -v` deletes
them, and all data with them.**

## HTTPS

`infrastructure/nginx/proxy.conf` does the following:

- Redirects HTTP to HTTPS, and serves TLS 1.2 and 1.3 only.
- Reads its certificate from `infrastructure/nginx/certs/fullchain.pem` and
  `privkey.pem`. That folder is ignored by git.
- Sends these headers: HSTS, `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy` and `Permissions-Policy`.
- Proxies `/api/`, `/static/`, `/socket.io/` (with WebSocket upgrade) and
  `/health` to the API, and everything else to the web app.
- Limits `/api/v1/auth/` to 10 requests a minute per IP, on top of the API's
  own limits.
- Caps request bodies at 10 MB, except on the upload endpoint
  `/api/v1/files`. That endpoint accepts up to 4200 MB, which covers the
  largest upload purpose (class recordings, 4 GB), and streams the body to the
  API without buffering. The API then applies the exact limit for each purpose.

`dev-certs.sh` makes a self-signed certificate for `localhost`. In production,
put certificates from your certificate authority in the same two files, for
example from Let's Encrypt. Then reload the proxy:

```sh
docker compose exec proxy nginx -s reload
```

## Environment

Every variable is described in `.env.example`. The API validates its
environment when it starts. With `NODE_ENV=production` it refuses to start
when any of these is true:

- the two JWT secrets are equal or look like placeholders;
- S3 storage is not configured;
- `SMTP_HOST` is missing.

Public values are the only ones that reach the clients:

- `VITE_API_URL` is compiled into the web build.
- `EXPO_PUBLIC_API_URL` is compiled into the mobile build.

Everything else, including database credentials, JWT secrets, S3 keys, SMTP
passwords and LiveKit secrets, stays in the API and worker containers.

## Production checklist

Do these before serving real users:

1. Set `NODE_ENV=production`, `COOKIE_SECURE=true`, and `WEB_URL` / `API_URL`
   to the public HTTPS address.
2. Generate new `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values (48 random
   bytes each), and set a strong `POSTGRES_PASSWORD`.
3. Point `SMTP_*` at a real mail provider. Mailpit is for development only and
   delivers nothing.
4. Use managed S3 or a MinIO with its own credentials. Replace the development
   defaults `learnova` / `learnova-dev-secret`, and keep the bucket private.
5. Run LiveKit with your own key and secret, or use LiveKit Cloud. Set
   `LIVEKIT_URL`, `LIVEKIT_PUBLIC_URL`, `LIVEKIT_API_KEY` and
   `LIVEKIT_API_SECRET`.
6. Enable ClamAV and set `CLAMAV_HOST`.
7. Install real TLS certificates.
8. Never run the `seed` service. It refuses production anyway. Create the
   first administrator with `npm run bootstrap:admin -w @learnova/api`, which
   reads `ADMIN_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD`. Then change that
   password.
9. Leave `SEED_USER_PASSWORD` empty.
10. Set `EXPO_PROJECT_ID` (and optionally `EXPO_ACCESS_TOKEN`) if mobile push
    is used.
11. Schedule `infrastructure/scripts/backup.sh` and test a restore. See
    [database](database.md#backups-and-restore).
12. Close the host ports you do not need. Postgres, Redis, MinIO and Mailpit
    bind to 127.0.0.1 in the Compose file.

## Updating a running stack

```sh
sh infrastructure/scripts/backup.sh            # back up first
git pull
docker compose up -d --build                   # migrate runs before the API starts
```

Migrations only move forward. To undo a release, restore the backup into a new
database rather than editing migrations by hand.

## Health checks

- `GET /health` (also `/api/v1/health`) reports the status of the database and
  of Redis when it is configured. It returns 503 when a check fails.
- The web container answers `GET /healthz`.

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request:

- typecheck, lint and the unit tests for the packages, web and mobile;
- the API tests against a PostgreSQL service;
- the web build.

The Playwright job runs only when started by hand (workflow_dispatch). It
seeds a database, starts the API and the web app, and runs every end-to-end
test.

`.github/workflows/mobile-preview.yml` starts an EAS preview build by hand. It
needs the `EXPO_TOKEN` secret and never submits to an app store.
