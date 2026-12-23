-- Learnova · 001 · Extensions, enumerated types and shared utilities

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Enumerated types
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('admin', 'teacher', 'student');
create type public.account_status as enum ('active', 'inactive');
create type public.course_status as enum ('draft', 'active', 'archived');
create type public.enrollment_status as enum ('active', 'completed', 'dropped');
create type public.class_status as enum ('scheduled', 'live', 'completed', 'cancelled');
create type public.assignment_priority as enum ('low', 'medium', 'high');
create type public.submission_status as enum ('in_progress', 'submitted', 'graded');
create type public.attendance_status as enum ('present', 'absent', 'late', 'excused');
create type public.plan_status as enum ('planned', 'completed', 'skipped');
create type public.goal_status as enum ('active', 'completed', 'archived');
create type public.notification_type as enum (
  'announcement',
  'assignment',
  'grade',
  'message',
  'live_class',
  'achievement',
  'system'
);

-- ---------------------------------------------------------------------------
-- Shared trigger: keep updated_at current
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Letter grade on a 10-point scale (used by grades + GPA)
-- ---------------------------------------------------------------------------
create or replace function public.grade_letter(p_points numeric)
returns text
language sql
immutable
as $$
  select case
    when p_points is null then null
    when p_points >= 9.0 then 'A'
    when p_points >= 8.5 then 'A-'
    when p_points >= 8.0 then 'B+'
    when p_points >= 7.0 then 'B'
    when p_points >= 6.0 then 'C'
    when p_points >= 5.0 then 'D'
    else 'F'
  end;
$$;
