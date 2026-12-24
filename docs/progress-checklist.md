# Progress checklist

This checklist maps every section of the build specification (sections 01 to 40)
to what is in the repository. It was last updated on 24 December 2026. For the
checks behind each status, see the [verification report](verification-report.md).

| Status | Meaning |
| --- | --- |
| Done | Built, and checked here by automated tests or by running it |
| Built, not verified | The code is in place, but it needs a service, credential or device that was not available here |
| Partial | Some of the section is missing. The note says what. |

## Specification sections

| # | Section | Status | Notes |
| --- | --- | --- | --- |
| 01 | Project overview | Done | The web app, the mobile app and the API share one Express API and one PostgreSQL database. |
| 02 | Technology stack | Done | React 19 with Vite and TypeScript. Expo SDK 58 (React Native). Express 5, Prisma 7 and PostgreSQL. Socket.IO, S3, LiveKit, Redis and BullMQ. The local checks used PostgreSQL 17, local file storage and in-process jobs. S3, LiveKit and Redis were not run here. |
| 03 | Existing project | Partial | The earlier Next.js and Supabase build is kept unchanged in `legacy/`. Its demo login, hardcoded users, hardcoded statistics and role switcher are gone from the new apps. **Gap:** no data was imported from the old Supabase database, and no import script exists. There was no access to a hosted Supabase project, so nothing in it was read, changed or deleted. |
| 04 | UI and UX requirements | Partial | The reference image was never attached. The design follows the colours, type and layout of the original Learnova build. It could not be compared with the reference. There is no dark mode, landing page or device frame. Web pages were checked at all eight viewports. |
| 05 | Design system | Done | The web and mobile apps share the `packages/design-tokens` colours, type, spacing and radii. |
| 06 | Project architecture | Done | `apps/web`, `apps/mobile` and `apps/api`, plus `packages/` for shared types, validation, the API client, design tokens, constants and config. |
| 07 | Roles and authorization | Done | The server enforces every role check; the apps only hide what a role cannot use. A client-supplied role is never trusted, and users cannot change their own role. Covered by `rbac.test.ts`, `management.test.ts` and `course-management.test.ts`. |
| 08 | Administrator module | Done | Web: all 14 sidebar items. The dashboard is built from records. Student and teacher management generates IDs (for example `STU-2026-0013`). Course management covers thumbnail upload, a categories page, publish and archive. Enrollment management supports bulk enrollment and reassignment. Reports have date and course filters and export to PDF, Excel and CSV. Settings include an audit log page. |
| 09 | Teacher module | Done, live video not verified | Web: all 11 sidebar items, course modules and lessons, assignments, grading with history, attendance and students. Starting a class, screen share, camera and microphone controls and recording use LiveKit, which was not available here (the start request returns 503). |
| 10 | Student module | Done, live video not verified | Web: all 11 sidebar items. Joining a live class and watching recordings need LiveKit and object storage. |
| 11 | Student web dashboard | Partial | Every value comes from the database (tested in `workflows.test.ts`). The layout could not be matched against the reference image, which was never provided. |
| 12 | Mobile requirements | Built, not verified | The code covers expo-router navigation, SecureStore sessions, the document picker, the camera, native video, push notifications, offline downloads, pull-to-refresh, `learnova://` deep links, safe areas, keyboard-aware forms and Socket.IO sync. The app was type-checked, unit-tested and bundled for Android and iOS. It was not run on a device or emulator here. |
| 13–22 | Mobile screens 01–10 | Built, not verified | Home, Study Planner, Calendar, Assignments, Attendance, Progress, Grades, Achievement Celebration, Achievements and Profile. All ten use the shared API. They were not run on a device or compared with the reference. |
| 23 | Admin and teacher mobile | Partial | Admin: Home, Users, Courses, Profile, enrollments, reports with export, messages, calendar, settings and platform settings. Teacher: Home, Classes, Assignments, Profile, courses, students, resources, attendance, grading, messages and calendar. **Web only:** live class video (teachers can start and end a class from mobile), course authoring, and institution details and the grading scale. |
| 24 | Authentication | Done | Login, refresh-token rotation that revokes the session on replay, sign-out and sign-out everywhere, account lockout, password reset codes, password change, email verification, invitation and activation, and a session list with revoke. Emails go through SMTP. The tests read them from an in-memory outbox, and real delivery was not tested. |
| 25 | PostgreSQL database | Done | 50 models and 24 enums. The migrations add check constraints, triggers and partial indexes. See [database](database.md). |
| 26 | REST API | Done | `/api/v1`: 146 paths and 198 operations. The OpenAPI document is in `docs/api/openapi.json`, and Swagger UI is at `/api/docs`. |
| 27 | Real-time sync | Done | Socket.IO with user, role, course and conversation rooms, tested against a real server in `realtime.test.ts`. The Redis adapter for running several API instances was not exercised. |
| 28 | Notifications | Partial | In-app notifications: done and tested. Email: built, SMTP not verified. Push: built, but sending needs an EAS project ID and a device, so delivery was not verified. |
| 29 | Files and resources | Done, S3 not verified | Uploads, content-type sniffing, checksums, owner checks and signed download links were tested with the local driver. The S3 or MinIO driver and ClamAV scanning are built but were not run here. |
| 30 | Academic calculations | Done | Grade letters, GPA, attendance rates, streaks, course progress and achievements. Covered by `academics.test.ts` and the API workflow tests. |
| 31 | Security | Done | Argon2id password hashes, HttpOnly cookies with a CSRF token on the web, bearer tokens on mobile, rate limits and server-side permission checks. The server refuses to start with unsafe production settings. The mobile bundle was scanned and contains no secrets. |
| 32 | Development seed data | Done | 1 administrator, 4 teachers and 12 students. The password comes from `SEED_USER_PASSWORD`, and the seed refuses to run in production or staging. See [development accounts](dev-accounts.md). |
| 33 | Business workflows | Partial | Workflows 01, 06 and 07 are tested end to end through the API. Workflows 02, 04 and 05 are tested through the API but not through the app interfaces. Workflow 03 (live classes) needs LiveKit, and joining from mobile is not built. |
| 34 | Testing and QA | Partial | Backend: 60 API tests. Web: 35 unit tests, 81 Playwright page checks and 64 screenshots. Mobile: 43 Jest tests. **Gaps:** web forms, filters, pagination and uploads are not exercised in a browser. Six Maestro flows exist but have not been run. There are no mobile screenshots and no comparison with the reference. |
| 35 | Environment configuration | Done | `.env.example` lists every variable. The API validates its settings at startup. |
| 36 | Deployment | Built, not verified | Dockerfiles, Compose, Nginx with HTTPS, and backup and restore scripts are in place, but Docker was not available here. GitHub Actions CI passes. The Playwright and EAS workflows run on demand only; EAS needs `EXPO_TOKEN`. |
| 37 | Implementation phases | See below | |
| 38 | Final deliverables | See below | |
| 39 | Definition of done | See the [verification report](verification-report.md#definition-of-done) | |
| 40 | Final instruction | Not applicable | |

## Implementation phases (section 37)

| Phase | Status | Open items |
| --- | --- | --- |
| 01 Audit and foundation | Done | The reference image was never provided. |
| 02 Database and backend | Done | |
| 03 Authentication and authorization | Done | |
| 04 Design system | Done | The design tokens come from the original build, not from the missing reference. |
| 05 Student web app | Done | Visual accuracy against the reference could not be checked. |
| 06 Administrator web app | Done | |
| 07 Teacher web app | Done | |
| 08 Mobile app | Partial | The screens are built but have not been run on a device. The web-only items from section 23 remain. |
| 09 Real-time | Done, push not verified | Push delivery has not been tested. |
| 10 Live classes and storage | Built, not verified | Needs LiveKit and S3. |
| 11 Academic automation | Done | |
| 12 Testing | Partial | Maestro flows not run. No UI tests for web forms. No mobile screenshots. |
| 13 Deployment preparation | Built, not verified | Docker images and EAS builds have not been built here. |

## Final deliverables (section 38)

| # | Deliverable | Status |
| --- | --- | --- |
| 1 | React web app | Done |
| 2 | React Native mobile app | Built, not run on a device |
| 3–4 | Android and iOS source | Expo managed project; the native builds come from EAS. The Android and iOS bundles compile; no native build was made. |
| 5 | Node.js and Express backend | Done |
| 6–9 | PostgreSQL, Prisma schema, migrations, seed data | Done |
| 10–12 | Admin, teacher and student dashboards | Done |
| 13 | Ten mobile screens | Built, not run on a device |
| 14–15 | Authentication and role-based authorization | Done |
| 16 | Course management | Done (web). Authoring on mobile is not built. |
| 17 | Live classes | Built, not verified (LiveKit) |
| 18–21 | Assignments, attendance, grading, learning progress | Done |
| 22–23 | Study planner and achievements | Done |
| 24 | Real-time messaging | Done |
| 25 | Push notifications | Built, not verified |
| 26 | File storage | Done locally. S3 not verified. |
| 27 | Reports and analytics | Done |
| 28 | REST API docs | Done (`docs/api/openapi.json`) |
| 29 | Database diagram | Done ([database](database.md)) |
| 30 | Automated tests | Done, with the gaps listed under section 34 |
| 31 | Docker configuration | Built, not verified |
| 32 | Environment configuration | Done |
| 33–34 | Installation and deployment docs | Done ([README](../README.md), [deployment](deployment.md)) |
| 35–36 | Android and iOS build instructions | Done ([mobile](mobile.md)) |
| 37 | Development account setup | Done ([development accounts](dev-accounts.md)) |
| 38 | Verification report | Done ([verification report](verification-report.md)) |
