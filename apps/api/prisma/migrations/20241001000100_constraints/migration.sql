-- Learnova · data integrity rules Prisma cannot express in the schema.
-- Check constraints and triggers here are the last line of defence behind
-- the API's own validation.

-- Users ---------------------------------------------------------------------
ALTER TABLE "users"
  ADD CONSTRAINT "users_email_lowercase" CHECK ("email" = lower("email")),
  ADD CONSTRAINT "users_names_present" CHECK (length(trim("firstName")) > 0 AND length(trim("lastName")) > 0),
  ADD CONSTRAINT "users_failed_logins_nonnegative" CHECK ("failedLoginAttempts" >= 0),
  ADD CONSTRAINT "users_active_has_password" CHECK ("status" <> 'ACTIVE' OR "passwordHash" IS NOT NULL);

-- Courses -------------------------------------------------------------------
ALTER TABLE "courses"
  ADD CONSTRAINT "courses_credits_range" CHECK ("credits" BETWEEN 0 AND 30),
  ADD CONSTRAINT "courses_dates_order" CHECK ("endDate" IS NULL OR "startDate" IS NULL OR "endDate" >= "startDate"),
  ADD CONSTRAINT "courses_code_format" CHECK ("code" ~ '^[A-Z0-9-]+$');

ALTER TABLE "modules" ADD CONSTRAINT "modules_position_positive" CHECK ("position" > 0);
ALTER TABLE "lessons"
  ADD CONSTRAINT "lessons_position_positive" CHECK ("position" > 0),
  ADD CONSTRAINT "lessons_duration_nonnegative" CHECK ("duration" >= 0);

ALTER TABLE "lesson_progress"
  ADD CONSTRAINT "lesson_progress_pct_range" CHECK ("progressPercentage" BETWEEN 0 AND 100),
  ADD CONSTRAINT "lesson_progress_positions" CHECK ("watchedDuration" >= 0 AND "lastPosition" >= 0),
  ADD CONSTRAINT "lesson_progress_completed_at" CHECK (NOT "completed" OR "completedAt" IS NOT NULL);

ALTER TABLE "course_progress"
  ADD CONSTRAINT "course_progress_pct_range" CHECK ("progressPercentage" BETWEEN 0 AND 100),
  ADD CONSTRAINT "course_progress_counts" CHECK ("completedLessons" >= 0 AND "inProgressLessons" >= 0 AND "completedLessons" + "inProgressLessons" <= "totalLessons");

-- Live classes --------------------------------------------------------------
ALTER TABLE "live_classes" ADD CONSTRAINT "live_classes_time_order" CHECK ("endTime" > "startTime");
ALTER TABLE "live_class_participants" ADD CONSTRAINT "live_class_participants_duration" CHECK ("durationSeconds" >= 0 AND "joinCount" >= 1);

-- Assignments and grades ----------------------------------------------------
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_max_marks_positive" CHECK ("maximumMarks" > 0 AND "maximumMarks" <= 1000);
ALTER TABLE "submissions"
  ADD CONSTRAINT "submissions_pct_range" CHECK ("progressPercentage" BETWEEN 0 AND 100),
  ADD CONSTRAINT "submissions_attempt_positive" CHECK ("attemptNumber" >= 1),
  ADD CONSTRAINT "submissions_submitted_at" CHECK ("status" = 'DRAFT' OR "submittedAt" IS NOT NULL);

ALTER TABLE "grades"
  ADD CONSTRAINT "grades_marks_nonnegative" CHECK ("marks" >= 0),
  ADD CONSTRAINT "grades_percentage_range" CHECK ("percentage" BETWEEN 0 AND 100),
  ADD CONSTRAINT "grades_points_range" CHECK ("gradePoints" BETWEEN 0 AND 10);

-- Marks may never exceed the assignment's maximum.
CREATE OR REPLACE FUNCTION learnova_validate_grade() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_max double precision;
BEGIN
  SELECT a."maximumMarks" INTO v_max
  FROM "submissions" s JOIN "assignments" a ON a."id" = s."assignmentId"
  WHERE s."id" = NEW."submissionId";
  IF v_max IS NULL THEN
    RAISE EXCEPTION 'Grade must belong to an existing submission' USING ERRCODE = '23503';
  END IF;
  IF NEW."marks" > v_max THEN
    RAISE EXCEPTION 'Marks (%) exceed the maximum (%)', NEW."marks", v_max USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "grades_validate_marks"
  BEFORE INSERT OR UPDATE OF "marks", "submissionId" ON "grades"
  FOR EACH ROW EXECUTE FUNCTION learnova_validate_grade();

-- Attendance may only be recorded for students enrolled in the class's course.
CREATE OR REPLACE FUNCTION learnova_validate_attendance() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "live_classes" c
    JOIN "enrollments" e ON e."courseId" = c."courseId" AND e."studentId" = NEW."studentId"
    WHERE c."id" = NEW."liveClassId" AND e."status" <> 'DROPPED'
  ) THEN
    RAISE EXCEPTION 'Student is not enrolled in this class''s course' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "attendance_validate_enrollment"
  BEFORE INSERT OR UPDATE OF "studentId", "liveClassId" ON "attendance"
  FOR EACH ROW EXECUTE FUNCTION learnova_validate_attendance();

-- Planner, goals and streaks ------------------------------------------------
ALTER TABLE "study_plans" ADD CONSTRAINT "study_plans_time_order" CHECK ("endsAt" > "startsAt");
ALTER TABLE "study_goals"
  ADD CONSTRAINT "study_goals_target_positive" CHECK ("targetValue" > 0),
  ADD CONSTRAINT "study_goals_current_nonnegative" CHECK ("currentValue" >= 0);
ALTER TABLE "study_streaks" ADD CONSTRAINT "study_streaks_nonnegative" CHECK ("currentStreak" >= 0 AND "longestStreak" >= "currentStreak");
ALTER TABLE "learning_activities" ADD CONSTRAINT "learning_activities_minutes" CHECK ("minutes" >= 0);
ALTER TABLE "achievements" ADD CONSTRAINT "achievements_threshold_positive" CHECK ("threshold" > 0);

-- Calendar, files and messaging --------------------------------------------
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_time_order" CHECK ("endsAt" >= "startsAt");
ALTER TABLE "files" ADD CONSTRAINT "files_size_nonnegative" CHECK ("size" >= 0);
ALTER TABLE "messages" ADD CONSTRAINT "messages_body_length" CHECK (length("body") <= 5000);
ALTER TABLE "academic_terms" ADD CONSTRAINT "academic_terms_dates" CHECK ("endDate" >= "startDate");

-- Only one current academic term.
CREATE UNIQUE INDEX "academic_terms_single_current" ON "academic_terms" ("isCurrent") WHERE "isCurrent";

-- Case-insensitive search helpers.
CREATE INDEX "users_name_search" ON "users" (lower("firstName" || ' ' || "lastName"));
CREATE INDEX "courses_title_search" ON "courses" (lower("title"));
