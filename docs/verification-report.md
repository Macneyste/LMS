# Verification report

This report records what was checked on 24 December 2026, against commit
`11d2411`, and what could not be checked. It covers the code only; this report
and the [progress checklist](progress-checklist.md) were added after that
commit. Everything below was run, and the results are the ones observed. Where
something was not run, the report says so.

## Summary

- The web app, the API and the PostgreSQL database work together. They were
  checked by 60 API tests against a real database, 35 web unit tests and 81
  Playwright page checks across all three roles. The production builds succeed.
- The mobile app type-checks, passes its 43 tests and bundles for Android and
  iOS. It was **not** run on a device or emulator, and the Maestro flows were
  not run.
- Six of the seven business workflows in section 33 pass end to end through
  the API. The live class workflow depends on LiveKit, which was not available.
- Docker, LiveKit, Redis, S3, SMTP, ClamAV, push delivery and the EAS builds
  were not available here, so none of them has been exercised.

## Environment

| Item | Value |
| --- | --- |
| Machine | Windows 11, Node 26, npm 11 |
| Database | PostgreSQL 17, run locally by `apps/api/scripts/dev-db.mjs` |
| Browser | Chromium 1255, through `E2E_CHROMIUM` (see the Playwright notes) |
| File storage | Local driver (`STORAGE_DRIVER=local`) |
| Jobs | In-process queue (no Redis) |
| Not available | Docker, Redis, S3 or MinIO, LiveKit, SMTP, ClamAV, Android or iOS devices and emulators, an EAS account |

## Checks run

| Check | Command | Result |
| --- | --- | --- |
| Type check, all 8 workspaces | `npm run typecheck` | Passed |
| Lint | `npm run lint` | 0 errors, 13 warnings (all in `apps/web`) |
| Shared constants tests | `npm test -w @learnova/constants` | 25 passed |
| Validation tests | `npm test -w @learnova/validation` | 13 passed |
| API tests (Vitest and Supertest on PostgreSQL) | `npm test -w @learnova/api` | 60 passed in 7 files |
| Mobile tests (jest-expo, RN Testing Library) | `npm test -w @learnova/mobile` | 43 passed in 7 suites |
| Web unit tests (Vitest, RTL) | `npm test -w @learnova/web` | 35 passed in 5 files |
| Production build (web and API) | `npm run build` | Passed |
| Playwright page checks, every role | `npm run e2e` (navigation spec) | 81 passed in 3.2 minutes |
| Screenshots at the 8 viewports | `tests/e2e/screens.spec.ts` | 64 images in `docs/screenshots/` (8 pages × 8 viewports), taken at commit `7c00998`. None of the pages they show has changed visually since then. |
| Mobile bundles | `npx expo export --platform android --platform ios` | Android 4,734 modules, iOS 4,737 modules, Hermes bytecode, 8.6 MB each |
| Secret scan of the web build and both mobile bundles | Search for JWTs, database URLs, the seed password, S3, LiveKit, JWT and SMTP secrets, and private keys | Nothing found |
| OpenAPI document | `npm run openapi -w @learnova/api` | 146 paths and 198 operations; the committed file matches |
| GitHub Actions CI | `.github/workflows/ci.yml` | Passed on `db7b8b5`: typecheck, lint and unit tests, plus API tests on PostgreSQL. The Playwright job runs on demand only and was skipped. |

### What the Playwright page checks cover

`tests/e2e/navigation.spec.ts` signs in as an administrator, a teacher and a
student. It opens every page in each role's navigation and the first detail
page of each list. A check fails on a console error, an uncaught exception or
a failed API request. It does not fill in forms.

Two features added during this work were also driven by hand in Chromium:

- Course thumbnails: upload, display and removal.
- Course categories: add, rename and delete, then the matching audit log
  entries, with no layout overflow at 375 px.

Both cleaned up after themselves, so the development data was left as found.

## Business workflows (section 33)

| Workflow | Result | Evidence and gaps |
| --- | --- | --- |
| 01 Student enrollment | Passed (API) | `business-workflows.test.ts`. The administrator creates a student, the invitation email is sent and used once, and the student is enrolled. The student then signs in as a mobile client, opens and completes a lesson, and progress updates for both the student and the teacher. |
| 02 Assignment submission | Passed (API) | `workflows.test.ts`. A teacher creates and publishes an assignment, and students are notified. The student saves a draft and submits. Over-limit marks are rejected. Grading is hidden until published; publishing updates the GPA, and re-marking is recorded in the grade history. **Gap:** the grade notification to the student is checked as a real-time event, not as a stored notification. |
| 03 Live classes | Partial | Scheduling, the class roster and calendar listing are tested. Starting, joining, ending and recording need LiveKit, and the start request returns 503 without it. Joining from mobile is not built. |
| 04 Attendance | Passed (API) | `workflows.test.ts` and `realtime.test.ts`. The teacher takes and corrects attendance, students who are not enrolled are rejected, and the change is pushed in real time. The automated export test uses the courses report in CSV, Excel and PDF. The attendance report and its exports were checked against the running API, not by a committed test. |
| 05 Messaging | Passed (API) | `workflows.test.ts`, `realtime.test.ts` and the mobile `messages.test.tsx`. A message is delivered and read receipts update, and outsiders are refused. The teacher's reply is not tested as a separate step. |
| 06 Study planner | Passed (API) | `business-workflows.test.ts`. The plan appears in the calendar, the reminder is sent exactly once, and completion is idempotent and recorded. Goal completion triggers the celebration. |
| 07 Access control | Passed (API) | `business-workflows.test.ts`. Deactivation revokes every session, and protected requests, refresh and sign-in are then refused. After reactivation, access is restored. |

"Passed (API)" means each step was performed through the same HTTP API that
the web and mobile apps call. The apps' own screens were not driven through
these workflows.

## Security checks (section 31)

| Rule | Evidence |
| --- | --- |
| Passwords are hashed with Argon2id and never returned | `auth.test.ts` |
| Web requests use HttpOnly cookies and a CSRF token | `auth.test.ts` |
| Lockout after repeated failures, with a generic error message | `auth.test.ts` |
| Refresh tokens rotate, and replaying an old one revokes the session | `auth.test.ts` |
| Users cannot change their own role, and client-sent roles are ignored | `rbac.test.ts` |
| Students cannot read another student's records or change grades or attendance | `rbac.test.ts` |
| Teachers cannot reach unassigned courses | `rbac.test.ts`, `course-management.test.ts` |
| Only administrators manage courses, teachers, categories and the audit log | `course-management.test.ts`, `management.test.ts` |
| Files: content sniffing, owner checks, and signed links that fail when tampered with | `management.test.ts` |
| No secrets in the web or mobile bundles | Secret scan above |
| Unsafe production settings stop the server from starting | Enforced in `apps/api/src/config/env.ts`; not covered by a test |
| The seed refuses to run in production or staging | Enforced in the seed script; not covered by a test |

## Not verifiable here

| Service | What depends on it | What was checked instead |
| --- | --- | --- |
| Docker, Compose and Nginx | Container images, the full stack, HTTPS | The files were reviewed. No image was built. |
| LiveKit | Starting and joining classes, screen share, camera and microphone, recordings | The API refuses with 503 when LiveKit is not configured. |
| Redis and BullMQ | The shared job queue, and Socket.IO across several API instances | Jobs ran in-process. The tests wait for them to finish. |
| S3 or MinIO | Object storage in production | The local storage driver, through the same API |
| SMTP | Real email delivery | An in-memory outbox in the tests |
| ClamAV | Virus scanning of uploads | Uploads are recorded with scan status `SKIPPED`. |
| Expo push and EAS | Push delivery, native Android and iOS builds | Bundles exported locally. The EAS workflow needs `EXPO_TOKEN`, and push needs an EAS project ID. |
| Devices and emulators | Running the app, and the 6 Maestro flows | Type checks, Jest tests and bundle export |

## Known gaps and limitations

- **Reference image.** The reference image named in the specification was
  never provided. The design follows the original Learnova build, and no
  visual comparison against the reference was possible.
- **Mobile.**
  - Joining a live class with video works on the web only. Teachers can start
    and end a class from mobile.
  - Course authoring is web only.
  - Institution details and the grading scale are edited on the web only.
- **Tests.**
  - Web forms, filters, pagination and uploads are covered by API tests and a
    few manual browser checks, not by automated browser tests.
  - Most mobile screens have no unit tests. Login, session persistence,
    messages, links and offline files do.
  - There are no mobile screenshots.
- **Old build.** `legacy/` (278 tracked files) holds the earlier Next.js and
  Supabase build for reference. No data was imported from its Supabase
  database, and no import script exists.
- **Playwright locally.** The pinned `@playwright/test` 1.66.1 expects
  Chromium build 1260, which is not installed on this machine. The runs used
  the installed build 1255 through `E2E_CHROMIUM`. Running
  `npx playwright install chromium` gives the expected build.
- **Windows.** Run Expo and Vitest from a shell whose working directory starts
  with an uppercase drive letter (`C:\`). With a lowercase `c:\`, Node loads
  some packages twice. The web test setup now works either way, and the
  mobile guide explains the Expo case.

## Definition of done (section 39)

| Criterion | Status | Evidence |
| --- | --- | --- |
| The web app works independently | Yes | Build and 81 page checks |
| The Android app works | Not verified | The bundle compiles and the tests pass. Not run on a device. |
| iOS implemented and build-verified where available | Partly | The iOS bundle compiles. A native build needs EAS or macOS. |
| One shared backend and database | Yes | All clients call `/api/v1` on the same PostgreSQL database. |
| Real authentication | Yes | `auth.test.ts`, Playwright sign-in |
| All three roles work | Yes | `rbac.test.ts`, page checks for each role |
| Multiple students and teachers | Yes | Seed data (12 students, 4 teachers), multi-user tests |
| Permissions enforced on the server | Yes | Security checks above |
| Forms save real data | Yes (API) | Create and update paths are tested through the API. Web forms are not automated in a browser. |
| All navigation items work | Web: yes. Mobile: not run. | Page checks; mobile link unit tests |
| All buttons perform their actions | Not fully verified | No automated check clicks every button. |
| Dashboard values and charts come from records | Yes | `workflows.test.ts` reference dashboard values |
| File uploads | Yes (local storage) | `management.test.ts`, `course-management.test.ts` |
| Submissions, grade publishing, grade viewing | Yes | `workflows.test.ts` |
| Attendance persists | Yes | `workflows.test.ts` |
| Real-time communication | Yes (single instance) | `realtime.test.ts` |
| Notifications | In-app: yes. Email and push: not verified. | `workflows.test.ts`, `business-workflows.test.ts` |
| Web and mobile stay in sync | Yes (API level) | Shared API and socket events. Not observed on two real devices. |
| Production builds | Web and API: yes. Docker and native: not built. | `npm run build` |
| Critical workflows pass | 6 of 7 (API level) | Business workflows table above |
| Original visual identity | Kept, not compared | Reference image missing |
| Limitations documented | Yes | This report, the [mobile guide](mobile.md), the [checklist](progress-checklist.md) |
