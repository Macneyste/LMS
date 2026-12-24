# Architecture

```mermaid
flowchart LR
  web[Web app<br/>React + Vite] -- "REST + cookies" --> nginx
  mobile[Mobile app<br/>Expo] -- "REST + bearer" --> nginx
  nginx[Nginx<br/>HTTPS] --> api[API<br/>Express]
  web -. "Socket.IO" .-> nginx
  mobile -. "Socket.IO" .-> nginx
  api --> pg[(PostgreSQL)]
  api --> redis[(Redis)]
  worker[Worker<br/>BullMQ] --> redis
  worker --> pg
  api --> s3[(S3 / MinIO)]
  api --> smtp[SMTP]
  worker --> smtp
  worker --> expo[Expo push]
  api --> livekit[LiveKit]
  api --> clamav[ClamAV]
```

Both clients talk to one REST API under `/api/v1`. Neither client connects to
PostgreSQL, Redis, S3 or LiveKit with credentials. The API signs short-lived
URLs and tokens for them instead.

## API layout (`apps/api/src`)

| Folder | Contents |
| --- | --- |
| `routes/index.ts` | Mounts every controller under `/api/v1` |
| `controllers/` | Route definitions, request validation (Zod from `@learnova/validation`) and OpenAPI metadata |
| `services/` | Business rules. `access.service.ts` holds every course and student access check |
| `middleware/` | Authentication, roles, CSRF, rate limits and the error handler |
| `lib/` | Prisma, storage, mailer, push, LiveKit, ClamAV, tokens, password hashing |
| `jobs/` | BullMQ queue and the reminder scans |
| `sockets/` | Socket.IO server and room authorisation |

Responses use `{ data }` or `{ data, meta }`. Errors use
`{ error: { code, message, details } }`. Validation errors return 422, with
`details.fields` naming each invalid field. The OpenAPI document is generated
from the controllers (`npm run openapi -w @learnova/api`). It is saved to
`docs/api/openapi.json` and served at `/api/docs`.

## Authentication

Passwords are hashed with Argon2id. A sign-in creates a `Session` and a
`RefreshToken`. The access token is a JWT that lasts 15 minutes. The refresh
token lasts 30 days by default; only its hash is stored.

**Web (cookies).** Sign-in sets three cookies:

- `lv_access` (httpOnly, path `/`)
- `lv_refresh` (httpOnly, path `/api/v1/auth`)
- `lv_csrf` (readable by scripts)

Every request that changes data must send the `lv_csrf` value in the
`X-CSRF-Token` header (double-submit). Cookies are `SameSite=Lax`, and
`Secure` when `COOKIE_SECURE=true`.

**Mobile (bearer).** The app sends `platform: "IOS" | "ANDROID"` on sign-in and
receives `accessToken` and `refreshToken` in the response body. Both are kept
in SecureStore. Requests carry `Authorization: Bearer <access>`, and the
refresh call sends `{ refreshToken }`. The shared `@learnova/api-client`
handles both modes. It refreshes once on a 401 and then retries the request.

**Rotation.** Every refresh issues a new refresh token. A rotated token may be
replayed for a few seconds, so parallel tabs keep working. After that, a replay
revokes the whole session and writes an audit entry.

**Lockout and rate limits.**

- Repeated failed sign-ins lock the account. The thresholds are in system
  settings.
- Sign-in allows 10 attempts per 15 minutes per IP and email.
- Password recovery allows 8 per 15 minutes.
- Refresh allows 60 per 5 minutes.
- Uploads allow 200 per 15 minutes.
- Nginx adds its own limit on `/api/v1/auth/`.

**Recovery and invitations.** Password resets and email verification use
single-use codes. Their hashes are kept in the database. Administrators invite
users, and the invitation link lets the user set their first password.

## Authorization

The role always comes from the database row of the signed-in user, never from
the request. `requireRole(...)` guards routes. Services then check each record
through `access.service.ts`:

- **Administrators** reach everything. Only administrators change roles, and
  nobody can change their own role (`users.service.ts`).
- **Teachers** reach only the courses they are assigned to (`CourseTeacher`),
  and the students enrolled in those courses. Grading, attendance and course
  content need `assertCourseAccess(actor, courseId, "manage")`.
- **Students** reach only their own records and the courses they are enrolled
  in. They can never manage a course, so grades and attendance are read-only
  for them.
- **Messaging:** administrators can message anyone. Teachers can message staff
  and the students in their courses. Students can message their teachers,
  administrators and, when the setting allows it, classmates.

`apps/api/test/rbac.test.ts` covers these rules against a real database.

## Realtime

Socket.IO shares the API's HTTP server. A web socket authenticates with the
`lv_access` cookie and a mobile socket with `auth.token`. On connect, a user
joins these rooms:

- `user:<id>`
- `role:<role>`
- `course:<id>` for each course they may see

Joining a conversation room is checked separately. With Redis configured, the
Redis adapter lets the API and the worker emit to the same rooms.

| Event | Sent when |
| --- | --- |
| `message:sent`, `message:received`, `message:read` | Chat messages and read receipts |
| `notification:created`, `notification:read` | Notifications |
| `assignment:created`, `assignment:submitted`, `assignment:graded` | The assignment lifecycle |
| `attendance:updated` | A teacher records attendance |
| `course:updated`, `enrollment:created` | Course content and enrolments |
| `lesson:completed`, `progress:updated`, `achievement:earned` | Learning progress |
| `liveclass:started`, `liveclass:ended`, `schedule:updated` | Live classes and schedules |

The event names and the query keys each event invalidates are defined once in
`@learnova/constants` (`SOCKET_EVENTS`, `SOCKET_INVALIDATES`). Both clients use
these definitions.

## Files

Uploads go to `POST /api/v1/files?purpose=...` as multipart. The API:

1. Applies a size limit for the upload purpose.
2. Checks the real file type from its contents, not the file name.
3. Scans the file with ClamAV when `CLAMAV_HOST` is set. Otherwise it records
   the scan as `SKIPPED`.
4. Stores the file in S3/MinIO, or on local disk in development.

Students may upload only avatars and submission attachments. Downloads return
a signed URL that expires after `SIGNED_URL_TTL_SECONDS`. In Docker,
`S3_PUBLIC_ENDPOINT` sets the hostname that browsers use in those URLs.

## Live classes

The API creates LiveKit rooms and signs a join token for each participant with
`LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`. Clients receive only the token and
`LIVEKIT_PUBLIC_URL`. Attendance for a class is recorded by the teacher
(`/attendance/classes/:liveClassId`).

## Background jobs

`jobs/queue.ts` defines four jobs:

- `notification.deliver`: socket, email and Expo push
- `email.send`
- `reminders.scan`: every minute. It covers upcoming classes, deadlines, study
  plans and calendar reminders, and sends each reminder once.
- `sessions.cleanup`: daily

With `REDIS_URL` set, the jobs run in BullMQ with retries, in the worker process
(`node dist/worker.js`). Without Redis, as in local development and tests, they
run inside the API process.

## Academic rules

- GPA uses a 10-point scale.
- A late arrival counts as attended. An excused absence is left out of the
  attendance rate.
- Lesson durations are stored in seconds.
- Course progress is the share of required lessons completed. Grade averages
  use published grades only.

## Clients

- **Web (`apps/web`):** React Router with one route tree per role
  (`/admin`, `/teacher`, `/student`), TanStack Query for server state and
  Zustand for the session.
- **Mobile (`apps/mobile`):** Expo Router with one folder per role (`app/admin`,
  `app/teacher`, `app/student`), each with its own tab bar. The
  [mobile guide](mobile.md) has the details.
- **Shared:** both clients use the same types (`@learnova/shared-types`), Zod
  schemas (`@learnova/validation`), API client (`@learnova/api-client`) and
  design tokens (`@learnova/design-tokens`).
