-- LearnMate AI database schema
-- Run this file in Supabase Dashboard > SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'student' check (role in ('student','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid references public.subjects(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.subtopics (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid references public.topics(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.study_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null,
  topic text not null,
  subtopic text,
  content_type text not null check (content_type in ('notes','questions')),
  content text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.saved_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  subject text,
  topic text,
  content_type text not null,
  content text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.assessment_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null,
  topic text not null,
  score numeric not null default 0,
  total numeric not null default 0,
  feedback text,
  created_at timestamptz not null default now()
);

-- Create a profile automatically when a user signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.topics enable row level security;
alter table public.subtopics enable row level security;
alter table public.study_history enable row level security;
alter table public.saved_items enable row level security;
alter table public.assessment_results enable row level security;

drop policy if exists "Profiles are viewable by owner" on public.profiles;
create policy "Profiles are viewable by owner" on public.profiles for select using (auth.uid() = id);
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Authenticated users can read subjects" on public.subjects;
create policy "Authenticated users can read subjects" on public.subjects for select to authenticated using (true);
drop policy if exists "Authenticated users can read topics" on public.topics;
create policy "Authenticated users can read topics" on public.topics for select to authenticated using (true);
drop policy if exists "Authenticated users can read subtopics" on public.subtopics;
create policy "Authenticated users can read subtopics" on public.subtopics for select to authenticated using (true);

drop policy if exists "Users manage own study history" on public.study_history;
create policy "Users manage own study history" on public.study_history for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own saved items" on public.saved_items;
create policy "Users manage own saved items" on public.saved_items for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own assessment results" on public.assessment_results;
create policy "Users manage own assessment results" on public.assessment_results for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- After signing up, promote your own account to admin by running:
-- update public.profiles set role = 'admin' where id = 'YOUR_AUTH_USER_UUID';
