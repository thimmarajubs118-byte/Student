create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 80), email text not null,
  role text not null check (role in ('student','faculty','admin')), approved boolean not null default false);
create table public.topics (
  id bigint generated always as identity primary key,
  owner uuid not null references public.profiles on delete cascade,
  subject text not null check (char_length(subject) between 1 and 120),
  module text not null check (char_length(module) between 1 and 120),
  name text not null check (char_length(name) between 1 and 160),
  subtopics text not null check (char_length(subtopics) <= 4000),
  notes text not null default '', published boolean not null default false);
create table public.questions (
  id bigint generated always as identity primary key,
  topic_id bigint not null references public.topics on delete cascade,
  text text not null, answer text not null, marks int not null check (marks between 1 and 100),
  unique (topic_id, text));
create table public.attempts (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.profiles on delete cascade,
  question_id bigint not null references public.questions on delete cascade,
  response text not null check (char_length(response) <= 8000),
  score real check (score >= 0), feedback text not null default 'Waiting for faculty marking.',
  approved boolean not null default false, unique (student_id, question_id));
create index on public.topics (owner);
create index on public.attempts (question_id);

create function public.new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare r text := case when new.raw_user_meta_data->>'role' = 'faculty' then 'faculty' else 'student' end;
begin
  insert into public.profiles values (new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'),''),'User'),80), new.email, r, r = 'student');
  return new;
end $$;
create trigger on_signup after insert on auth.users for each row execute function public.new_user();

create function public.my_role() returns text language sql stable security definer set search_path = '' as
$$ select role from public.profiles where id = auth.uid() and approved $$;
create function public.can_manage(t bigint) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.topics where id = t and (public.my_role() = 'admin'
   or (public.my_role() = 'faculty' and owner = auth.uid()))) $$;

alter table public.profiles enable row level security;
alter table public.topics enable row level security;
alter table public.questions enable row level security;
alter table public.attempts enable row level security;
create policy read_profile on public.profiles for select to authenticated using (id = auth.uid() or public.my_role() = 'admin');
create policy read_topic on public.topics for select to authenticated using (
  public.my_role() = 'admin' or (public.my_role() = 'faculty' and owner = auth.uid()) or (published and public.my_role() is not null));
create policy add_topic on public.topics for insert to authenticated with check (owner = auth.uid() and public.my_role() in ('faculty','admin'));
create policy edit_topic on public.topics for update to authenticated using (public.can_manage(id)) with check (public.can_manage(id));
create policy drop_topic on public.topics for delete to authenticated using (public.can_manage(id));
create policy manage_questions on public.questions for all to authenticated using (public.can_manage(topic_id)) with check (public.can_manage(topic_id));
create policy read_attempts on public.attempts for select to authenticated using (
  exists (select 1 from public.questions q where q.id = question_id));
create policy mark_attempts on public.attempts for update to authenticated using (
  exists (select 1 from public.questions q where q.id = question_id))
  with check (exists (select 1 from public.questions q where q.id = question_id and (score is null or score <= q.marks)));

-- Students never read questions or attempts directly, so answers and unapproved marks stay hidden.
create function public.test_questions(t bigint) returns table (id bigint, text text, marks int)
language sql volatile security definer set search_path = '' as $$
  select q.id, q.text, q.marks from public.questions q join public.topics p on p.id = q.topic_id
  where p.id = t and p.published and public.my_role() = 'student'
    and not exists (select 1 from public.attempts a where a.question_id = q.id and a.student_id = auth.uid())
  order by random() limit 3 $$;
create function public.submit_answer(q bigint, body text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'student' or not exists (select 1 from public.questions x
     join public.topics p on p.id = x.topic_id where x.id = q and p.published) then
    raise exception 'not allowed';
  end if;
  insert into public.attempts (student_id, question_id, response) values (auth.uid(), q, body) on conflict do nothing;
end $$;
create function public.results() returns table (id bigint, question text, answer text, marks int, student text,
  response text, score real, feedback text, approved boolean)
language sql stable security definer set search_path = '' as $$
  select a.id, q.text, case when a.student_id = auth.uid() then null else q.answer end, q.marks, u.name, a.response,
    case when a.approved or public.can_manage(q.topic_id) then a.score end,
    case when a.approved or public.can_manage(q.topic_id) then a.feedback end, a.approved
  from public.attempts a join public.questions q on q.id = a.question_id join public.profiles u on u.id = a.student_id
  where public.my_role() is not null and (a.student_id = auth.uid() or public.can_manage(q.topic_id))
  order by a.id desc $$;
create function public.approve_faculty(u uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'not allowed'; end if;
  update public.profiles set approved = true where id = u and role = 'faculty';
end $$;

revoke all on public.profiles, public.topics, public.questions, public.attempts from anon, authenticated;
grant select on public.profiles, public.attempts to authenticated;
grant select, insert, update, delete on public.topics, public.questions to authenticated;
grant update (score, feedback, approved) on public.attempts to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
