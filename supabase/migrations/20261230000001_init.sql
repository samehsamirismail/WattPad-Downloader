-- Logins. Passwords are set by hand on hosted projects and by seed.sql locally.
-- Roles belong to the whole server, so a local `supabase db reset` finds them already there.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'app_api') then
    create role app_api login noinherit nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'app_worker') then
    create role app_worker login noinherit nobypassrls;
  end if;
end $$;

create schema app;
grant usage on schema app to app_api, app_worker;
revoke execute on all functions in schema app from public;
alter default privileges in schema app revoke execute on functions from public;

create function app.uid() returns uuid language sql stable set search_path = ''
as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
grant execute on function app.uid() to app_api, app_worker;

-- Accounts -------------------------------------------------------------------

create table app.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 100),
  role text not null default 'user' check (role in ('user', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended', 'deleting')),
  status_reason text,
  created_at timestamptz not null default now()
);

-- The methods we approved. Supabase may link more by email; those are refused at sign-in (FR7).
create table app.sign_in_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('email', 'phone', 'facebook', 'apple')),
  provider_user_id text not null,
  apple_token_encrypted text,
  created_at timestamptz not null default now(),
  unique (provider, provider_user_id),
  unique (user_id, provider)
);

create table app.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  client text not null default 'web' check (client in ('web', 'ios', 'android')),
  device_label text not null default '',
  created_at timestamptz not null default now(),
  last_active_at timestamptz not null default now(),
  authenticated_at timestamptz not null default now(), -- last time the person proved who they are
  admin_active_at timestamptz,                         -- set by the second factor, 30 minutes idle limit
  revoked_at timestamptz
);
create index sessions_user on app.sessions (user_id, last_active_at desc);

create table app.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('age', 'terms', 'privacy')),
  wording_version text not null,
  accepted_at timestamptz not null default now()
);
create index consents_user on app.consents (user_id);

-- Stories --------------------------------------------------------------------

create table app.stories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  author_name text not null check (char_length(author_name) between 1 and 200),
  language text not null check (language in ('en', 'ar')),
  description text not null default '' check (char_length(description) <= 5000),
  reference_url text check (char_length(reference_url) <= 2000),
  cover_path text,
  rights_choice text check (rights_choice in ('author', 'permission')),
  rights_version text,
  rights_at timestamptz,
  blocked_at timestamptz,
  blocked_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);
create index stories_library on app.stories (owner_id, updated_at desc);

create table app.chapters (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null,
  owner_id uuid not null,
  position int not null,
  title text not null check (char_length(title) between 1 and 200),
  html text not null default '',
  word_count int not null default 0,
  version int not null default 1,
  updated_at timestamptz not null default now(),
  foreign key (story_id, owner_id) references app.stories (id, owner_id) on delete cascade,
  unique (story_id, position) deferrable initially deferred
);

create table app.jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('import', 'convert', 'export_data', 'delete_files', 'delete_account')),
  owner_id uuid not null,
  story_id uuid,
  params jsonb not null default '{}',
  status text not null default 'waiting' check (status in ('waiting', 'running', 'ready', 'failed')),
  attempts int not null default 0,
  max_attempts int not null default 2,
  run_at timestamptz not null default now(),
  locked_until timestamptz,
  error_code text,
  error_chapter_id uuid,
  file_path text,
  file_size bigint,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  foreign key (story_id, owner_id) references app.stories (id, owner_id) on delete cascade
);
create unique index one_active_conversion on app.jobs (story_id, params)
  where kind = 'convert' and status in ('waiting', 'running');
create unique index one_active_export on app.jobs (owner_id)
  where kind = 'export_data' and status in ('waiting', 'running');
create index jobs_queue on app.jobs (run_at) where status in ('waiting', 'running');
create index jobs_owner on app.jobs (owner_id, created_at desc);
create index jobs_story on app.jobs (story_id);

-- Reports and administration ---------------------------------------------------

create table app.reports (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  reporter_name text not null check (char_length(reporter_name) between 1 and 200),
  reporter_email text not null check (char_length(reporter_email) <= 320),
  description text not null check (char_length(description) between 1 and 5000),
  story_id uuid references app.stories(id) on delete set null,
  status text not null default 'new' check (status in ('new', 'reviewing', 'closed')),
  decision text check (char_length(decision) <= 5000),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index reports_queue on app.reports (status, created_at desc);

-- No foreign keys, so entries outlive a deleted account for their 12 months.
create table app.admin_activity (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid,
  action text not null,
  target_type text not null,
  target_id uuid,
  reason text not null default '',
  created_at timestamptz not null default now()
);
create index admin_activity_recent on app.admin_activity (created_at desc);

-- Counters -------------------------------------------------------------------

create unlogged table app.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  window_end timestamptz not null,
  count int not null default 1
);

create table app.sms_usage (
  day date primary key,
  sent int not null default 0,
  cap_alerted boolean not null default false
);

create table app.worker_status (
  id int primary key default 1 check (id = 1),
  seen_at timestamptz,
  failure_alert_at timestamptz
);
insert into app.worker_status (id) values (1);

-- IDs only. If a backup is restored, these accounts must be deleted again (SETUP.md).
create table app.deleted_users (
  user_id uuid primary key,
  deleted_at timestamptz not null default now()
);

-- Admin check, used by policies and functions ------------------------------------

create function app.is_admin() returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(current_setting('app.aal', true), '') = 'aal2'
    and exists (select 1 from app.profiles
                where user_id = app.uid() and role = 'admin' and status = 'active')
$$;
grant execute on function app.is_admin() to app_api;

-- Row-level security ----------------------------------------------------------------

alter table app.profiles enable row level security;
alter table app.sign_in_methods enable row level security;
alter table app.sessions enable row level security;
alter table app.consents enable row level security;
alter table app.stories enable row level security;
alter table app.chapters enable row level security;
alter table app.jobs enable row level security;
alter table app.reports enable row level security;
alter table app.admin_activity enable row level security;
alter table app.rate_limits enable row level security;
alter table app.sms_usage enable row level security;
alter table app.worker_status enable row level security;
alter table app.deleted_users enable row level security;

create policy own_profile on app.profiles to app_api
  using (user_id = (select app.uid())) with check (user_id = (select app.uid()));
create policy own_methods on app.sign_in_methods to app_api
  using (user_id = (select app.uid())) with check (user_id = (select app.uid()));
create policy own_sessions on app.sessions to app_api
  using (user_id = (select app.uid())) with check (user_id = (select app.uid()));
create policy own_consents on app.consents to app_api
  using (user_id = (select app.uid())) with check (user_id = (select app.uid()));
create policy own_stories on app.stories to app_api
  using (owner_id = (select app.uid())) with check (owner_id = (select app.uid()));
create policy own_chapters on app.chapters to app_api
  using (owner_id = (select app.uid())) with check (owner_id = (select app.uid()));
create policy own_jobs_read on app.jobs for select to app_api using (owner_id = (select app.uid()));
create policy own_jobs_add on app.jobs for insert to app_api with check (owner_id = (select app.uid()));
create policy own_imports_remove on app.jobs for delete to app_api
  using (owner_id = (select app.uid()) and kind = 'import');
create policy anyone_reports on app.reports for insert to app_api with check (true);
create policy admin_reads_reports on app.reports for select to app_api using ((select app.is_admin()));
create policy admin_reads_activity on app.admin_activity for select to app_api using ((select app.is_admin()));
create policy counters on app.rate_limits to app_api using (true) with check (true);
create policy sms_counter on app.sms_usage to app_api using (true) with check (true);

create policy worker_profiles on app.profiles for select to app_worker using (true);
create policy worker_methods on app.sign_in_methods for select to app_worker using (true);
create policy worker_sessions on app.sessions to app_worker using (true) with check (true);
create policy worker_consents on app.consents for select to app_worker using (true);
create policy worker_stories on app.stories for select to app_worker using (true);
create policy worker_chapters on app.chapters for select to app_worker using (true);
create policy worker_jobs on app.jobs to app_worker using (true) with check (true);
create policy worker_reports on app.reports to app_worker using (true);
create policy worker_activity on app.admin_activity to app_worker using (true);
create policy worker_counters on app.rate_limits to app_worker using (true);
create policy worker_status on app.worker_status to app_worker using (true) with check (true);
create policy worker_deleted on app.deleted_users to app_worker using (true) with check (true);

-- Grants. app_api has no right to change role, status or block columns. ----------------

grant select on app.profiles to app_api;
grant insert (user_id, display_name) on app.profiles to app_api;
grant update (display_name) on app.profiles to app_api;
grant select, insert, delete on app.sign_in_methods to app_api;
grant update (apple_token_encrypted) on app.sign_in_methods to app_api;
grant select, insert, update on app.sessions to app_api;
grant select, insert on app.consents to app_api;
grant select, delete on app.stories to app_api;
grant insert (owner_id, title, author_name, language, description, reference_url,
  cover_path, rights_choice, rights_version, rights_at) on app.stories to app_api;
grant update (title, author_name, language, description, reference_url, cover_path,
  rights_choice, rights_version, rights_at, updated_at) on app.stories to app_api;
grant select, insert, update, delete on app.chapters to app_api;
grant select, delete on app.jobs to app_api;
grant insert (id, kind, owner_id, story_id, params, max_attempts, run_at) on app.jobs to app_api;
grant insert (reference, reporter_name, reporter_email, description) on app.reports to app_api;
grant select on app.reports, app.admin_activity to app_api;
grant select, insert, update, delete on app.rate_limits to app_api;
grant select, insert, update on app.sms_usage to app_api;

grant select on app.profiles, app.sign_in_methods, app.consents, app.stories, app.chapters to app_worker;
grant select, delete on app.sessions to app_worker;
grant select, insert, update, delete on app.jobs to app_worker;
grant select, delete on app.reports, app.admin_activity, app.rate_limits to app_worker;
grant select, update on app.worker_status to app_worker;
grant select, insert, delete on app.deleted_users to app_worker;

-- Functions that cross users -------------------------------------------------------------

create function app.log_admin(action text, target_type text, target_id uuid, reason text)
returns void language sql security definer set search_path = ''
as $$ insert into app.admin_activity (admin_id, action, target_type, target_id, reason)
      values (app.uid(), action, target_type, target_id, coalesce(reason, '')) $$;

create function app.require_admin(reason text default 'not needed')
returns void language plpgsql security definer set search_path = ''
as $$ begin
  if not app.is_admin() then raise exception 'admin only' using errcode = 'AP404'; end if;
  if coalesce(btrim(reason), '') = '' then raise exception 'reason needed' using errcode = 'AP400'; end if;
end $$;

-- Marks the caller's own account for deletion. app_api cannot write status itself.
create function app.start_account_deletion() returns void
language plpgsql security definer set search_path = ''
as $$ begin
  update app.profiles set status = 'deleting' where user_id = app.uid();
  update app.sessions set revoked_at = now() where user_id = app.uid() and revoked_at is null;
  insert into app.jobs (kind, owner_id, max_attempts)
  select 'delete_account', app.uid(), 20
  where app.uid() is not null
    and not exists (select 1 from app.jobs where owner_id = app.uid() and kind = 'delete_account');
end $$;

create function app.admin_find_user(q text)
returns table (user_id uuid, display_name text, email text, phone text, role text, status text,
               status_reason text, created_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare found_id uuid;
begin
  perform app.require_admin();
  select u.id into found_id from auth.users u
  where u.id::text = lower(q) or lower(u.email) = lower(q)
     or (q ~ '^[+0-9 ()-]+$' and u.phone <> '' and u.phone = regexp_replace(q, '[^0-9]', '', 'g'))
  limit 1;
  perform app.log_admin('find_user', 'user', found_id, '');
  return query
    select p.user_id, p.display_name, u.email::text, u.phone::text, p.role, p.status, p.status_reason, p.created_at
    from app.profiles p join auth.users u on u.id = p.user_id where p.user_id = found_id;
end $$;

create function app.admin_set_user_status(target uuid, new_status text, reason text)
returns void language plpgsql security definer set search_path = ''
as $$ begin
  perform app.require_admin(reason);
  if new_status not in ('active', 'suspended') or target = app.uid() then
    raise exception 'bad status' using errcode = 'AP400';
  end if;
  update app.profiles set status = new_status,
    status_reason = case when new_status = 'suspended' then reason end
  where user_id = target and status <> 'deleting';
  if not found then raise exception 'no user' using errcode = 'AP404'; end if;
  perform app.log_admin(case when new_status = 'suspended' then 'suspend_user' else 'restore_user' end,
                        'user', target, reason);
end $$;

create function app.admin_set_story_block(target uuid, blocked boolean, reason text)
returns void language plpgsql security definer set search_path = ''
as $$ begin
  perform app.require_admin(reason);
  update app.stories set blocked_at = case when blocked then now() end,
    blocked_reason = case when blocked then reason end
  where id = target;
  if not found then raise exception 'no story' using errcode = 'AP404'; end if;
  perform app.log_admin(case when blocked then 'block_story' else 'unblock_story' end, 'story', target, reason);
end $$;

create function app.open_report(report uuid) returns app.reports
language plpgsql security definer set search_path = ''
as $$ declare r app.reports; begin
  select * into r from app.reports where id = report and status <> 'closed' for update;
  if not found then raise exception 'no open report' using errcode = 'AP404'; end if;
  return r;
end $$;

create function app.admin_find_story(report uuid, q text, reason text)
returns table (story_id uuid, title text, author_name text, owner_id uuid, created_at timestamptz)
language plpgsql security definer set search_path = ''
as $$ begin
  perform app.require_admin(reason);
  perform app.open_report(report);
  perform app.log_admin('find_story', 'report', report, reason);
  return query
    select s.id, s.title, s.author_name, s.owner_id, s.created_at from app.stories s
    where s.title ilike '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
    order by s.updated_at desc limit 20;
end $$;

create function app.admin_open_story(report uuid, reason text) returns jsonb
language plpgsql security definer set search_path = ''
as $$ declare r app.reports; result jsonb; begin
  perform app.require_admin(reason);
  r := app.open_report(report);
  select jsonb_build_object(
    'title', s.title, 'authorName', s.author_name, 'language', s.language, 'description', s.description,
    'blockedAt', s.blocked_at,
    'chapters', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'html', c.html)
                                           order by c.position)
                          from app.chapters c where c.story_id = s.id), '[]'))
  into result from app.stories s where s.id = r.story_id;
  if result is null then raise exception 'no story' using errcode = 'AP404'; end if;
  perform app.log_admin('open_story', 'story', r.story_id, reason);
  return result;
end $$;

create function app.admin_story_summary(report uuid)
returns table (story_id uuid, title text, owner_id uuid, blocked_at timestamptz, blocked_reason text)
language plpgsql security definer set search_path = ''
as $$ begin
  perform app.require_admin();
  return query select s.id, s.title, s.owner_id, s.blocked_at, s.blocked_reason
    from app.reports r join app.stories s on s.id = r.story_id where r.id = report;
end $$;

create function app.admin_update_report(report uuid, new_status text, new_decision text, new_story uuid)
returns void language plpgsql security definer set search_path = ''
as $$ begin
  perform app.require_admin();
  if new_status = 'closed' and coalesce(btrim(new_decision), '') = '' then
    raise exception 'decision needed' using errcode = 'AP400';
  end if;
  update app.reports set status = new_status, decision = nullif(btrim(new_decision), ''),
    story_id = new_story,
    decided_at = case when new_status = 'closed' then now() end
  where id = report;
  if not found then raise exception 'no report' using errcode = 'AP404'; end if;
  perform app.log_admin('update_report', 'report', report, new_status || coalesce(': ' || new_decision, ''));
end $$;

create function app.admin_failures()
returns table (error_code text, last_day bigint, last_30_days bigint)
language plpgsql security definer set search_path = ''
as $$ begin
  perform app.require_admin();
  return query
    select coalesce(j.error_code, 'UNKNOWN'),
           count(*) filter (where j.finished_at > now() - interval '1 day'), count(*)
    from app.jobs j where j.kind = 'convert' and j.status = 'failed'
      and j.finished_at > now() - interval '30 days'
    group by 1 order by 3 desc;
end $$;

-- For the uptime monitor. Reveals two booleans and nothing about any user.
create function app.worker_health() returns table (alive boolean, queue_ok boolean)
language sql stable security definer set search_path = ''
as $$
  select coalesce((select seen_at > now() - interval '2 minutes' from app.worker_status), false),
    not exists (select 1 from app.jobs where status = 'waiting' and run_at < now() - interval '5 minutes')
$$;

grant execute on function
  app.start_account_deletion(), app.admin_find_user(text), app.admin_set_user_status(uuid, text, text),
  app.admin_set_story_block(uuid, boolean, text), app.admin_find_story(uuid, text, text),
  app.admin_open_story(uuid, text), app.admin_story_summary(uuid),
  app.admin_update_report(uuid, text, text, uuid), app.admin_failures(), app.worker_health()
to app_api;

-- Outside the app only: the product owner runs this in the Supabase SQL editor.
--   select app.grant_admin('<user id>', true, 'first admin');
create function app.grant_admin(target uuid, make_admin boolean, reason text) returns void
language plpgsql set search_path = ''
as $$ begin
  update app.profiles set role = case when make_admin then 'admin' else 'user' end where user_id = target;
  if not found then raise exception 'No profile for this user ID'; end if;
  insert into app.admin_activity (action, target_type, target_id, reason)
  values (case when make_admin then 'grant_admin' else 'remove_admin' end, 'user', target, reason);
end $$;

-- Worker helpers that need the auth schema -------------------------------------------------

-- Users who never finished creating their account (ARCHITECTURE 8.3).
create function app.unfinished_users() returns setof uuid
language sql stable security definer set search_path = ''
as $$ select u.id from auth.users u
      where u.created_at < now() - interval '24 hours'
        and not exists (select 1 from app.profiles p where p.user_id = u.id) $$;
create function app.user_contact(target uuid) returns table (email text, phone text)
language sql stable security definer set search_path = ''
as $$ select nullif(u.email, '')::text, nullif(u.phone, '')::text from auth.users u where u.id = target $$;
grant execute on function app.unfinished_users(), app.user_contact(uuid) to app_worker;
