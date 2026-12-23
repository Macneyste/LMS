-- Learnova · 011 · Storage buckets, storage policies and realtime publication

-- ---------------------------------------------------------------------------
-- Safe uuid cast for storage paths
-- ---------------------------------------------------------------------------
create or replace function public.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
as $$
begin
  return p_value::uuid;
exception when others then
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Buckets
--   avatars              public   {user_id}/{file}
--   course-files         private  {course_id}/{resources|assignments|videos|recordings}/{file}
--   submissions          private  {assignment_id}/{student_id}/{file}
--   message-attachments  private  {sender_id}/{receiver_id}/{file}
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  ('course-files', 'course-files', false, 524288000, null),
  ('submissions', 'submissions', false, 52428800, null),
  ('message-attachments', 'message-attachments', false, 20971520, null)
on conflict (id) do nothing;

-- avatars -------------------------------------------------------------------
create policy "avatars: public read"
  on storage.objects for select
  using (bucket_id = 'avatars');

create policy "avatars: owner uploads"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: owner updates"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: owner deletes"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- course-files ----------------------------------------------------------------
create policy "course-files: members read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'course-files'
    and public.can_view_course(public.try_uuid((storage.foldername(name))[1]))
  );

create policy "course-files: course staff upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'course-files'
    and public.can_manage_course(public.try_uuid((storage.foldername(name))[1]))
  );

create policy "course-files: course staff update"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'course-files'
    and public.can_manage_course(public.try_uuid((storage.foldername(name))[1]))
  );

create policy "course-files: course staff delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'course-files'
    and public.can_manage_course(public.try_uuid((storage.foldername(name))[1]))
  );

-- submissions -----------------------------------------------------------------
create policy "submissions: owner or course staff read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'submissions'
    and (
      (storage.foldername(name))[2] = (select auth.uid())::text
      or public.can_manage_course(
        public.assignment_course(public.try_uuid((storage.foldername(name))[1]))
      )
    )
  );

create policy "submissions: enrolled student uploads own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'submissions'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and public.is_enrolled(
      public.assignment_course(public.try_uuid((storage.foldername(name))[1]))
    )
  );

create policy "submissions: owner updates"
  on storage.objects for update to authenticated
  using (bucket_id = 'submissions' and (storage.foldername(name))[2] = (select auth.uid())::text);

create policy "submissions: owner deletes"
  on storage.objects for delete to authenticated
  using (bucket_id = 'submissions' and (storage.foldername(name))[2] = (select auth.uid())::text);

-- message-attachments ----------------------------------------------------------
create policy "message-attachments: participants read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'message-attachments'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (storage.foldername(name))[2] = (select auth.uid())::text
    )
  );

create policy "message-attachments: sender uploads"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'message-attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.can_message(public.try_uuid((storage.foldername(name))[2]))
  );

create policy "message-attachments: sender deletes"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'message-attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ---------------------------------------------------------------------------
-- Realtime: stream changes so dashboards, chat and notifications stay live.
-- Realtime applies the same RLS policies before delivering any event.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end;
$$;

alter publication supabase_realtime add table
  public.messages,
  public.notifications,
  public.announcements,
  public.live_classes,
  public.assignments,
  public.submissions,
  public.grades,
  public.attendance,
  public.enrollments,
  public.lesson_progress,
  public.study_plans,
  public.study_goals,
  public.study_streaks,
  public.student_achievements,
  public.courses,
  public.course_teachers,
  public.resources;
