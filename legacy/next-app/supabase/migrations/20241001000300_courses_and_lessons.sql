-- Learnova · 003 · Courses, teaching assignments, enrollments, modules, lessons

-- ---------------------------------------------------------------------------
-- courses
-- ---------------------------------------------------------------------------
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 160),
  code text not null check (char_length(code) between 1 and 12),
  description text not null default '' check (char_length(description) <= 5000),
  thumbnail_url text,
  color text not null default 'purple' check (color in ('purple', 'blue', 'orange', 'green', 'red')),
  icon text not null default 'book' check (char_length(icon) <= 32),
  status public.course_status not null default 'active',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint courses_code_key unique (code)
);

create index courses_status_idx on public.courses (status);
create index courses_title_idx on public.courses (lower(title));

create trigger courses_set_updated_at
  before update on public.courses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- course_teachers: which teachers teach which courses
-- ---------------------------------------------------------------------------
create table public.course_teachers (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  assigned_at timestamptz not null default now(),
  constraint course_teachers_unique unique (course_id, teacher_id)
);

create index course_teachers_teacher_idx on public.course_teachers (teacher_id);

-- ---------------------------------------------------------------------------
-- enrollments
-- ---------------------------------------------------------------------------
create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  enrollment_date date not null default current_date,
  status public.enrollment_status not null default 'active',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint enrollments_unique unique (student_id, course_id),
  constraint enrollments_completed_at_check check (status <> 'completed' or completed_at is not null)
);

create index enrollments_course_idx on public.enrollments (course_id, status);
create index enrollments_student_idx on public.enrollments (student_id, status);
create index enrollments_created_idx on public.enrollments (created_at desc);

-- Role validation: only teachers teach, only students enroll.
create or replace function public.validate_course_member_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
  v_user uuid;
  v_expected public.user_role;
begin
  if tg_table_name = 'course_teachers' then
    v_user := new.teacher_id;
    v_expected := 'teacher';
  else
    v_user := new.student_id;
    v_expected := 'student';
  end if;

  select role into v_role from public.profiles where id = v_user;
  if v_role is distinct from v_expected then
    raise exception 'User % must have the % role', v_user, v_expected
      using errcode = '23514';
  end if;

  if tg_table_name = 'enrollments' then
    if new.status = 'completed' and new.completed_at is null then
      new.completed_at := now();
    elsif new.status <> 'completed' then
      new.completed_at := null;
    end if;
  end if;

  return new;
end;
$$;

create trigger course_teachers_validate_role
  before insert or update on public.course_teachers
  for each row execute function public.validate_course_member_role();

create trigger enrollments_validate_role
  before insert or update on public.enrollments
  for each row execute function public.validate_course_member_role();

-- ---------------------------------------------------------------------------
-- modules
-- ---------------------------------------------------------------------------
create table public.modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now()
);

create index modules_course_position_idx on public.modules (course_id, position);

-- ---------------------------------------------------------------------------
-- lessons
-- ---------------------------------------------------------------------------
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  content text not null default '' check (char_length(content) <= 50000),
  video_url text,
  duration integer not null default 0 check (duration >= 0), -- minutes
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now()
);

create index lessons_module_position_idx on public.lessons (module_id, position);
create index lessons_title_idx on public.lessons (lower(title));

-- ---------------------------------------------------------------------------
-- lesson_progress
-- ---------------------------------------------------------------------------
create table public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  progress_percentage numeric(5, 2) not null default 0
    check (progress_percentage between 0 and 100),
  completed boolean not null default false,
  last_position integer not null default 0 check (last_position >= 0), -- seconds
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint lesson_progress_unique unique (student_id, lesson_id)
);

create index lesson_progress_student_idx on public.lesson_progress (student_id, updated_at desc);
create index lesson_progress_lesson_idx on public.lesson_progress (lesson_id);

-- Normalise completion state.
create or replace function public.normalise_lesson_progress()
returns trigger
language plpgsql
as $$
begin
  if new.progress_percentage >= 100 then
    new.completed := true;
  end if;

  if new.completed then
    new.progress_percentage := 100;
    new.completed_at := coalesce(new.completed_at, now());
  else
    new.completed_at := null;
  end if;

  if tg_op = 'UPDATE' then
    -- Progress never silently goes backwards once a lesson is complete.
    if old.completed and not new.completed and auth.uid() is not null
      and auth.uid() = new.student_id then
      new.completed := true;
      new.progress_percentage := 100;
      new.completed_at := old.completed_at;
    end if;
    new.updated_at := now();
  end if;

  return new;
end;
$$;

create trigger lesson_progress_normalise
  before insert or update on public.lesson_progress
  for each row execute function public.normalise_lesson_progress();
