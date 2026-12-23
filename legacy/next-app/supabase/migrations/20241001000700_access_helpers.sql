-- Learnova · 007 · Access helper functions used by Row Level Security
-- All helpers are SECURITY DEFINER + STABLE and pin search_path, so they can
-- read membership tables without recursing through RLS.

create or replace function public.is_course_teacher(p_course uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_teacher() and exists (
    select 1 from public.course_teachers ct
    where ct.course_id = p_course and ct.teacher_id = auth.uid()
  );
$$;

create or replace function public.is_enrolled(p_course uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_student() and exists (
    select 1 from public.enrollments e
    where e.course_id = p_course
      and e.student_id = auth.uid()
      and e.status in ('active', 'completed')
  );
$$;

create or replace function public.can_view_course(p_course uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or public.is_course_teacher(p_course) or public.is_enrolled(p_course);
$$;

create or replace function public.can_manage_course(p_course uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or public.is_course_teacher(p_course);
$$;

-- Does the current teacher teach a course this student is enrolled in?
create or replace function public.teaches_student(p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_teacher() and exists (
    select 1
    from public.enrollments e
    join public.course_teachers ct on ct.course_id = e.course_id
    where e.student_id = p_student
      and ct.teacher_id = auth.uid()
      and e.status <> 'dropped'
  );
$$;

create or replace function public.module_course(p_module uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select course_id from public.modules where id = p_module;
$$;

create or replace function public.lesson_course(p_lesson uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select m.course_id
  from public.lessons l
  join public.modules m on m.id = l.module_id
  where l.id = p_lesson;
$$;

create or replace function public.assignment_course(p_assignment uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select course_id from public.assignments where id = p_assignment;
$$;

-- Who may the current user start a conversation with?
--  * admins: anyone
--  * anyone: active admins, and people who already wrote to them
--  * teachers: other teachers and students in their courses
--  * students: teachers of their courses
create or replace function public.can_message(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null or p_other is null or p_other = auth.uid() then false
    when public.auth_role() is null then false
    when public.is_admin() then exists (select 1 from public.profiles where id = p_other)
    when exists (
      select 1 from public.profiles where id = p_other and role = 'admin' and status = 'active'
    ) then true
    when exists (
      select 1 from public.messages where sender_id = p_other and receiver_id = auth.uid()
    ) then true
    when public.is_teacher() then
      exists (select 1 from public.profiles where id = p_other and role = 'teacher')
      or public.teaches_student(p_other)
    when public.is_student() then
      coalesce((select allow_student_messaging from public.app_settings where id), true)
      and exists (
        select 1
        from public.enrollments e
        join public.course_teachers ct on ct.course_id = e.course_id
        where e.student_id = auth.uid()
          and ct.teacher_id = p_other
          and e.status in ('active', 'completed')
      )
    else false
  end;
$$;

-- Can the current user see this profile?
create or replace function public.can_view_profile(p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    p_profile = auth.uid()
    or public.is_admin()
    or (
      public.auth_role() is not null
      and exists (
        select 1 from public.profiles
        where id = p_profile and role in ('admin', 'teacher')
      )
    )
    or public.teaches_student(p_profile)
    or exists (
      select 1 from public.messages m
      where (m.sender_id = p_profile and m.receiver_id = auth.uid())
         or (m.receiver_id = p_profile and m.sender_id = auth.uid())
    );
$$;

revoke all on function public.can_message(uuid) from anon;
revoke all on function public.can_view_profile(uuid) from anon;
