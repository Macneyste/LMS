-- =============================================================================
-- Learnova · development seed
--
-- Creates demo accounts and a realistic semester of activity for the student
-- Ananya Sharma, so every dashboard value is *calculated* from records:
--   Courses enrolled 8 · Classes today 3 · Assignments due 2 · Attendance 92%
--   Overall progress 72% (20% in progress, 8% not started) · Streak 12 days
--   GPA 8.6 / 10 · Achievements 12 / 20 · Goals 80% complete
--
-- All dates are relative to the moment the seed runs, in the Asia/Kolkata
-- timezone (change `seed_tz()` below to move the demo to another timezone).
-- Every account uses the password:  Learnova@123
--
-- Safe to replace: delete these rows (or run `supabase db reset` without the
-- seed) and create real users from the administrator dashboard instead.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Seed helpers (session-local)
-- ---------------------------------------------------------------------------
create or replace function pg_temp.seed_tz() returns text
language sql immutable as $$ select 'Asia/Kolkata' $$;

create or replace function pg_temp.sid(p_key text) returns uuid
language sql immutable as $$ select md5('learnova:' || p_key)::uuid $$;

-- A wall-clock time `p_days` days from today in the seed timezone.
create or replace function pg_temp.at_local(p_days integer, p_time time) returns timestamptz
language sql stable as $$
  select ((((now() at time zone pg_temp.seed_tz())::date + p_days) + p_time) at time zone pg_temp.seed_tz())
$$;

create or replace function pg_temp.local_today() returns date
language sql stable as $$ select (now() at time zone pg_temp.seed_tz())::date $$;

-- Deterministic pseudo-random integer in [0, p_mod).
create or replace function pg_temp.roll(p_seed text, p_mod integer) returns integer
language sql immutable as $$ select abs(hashtext(p_seed)) % p_mod $$;

update public.app_settings
   set institution_name = 'Learnova',
       academic_term = 'Semester 3 · 2024–25',
       support_email = 'support@learnova.edu',
       default_timezone = pg_temp.seed_tz(),
       allow_student_messaging = true;

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
create temp table seed_people (
  key text primary key,
  email text not null,
  full_name text not null,
  role text not null,
  avatar text,
  joined_days_ago integer not null
);

insert into seed_people values
  ('admin',  'admin@learnova.edu',            'Kavya Nair',         'admin',   '/avatars/kavya.svg',  400),
  ('mehta',  'mehta@learnova.edu',            'Prof. Arjun Mehta',  'teacher', '/avatars/mehta.svg',  380),
  ('iyer',   'iyer@learnova.edu',             'Prof. Lakshmi Iyer', 'teacher', '/avatars/iyer.svg',   370),
  ('verma',  'verma@learnova.edu',            'Prof. Rohan Verma',  'teacher', '/avatars/verma.svg',  360),
  ('rao',    'rao@learnova.edu',              'Prof. Sunita Rao',   'teacher', '/avatars/rao.svg',    350),
  ('ananya', 'ananya.sharma@learnova.edu',    'Ananya Sharma',      'student', '/avatars/ananya.svg', 300),
  ('s01',    'rahul.gupta@learnova.edu',      'Rahul Gupta',        'student', null, 52),
  ('s02',    'priya.patel@learnova.edu',      'Priya Patel',        'student', null, 47),
  ('s03',    'arjun.reddy@learnova.edu',      'Arjun Reddy',        'student', null, 41),
  ('s04',    'sneha.kulkarni@learnova.edu',   'Sneha Kulkarni',     'student', null, 36),
  ('s05',    'vikram.singh@learnova.edu',     'Vikram Singh',       'student', null, 30),
  ('s06',    'meera.joshi@learnova.edu',      'Meera Joshi',        'student', null, 24),
  ('s07',    'karan.malhotra@learnova.edu',   'Karan Malhotra',     'student', null, 19),
  ('s08',    'diya.kapoor@learnova.edu',      'Diya Kapoor',        'student', null, 13),
  ('s09',    'rohan.das@learnova.edu',        'Rohan Das',          'student', null, 8),
  ('s10',    'neha.bansal@learnova.edu',      'Neha Bansal',        'student', null, 4),
  ('s11',    'siddharth.menon@learnova.edu',  'Siddharth Menon',    'student', null, 1);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token
)
select
  '00000000-0000-0000-0000-000000000000',
  pg_temp.sid('user:' || p.key),
  'authenticated',
  'authenticated',
  p.email,
  extensions.crypt('Learnova@123', extensions.gen_salt('bf')),
  now() - make_interval(days => p.joined_days_ago),
  jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'role', p.role),
  jsonb_build_object('full_name', p.full_name),
  now() - make_interval(days => p.joined_days_ago),
  now(),
  '', '', '', '', '', '', '', ''
from seed_people p
on conflict (id) do nothing;

insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select
  pg_temp.sid('identity:' || p.key),
  pg_temp.sid('user:' || p.key)::text,
  pg_temp.sid('user:' || p.key),
  jsonb_build_object('sub', pg_temp.sid('user:' || p.key)::text, 'email', p.email, 'email_verified', true),
  'email',
  now(),
  now() - make_interval(days => p.joined_days_ago),
  now()
from seed_people p
on conflict (provider_id, provider) do nothing;

-- Profiles are created by the on_auth_user_created trigger; enrich them.
update public.profiles pr
   set avatar_url = p.avatar,
       created_at = now() - make_interval(days => p.joined_days_ago)
  from seed_people p
 where pr.id = pg_temp.sid('user:' || p.key);

update public.user_settings
   set timezone = pg_temp.seed_tz()
 where user_id in (select pg_temp.sid('user:' || key) from seed_people);

-- ---------------------------------------------------------------------------
-- Courses
-- ---------------------------------------------------------------------------
create temp table seed_courses (
  code text primary key,
  title text not null,
  teacher text not null,
  color text not null,
  icon text not null,
  current boolean not null,
  sort integer not null,
  description text not null
);

insert into seed_courses values
  ('DS', 'Data Structures',      'mehta', 'purple', 'code',      true,  1, 'Arrays, linked lists, stacks, queues, trees, graphs and hashing — the building blocks of efficient programs.'),
  ('DB', 'Database Systems',     'iyer',  'blue',   'database',  true,  2, 'Relational modelling, SQL, normalization, indexing and transactions for reliable data storage.'),
  ('OS', 'Operating Systems',    'verma', 'orange', 'cpu',       true,  3, 'Processes, threads, scheduling, synchronization, memory management and file systems.'),
  ('CN', 'Computer Networks',    'rao',   'green',  'network',   true,  4, 'Layered network architecture, addressing, routing, transport protocols and the application layer.'),
  ('DM', 'Discrete Mathematics', 'mehta', 'red',    'sigma',     false, 5, 'Logic, proofs, sets, combinatorics, recurrences and graph theory for computer science.'),
  ('PC', 'Programming in C',     'iyer',  'blue',   'terminal',  false, 6, 'Structured programming in C: control flow, functions, pointers, memory and files.'),
  ('DL', 'Digital Logic Design', 'verma', 'orange', 'circuit',   false, 7, 'Number systems, Boolean algebra, combinational and sequential circuit design.'),
  ('SE', 'Software Engineering', 'rao',   'green',  'layers',    false, 8, 'Process models, requirements, design, testing and delivery of quality software.');

insert into public.courses (id, title, code, description, color, icon, status, created_by, created_at, updated_at)
select pg_temp.sid('course:' || c.code), c.title, c.code, c.description, c.color, c.icon, 'active',
       pg_temp.sid('user:admin'), now() - interval '220 days', now() - interval '30 days'
from seed_courses c
on conflict (id) do nothing;

insert into public.course_teachers (course_id, teacher_id, assigned_at)
select pg_temp.sid('course:' || c.code), pg_temp.sid('user:' || c.teacher), now() - interval '215 days'
from seed_courses c
on conflict (course_id, teacher_id) do nothing;

-- ---------------------------------------------------------------------------
-- Enrollments
--   Ananya: 4 current (active) + 4 finished last semester (completed) = 8
--   Classmates: the 4 current courses
-- ---------------------------------------------------------------------------
insert into public.enrollments (student_id, course_id, enrollment_date, status, completed_at, created_at)
select pg_temp.sid('user:ananya'), pg_temp.sid('course:' || c.code),
       case when c.current then pg_temp.local_today() - 60 else pg_temp.local_today() - 200 end,
       case when c.current then 'active'::public.enrollment_status else 'completed'::public.enrollment_status end,
       case when c.current then null else now() - interval '70 days' end,
       case when c.current then now() - interval '60 days' else now() - interval '200 days' end
from seed_courses c
on conflict (student_id, course_id) do nothing;

insert into public.enrollments (student_id, course_id, enrollment_date, status, created_at)
select pg_temp.sid('user:' || p.key), pg_temp.sid('course:' || c.code),
       pg_temp.local_today() - p.joined_days_ago,
       'active',
       now() - make_interval(days => p.joined_days_ago, hours => c.sort)
from seed_people p
cross join seed_courses c
where p.role = 'student' and p.key <> 'ananya' and c.current
on conflict (student_id, course_id) do nothing;

-- ---------------------------------------------------------------------------
-- Modules and lessons. `status` is Ananya's progress on each lesson:
--   C = completed, I = in progress, N = not started
-- ---------------------------------------------------------------------------
create temp table seed_lessons (
  code text not null,
  module_no integer not null,
  module_title text not null,
  lesson_no integer not null,
  title text not null,
  status char(1) not null,
  primary key (code, module_no, lesson_no)
);

insert into seed_lessons values
  -- Data Structures: 20 lessons → 15 C · 4 I · 1 N (75%)
  ('DS',1,'Foundations',1,'Introduction to Data Structures','C'),
  ('DS',1,'Foundations',2,'Time & Space Complexity','C'),
  ('DS',1,'Foundations',3,'Recursion Fundamentals','C'),
  ('DS',1,'Foundations',4,'Arrays & Memory Layout','C'),
  ('DS',1,'Foundations',5,'Strings & Pattern Matching','C'),
  ('DS',2,'Linear Structures',1,'Arrays & Linked List','I'),
  ('DS',2,'Linear Structures',2,'Doubly & Circular Lists','C'),
  ('DS',2,'Linear Structures',3,'Stacks','C'),
  ('DS',2,'Linear Structures',4,'Queues & Deques','C'),
  ('DS',2,'Linear Structures',5,'Practice: Linear Structures','C'),
  ('DS',3,'Trees',1,'Binary Trees','C'),
  ('DS',3,'Trees',2,'Binary Search Trees','C'),
  ('DS',3,'Trees',3,'AVL Trees','C'),
  ('DS',3,'Trees',4,'Heaps & Priority Queues','I'),
  ('DS',3,'Trees',5,'Tries','I'),
  ('DS',4,'Graphs & Hashing',1,'Graph Representations','C'),
  ('DS',4,'Graphs & Hashing',2,'BFS & DFS','C'),
  ('DS',4,'Graphs & Hashing',3,'Shortest Paths','I'),
  ('DS',4,'Graphs & Hashing',4,'Hash Tables','C'),
  ('DS',4,'Graphs & Hashing',5,'Final Revision','N'),
  -- Database Systems: 15 lessons → 9 C · 4 I · 2 N (60%)
  ('DB',1,'Relational Foundations',1,'Introduction to Databases','C'),
  ('DB',1,'Relational Foundations',2,'The Relational Model','C'),
  ('DB',1,'Relational Foundations',3,'ER Modelling','C'),
  ('DB',1,'Relational Foundations',4,'Relational Algebra','C'),
  ('DB',1,'Relational Foundations',5,'SQL Basics','C'),
  ('DB',2,'Database Design',1,'Advanced SQL Queries','C'),
  ('DB',2,'Database Design',2,'Functional Dependencies','C'),
  ('DB',2,'Database Design',3,'Normalization','I'),
  ('DB',2,'Database Design',4,'Indexing & B+ Trees','C'),
  ('DB',2,'Database Design',5,'Views & Stored Procedures','I'),
  ('DB',3,'Transactions',1,'Transactions & ACID','C'),
  ('DB',3,'Transactions',2,'Concurrency Control','I'),
  ('DB',3,'Transactions',3,'Recovery Systems','I'),
  ('DB',3,'Transactions',4,'Query Optimization','N'),
  ('DB',3,'Transactions',5,'NoSQL Overview','N'),
  -- Operating Systems: 20 lessons → 8 C · 9 I · 3 N (40%)
  ('OS',1,'Introduction',1,'What Is an Operating System?','C'),
  ('OS',1,'Introduction',2,'System Calls','C'),
  ('OS',1,'Introduction',3,'Processes','C'),
  ('OS',1,'Introduction',4,'Threads','C'),
  ('OS',1,'Introduction',5,'CPU Scheduling','C'),
  ('OS',2,'Synchronization',1,'Race Conditions','C'),
  ('OS',2,'Synchronization',2,'Semaphores & Mutexes','C'),
  ('OS',2,'Synchronization',3,'Deadlocks','C'),
  ('OS',2,'Synchronization',4,'Classic Synchronization Problems','I'),
  ('OS',2,'Synchronization',5,'Monitors','I'),
  ('OS',3,'Memory Management',1,'Memory Allocation','I'),
  ('OS',3,'Memory Management',2,'Paging','I'),
  ('OS',3,'Memory Management',3,'Segmentation','I'),
  ('OS',3,'Memory Management',4,'Virtual Memory','I'),
  ('OS',3,'Memory Management',5,'Page Replacement','I'),
  ('OS',4,'Storage & Protection',1,'File Systems','I'),
  ('OS',4,'Storage & Protection',2,'Disk Scheduling','N'),
  ('OS',4,'Storage & Protection',3,'I/O Systems','N'),
  ('OS',4,'Storage & Protection',4,'Security & Protection','N'),
  ('OS',4,'Storage & Protection',5,'Case Study: Linux','I'),
  -- Computer Networks: 15 lessons → 3 C · 8 I · 4 N (20%)
  ('CN',1,'Network Basics',1,'Introduction to Networks','C'),
  ('CN',1,'Network Basics',2,'OSI & TCP/IP Models','C'),
  ('CN',1,'Network Basics',3,'Physical Layer','C'),
  ('CN',1,'Network Basics',4,'Data Link Layer','I'),
  ('CN',1,'Network Basics',5,'Error Detection & Correction','I'),
  ('CN',2,'Network & Transport',1,'IP Addressing','I'),
  ('CN',2,'Network & Transport',2,'Subnetting','I'),
  ('CN',2,'Network & Transport',3,'Routing Algorithms','I'),
  ('CN',2,'Network & Transport',4,'TCP & UDP','I'),
  ('CN',2,'Network & Transport',5,'Congestion Control','I'),
  ('CN',3,'Application Layer',1,'DNS','I'),
  ('CN',3,'Application Layer',2,'HTTP & the Web','N'),
  ('CN',3,'Application Layer',3,'Email Protocols','N'),
  ('CN',3,'Application Layer',4,'Network Security Basics','N'),
  ('CN',3,'Application Layer',5,'Lab: Packet Analysis','N'),
  -- Discrete Mathematics: 14 lessons, all completed
  ('DM',1,'Logic & Proofs',1,'Propositional Logic','C'),
  ('DM',1,'Logic & Proofs',2,'Predicate Logic','C'),
  ('DM',1,'Logic & Proofs',3,'Proof Techniques','C'),
  ('DM',1,'Logic & Proofs',4,'Mathematical Induction','C'),
  ('DM',1,'Logic & Proofs',5,'Sets & Functions','C'),
  ('DM',2,'Counting',1,'Relations','C'),
  ('DM',2,'Counting',2,'Counting Principles','C'),
  ('DM',2,'Counting',3,'Permutations & Combinations','C'),
  ('DM',2,'Counting',4,'Recurrence Relations','C'),
  ('DM',2,'Counting',5,'Number Theory','C'),
  ('DM',3,'Graphs',1,'Graph Theory Basics','C'),
  ('DM',3,'Graphs',2,'Trees & Spanning Trees','C'),
  ('DM',3,'Graphs',3,'Boolean Algebra','C'),
  ('DM',3,'Graphs',4,'Final Review','C'),
  -- Programming in C: 14 lessons, all completed
  ('PC',1,'Basics',1,'Getting Started with C','C'),
  ('PC',1,'Basics',2,'Variables & Data Types','C'),
  ('PC',1,'Basics',3,'Operators & Expressions','C'),
  ('PC',1,'Basics',4,'Control Flow','C'),
  ('PC',1,'Basics',5,'Loops','C'),
  ('PC',2,'Functions & Pointers',1,'Functions','C'),
  ('PC',2,'Functions & Pointers',2,'Arrays','C'),
  ('PC',2,'Functions & Pointers',3,'Pointers','C'),
  ('PC',2,'Functions & Pointers',4,'Strings in C','C'),
  ('PC',2,'Functions & Pointers',5,'Structures & Unions','C'),
  ('PC',3,'Systems Programming',1,'Dynamic Memory','C'),
  ('PC',3,'Systems Programming',2,'File Handling','C'),
  ('PC',3,'Systems Programming',3,'The Preprocessor','C'),
  ('PC',3,'Systems Programming',4,'Mini Project','C'),
  -- Digital Logic Design: 14 lessons, all completed
  ('DL',1,'Foundations',1,'Number Systems','C'),
  ('DL',1,'Foundations',2,'Logic Gates','C'),
  ('DL',1,'Foundations',3,'Boolean Simplification','C'),
  ('DL',1,'Foundations',4,'Karnaugh Maps','C'),
  ('DL',1,'Foundations',5,'Combinational Circuits','C'),
  ('DL',2,'Building Blocks',1,'Adders & Subtractors','C'),
  ('DL',2,'Building Blocks',2,'Multiplexers','C'),
  ('DL',2,'Building Blocks',3,'Decoders & Encoders','C'),
  ('DL',2,'Building Blocks',4,'Flip-Flops','C'),
  ('DL',2,'Building Blocks',5,'Registers','C'),
  ('DL',3,'Sequential Design',1,'Counters','C'),
  ('DL',3,'Sequential Design',2,'Sequential Circuit Design','C'),
  ('DL',3,'Sequential Design',3,'Memory Devices','C'),
  ('DL',3,'Sequential Design',4,'Final Project','C'),
  -- Software Engineering: 13 lessons, all completed
  ('SE',1,'Process',1,'Software Process Models','C'),
  ('SE',1,'Process',2,'Agile & Scrum','C'),
  ('SE',1,'Process',3,'Requirements Engineering','C'),
  ('SE',1,'Process',4,'UML Modelling','C'),
  ('SE',1,'Process',5,'Software Architecture','C'),
  ('SE',2,'Construction',1,'Design Patterns','C'),
  ('SE',2,'Construction',2,'Version Control','C'),
  ('SE',2,'Construction',3,'Software Testing','C'),
  ('SE',2,'Construction',4,'Test Automation','C'),
  ('SE',3,'Delivery',1,'DevOps Basics','C'),
  ('SE',3,'Delivery',2,'Project Management','C'),
  ('SE',3,'Delivery',3,'Maintenance & Evolution','C'),
  ('SE',3,'Delivery',4,'Capstone Review','C');

insert into public.modules (id, course_id, title, description, position, created_at)
select distinct on (l.code, l.module_no)
  pg_temp.sid('module:' || l.code || ':' || l.module_no),
  pg_temp.sid('course:' || l.code),
  l.module_title,
  'Module ' || l.module_no || ' of ' || c.title || '.',
  l.module_no,
  now() - interval '210 days'
from seed_lessons l
join seed_courses c on c.code = l.code
order by l.code, l.module_no
on conflict (id) do nothing;

insert into public.lessons (id, module_id, title, content, video_url, duration, position, created_at)
select
  pg_temp.sid('lesson:' || l.code || ':' || l.module_no || ':' || l.lesson_no),
  pg_temp.sid('module:' || l.code || ':' || l.module_no),
  l.title,
  'In this lesson we explore ' || l.title || ' as part of ' || c.title || '.' || E'\n\n' ||
  'Watch the video walkthrough, then work through the examples in your own notebook. ' ||
  'Try to explain each idea in your own words before moving on.' || E'\n\n' ||
  'Key takeaways' || E'\n' ||
  '• Understand the core idea behind ' || l.title || '.' || E'\n' ||
  '• Recognise where it is used in real systems.' || E'\n' ||
  '• Practise with the exercises linked in the course resources.',
  'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
  15 + pg_temp.roll(l.code || l.title, 30),
  l.lesson_no,
  now() - interval '200 days'
from seed_lessons l
join seed_courses c on c.code = l.code
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Ananya's lesson progress
-- ---------------------------------------------------------------------------
with ordered as (
  select l.*, c.current, c.sort,
         row_number() over (partition by c.current, l.status order by c.sort, l.module_no, l.lesson_no) as rn,
         count(*) over (partition by c.current, l.status) as cnt
  from seed_lessons l
  join seed_courses c on c.code = l.code
  where l.status in ('C', 'I')
),
timed as (
  select o.*,
    case
      when not o.current then now() - make_interval(days => (150 - o.rn)::integer)
      when o.status = 'C' then now() - make_interval(hours => ((o.cnt - o.rn) * 31 + 10)::integer)
      else null
    end as done_at
  from ordered o
)
insert into public.lesson_progress (
  student_id, lesson_id, progress_percentage, completed, last_position, started_at, completed_at, updated_at
)
select
  pg_temp.sid('user:ananya'),
  pg_temp.sid('lesson:' || t.code || ':' || t.module_no || ':' || t.lesson_no),
  case when t.status = 'C' then 100
       when t.title = 'Arrays & Linked List' then 70
       else 15 + pg_temp.roll('progress:' || t.title, 55) end,
  t.status = 'C',
  case when t.status = 'C' then 0
       when t.title = 'Arrays & Linked List' then 4
       else 1 + pg_temp.roll('pos:' || t.title, 3) end,
  coalesce(t.done_at - interval '2 days', now() - make_interval(days => (3 + t.rn)::integer)),
  t.done_at,
  case
    when t.status = 'C' then t.done_at
    when t.title = 'Arrays & Linked List' then now() - interval '1 hour'
    when t.title = 'Normalization' then now() - interval '3 hours'
    when t.title = 'Memory Allocation' then now() - interval '5 hours'
    when t.title = 'Data Link Layer' then now() - interval '8 hours'
    else now() - make_interval(days => (1 + t.rn)::integer)
  end
from timed t
on conflict (student_id, lesson_id) do nothing;

-- Classmates' progress: each completes a deterministic share of each course.
with lesson_order as (
  select l.code, l.module_no, l.lesson_no, l.title,
         row_number() over (partition by l.code order by l.module_no, l.lesson_no) as idx,
         count(*) over (partition by l.code) as total
  from seed_lessons l
  join seed_courses c on c.code = l.code and c.current
),
plan as (
  select p.key, lo.*,
         greatest(1, round(lo.total * (0.2 + pg_temp.roll(p.key || lo.code, 70) / 100.0)))::integer as done
  from seed_people p
  cross join lesson_order lo
  where p.role = 'student' and p.key <> 'ananya'
)
insert into public.lesson_progress (
  student_id, lesson_id, progress_percentage, completed, last_position, started_at, completed_at, updated_at
)
select
  pg_temp.sid('user:' || pl.key),
  pg_temp.sid('lesson:' || pl.code || ':' || pl.module_no || ':' || pl.lesson_no),
  case when pl.idx <= pl.done then 100 else 10 + pg_temp.roll(pl.key || pl.title, 70) end,
  pl.idx <= pl.done,
  0,
  now() - make_interval(days => (40 - pl.idx)::integer),
  case when pl.idx <= pl.done then now() - make_interval(days => (38 - pl.idx)::integer) end,
  now() - make_interval(days => greatest(0, 38 - pl.idx)::integer, hours => pg_temp.roll(pl.key, 20))
from plan pl
where pl.idx <= pl.done + 1
on conflict (student_id, lesson_id) do nothing;

-- ---------------------------------------------------------------------------
-- Live classes
-- ---------------------------------------------------------------------------
-- Today: Data Structures 09:00, Database Systems 11:30, Operating Systems 14:00
insert into public.live_classes (id, course_id, teacher_id, title, description, meeting_url, start_time, end_time, status, created_at)
values
  (pg_temp.sid('class:today:DS'), pg_temp.sid('course:DS'), pg_temp.sid('user:mehta'),
   'Linked List Operations', 'Insertion, deletion and reversal of singly linked lists.',
   'https://meet.jit.si/learnova-data-structures', pg_temp.at_local(0, '09:00'), pg_temp.at_local(0, '10:00'), 'scheduled', now() - interval '6 days'),
  (pg_temp.sid('class:today:DB'), pg_temp.sid('course:DB'), pg_temp.sid('user:iyer'),
   'Normal Forms in Practice', 'Working through 1NF, 2NF, 3NF and BCNF with real schemas.',
   'https://meet.jit.si/learnova-database-systems', pg_temp.at_local(0, '11:30'), pg_temp.at_local(0, '12:30'), 'scheduled', now() - interval '6 days'),
  (pg_temp.sid('class:today:OS'), pg_temp.sid('course:OS'), pg_temp.sid('user:verma'),
   'Paging & TLBs', 'Address translation, page tables and translation look-aside buffers.',
   'https://meet.jit.si/learnova-operating-systems', pg_temp.at_local(0, '14:00'), pg_temp.at_local(0, '15:00'), 'scheduled', now() - interval '6 days')
on conflict (id) do nothing;

-- Past 25 sessions (one per day, rotating DS → DB → OS → CN).
create temp table seed_past_classes as
select k,
       (array['DS', 'DB', 'OS', 'CN'])[((k - 1) % 4) + 1] as code,
       case when k % 2 = 1 then time '08:00' else time '11:00' end as starts
from generate_series(1, 25) as k;

insert into public.live_classes (id, course_id, teacher_id, title, description, meeting_url, recording_url, start_time, end_time, status, created_at)
select
  pg_temp.sid('class:past:' || pc.k),
  pg_temp.sid('course:' || pc.code),
  pg_temp.sid('user:' || c.teacher),
  c.title || ' · Session ' || (26 - pc.k),
  'Weekly live session for ' || c.title || '.',
  'https://meet.jit.si/learnova-' || lower(pc.code) || '-' || (26 - pc.k),
  case when pc.k <= 12 then 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4' end,
  pg_temp.at_local(-pc.k, pc.starts),
  pg_temp.at_local(-pc.k, pc.starts + interval '1 hour'),
  'completed',
  now() - make_interval(days => pc.k + 7)
from seed_past_classes pc
join seed_courses c on c.code = pc.code
on conflict (id) do nothing;

-- Upcoming sessions over the next week.
insert into public.live_classes (id, course_id, teacher_id, title, description, meeting_url, start_time, end_time, status, created_at)
select
  pg_temp.sid('class:next:' || upcoming.d || ':' || upcoming.s),
  pg_temp.sid('course:' || upcoming.code),
  pg_temp.sid('user:' || c.teacher),
  c.title || ' · Live Session',
  'Upcoming live session for ' || c.title || '.',
  'https://meet.jit.si/learnova-' || lower(upcoming.code) || '-next-' || upcoming.d || upcoming.s,
  pg_temp.at_local(upcoming.d, upcoming.starts),
  pg_temp.at_local(upcoming.d, upcoming.starts + interval '1 hour'),
  'scheduled',
  now() - interval '2 days'
from (
  values
    (1, 1, 'CN', time '10:00'), (1, 2, 'DS', time '14:00'),
    (2, 1, 'DB', time '09:00'), (2, 2, 'OS', time '15:00'),
    (3, 1, 'DS', time '09:00'), (3, 2, 'CN', time '11:30'),
    (4, 1, 'OS', time '10:00'), (5, 1, 'DB', time '11:00'),
    (6, 1, 'DS', time '09:00'), (7, 1, 'CN', time '14:00')
) as upcoming(d, s, code, starts)
join seed_courses c on c.code = upcoming.code
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Attendance for the 25 past sessions: Ananya missed two (23 / 25 = 92%).
-- ---------------------------------------------------------------------------
insert into public.attendance (student_id, course_id, class_id, status, recorded_by, created_at)
select
  pg_temp.sid('user:' || p.key),
  pg_temp.sid('course:' || pc.code),
  pg_temp.sid('class:past:' || pc.k),
  case
    when p.key = 'ananya' and pc.k in (3, 16) then 'absent'::public.attendance_status
    when p.key = 'ananya' then 'present'::public.attendance_status
    when pg_temp.roll(p.key || ':att:' || pc.k, 10) = 0 then 'absent'::public.attendance_status
    when pg_temp.roll(p.key || ':late:' || pc.k, 25) = 0 then 'late'::public.attendance_status
    else 'present'::public.attendance_status
  end,
  pg_temp.sid('user:' || c.teacher),
  pg_temp.at_local(-pc.k, pc.starts + interval '1 hour')
from seed_past_classes pc
join seed_courses c on c.code = pc.code
cross join seed_people p
where p.role = 'student'
on conflict (student_id, class_id) do nothing;

-- ---------------------------------------------------------------------------
-- Assignments, submissions and grades
-- ---------------------------------------------------------------------------
create temp table seed_graded (
  code text not null,
  idx integer not null,         -- 0..4, oldest first
  title text not null,
  ananya_marks integer not null,
  primary key (code, idx)
);

insert into seed_graded values
  -- Current semester (one graded piece per week for the last five weeks)
  ('DS',0,'Complexity Analysis Worksheet',88), ('DS',1,'Recursion Problem Set',90),
  ('DS',2,'Linked List Implementation',92),   ('DS',3,'Stack & Queue Lab',100),
  ('DS',4,'Tree Traversal Quiz',90),
  ('DB',0,'ER Diagram Design',72),            ('DB',1,'SQL Query Practice',80),
  ('DB',2,'Relational Algebra Exercises',84), ('DB',3,'Indexing Report',82),
  ('DB',4,'Functional Dependencies Quiz',87),
  ('OS',0,'Process Scheduling Simulation',84),('OS',1,'Threads Lab',88),
  ('OS',2,'Synchronization Problems',90),     ('OS',3,'Deadlock Detection',89),
  ('OS',4,'CPU Scheduling Quiz',89),
  ('CN',0,'Network Topologies Report',68),    ('CN',1,'OSI Model Quiz',74),
  ('CN',2,'Physical Layer Lab',78),           ('CN',3,'Error Detection Exercises',76),
  ('CN',4,'Framing Protocols Quiz',74),
  -- Last semester
  ('DM',0,'Logic Problem Set',88),            ('DM',1,'Proofs Assignment',92),
  ('DM',2,'Combinatorics Quiz',90),           ('DM',3,'Recurrences Worksheet',91),
  ('DM',4,'Graph Theory Exam',89),
  ('PC',0,'Control Flow Exercises',85),       ('PC',1,'Functions Lab',90),
  ('PC',2,'Pointers Assignment',92),          ('PC',3,'File Handling Lab',88),
  ('PC',4,'Mini Project Submission',90),
  ('DL',0,'Boolean Algebra Worksheet',84),    ('DL',1,'K-Map Exercises',88),
  ('DL',2,'Combinational Design Lab',86),     ('DL',3,'Flip-Flop Quiz',90),
  ('DL',4,'Final Project Report',87),
  ('SE',0,'Process Models Essay',86),         ('SE',1,'Requirements Specification',88),
  ('SE',2,'UML Diagrams',85),                 ('SE',3,'Test Plan',89),
  ('SE',4,'Capstone Presentation',87);

create temp table seed_graded_times as
select g.*, c.current, c.teacher,
       case
         when c.current then now() - make_interval(days => (4 - g.idx) * 7 + 3)
         else now() - make_interval(days => 60 + (c.sort - 5) * 20 + (4 - g.idx) * 4)
       end as graded_at
from seed_graded g
join seed_courses c on c.code = g.code;

insert into public.assignments (id, course_id, teacher_id, title, description, due_date, priority, total_marks, created_at, updated_at)
select
  pg_temp.sid('assignment:' || t.code || ':' || t.idx),
  pg_temp.sid('course:' || t.code),
  pg_temp.sid('user:' || t.teacher),
  t.title,
  'Complete the ' || t.title || ' and upload your work as a PDF or document.',
  case when t.code = 'DS' then t.graded_at else t.graded_at - interval '2 days' + interval '6 hours' end,
  (array['low', 'medium', 'high'])[1 + pg_temp.roll(t.title, 3)]::public.assignment_priority,
  100,
  t.graded_at - interval '14 days',
  t.graded_at - interval '14 days'
from seed_graded_times t
on conflict (id) do nothing;

-- Ananya's graded work (Data Structures pieces were all handed in early).
insert into public.submissions (id, assignment_id, student_id, submission_text, progress_percentage, submitted_at, status, created_at)
select
  pg_temp.sid('submission:ananya:' || t.code || ':' || t.idx),
  pg_temp.sid('assignment:' || t.code || ':' || t.idx),
  pg_temp.sid('user:ananya'),
  'My solution for ' || t.title || ' is attached. Thank you!',
  100,
  t.graded_at - interval '2 days',
  'submitted',
  t.graded_at - interval '6 days'
from seed_graded_times t
on conflict (assignment_id, student_id) do nothing;

insert into public.grades (submission_id, student_id, teacher_id, course_id, marks, feedback, graded_at)
select
  pg_temp.sid('submission:ananya:' || t.code || ':' || t.idx),
  pg_temp.sid('user:ananya'),
  pg_temp.sid('user:' || t.teacher),
  pg_temp.sid('course:' || t.code),
  t.ananya_marks,
  case
    when t.ananya_marks >= 95 then 'Outstanding work — every part is correct and clearly explained.'
    when t.ananya_marks >= 88 then 'Great work! Clear reasoning and well-structured answers.'
    when t.ananya_marks >= 80 then 'Good effort. Review the highlighted sections to tighten your explanations.'
    else 'Solid start. Revisit the core concepts and attempt the practice set again.'
  end,
  t.graded_at
from seed_graded_times t
on conflict (submission_id) do nothing;

-- Classmates' graded work on the current semester's assignments.
insert into public.submissions (id, assignment_id, student_id, submission_text, progress_percentage, submitted_at, status, created_at)
select
  pg_temp.sid('submission:' || p.key || ':' || t.code || ':' || t.idx),
  pg_temp.sid('assignment:' || t.code || ':' || t.idx),
  pg_temp.sid('user:' || p.key),
  'Submission for ' || t.title || '.',
  100,
  t.graded_at - make_interval(days => 2, hours => pg_temp.roll(p.key || t.title, 20)),
  'submitted',
  t.graded_at - interval '6 days'
from seed_graded_times t
cross join seed_people p
where t.current and p.role = 'student' and p.key <> 'ananya'
on conflict (assignment_id, student_id) do nothing;

insert into public.grades (submission_id, student_id, teacher_id, course_id, marks, feedback, graded_at)
select
  pg_temp.sid('submission:' || p.key || ':' || t.code || ':' || t.idx),
  pg_temp.sid('user:' || p.key),
  pg_temp.sid('user:' || t.teacher),
  pg_temp.sid('course:' || t.code),
  58 + pg_temp.roll(p.key || ':marks:' || t.title, 41),
  'Reviewed — see inline comments.',
  t.graded_at + make_interval(hours => pg_temp.roll(p.key || t.code, 6))
from seed_graded_times t
cross join seed_people p
where t.current and p.role = 'student' and p.key <> 'ananya'
on conflict (submission_id) do nothing;

-- Open assignments.
create temp table seed_open (
  key text primary key,
  code text not null,
  title text not null,
  due_in_days integer not null,
  priority public.assignment_priority not null,
  ananya_progress integer not null,
  ananya_submitted boolean not null default false
);

insert into seed_open values
  ('dsa3', 'DS', 'DSA Module 3', 2, 'high', 82, false),
  ('dbnorm', 'DB', 'Database Normalization', 4, 'medium', 60, false),
  ('oscase', 'OS', 'OS Case Study', 8, 'high', 40, false),
  ('cnlab', 'CN', 'CN Lab Report', 11, 'low', 20, false),
  ('dbtxn', 'DB', 'Transactions Worksheet', 1, 'medium', 100, true);

insert into public.assignments (id, course_id, teacher_id, title, description, due_date, priority, total_marks, created_at, updated_at)
select
  pg_temp.sid('assignment:open:' || o.key),
  pg_temp.sid('course:' || o.code),
  pg_temp.sid('user:' || c.teacher),
  o.title,
  case o.key
    when 'dsa3' then 'Implement a singly linked list with insert, delete, search and reverse. Include a short complexity analysis for each operation.'
    when 'dbnorm' then 'Normalize the supplied library schema up to BCNF. Show each functional dependency and the decomposition steps.'
    when 'oscase' then 'Write a case study comparing the process schedulers of Linux and Windows. Discuss fairness, latency and throughput.'
    when 'cnlab' then 'Capture traffic with a packet analyser and report on the TCP three-way handshake and DNS lookups you observe.'
    else 'Answer the worksheet questions on ACID properties, schedules and serializability.'
  end,
  pg_temp.at_local(o.due_in_days, '23:59'),
  o.priority,
  100,
  now() - interval '5 days',
  now() - interval '5 days'
from seed_open o
join seed_courses c on c.code = o.code
on conflict (id) do nothing;

insert into public.submissions (assignment_id, student_id, submission_text, progress_percentage, submitted_at, status, created_at)
select
  pg_temp.sid('assignment:open:' || o.key),
  pg_temp.sid('user:ananya'),
  case when o.ananya_submitted then 'Worksheet answers attached.' else 'Draft in progress.' end,
  o.ananya_progress,
  case when o.ananya_submitted then now() - interval '20 hours' end,
  case when o.ananya_submitted then 'submitted'::public.submission_status else 'in_progress'::public.submission_status end,
  now() - interval '3 days'
from seed_open o
on conflict (assignment_id, student_id) do nothing;

-- A handful of classmates have already handed in work awaiting grading.
insert into public.submissions (assignment_id, student_id, submission_text, progress_percentage, submitted_at, status, created_at)
select
  pg_temp.sid('assignment:open:' || o.key),
  pg_temp.sid('user:' || p.key),
  'Submitted for review.',
  100,
  now() - make_interval(hours => 2 + pg_temp.roll(p.key || o.key, 40)),
  'submitted',
  now() - interval '2 days'
from seed_open o
cross join seed_people p
where p.role = 'student' and p.key <> 'ananya' and pg_temp.roll(p.key || ':open:' || o.key, 3) = 0
on conflict (assignment_id, student_id) do nothing;

-- ---------------------------------------------------------------------------
-- Study planner: today's plan + two weeks of completed sessions
-- ---------------------------------------------------------------------------
insert into public.study_plans (student_id, course_id, title, notes, start_time, end_time, status, created_at)
values
  (pg_temp.sid('user:ananya'), null, 'Lunch Break', 'Recharge before the afternoon class.',
   pg_temp.at_local(0, '12:30'), pg_temp.at_local(0, '13:30'), 'planned', now() - interval '1 day'),
  (pg_temp.sid('user:ananya'), pg_temp.sid('course:CN'), 'Computer Networks', 'Self-study: subnetting practice set.',
   pg_temp.at_local(0, '15:30'), pg_temp.at_local(0, '16:30'), 'planned', now() - interval '1 day'),
  (pg_temp.sid('user:ananya'), pg_temp.sid('course:DS'), 'Data Structures', 'Revise heaps and priority queues.',
   pg_temp.at_local(1, '18:00'), pg_temp.at_local(1, '19:00'), 'planned', now() - interval '1 day'),
  (pg_temp.sid('user:ananya'), pg_temp.sid('course:OS'), 'Operating Systems', 'Finish the OS case study outline.',
   pg_temp.at_local(2, '17:00'), pg_temp.at_local(2, '18:30'), 'planned', now() - interval '1 day');

insert into public.study_plans (student_id, course_id, title, notes, start_time, end_time, status, created_at)
select
  pg_temp.sid('user:ananya'),
  pg_temp.sid('course:' || days.code),
  c.title,
  'Evening revision session.',
  pg_temp.at_local(-days.d, '18:00'),
  pg_temp.at_local(-days.d, '19:00'),
  'completed',
  now() - make_interval(days => days.d + 1)
from (
  select d, (array['DS', 'DB', 'OS', 'CN'])[((d - 1) % 4) + 1] as code
  from generate_series(1, 12) as d
) days
join seed_courses c on c.code = days.code;

-- ---------------------------------------------------------------------------
-- Study goals: 2 active + 8 completed (80% of goals completed)
-- ---------------------------------------------------------------------------
insert into public.study_goals (student_id, title, unit, target_value, current_value, target_date, status, created_at, completed_at)
values
  (pg_temp.sid('user:ananya'), 'Complete DSA Module', '%', 100, 72, pg_temp.local_today() + 5, 'active', now() - interval '20 days', null),
  (pg_temp.sid('user:ananya'), 'Read 2 Books this Month', 'books', 2, 1, pg_temp.local_today() + 8, 'active', now() - interval '15 days', null),
  (pg_temp.sid('user:ananya'), 'Finish Programming in C', '%', 100, 100, pg_temp.local_today() - 80, 'completed', now() - interval '120 days', now() - interval '82 days'),
  (pg_temp.sid('user:ananya'), 'Complete Discrete Maths Revision', 'chapters', 8, 8, pg_temp.local_today() - 75, 'completed', now() - interval '110 days', now() - interval '76 days'),
  (pg_temp.sid('user:ananya'), 'Finish Digital Logic Project', '%', 100, 100, pg_temp.local_today() - 72, 'completed', now() - interval '100 days', now() - interval '73 days'),
  (pg_temp.sid('user:ananya'), 'Finish Software Engineering Capstone', '%', 100, 100, pg_temp.local_today() - 70, 'completed', now() - interval '95 days', now() - interval '71 days'),
  (pg_temp.sid('user:ananya'), 'Solve 50 DSA Problems', 'problems', 50, 50, pg_temp.local_today() - 20, 'completed', now() - interval '45 days', now() - interval '22 days'),
  (pg_temp.sid('user:ananya'), 'Attend Every OS Class for a Week', 'classes', 2, 2, pg_temp.local_today() - 14, 'completed', now() - interval '25 days', now() - interval '15 days'),
  (pg_temp.sid('user:ananya'), 'Read Clean Code', 'books', 1, 1, pg_temp.local_today() - 10, 'completed', now() - interval '40 days', now() - interval '11 days'),
  (pg_temp.sid('user:ananya'), 'Submit 3 Database Assignments', 'assignments', 3, 3, pg_temp.local_today() - 6, 'completed', now() - interval '30 days', now() - interval '7 days');

-- ---------------------------------------------------------------------------
-- Achievements catalogue (20)
-- ---------------------------------------------------------------------------
insert into public.achievements (title, description, icon_url, badge_color, criteria, position)
values
  ('Study Streak',       '10 days in a row',                  'flame',          '#FFB65C', '{"type":"streak","threshold":10}', 1),
  ('Early Bird',         'Attend 10 classes before 9 AM',     'sunrise',        '#6496F5', '{"type":"early_classes","threshold":10}', 2),
  ('Assignment Pro',     'Submit 5 assignments early',        'clipboard-check','#6C5CE7', '{"type":"early_submissions","threshold":5}', 3),
  ('Perfect Attendance', 'Attend 20 classes',                 'calendar-check', '#65C69A', '{"type":"attendance_present","threshold":20}', 4),
  ('First Steps',        'Complete your first lesson',        'footprints',     '#6496F5', '{"type":"lessons_completed","threshold":1}', 5),
  ('Fast Learner',       'Complete 25 lessons',               'zap',            '#FFB65C', '{"type":"lessons_completed","threshold":25}', 6),
  ('Knowledge Seeker',   'Complete 50 lessons',               'book-open',      '#6C5CE7', '{"type":"lessons_completed","threshold":50}', 7),
  ('Scholar',            'Complete 100 lessons',              'graduation-cap', '#5146E5', '{"type":"lessons_completed","threshold":100}', 8),
  ('Course Finisher',    'Complete your first course',        'trophy',         '#65C69A', '{"type":"courses_completed","threshold":1}', 9),
  ('Course Master',      'Complete 5 courses',                'crown',          '#FFB65C', '{"type":"courses_completed","threshold":5}', 10),
  ('Goal Getter',        'Complete 5 study goals',            'target',         '#F16B7C', '{"type":"goals_completed","threshold":5}', 11),
  ('Goal Crusher',       'Complete 10 study goals',           'rocket',         '#6C5CE7', '{"type":"goals_completed","threshold":10}', 12),
  ('Top Scorer',         'Score full marks on an assignment', 'star',           '#FFB65C', '{"type":"perfect_scores","threshold":1}', 13),
  ('High Achiever',      'Keep an 85% grade average',         'medal',          '#6496F5', '{"type":"grade_average","threshold":85}', 14),
  ('Honor Roll',         'Keep a 95% grade average',          'award',          '#5146E5', '{"type":"grade_average","threshold":95}', 15),
  ('Streak Legend',      '30 days in a row',                  'infinity',       '#F16B7C', '{"type":"streak","threshold":30}', 16),
  ('Unstoppable',        'Attend 50 classes',                 'calendar-days',  '#65C69A', '{"type":"attendance_present","threshold":50}', 17),
  ('Planner Pro',        'Complete 10 study sessions',        'list-checks',    '#6C5CE7', '{"type":"study_plans_completed","threshold":10}', 18),
  ('Team Player',        'Send 25 messages',                  'message-circle', '#6496F5', '{"type":"messages_sent","threshold":25}', 19),
  ('Assignment Master',  'Submit 50 assignments',             'file-check',     '#F16B7C', '{"type":"submissions","threshold":50}', 20)
on conflict (title) do nothing;

-- ---------------------------------------------------------------------------
-- Learning streaks
-- ---------------------------------------------------------------------------
update public.study_streaks
   set current_streak = 12, longest_streak = 18, last_activity_date = pg_temp.local_today()
 where student_id = pg_temp.sid('user:ananya');

update public.study_streaks s
   set current_streak = pg_temp.roll(p.key || ':streak', 9),
       longest_streak = 6 + pg_temp.roll(p.key || ':longest', 12),
       last_activity_date = pg_temp.local_today() - pg_temp.roll(p.key || ':last', 2)
  from seed_people p
 where s.student_id = pg_temp.sid('user:' || p.key) and p.key <> 'ananya';

-- ---------------------------------------------------------------------------
-- Messages, announcements and resources
-- ---------------------------------------------------------------------------
insert into public.messages (sender_id, receiver_id, message, is_read, created_at)
values
  (pg_temp.sid('user:mehta'), pg_temp.sid('user:ananya'), 'Hi Ananya, great work on the Stack & Queue lab — full marks!', true, now() - interval '2 days 3 hours'),
  (pg_temp.sid('user:ananya'), pg_temp.sid('user:mehta'), 'Thank you, Professor! I had a doubt about reversing a linked list in place.', true, now() - interval '2 days 2 hours'),
  (pg_temp.sid('user:mehta'), pg_temp.sid('user:ananya'), 'Try the iterative approach with three pointers: prev, curr and next. We will walk through it in today''s live class.', false, now() - interval '50 minutes'),
  (pg_temp.sid('user:iyer'), pg_temp.sid('user:ananya'), 'Reminder: the Database Normalization assignment is due this week.', true, now() - interval '1 day 4 hours'),
  (pg_temp.sid('user:ananya'), pg_temp.sid('user:iyer'), 'Thanks, Prof. Iyer. I am about 60% done and will submit before the deadline.', true, now() - interval '1 day 3 hours'),
  (pg_temp.sid('user:admin'), pg_temp.sid('user:mehta'), 'Hi Arjun, could you share the mid-term schedule for Data Structures?', true, now() - interval '3 days'),
  (pg_temp.sid('user:mehta'), pg_temp.sid('user:admin'), 'Sure, I have posted it as a course announcement.', true, now() - interval '2 days 20 hours'),
  (pg_temp.sid('user:s01'), pg_temp.sid('user:mehta'), 'Sir, can I submit DSA Module 3 a day late?', false, now() - interval '5 hours');

insert into public.announcements (course_id, author_id, title, content, created_at)
values
  (null, pg_temp.sid('user:admin'), 'Welcome to Semester 3',
   'Classes, assignments and live sessions for the new semester are now available on Learnova. Check your schedule and set your study goals for the month.',
   now() - interval '20 days'),
  (pg_temp.sid('course:DS'), pg_temp.sid('user:mehta'), 'Mid-term schedule',
   'The Data Structures mid-term covers modules 1–3 and will be held next week during the regular live class slot.',
   now() - interval '2 days 21 hours'),
  (pg_temp.sid('course:DB'), pg_temp.sid('user:iyer'), 'Normalization office hours',
   'I am holding extra office hours this week for the normalization assignment. Bring your functional dependency questions!',
   now() - interval '1 day 6 hours');

insert into public.resources (course_id, uploaded_by, title, description, file_url, file_type, created_at)
values
  (pg_temp.sid('course:DS'), pg_temp.sid('user:mehta'), 'Linked lists — reference', 'Overview of singly, doubly and circular linked lists.', 'https://en.wikipedia.org/wiki/Linked_list', 'link', now() - interval '30 days'),
  (pg_temp.sid('course:DS'), pg_temp.sid('user:mehta'), 'Big-O notation explained', 'Asymptotic analysis cheat sheet and examples.', 'https://en.wikipedia.org/wiki/Big_O_notation', 'link', now() - interval '45 days'),
  (pg_temp.sid('course:DS'), pg_temp.sid('user:mehta'), 'Lecture recording: Trees', 'Recording of the binary trees live session.', 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4', 'video', now() - interval '12 days'),
  (pg_temp.sid('course:DB'), pg_temp.sid('user:iyer'), 'PostgreSQL tutorial', 'Official PostgreSQL tutorial for SQL practice.', 'https://www.postgresql.org/docs/current/tutorial.html', 'link', now() - interval '40 days'),
  (pg_temp.sid('course:DB'), pg_temp.sid('user:iyer'), 'Database normalization', 'Reference on normal forms with worked examples.', 'https://en.wikipedia.org/wiki/Database_normalization', 'link', now() - interval '9 days'),
  (pg_temp.sid('course:OS'), pg_temp.sid('user:verma'), 'Operating Systems: Three Easy Pieces', 'Free online textbook used throughout the course.', 'https://pages.cs.wisc.edu/~remzi/OSTEP/', 'link', now() - interval '50 days'),
  (pg_temp.sid('course:OS'), pg_temp.sid('user:verma'), 'Paging — reference', 'Background reading for today''s live class.', 'https://en.wikipedia.org/wiki/Memory_paging', 'link', now() - interval '3 days'),
  (pg_temp.sid('course:CN'), pg_temp.sid('user:rao'), 'The OSI model', 'Layer-by-layer summary of the OSI reference model.', 'https://en.wikipedia.org/wiki/OSI_model', 'link', now() - interval '35 days'),
  (pg_temp.sid('course:CN'), pg_temp.sid('user:rao'), 'Wireshark user guide', 'Guide for the packet analysis lab.', 'https://www.wireshark.org/docs/wsug_html_chunked/', 'link', now() - interval '6 days');

-- ---------------------------------------------------------------------------
-- Award achievements from the activity above, then date them realistically.
-- ---------------------------------------------------------------------------
select public.award_achievements(id) from public.profiles where role = 'student';

update public.student_achievements sa
   set earned_at = now() - make_interval(days => case a.title
         when 'Study Streak' then 1
         when 'Early Bird' then 3
         when 'Assignment Pro' then 6
         when 'Perfect Attendance' then 9
         when 'Planner Pro' then 12
         when 'High Achiever' then 18
         when 'Top Scorer' then 24
         when 'Knowledge Seeker' then 30
         when 'Goal Getter' then 60
         when 'Course Finisher' then 70
         when 'Fast Learner' then 110
         else 140 end)
  from public.achievements a
 where a.id = sa.achievement_id
   and sa.student_id = pg_temp.sid('user:ananya');

-- ---------------------------------------------------------------------------
-- Replace the notifications generated while seeding with a curated inbox.
-- ---------------------------------------------------------------------------
delete from public.notifications;

insert into public.notifications (user_id, title, message, type, link, is_read, created_at)
values
  (pg_temp.sid('user:ananya'), 'Live class today at 09:00 AM', 'Data Structures with Prof. Mehta — Linked List Operations', 'live_class',
   '/student/live-classes/' || pg_temp.sid('class:today:DS'), false, now() - interval '30 minutes'),
  (pg_temp.sid('user:ananya'), 'DSA Module 3 is due soon', 'Due in 2 days — you are 82% done.', 'assignment',
   '/student/assignments/' || pg_temp.sid('assignment:open:dsa3'), false, now() - interval '2 hours'),
  (pg_temp.sid('user:ananya'), 'New message from Prof. Arjun Mehta', 'Try the iterative approach with three pointers…', 'message',
   '/student/messages/' || pg_temp.sid('user:mehta'), false, now() - interval '50 minutes'),
  (pg_temp.sid('user:ananya'), 'Badge earned: Study Streak', '10 days in a row', 'achievement',
   '/student/achievements', true, now() - interval '1 day'),
  (pg_temp.sid('user:ananya'), 'Assignment graded', 'Tree Traversal Quiz — grade A', 'grade',
   '/student/assignments/' || pg_temp.sid('assignment:DS:4'), true, now() - interval '3 days'),
  (pg_temp.sid('user:mehta'), 'New message from Rahul Gupta', 'Sir, can I submit DSA Module 3 a day late?', 'message',
   '/teacher/messages/' || pg_temp.sid('user:s01'), false, now() - interval '5 hours'),
  (pg_temp.sid('user:mehta'), 'Submissions waiting for review', 'DSA Module 3 has new submissions to grade.', 'assignment',
   '/teacher/assignments/' || pg_temp.sid('assignment:open:dsa3'), false, now() - interval '3 hours'),
  (pg_temp.sid('user:admin'), 'New enrollment', 'Siddharth Menon enrolled in 4 courses.', 'system',
   '/admin/enrollments', false, now() - interval '1 day');

-- Clean up session helpers.
drop table if exists seed_people, seed_courses, seed_lessons, seed_past_classes,
  seed_graded, seed_graded_times, seed_open;
