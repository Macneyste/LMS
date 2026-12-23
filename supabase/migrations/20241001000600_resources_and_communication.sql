-- Learnova · 006 · Resources, messages, notifications, announcements

-- ---------------------------------------------------------------------------
-- resources
-- ---------------------------------------------------------------------------
create table public.resources (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  uploaded_by uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  file_url text not null,
  file_type text not null default 'file' check (char_length(file_type) <= 40),
  file_size bigint check (file_size is null or file_size >= 0),
  created_at timestamptz not null default now()
);

create index resources_course_idx on public.resources (course_id, created_at desc);
create index resources_title_idx on public.resources (lower(title));

-- ---------------------------------------------------------------------------
-- messages (direct, one-to-one)
-- ---------------------------------------------------------------------------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  receiver_id uuid not null references public.profiles (id) on delete cascade,
  message text not null default '' check (char_length(message) <= 4000),
  attachment_url text,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  constraint messages_not_self check (sender_id <> receiver_id),
  constraint messages_not_empty check (char_length(trim(message)) > 0 or attachment_url is not null)
);

create index messages_receiver_idx on public.messages (receiver_id, is_read, created_at desc);
create index messages_pair_idx on public.messages (
  least(sender_id, receiver_id),
  greatest(sender_id, receiver_id),
  created_at desc
);

-- Only the read flag of a message may change after it is sent.
create or replace function public.protect_message_columns()
returns trigger
language plpgsql
as $$
begin
  if new.sender_id is distinct from old.sender_id
    or new.receiver_id is distinct from old.receiver_id
    or new.message is distinct from old.message
    or new.attachment_url is distinct from old.attachment_url
    or new.created_at is distinct from old.created_at then
    raise exception 'Messages cannot be edited once sent' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger messages_protect_columns
  before update on public.messages
  for each row execute function public.protect_message_columns();

-- ---------------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  message text not null default '' check (char_length(message) <= 1000),
  type public.notification_type not null default 'system',
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

-- ---------------------------------------------------------------------------
-- announcements (course_id null = platform-wide)
-- ---------------------------------------------------------------------------
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references public.courses (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  content text not null default '' check (char_length(content) <= 10000),
  created_at timestamptz not null default now()
);

create index announcements_course_idx on public.announcements (course_id, created_at desc);
create index announcements_created_idx on public.announcements (created_at desc);
