# Database

Learnova stores all application data in PostgreSQL 17 through Prisma 7. The
schema is in `apps/api/prisma/schema.prisma`: 50 models and 24 enums. Each
model maps to a snake_case table, for example `LessonProgress` to
`lesson_progress`.

The diagrams below were generated from the schema's relation fields. To keep
them readable they are split by area. `User` appears in several of them
because users take several roles: student, teacher, author and so on.

## Accounts and sessions

```mermaid
erDiagram
  User ||--o| StudentProfile : "user"
  User ||--o| TeacherProfile : "user"
  User ||--o| AdminProfile : "user"
  User ||--o{ Session : "user"
  Session ||--o{ RefreshToken : "session"
  User ||--o{ PasswordResetToken : "user"
  User ||--o{ EmailVerificationToken : "user"
  User ||--o{ AccountInvitation : "user"
  User |o--o{ AccountInvitation : "invitedBy"
  User ||--o| UserSetting : "user"
  User ||--o{ NotificationPreference : "user"
  User ||--o{ PushToken : "user"
  User |o--o{ SystemSetting : "updatedBy"
  User |o--o{ AuditLog : "actor"
```

## Courses and content

```mermaid
erDiagram
  CourseCategory |o--o{ Course : "category"
  User |o--o{ Course : "createdBy"
  Course ||--o{ CourseTeacher : "course"
  User ||--o{ CourseTeacher : "teacher"
  User ||--o{ Enrollment : "student"
  Course ||--o{ Enrollment : "course"
  AcademicTerm |o--o{ Enrollment : "academicTerm"
  Course ||--o{ Module : "course"
  Module ||--o{ Lesson : "module"
  File |o--o{ Lesson : "videoFile"
  Lesson ||--o{ LessonResource : "lesson"
  File |o--o{ LessonResource : "file"
  Course |o--o{ Resource : "course"
  File |o--o{ Resource : "file"
  Course |o--o{ Announcement : "course"
  User |o--o{ Announcement : "author"
  User |o--o{ File : "owner"
  Course |o--o{ File : "course"
```

## Live classes and attendance

```mermaid
erDiagram
  Course ||--o{ LiveClass : "course"
  User ||--o{ LiveClass : "teacher"
  LiveClass ||--o{ LiveClassParticipant : "liveClass"
  User ||--o{ LiveClassParticipant : "user"
  LiveClass ||--o{ ClassRecording : "liveClass"
  File |o--o{ ClassRecording : "file"
  User ||--o{ Attendance : "student"
  LiveClass ||--o{ Attendance : "liveClass"
  User |o--o{ Attendance : "recordedBy"
```

## Assignments and grades

```mermaid
erDiagram
  Course ||--o{ Assignment : "course"
  User ||--o{ Assignment : "teacher"
  Assignment ||--o{ AssignmentAttachment : "assignment"
  File ||--o{ AssignmentAttachment : "file"
  Assignment ||--o{ Submission : "assignment"
  User ||--o{ Submission : "student"
  Submission ||--o{ SubmissionAttachment : "submission"
  File ||--o{ SubmissionAttachment : "file"
  Submission ||--o| Grade : "submission"
  User ||--o{ Grade : "teacher"
  Grade ||--o{ GradeHistory : "grade"
  User |o--o{ GradeHistory : "changedBy"
```

## Progress, planning and achievements

```mermaid
erDiagram
  User ||--o{ LessonProgress : "student"
  Lesson ||--o{ LessonProgress : "lesson"
  User ||--o{ CourseProgress : "student"
  Course ||--o{ CourseProgress : "course"
  User ||--o{ StudyPlan : "student"
  Course |o--o{ StudyPlan : "course"
  LiveClass |o--o{ StudyPlan : "liveClass"
  User ||--o{ StudyGoal : "student"
  Course |o--o{ StudyGoal : "course"
  User ||--o| StudyStreak : "student"
  User ||--o{ LearningActivity : "student"
  Course |o--o{ LearningActivity : "course"
  Lesson |o--o{ LearningActivity : "lesson"
  User ||--o{ StudentAchievement : "student"
  Achievement ||--o{ StudentAchievement : "achievement"
  User ||--o{ CalendarEvent : "owner"
  Course |o--o{ CalendarEvent : "course"
```

## Messaging and notifications

```mermaid
erDiagram
  Course |o--o{ Conversation : "course"
  User |o--o{ Conversation : "createdBy"
  Conversation ||--o{ ConversationParticipant : "conversation"
  User ||--o{ ConversationParticipant : "user"
  Conversation ||--o{ Message : "conversation"
  User ||--o{ Message : "sender"
  Message ||--o{ MessageAttachment : "message"
  File ||--o{ MessageAttachment : "file"
  Message ||--o{ MessageReadReceipt : "message"
  User ||--o{ MessageReadReceipt : "user"
  User ||--o{ Notification : "user"
```

## Enums

The schema defines 24 enums:

- `Role`, `UserStatus`, `ClientPlatform`
- `CourseStatus`, `EnrollmentStatus`
- `LiveClassStatus`, `ParticipantRole`, `RecordingStatus`
- `Priority`, `AssignmentStatus`, `SubmissionStatus`, `AttendanceStatus`
- `StudyPlanStatus`, `StudyPlanKind`, `GoalStatus`
- `LearningActivityType`, `AchievementCriteria`
- `ResourceType`, `CalendarEventType`
- `ConversationType`, `NotificationType`, `AnnouncementAudience`
- `FilePurpose`, `FileScanStatus`

## Integrity rules

Unique keys stop duplicate records, one record per pair:

| Model | Unique on |
| --- | --- |
| CourseTeacher | course, teacher |
| Enrollment | student, course |
| LessonProgress | student, lesson |
| CourseProgress | student, course |
| LiveClassParticipant | live class, user |
| Submission | assignment, student |
| Attendance | student, live class |
| StudentAchievement | student, achievement |
| ConversationParticipant | conversation, user |
| MessageReadReceipt | message, user |
| NotificationPreference | user, type |

`Grade` is one-to-one with `Submission`. Every change to a grade adds a row to
`GradeHistory`.

`prisma/migrations/20241001000100_constraints` adds rules that Prisma cannot
express in the schema:

- **Check constraints.** Emails are lowercase, and active users must have a
  password hash. Percentages stay between 0 and 100. Positions are positive and
  durations are not negative. Course dates are in order, and course codes use
  only `A–Z`, `0–9` and `-`.
- **Triggers.** `grades_validate_marks` keeps marks within the assignment's
  maximum. `attendance_validate_enrollment` accepts attendance only for
  students enrolled in the class's course.
- **Partial unique index.** Only one academic term can be the current term.

These rules back up the API's own validation. They do not replace it.

## Migrations

| Command | Use |
| --- | --- |
| `npm run db:migrate` | Development: create and apply a migration after editing the schema |
| `npm run db:deploy` | Staging and production: apply pending migrations. Never creates migrations |
| `npm run db:reset` | Development only: drop the database and re-apply every migration. Run `db:seed` afterwards. **It deletes all data** |

In Docker Compose the `migrate` service runs `prisma migrate deploy` before the
API starts. Never run `db:reset` or `migrate dev` against a database that holds
real data.

## Seed data

`npm run db:seed` (`prisma/seed.ts`) adds development data: an administrator,
four teachers, 12 students, courses, lessons, a live class schedule,
assignments, grades, attendance and achievements. It refuses to run when
`NODE_ENV` is `production` or `staging`. Every seeded account gets the password
in `SEED_USER_PASSWORD` (see [development accounts](dev-accounts.md)).

In production, create the first administrator with
`npm run bootstrap:admin -w @learnova/api`. It uses `ADMIN_EMAIL` and
`ADMIN_BOOTSTRAP_PASSWORD`, and it never overwrites an existing account.

## Backups and restore

`infrastructure/scripts/backup.sh` writes timestamped files to `backups/`,
or to `BACKUP_DIR` when it is set:

- `learnova-db-<timestamp>.dump`: the database, from `pg_dump` in custom format.
- `learnova-files-<timestamp>.tar.gz`: the uploaded files, when MinIO runs in
  Compose.

Without `DATABASE_URL` the script uses the Compose `postgres` service. With
`DATABASE_URL` it backs up that server, which needs `pg_dump` on the PATH.
Old backups are deleted only when you set `KEEP_DAYS`. Otherwise every backup
is kept.

```sh
sh infrastructure/scripts/backup.sh                  # Compose stack
KEEP_DAYS=14 sh infrastructure/scripts/backup.sh     # also deletes backups older than 14 days
DATABASE_URL=postgresql://... sh infrastructure/scripts/backup.sh
sh infrastructure/scripts/restore.sh backups/learnova-db-<timestamp>.dump
```

`restore.sh` restores only into an empty database. It stops if the target
already has a `users` table, so it cannot overwrite existing data. To replace
a database, create a fresh empty one and point `DATABASE_URL` at it. The
script restores the database only. To restore uploaded files, unpack the
`learnova-files` archive into the MinIO data volume.

Test a restore regularly. Restore into a scratch database, then start the API
against it.
