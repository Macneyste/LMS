-- Learnova · 008 · Row Level Security policies
-- Every table is locked down; access is granted per role through the helper
-- functions defined in 007. `(select auth.uid())` lets Postgres evaluate the
-- current user id once per statement instead of once per row.

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.app_settings enable row level security;
alter table public.courses enable row level security;
alter table public.course_teachers enable row level security;
alter table public.enrollments enable row level security;
alter table public.modules enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.live_classes enable row level security;
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;
alter table public.grades enable row level security;
alter table public.attendance enable row level security;
alter table public.study_plans enable row level security;
alter table public.study_goals enable row level security;
alter table public.study_streaks enable row level security;
alter table public.achievements enable row level security;
alter table public.student_achievements enable row level security;
alter table public.resources enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.announcements enable row level security;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create policy "profiles: visible to permitted users" on public.profiles
  for select to authenticated
  using (public.can_view_profile(id));

create policy "profiles: owners and admins update" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or public.is_admin())
  with check (id = (select auth.uid()) or public.is_admin());

create policy "profiles: admins insert" on public.profiles
  for insert to authenticated
  with check (public.is_admin());

create policy "profiles: admins delete" on public.profiles
  for delete to authenticated
  using (public.is_admin() and id <> (select auth.uid()));

-- ---------------------------------------------------------------------------
-- user_settings
-- ---------------------------------------------------------------------------
create policy "user_settings: owner or admin reads" on public.user_settings
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy "user_settings: owner inserts" on public.user_settings
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "user_settings: owner updates" on public.user_settings
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- app_settings
-- ---------------------------------------------------------------------------
create policy "app_settings: signed-in users read" on public.app_settings
  for select to authenticated
  using (public.auth_role() is not null);

create policy "app_settings: admins update" on public.app_settings
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- courses
-- ---------------------------------------------------------------------------
create policy "courses: members read" on public.courses
  for select to authenticated
  using (public.can_view_course(id));

create policy "courses: admins insert" on public.courses
  for insert to authenticated
  with check (public.is_admin());

create policy "courses: admins update" on public.courses
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "courses: admins delete" on public.courses
  for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- course_teachers
-- ---------------------------------------------------------------------------
create policy "course_teachers: members read" on public.course_teachers
  for select to authenticated
  using (teacher_id = (select auth.uid()) or public.can_view_course(course_id));

create policy "course_teachers: admins write" on public.course_teachers
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- enrollments
-- ---------------------------------------------------------------------------
create policy "enrollments: student, course teacher or admin reads" on public.enrollments
  for select to authenticated
  using (
    student_id = (select auth.uid())
    or public.is_admin()
    or public.is_course_teacher(course_id)
  );

create policy "enrollments: admins write" on public.enrollments
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- modules & lessons
-- ---------------------------------------------------------------------------
create policy "modules: members read" on public.modules
  for select to authenticated
  using (public.can_view_course(course_id));

create policy "modules: course staff write" on public.modules
  for all to authenticated
  using (public.can_manage_course(course_id))
  with check (public.can_manage_course(course_id));

create policy "lessons: members read" on public.lessons
  for select to authenticated
  using (public.can_view_course(public.module_course(module_id)));

create policy "lessons: course staff write" on public.lessons
  for all to authenticated
  using (public.can_manage_course(public.module_course(module_id)))
  with check (public.can_manage_course(public.module_course(module_id)));

-- ---------------------------------------------------------------------------
-- lesson_progress
-- ---------------------------------------------------------------------------
create policy "lesson_progress: owner or course staff reads" on public.lesson_progress
  for select to authenticated
  using (
    student_id = (select auth.uid())
    or public.can_manage_course(public.lesson_course(lesson_id))
  );

create policy "lesson_progress: enrolled student inserts own" on public.lesson_progress
  for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and public.is_enrolled(public.lesson_course(lesson_id))
  );

create policy "lesson_progress: owner updates" on public.lesson_progress
  for update to authenticated
  using (student_id = (select auth.uid()))
  with check (
    student_id = (select auth.uid())
    and public.is_enrolled(public.lesson_course(lesson_id))
  );

create policy "lesson_progress: admins delete" on public.lesson_progress
  for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- live_classes
-- ---------------------------------------------------------------------------
create policy "live_classes: members read" on public.live_classes
  for select to authenticated
  using (public.can_view_course(course_id));

create policy "live_classes: course staff insert" on public.live_classes
  for insert to authenticated
  with check (
    public.can_manage_course(course_id)
    and (public.is_admin() or teacher_id = (select auth.uid()))
  );

create policy "live_classes: course staff update" on public.live_classes
  for update to authenticated
  using (public.can_manage_course(course_id))
  with check (
    public.can_manage_course(course_id)
    and (public.is_admin() or teacher_id = (select auth.uid()))
  );

create policy "live_classes: course staff delete" on public.live_classes
  for delete to authenticated
  using (public.can_manage_course(course_id));

-- ---------------------------------------------------------------------------
-- assignments
-- ---------------------------------------------------------------------------
create policy "assignments: members read" on public.assignments
  for select to authenticated
  using (public.can_view_course(course_id));

create policy "assignments: course staff insert" on public.assignments
  for insert to authenticated
  with check (
    public.can_manage_course(course_id)
    and (public.is_admin() or teacher_id = (select auth.uid()))
  );

create policy "assignments: course staff update" on public.assignments
  for update to authenticated
  using (public.can_manage_course(course_id))
  with check (public.can_manage_course(course_id));

create policy "assignments: course staff delete" on public.assignments
  for delete to authenticated
  using (public.can_manage_course(course_id));

-- ---------------------------------------------------------------------------
-- submissions
-- ---------------------------------------------------------------------------
create policy "submissions: owner or course staff reads" on public.submissions
  for select to authenticated
  using (
    student_id = (select auth.uid())
    or public.can_manage_course(public.assignment_course(assignment_id))
  );

create policy "submissions: enrolled student inserts own" on public.submissions
  for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and status <> 'graded'
    and public.is_enrolled(public.assignment_course(assignment_id))
  );

create policy "submissions: owner updates until graded" on public.submissions
  for update to authenticated
  using (student_id = (select auth.uid()) and status <> 'graded')
  with check (
    student_id = (select auth.uid())
    and status <> 'graded'
    and public.is_enrolled(public.assignment_course(assignment_id))
  );

create policy "submissions: course staff update" on public.submissions
  for update to authenticated
  using (public.can_manage_course(public.assignment_course(assignment_id)))
  with check (public.can_manage_course(public.assignment_course(assignment_id)));

create policy "submissions: owner withdraws draft or admin deletes" on public.submissions
  for delete to authenticated
  using (
    public.is_admin()
    or (student_id = (select auth.uid()) and status = 'in_progress')
  );

-- ---------------------------------------------------------------------------
-- grades
-- ---------------------------------------------------------------------------
create policy "grades: owner or course staff reads" on public.grades
  for select to authenticated
  using (student_id = (select auth.uid()) or public.can_manage_course(course_id));

create policy "grades: course staff insert" on public.grades
  for insert to authenticated
  with check (
    public.can_manage_course(course_id)
    and (public.is_admin() or teacher_id = (select auth.uid()))
  );

create policy "grades: course staff update" on public.grades
  for update to authenticated
  using (public.can_manage_course(course_id))
  with check (public.can_manage_course(course_id));

create policy "grades: course staff delete" on public.grades
  for delete to authenticated
  using (public.can_manage_course(course_id));

-- ---------------------------------------------------------------------------
-- attendance
-- ---------------------------------------------------------------------------
create policy "attendance: owner or course staff reads" on public.attendance
  for select to authenticated
  using (student_id = (select auth.uid()) or public.can_manage_course(course_id));

create policy "attendance: course staff insert" on public.attendance
  for insert to authenticated
  with check (
    public.can_manage_course(course_id)
    and exists (
      select 1 from public.enrollments e
      where e.student_id = attendance.student_id and e.course_id = attendance.course_id
    )
  );

create policy "attendance: course staff update" on public.attendance
  for update to authenticated
  using (public.can_manage_course(course_id))
  with check (public.can_manage_course(course_id));

create policy "attendance: course staff delete" on public.attendance
  for delete to authenticated
  using (public.can_manage_course(course_id));

-- ---------------------------------------------------------------------------
-- study_plans & study_goals — private to the student (admins can audit)
-- ---------------------------------------------------------------------------
create policy "study_plans: owner or admin reads" on public.study_plans
  for select to authenticated
  using (student_id = (select auth.uid()) or public.is_admin());

create policy "study_plans: student inserts own" on public.study_plans
  for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and public.is_student()
    and (course_id is null or public.is_enrolled(course_id))
  );

create policy "study_plans: student updates own" on public.study_plans
  for update to authenticated
  using (student_id = (select auth.uid()))
  with check (
    student_id = (select auth.uid())
    and (course_id is null or public.is_enrolled(course_id))
  );

create policy "study_plans: student deletes own" on public.study_plans
  for delete to authenticated
  using (student_id = (select auth.uid()));

create policy "study_goals: owner or admin reads" on public.study_goals
  for select to authenticated
  using (student_id = (select auth.uid()) or public.is_admin());

create policy "study_goals: student inserts own" on public.study_goals
  for insert to authenticated
  with check (student_id = (select auth.uid()) and public.is_student());

create policy "study_goals: student updates own" on public.study_goals
  for update to authenticated
  using (student_id = (select auth.uid()))
  with check (student_id = (select auth.uid()));

create policy "study_goals: student deletes own" on public.study_goals
  for delete to authenticated
  using (student_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- study_streaks & achievements — written only by security-definer functions
-- ---------------------------------------------------------------------------
create policy "study_streaks: owner, teachers or admins read" on public.study_streaks
  for select to authenticated
  using (
    student_id = (select auth.uid())
    or public.is_admin()
    or public.teaches_student(student_id)
  );

create policy "achievements: signed-in users read" on public.achievements
  for select to authenticated
  using (public.auth_role() is not null);

create policy "achievements: admins write" on public.achievements
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "student_achievements: owner, teachers or admins read" on public.student_achievements
  for select to authenticated
  using (
    student_id = (select auth.uid())
    or public.is_admin()
    or public.teaches_student(student_id)
  );

-- ---------------------------------------------------------------------------
-- resources
-- ---------------------------------------------------------------------------
create policy "resources: members read" on public.resources
  for select to authenticated
  using (public.can_view_course(course_id));

create policy "resources: course staff insert" on public.resources
  for insert to authenticated
  with check (public.can_manage_course(course_id) and uploaded_by = (select auth.uid()));

create policy "resources: course staff update" on public.resources
  for update to authenticated
  using (public.can_manage_course(course_id))
  with check (public.can_manage_course(course_id));

create policy "resources: course staff delete" on public.resources
  for delete to authenticated
  using (public.can_manage_course(course_id));

-- ---------------------------------------------------------------------------
-- messages
-- ---------------------------------------------------------------------------
create policy "messages: participants read" on public.messages
  for select to authenticated
  using (sender_id = (select auth.uid()) or receiver_id = (select auth.uid()));

create policy "messages: send to permitted users" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and is_read = false
    and public.can_message(receiver_id)
  );

create policy "messages: receiver marks read" on public.messages
  for update to authenticated
  using (receiver_id = (select auth.uid()))
  with check (receiver_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------------
create policy "notifications: owner reads" on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "notifications: owner updates" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "notifications: owner deletes" on public.notifications
  for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "notifications: admins create" on public.notifications
  for insert to authenticated
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- announcements
-- ---------------------------------------------------------------------------
create policy "announcements: audience reads" on public.announcements
  for select to authenticated
  using (
    (course_id is null and public.auth_role() is not null)
    or (course_id is not null and public.can_view_course(course_id))
  );

create policy "announcements: admins or course teachers post" on public.announcements
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (
      public.is_admin()
      or (course_id is not null and public.is_course_teacher(course_id))
    )
  );

create policy "announcements: author or admin updates" on public.announcements
  for update to authenticated
  using (author_id = (select auth.uid()) or public.is_admin())
  with check (author_id = (select auth.uid()) or public.is_admin());

create policy "announcements: author or admin deletes" on public.announcements
  for delete to authenticated
  using (author_id = (select auth.uid()) or public.is_admin());

-- Anonymous visitors get nothing.
revoke all on all tables in schema public from anon;
