-- PracticePedia reader accounts, edit proposals, topic requests, saved articles, and view counts.
-- Apply once in the practicepedia Supabase project. The site reads and writes these
-- tables with the publishable key and the signed-in user's JWT. No service-role key.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

create table if not exists public.edit_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  article_slug text not null,
  body text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  constraint edit_proposals_slug check (article_slug ~ '^[a-z0-9][a-z0-9.-]{0,120}$'),
  constraint edit_proposals_body check (char_length(body) between 20 and 4000)
);

create table if not exists public.topic_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  topic text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  constraint topic_requests_topic check (char_length(topic) between 3 and 200)
);

create table if not exists public.saved_articles (
  user_id uuid not null references auth.users (id) on delete cascade,
  article_slug text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, article_slug),
  constraint saved_articles_slug check (article_slug ~ '^[a-z0-9][a-z0-9.-]{0,120}$')
);

create table if not exists public.article_views (
  slug text primary key,
  views bigint not null default 0,
  constraint article_views_slug check (slug ~ '^[a-z0-9][a-z0-9.-]{0,120}$')
);

create index if not exists edit_proposals_public on public.edit_proposals (status, created_at desc);
create index if not exists edit_proposals_user on public.edit_proposals (user_id, created_at desc);
create index if not exists topic_requests_user on public.topic_requests (user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.edit_proposals enable row level security;
alter table public.topic_requests enable row level security;
alter table public.saved_articles enable row level security;
alter table public.article_views enable row level security;

create policy profiles_own_select on public.profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_own_insert on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy profiles_own_update on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy edits_public_approved on public.edit_proposals
  for select to anon, authenticated using (status = 'approved');
create policy edits_own_select on public.edit_proposals
  for select to authenticated using (user_id = auth.uid());
create policy edits_own_insert on public.edit_proposals
  for insert to authenticated with check (user_id = auth.uid() and status = 'pending');

create policy requests_own_select on public.topic_requests
  for select to authenticated using (user_id = auth.uid());
create policy requests_own_insert on public.topic_requests
  for insert to authenticated with check (user_id = auth.uid() and status = 'pending');

create policy saved_own_select on public.saved_articles
  for select to authenticated using (user_id = auth.uid());
create policy saved_own_insert on public.saved_articles
  for insert to authenticated with check (user_id = auth.uid());
create policy saved_own_delete on public.saved_articles
  for delete to authenticated using (user_id = auth.uid());

create policy views_public_read on public.article_views
  for select to anon, authenticated using (true);

create or replace function public.record_article_view(p_slug text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9.-]{0,120}$' then
    return;
  end if;
  insert into public.article_views (slug, views) values (p_slug, 1)
  on conflict (slug) do update set views = public.article_views.views + 1;
end;
$$;

revoke all on function public.record_article_view(text) from public;
grant execute on function public.record_article_view(text) to anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
