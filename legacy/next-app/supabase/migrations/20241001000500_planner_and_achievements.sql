-- Learnova · 005 · Study planner, goals, streaks and achievements

-- ---------------------------------------------------------------------------
-- study_plans
-- ---------------------------------------------------------------------------
create table public.study_plans (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid references public.courses (id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  notes text not null default '' check (char_length(notes) <= 2000),
  start_time timestamptz not null,
  end_time timestamptz not null,
  status public.plan_status not null default 'planned',
  created_at timestamptz not null default now(),
  constraint study_plans_time_check check (end_time > start_time)
);

create index study_plans_student_start_idx on public.study_plans (student_id, start_time);

-- ---------------------------------------------------------------------------
-- study_goals
-- ---------------------------------------------------------------------------
create table public.study_goals (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  unit text not null default '%' check (char_length(unit) <= 24),
  target_value numeric(10, 2) not null check (target_value > 0),
  current_value numeric(10, 2) not null default 0 check (current_value >= 0),
  target_date date not null,
  status public.goal_status not null default 'active',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index study_goals_student_idx on public.study_goals (student_id, status, target_date);

create or replace function public.normalise_study_goal()
returns trigger
language plpgsql
as $$
begin
  if new.current_value > new.target_value then
    new.current_value := new.target_value;
  end if;

  if new.status <> 'archived' then
    if new.current_value >= new.target_value then
      new.status := 'completed';
    elsif new.status = 'completed' then
      new.status := 'active';
    end if;
  end if;

  if new.status = 'completed' then
    new.completed_at := coalesce(new.completed_at, now());
  else
    new.completed_at := null;
  end if;

  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger study_goals_normalise
  before insert or update on public.study_goals
  for each row execute function public.normalise_study_goal();

-- ---------------------------------------------------------------------------
-- study_streaks (one row per student)
-- ---------------------------------------------------------------------------
create table public.study_streaks (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references public.profiles (id) on delete cascade,
  current_streak integer not null default 0 check (current_streak >= 0),
  longest_streak integer not null default 0 check (longest_streak >= 0),
  last_activity_date date
);

-- ---------------------------------------------------------------------------
-- achievements catalogue
-- criteria: {"type": "<metric>", "threshold": <number>}
-- ---------------------------------------------------------------------------
create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  title text not null unique check (char_length(title) between 1 and 80),
  description text not null default '' check (char_length(description) <= 240),
  icon_url text not null default 'award',
  badge_color text not null default '#6C5CE7' check (badge_color ~* '^#[0-9a-f]{6}$'),
  criteria jsonb not null,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  constraint achievements_criteria_check check (
    jsonb_typeof(criteria) = 'object'
    and criteria ? 'type'
    and criteria ? 'threshold'
    and criteria ->> 'type' in (
      'streak',
      'early_classes',
      'early_submissions',
      'attendance_present',
      'lessons_completed',
      'courses_completed',
      'goals_completed',
      'perfect_scores',
      'grade_average',
      'study_plans_completed',
      'messages_sent',
      'submissions'
    )
  )
);

-- ---------------------------------------------------------------------------
-- student_achievements
-- ---------------------------------------------------------------------------
create table public.student_achievements (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  achievement_id uuid not null references public.achievements (id) on delete cascade,
  earned_at timestamptz not null default now(),
  constraint student_achievements_unique unique (student_id, achievement_id)
);

create index student_achievements_student_idx on public.student_achievements (student_id, earned_at desc);

-- Students get a streak row automatically.
create or replace function public.handle_new_student_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role = 'student' then
    insert into public.study_streaks (student_id)
    values (new.id)
    on conflict (student_id) do nothing;
  end if;
  return new;
end;
$$;

create trigger on_student_profile_created
  after insert or update of role on public.profiles
  for each row execute function public.handle_new_student_profile();
