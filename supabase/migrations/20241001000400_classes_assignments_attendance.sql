-- Learnova · 004 · Live classes, assignments, submissions, grades, attendance

-- ---------------------------------------------------------------------------
-- live_classes
-- ---------------------------------------------------------------------------
create table public.live_classes (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  teacher_id uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  meeting_url text check (meeting_url is null or meeting_url ~* '^https?://'),
  recording_url text,
  start_time timestamptz not null,
  end_time timestamptz not null,
  status public.class_status not null default 'scheduled',
  created_at timestamptz not null default now(),
  constraint live_classes_time_check check (end_time > start_time)
);

create index live_classes_course_start_idx on public.live_classes (course_id, start_time);
create index live_classes_start_idx on public.live_classes (start_time);
create index live_classes_teacher_idx on public.live_classes (teacher_id, start_time);

-- ---------------------------------------------------------------------------
-- assignments
-- ---------------------------------------------------------------------------
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  teacher_id uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  description text not null default '' check (char_length(description) <= 10000),
  attachment_url text,
  due_date timestamptz not null,
  priority public.assignment_priority not null default 'medium',
  total_marks numeric(6, 2) not null default 100 check (total_marks > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index assignments_course_due_idx on public.assignments (course_id, due_date);
create index assignments_due_idx on public.assignments (due_date);
create index assignments_title_idx on public.assignments (lower(title));

create trigger assignments_set_updated_at
  before update on public.assignments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- submissions
-- ---------------------------------------------------------------------------
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  submission_text text not null default '' check (char_length(submission_text) <= 20000),
  file_url text,
  progress_percentage integer not null default 0 check (progress_percentage between 0 and 100),
  submitted_at timestamptz,
  status public.submission_status not null default 'in_progress',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint submissions_unique unique (assignment_id, student_id),
  constraint submissions_submitted_check check (status = 'in_progress' or submitted_at is not null)
);

create index submissions_student_idx on public.submissions (student_id, status);
create index submissions_assignment_idx on public.submissions (assignment_id, status);

create or replace function public.normalise_submission()
returns trigger
language plpgsql
as $$
begin
  if new.status in ('submitted', 'graded') then
    new.progress_percentage := 100;
    new.submitted_at := coalesce(new.submitted_at, now());
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger submissions_normalise
  before insert or update on public.submissions
  for each row execute function public.normalise_submission();

-- ---------------------------------------------------------------------------
-- grades (one per submission)
-- ---------------------------------------------------------------------------
create table public.grades (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.submissions (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  teacher_id uuid references public.profiles (id) on delete set null,
  course_id uuid not null references public.courses (id) on delete cascade,
  marks numeric(6, 2) not null check (marks >= 0),
  grade text check (grade is null or char_length(grade) <= 3),
  feedback text not null default '' check (char_length(feedback) <= 10000),
  graded_at timestamptz not null default now()
);

create index grades_student_idx on public.grades (student_id, graded_at desc);
create index grades_course_idx on public.grades (course_id, graded_at desc);

-- Validate marks against the assignment, derive the letter grade, keep the
-- denormalised student/course ids honest and mark the submission graded.
create or replace function public.prepare_grade()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total numeric;
  v_course uuid;
  v_student uuid;
begin
  select a.total_marks, a.course_id, s.student_id
    into v_total, v_course, v_student
  from public.submissions s
  join public.assignments a on a.id = s.assignment_id
  where s.id = new.submission_id;

  if v_total is null then
    raise exception 'Submission % does not exist', new.submission_id using errcode = '23503';
  end if;

  if new.marks > v_total then
    raise exception 'Marks (%) cannot exceed the assignment total (%)', new.marks, v_total
      using errcode = '23514';
  end if;

  new.course_id := v_course;
  new.student_id := v_student;
  new.grade := public.grade_letter(round(new.marks / v_total * 10, 1));
  if tg_op = 'UPDATE' then
    new.graded_at := now();
  end if;
  return new;
end;
$$;

create trigger grades_prepare
  before insert or update on public.grades
  for each row execute function public.prepare_grade();

create or replace function public.mark_submission_graded()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.submissions
     set status = 'graded'
   where id = new.submission_id and status <> 'graded';
  return new;
end;
$$;

create trigger grades_mark_submission
  after insert on public.grades
  for each row execute function public.mark_submission_graded();

-- ---------------------------------------------------------------------------
-- attendance
-- ---------------------------------------------------------------------------
create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  class_id uuid references public.live_classes (id) on delete set null,
  status public.attendance_status not null default 'present',
  attendance_date date not null default current_date,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint attendance_class_unique unique (student_id, class_id)
);

create index attendance_student_date_idx on public.attendance (student_id, attendance_date desc);
create index attendance_course_date_idx on public.attendance (course_id, attendance_date desc);

-- Attendance for a class always belongs to that class's course and date.
create or replace function public.prepare_attendance()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course uuid;
  v_start timestamptz;
  v_tz text;
begin
  if new.class_id is not null then
    select course_id, start_time into v_course, v_start
    from public.live_classes where id = new.class_id;
    if v_course is null then
      raise exception 'Live class % does not exist', new.class_id using errcode = '23503';
    end if;
    select coalesce(us.timezone, 'UTC') into v_tz
    from public.user_settings us where us.user_id = new.student_id;
    new.course_id := v_course;
    new.attendance_date := (v_start at time zone coalesce(v_tz, 'UTC'))::date;
  end if;
  return new;
end;
$$;

create trigger attendance_prepare
  before insert or update on public.attendance
  for each row execute function public.prepare_attendance();
