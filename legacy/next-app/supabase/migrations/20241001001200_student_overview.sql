-- Learnova · 012 · Per-student summary for staff rosters
-- SECURITY INVOKER: teachers only aggregate the students and rows of their
-- own courses, administrators everything, students only themselves.

create or replace function public.student_overview(p_course uuid default null)
returns table (
  student_id uuid,
  courses bigint,
  average_progress integer,
  attendance_rate integer,
  average_grade numeric,
  last_activity timestamptz
)
language sql
stable
set search_path = public
as $$
  with prog as (
    select
      cp.student_id,
      count(*) as courses,
      coalesce(round(avg(cp.progress))::integer, 0) as average_progress,
      max(cp.last_activity) as last_activity
    from public.course_progress(null, p_course) cp
    group by cp.student_id
  ),
  att as (
    select
      a.student_id,
      round(100.0 * count(*) filter (where a.status in ('present', 'late')) / nullif(count(*), 0))::integer as rate
    from public.attendance a
    where p_course is null or a.course_id = p_course
    group by a.student_id
  ),
  gr as (
    select
      g.student_id,
      round(avg(g.marks / nullif(asg.total_marks, 0) * 100), 1) as average_percent
    from public.grades g
    join public.submissions s on s.id = g.submission_id
    join public.assignments asg on asg.id = s.assignment_id
    where p_course is null or g.course_id = p_course
    group by g.student_id
  )
  select prog.student_id, prog.courses, prog.average_progress, att.rate, gr.average_percent, prog.last_activity
  from prog
  left join att on att.student_id = prog.student_id
  left join gr on gr.student_id = prog.student_id;
$$;

revoke all on function public.student_overview(uuid) from anon;
