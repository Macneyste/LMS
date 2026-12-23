-- Learnova · 009 · Learning streaks, automatic achievements and notifications

-- ---------------------------------------------------------------------------
-- Time helpers
-- ---------------------------------------------------------------------------
create or replace function public.user_timezone(p_user uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select timezone from public.user_settings where user_id = p_user),
    (select default_timezone from public.app_settings where id),
    'UTC'
  );
$$;

create or replace function public.role_home(p_user uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select '/' || coalesce((select role::text from public.profiles where id = p_user), 'student');
$$;

-- ---------------------------------------------------------------------------
-- Notifications (respecting each user's preferences)
-- ---------------------------------------------------------------------------
create or replace function public.notify_user(
  p_user uuid,
  p_type public.notification_type,
  p_title text,
  p_message text,
  p_link text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text;
  v_enabled boolean;
begin
  if p_user is null then
    return;
  end if;

  v_key := case p_type
    when 'announcement' then 'announcements'
    when 'assignment' then 'assignments'
    when 'grade' then 'grades'
    when 'message' then 'messages'
    when 'live_class' then 'live_classes'
    when 'achievement' then 'achievements'
    else null
  end;

  if v_key is not null then
    select (notification_preferences ->> v_key)::boolean
      into v_enabled
    from public.user_settings
    where user_id = p_user;

    if v_enabled is false then
      return;
    end if;
  end if;

  insert into public.notifications (user_id, type, title, message, link)
  values (p_user, p_type, left(p_title, 160), left(coalesce(p_message, ''), 1000), p_link);
end;
$$;

-- ---------------------------------------------------------------------------
-- Learning streaks: one tick per calendar day (in the student's timezone)
-- ---------------------------------------------------------------------------
create or replace function public.touch_study_streak(p_student uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone public.user_timezone(p_student))::date;
  v_last date;
begin
  insert into public.study_streaks (student_id)
  values (p_student)
  on conflict (student_id) do nothing;

  select last_activity_date into v_last
  from public.study_streaks
  where student_id = p_student
  for update;

  if v_last = v_today then
    return;
  elsif v_last = v_today - 1 then
    update public.study_streaks
       set current_streak = current_streak + 1,
           longest_streak = greatest(longest_streak, current_streak + 1),
           last_activity_date = v_today
     where student_id = p_student;
  else
    update public.study_streaks
       set current_streak = 1,
           longest_streak = greatest(longest_streak, 1),
           last_activity_date = v_today
     where student_id = p_student;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Achievement metrics
-- ---------------------------------------------------------------------------
create or replace function public.achievement_metric(p_student uuid, p_type text)
returns numeric
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v numeric := 0;
  v_tz text := public.user_timezone(p_student);
begin
  case p_type
    when 'streak' then
      select greatest(current_streak, longest_streak) into v
      from public.study_streaks where student_id = p_student;

    when 'early_classes' then
      select count(*) into v
      from public.attendance a
      join public.live_classes c on c.id = a.class_id
      where a.student_id = p_student
        and a.status in ('present', 'late')
        and (c.start_time at time zone v_tz)::time < time '09:00';

    when 'early_submissions' then
      select count(*) into v
      from public.submissions s
      join public.assignments a on a.id = s.assignment_id
      where s.student_id = p_student
        and s.status in ('submitted', 'graded')
        and s.submitted_at <= a.due_date - interval '1 day';

    when 'attendance_present' then
      select count(*) into v
      from public.attendance
      where student_id = p_student and status in ('present', 'late');

    when 'lessons_completed' then
      select count(*) into v
      from public.lesson_progress
      where student_id = p_student and completed;

    when 'courses_completed' then
      select count(*) into v
      from (
        select e.course_id
        from public.enrollments e
        join public.modules m on m.course_id = e.course_id
        join public.lessons l on l.module_id = m.id
        left join public.lesson_progress lp
          on lp.lesson_id = l.id and lp.student_id = e.student_id and lp.completed
        where e.student_id = p_student and e.status <> 'dropped'
        group by e.course_id
        having count(l.id) > 0 and count(l.id) = count(lp.id)
      ) finished;

    when 'goals_completed' then
      select count(*) into v
      from public.study_goals
      where student_id = p_student and status = 'completed';

    when 'perfect_scores' then
      select count(*) into v
      from public.grades g
      join public.submissions s on s.id = g.submission_id
      join public.assignments a on a.id = s.assignment_id
      where g.student_id = p_student and g.marks >= a.total_marks;

    when 'grade_average' then
      select case when count(*) >= 3 then avg(g.marks / a.total_marks * 100) else 0 end into v
      from public.grades g
      join public.submissions s on s.id = g.submission_id
      join public.assignments a on a.id = s.assignment_id
      where g.student_id = p_student;

    when 'study_plans_completed' then
      select count(*) into v
      from public.study_plans
      where student_id = p_student and status = 'completed';

    when 'messages_sent' then
      select count(*) into v
      from public.messages
      where sender_id = p_student;

    when 'submissions' then
      select count(*) into v
      from public.submissions
      where student_id = p_student and status in ('submitted', 'graded');

    else
      v := 0;
  end case;

  return coalesce(v, 0);
end;
$$;

-- Award every achievement whose criteria the student now meets.
create or replace function public.award_achievements(p_student uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_awarded integer := 0;
begin
  if not exists (select 1 from public.profiles where id = p_student and role = 'student') then
    return 0;
  end if;

  for r in
    select a.id, a.criteria
    from public.achievements a
    where not exists (
      select 1 from public.student_achievements sa
      where sa.student_id = p_student and sa.achievement_id = a.id
    )
    order by a.position
  loop
    if public.achievement_metric(p_student, r.criteria ->> 'type')
       >= (r.criteria ->> 'threshold')::numeric then
      insert into public.student_achievements (student_id, achievement_id)
      values (p_student, r.id)
      on conflict (student_id, achievement_id) do nothing;
      v_awarded := v_awarded + 1;
    end if;
  end loop;

  return v_awarded;
end;
$$;

revoke all on function public.award_achievements(uuid) from public, anon, authenticated;
revoke all on function public.touch_study_streak(uuid) from public, anon, authenticated;
revoke all on function public.notify_user(uuid, public.notification_type, text, text, text) from public, anon, authenticated;
revoke all on function public.achievement_metric(uuid, text) from public, anon, authenticated;

-- Client-callable: re-check the signed-in student's achievements.
create or replace function public.award_my_achievements()
returns integer
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_student() then
    return 0;
  end if;
  return public.award_achievements(auth.uid());
end;
$$;

-- Client-callable: progress towards every achievement for the signed-in student.
create or replace function public.my_achievement_progress()
returns table (
  achievement_id uuid,
  current_value numeric,
  threshold numeric,
  earned boolean,
  earned_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    a.id,
    least(public.achievement_metric(auth.uid(), a.criteria ->> 'type'), (a.criteria ->> 'threshold')::numeric),
    (a.criteria ->> 'threshold')::numeric,
    sa.id is not null,
    sa.earned_at
  from public.achievements a
  left join public.student_achievements sa
    on sa.achievement_id = a.id and sa.student_id = auth.uid()
  where public.is_student()
  order by a.position;
$$;

revoke all on function public.award_my_achievements() from anon;
revoke all on function public.my_achievement_progress() from anon;

-- ---------------------------------------------------------------------------
-- Activity triggers
-- ---------------------------------------------------------------------------
create or replace function public.on_lesson_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.touch_study_streak(new.student_id);
  perform public.award_achievements(new.student_id);
  return new;
end;
$$;

create trigger lesson_progress_activity
  after insert or update on public.lesson_progress
  for each row execute function public.on_lesson_activity();

create or replace function public.on_submission_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'submitted' and (tg_op = 'INSERT' or old.status = 'in_progress') then
    perform public.touch_study_streak(new.student_id);
    perform public.award_achievements(new.student_id);
  end if;
  return new;
end;
$$;

create trigger submissions_activity
  after insert or update of status on public.submissions
  for each row execute function public.on_submission_activity();

create or replace function public.on_student_record_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.award_achievements(new.student_id);
  return new;
end;
$$;

create trigger attendance_achievements
  after insert or update of status on public.attendance
  for each row execute function public.on_student_record_change();

create trigger study_goals_achievements
  after insert or update of status, current_value on public.study_goals
  for each row execute function public.on_student_record_change();

create trigger study_plans_achievements
  after insert or update of status on public.study_plans
  for each row execute function public.on_student_record_change();

-- ---------------------------------------------------------------------------
-- Notification triggers
-- ---------------------------------------------------------------------------
create or replace function public.on_grade_saved()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
  v_assignment uuid;
begin
  select a.title, a.id into v_title, v_assignment
  from public.submissions s
  join public.assignments a on a.id = s.assignment_id
  where s.id = new.submission_id;

  perform public.notify_user(
    new.student_id,
    'grade',
    'Assignment graded',
    coalesce(v_title, 'Your assignment') || ' — grade ' || coalesce(new.grade, '-'),
    '/student/assignments/' || v_assignment
  );
  perform public.award_achievements(new.student_id);
  return new;
end;
$$;

create trigger grades_notify
  after insert or update of marks, feedback on public.grades
  for each row execute function public.on_grade_saved();

create or replace function public.on_assignment_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  for r in
    select e.student_id
    from public.enrollments e
    where e.course_id = new.course_id and e.status = 'active'
  loop
    perform public.notify_user(
      r.student_id,
      'assignment',
      'New assignment: ' || new.title,
      'Due ' || to_char(new.due_date at time zone public.user_timezone(r.student_id), 'DD Mon YYYY, HH12:MI AM'),
      '/student/assignments/' || new.id
    );
  end loop;
  return new;
end;
$$;

create trigger assignments_notify
  after insert on public.assignments
  for each row execute function public.on_assignment_created();

create or replace function public.on_live_class_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_title text;
  v_body text;
begin
  if tg_op = 'INSERT' then
    v_title := 'Live class scheduled';
  elsif new.status = 'live' and old.status is distinct from 'live' then
    v_title := 'Class is live now';
  else
    return new;
  end if;

  for r in
    select e.student_id
    from public.enrollments e
    where e.course_id = new.course_id and e.status = 'active'
  loop
    v_body := new.title || ' · ' ||
      to_char(new.start_time at time zone public.user_timezone(r.student_id), 'DD Mon, HH12:MI AM');
    perform public.notify_user(r.student_id, 'live_class', v_title, v_body, '/student/live-classes/' || new.id);
  end loop;
  return new;
end;
$$;

create trigger live_classes_notify
  after insert or update of status on public.live_classes
  for each row execute function public.on_live_class_changed();

create or replace function public.on_announcement_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  for r in
    select p.id
    from public.profiles p
    where p.status = 'active'
      and p.id is distinct from new.author_id
      and (
        new.course_id is null
        or exists (
          select 1 from public.enrollments e
          where e.course_id = new.course_id and e.student_id = p.id and e.status = 'active'
        )
        or exists (
          select 1 from public.course_teachers ct
          where ct.course_id = new.course_id and ct.teacher_id = p.id
        )
      )
  loop
    perform public.notify_user(
      r.id,
      'announcement',
      new.title,
      left(new.content, 200),
      public.role_home(r.id) || '/messages?tab=announcements'
    );
  end loop;
  return new;
end;
$$;

create trigger announcements_notify
  after insert on public.announcements
  for each row execute function public.on_announcement_created();

create or replace function public.on_message_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sender text;
begin
  select coalesce(nullif(full_name, ''), email) into v_sender
  from public.profiles where id = new.sender_id;

  perform public.notify_user(
    new.receiver_id,
    'message',
    'New message from ' || coalesce(v_sender, 'someone'),
    case when char_length(trim(new.message)) > 0 then left(new.message, 140) else 'Sent an attachment' end,
    public.role_home(new.receiver_id) || '/messages/' || new.sender_id
  );
  perform public.award_achievements(new.sender_id);
  return new;
end;
$$;

create trigger messages_notify
  after insert on public.messages
  for each row execute function public.on_message_created();

create or replace function public.on_achievement_earned()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
  v_description text;
begin
  select title, description into v_title, v_description
  from public.achievements where id = new.achievement_id;

  perform public.notify_user(
    new.student_id,
    'achievement',
    'Badge earned: ' || coalesce(v_title, 'Achievement'),
    coalesce(v_description, ''),
    '/student/achievements'
  );
  return new;
end;
$$;

create trigger student_achievements_notify
  after insert on public.student_achievements
  for each row execute function public.on_achievement_earned();
