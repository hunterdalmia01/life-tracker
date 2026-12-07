-- Life Tracker: initial schema
-- Run in Supabase SQL editor (or `supabase db push`).
-- Design:
--   * The browser never talks to these tables directly. All data goes through the
--     FastAPI backend, which verifies the Supabase JWT and enforces ownership.
--   * Row Level Security is ENABLED with NO policies for anon/authenticated, so the
--     public Supabase REST API (PostgREST) can't read or write any of this data,
--     even with a valid user token. This is defence in depth.
--   * The backend connects with a dedicated least-privilege role (tracker_api).

create extension if not exists pgcrypto;

do $$ begin
  create type public.app_role as enum ('user', 'super_admin');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  email         text,
  display_name  text not null default '' check (char_length(display_name) <= 80),
  role          public.app_role not null default 'user',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ------------------------------------------------------------ user_configs
-- One JSON config per user. It drives the whole UI: navigation, modules, fields,
-- dropdown options, schedules and gym plan. Validated by the backend before saving.
create table if not exists public.user_configs (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  config      jsonb not null,
  version     integer not null default 1 check (version > 0),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles (id) on delete set null,
  constraint config_size check (pg_column_size(config) < 512000)
);

-- ------------------------------------------------------------- day_records
-- One record per user + module + date (checklist-type modules such as "daily").
create table if not exists public.day_records (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  module_key  text not null check (module_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  entry_date  date not null,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles (id) on delete set null,
  primary key (user_id, module_key, entry_date),
  constraint day_data_size check (pg_column_size(data) < 32000)
);

-- --------------------------------------------------------------- log_items
-- Any number of items per user + module + date (spending, savings, food, gym sets).
create table if not exists public.log_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  module_key  text not null check (module_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  entry_date  date not null,
  data        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  created_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now(),
  constraint log_data_size check (pg_column_size(data) < 8000)
);
create index if not exists log_items_user_module_date_idx
  on public.log_items (user_id, module_key, entry_date);

-- -------------------------------------------------------------- audit_logs
-- Records every write a super admin makes inside another user's account.
create table if not exists public.audit_logs (
  id              bigint generated always as identity primary key,
  actor_id        uuid not null,
  target_user_id  uuid not null,
  action          text not null,
  resource        text not null,
  detail          jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);
create index if not exists audit_logs_target_idx on public.audit_logs (target_user_id, created_at desc);

-- ---------------------------------------------------------- updated_at trigger
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ------------------------------------------- create a profile on every signup
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- --------------------------------------------- lock down the public REST API
alter table public.profiles      enable row level security;
alter table public.user_configs  enable row level security;
alter table public.day_records   enable row level security;
alter table public.log_items     enable row level security;
alter table public.audit_logs    enable row level security;

revoke all on public.profiles, public.user_configs, public.day_records,
              public.log_items, public.audit_logs from anon, authenticated;

-- ----------------------------------------- least-privilege role for the API
-- Replace the password below before running, and keep it only in the backend's
-- environment variables. The role has no access to auth.* or other schemas.
do $$ begin
  create role tracker_api login password 'CHANGE_ME_TO_A_LONG_RANDOM_PASSWORD';
exception when duplicate_object then null; end $$;

grant usage on schema public to tracker_api;
grant select, insert, update on public.profiles to tracker_api;
grant select, insert, update on public.user_configs to tracker_api;
grant select, insert, update, delete on public.day_records to tracker_api;
grant select, insert, update, delete on public.log_items to tracker_api;
grant select, insert on public.audit_logs to tracker_api;

-- RLS stays on; only the API role gets a policy. Ownership checks happen in the API.
do $$
declare t text;
begin
  foreach t in array array['profiles','user_configs','day_records','log_items','audit_logs'] loop
    execute format('drop policy if exists api_access on public.%I', t);
    execute format('create policy api_access on public.%I for all to tracker_api using (true) with check (true)', t);
  end loop;
end $$;

-- ------------------------------------------------- make yourself super admin
-- After you sign up in the app, run once with your email:
--   update public.profiles set role = 'super_admin' where email = 'you@example.com';
