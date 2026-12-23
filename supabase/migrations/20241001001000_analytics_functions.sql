-- Learnova · 010 · Analytics functions used by the dashboards
-- These are SECURITY INVOKER (the default): every query runs under the
-- caller's RLS policies, so a student only ever aggregates their own rows,
-- a teacher only their courses and an administrator everything.

-- Per student + course lesson completion.
create or replace function public.course_progress(
  p_student uuid default null,
  p_course uuid default null
)
returns table (
  student_id uuid,
  course_id uuid,
  enrollment_status public.enrollment_status,
  total_lessons bigint,
  completed_lessons bigint,
  in_progress_lessons bigint,
  progress integer,
  last_activity timestamptz
)
language sql
stable
set search_path = public
as $$
  select
    e.student_id,
    e.course_id,
    e.status,
    count(l.id),
    count(lp.id) filter (where lp.completed),
    count(lp.id) filter (where not lp.completed),
    coalesce(round(100.0 * count(lp.id) filter (where lp.completed) / nullif(count(l.id), 0))::integer, 0),
    max(lp.updated_at)
  from public.enrollments e
  left join public.modules m on m.course_id = e.course_id
  left join public.lessons l on l.module_id = m.id
  left join public.lesson_progress lp on lp.lesson_id = l.id and lp.student_id = e.student_id
  where e.status <> 'dropped'
    and (p_student is null or e.student_id = p_student)
    and (p_course is null or e.course_id = p_course)
  group by e.student_id, e.course_id, e.status;
$$;

-- Completed / in progress / not started lessons as of a moment in time.
create or replace function public.learning_snapshot(
  p_as_of timestamptz default now(),
  p_student uuid default null,
  p_course uuid default null
)
returns table (
  total_lessons bigint,
  completed bigint,
  in_progress bigint,
  not_started bigint
)
language sql
stable
set search_path = public
as $$
  with scope as (
    select e.student_id, l.id as lesson_id
    from public.enrollments e
    join public.modules m on m.course_id = e.course_id
    join public.lessons l on l.module_id = m.id
    where e.status <> 'dropped'
      and l.created_at <= p_as_of
      and (p_student is null or e.student_id = p_student)
      and (p_course is null or e.course_id = p_course)
  )
  select
    count(*),
    count(*) filter (where lp.completed and lp.completed_at <= p_as_of),
    count(*) filter (
      where lp.id is not null
        and lp.started_at <= p_as_of
        and not (lp.completed and lp.completed_at <= p_as_of)
    ),
    count(*) filter (where lp.id is null or lp.started_at > p_as_of)
  from scope s
  left join public.lesson_progress lp
    on lp.lesson_id = s.lesson_id and lp.student_id = s.student_id;
$$;

-- Attendance counts and rate since a date.
create or replace function public.attendance_summary(
  p_from date default null,
  p_student uuid default null,
  p_course uuid default null
)
returns table (
  present bigint,
  absent bigint,
  late bigint,
  excused bigint,
  total bigint,
  rate integer
)
language sql
stable
set search_path = public
as $$
  select
    count(*) filter (where status = 'present'),
    count(*) filter (where status = 'absent'),
    count(*) filter (where status = 'late'),
    count(*) filter (where status = 'excused'),
    count(*),
    coalesce(round(100.0 * count(*) filter (where status in ('present', 'late')) / nullif(count(*), 0))::integer, 0)
  from public.attendance
  where (p_from is null or attendance_date >= p_from)
    and (p_student is null or student_id = p_student)
    and (p_course is null or course_id = p_course);
$$;

-- Grade average per student + course on a 10-point scale.
create or replace function public.grade_summary(
  p_student uuid default null,
  p_course uuid default null
)
returns table (
  student_id uuid,
  course_id uuid,
  graded_count bigint,
  average_percent numeric,
  grade_points numeric,
  letter text
)
language sql
stable
set search_path = public
as $$
  select
    g.student_id,
    g.course_id,
    count(*),
    round(avg(g.marks / a.total_marks * 100), 1),
    round(avg(g.marks / a.total_marks * 10), 1),
    public.grade_letter(round(avg(g.marks / a.total_marks * 10), 1))
  from public.grades g
  join public.submissions s on s.id = g.submission_id
  join public.assignments a on a.id = s.assignment_id
  where (p_student is null or g.student_id = p_student)
    and (p_course is null or g.course_id = p_course)
  group by g.student_id, g.course_id;
$$;

-- Average grade percentage in consecutive time buckets ending at p_to.
create or replace function public.performance_series(
  p_to timestamptz,
  p_step interval,
  p_points integer,
  p_student uuid default null,
  p_course uuid default null
)
returns table (
  bucket_end timestamptz,
  average numeric,
  graded_count bigint
)
language sql
stable
set search_path = public
as $$
  with buckets as (
    select p_to - (n * p_step) as bucket_end,
           p_to - ((n + 1) * p_step) as bucket_start
    from generate_series(0, greatest(p_points, 1) - 1) as n
  ),
  scored as (
    select g.graded_at, g.marks / a.total_marks * 100 as percent
    from public.grades g
    join public.submissions s on s.id = g.submission_id
    join public.assignments a on a.id = s.assignment_id
    where g.graded_at > p_to - (greatest(p_points, 1) * p_step)
      and g.graded_at <= p_to
      and (p_student is null or g.student_id = p_student)
      and (p_course is null or g.course_id = p_course)
  )
  select
    b.bucket_end,
    round(avg(sc.percent), 1),
    count(sc.percent)
  from buckets b
  left join scored sc on sc.graded_at > b.bucket_start and sc.graded_at <= b.bucket_end
  group by b.bucket_end
  order by b.bucket_end;
$$;

-- Class averages per course. SECURITY DEFINER so a student can compare
-- against classmates without seeing anyone's individual grades.
create or replace function public.course_class_average(p_course_ids uuid[])
returns table (
  course_id uuid,
  average_points numeric,
  students bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    g.course_id,
    round(avg(g.marks / a.total_marks * 10), 1),
    count(distinct g.student_id)
  from public.grades g
  join public.submissions s on s.id = g.submission_id
  join public.assignments a on a.id = s.assignment_id
  where g.course_id = any (p_course_ids)
    and public.can_view_course(g.course_id)
  group by g.course_id;
$$;

revoke all on function public.course_class_average(uuid[]) from anon;

-- Per-course overview for teachers and administrators.
create or replace function public.course_overview()
returns table (
  course_id uuid,
  enrolled_students bigint,
  average_progress integer,
  completed_students bigint
)
language sql
stable
set search_path = public
as $$
  select
    cp.course_id,
    count(*),
    coalesce(round(avg(cp.progress))::integer, 0),
    count(*) filter (where cp.total_lessons > 0 and cp.completed_lessons = cp.total_lessons)
  from public.course_progress() cp
  group by cp.course_id;
$$;
