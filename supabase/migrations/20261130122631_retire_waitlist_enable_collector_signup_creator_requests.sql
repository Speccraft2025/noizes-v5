-- Preserve all existing waitlist rows, but retire the public submission path.
do $$
begin
  if to_regclass('public.waitlist_archive') is null and to_regclass('public.waitlist') is not null then
    alter table public.waitlist rename to waitlist_archive;
  end if;
end $$;

create table if not exists public.waitlist_archive (
  id uuid default gen_random_uuid() primary key,
  email text unique not null,
  role text default 'collector' check (role in ('creator', 'collector')),
  source text default 'landing',
  created_at timestamptz default now()
);

alter table public.waitlist_archive enable row level security;
drop policy if exists "Anyone can join waitlist" on public.waitlist_archive;
revoke insert on table public.waitlist_archive from anon, authenticated;

-- Store approved application category separately from identity verification.
alter table public.kyc_submissions
  add column if not exists request_type text not null default 'verification';

alter table public.kyc_submissions
  drop constraint if exists kyc_submissions_request_type_check;
alter table public.kyc_submissions
  add constraint kyc_submissions_request_type_check
  check (request_type in ('verification', 'creator_account'));
create unique index if not exists kyc_submissions_one_active_creator_request
  on public.kyc_submissions (user_id)
  where request_type = 'creator_account' and status in ('pending', 'approved');

-- Keep account links on each user's own profile for the Account Settings page.
alter table public.profiles
  add column if not exists social_links jsonb not null default '[]'::jsonb;
alter table public.profiles
  add column if not exists music_links jsonb not null default '[]'::jsonb;
alter table public.profiles
  drop constraint if exists profiles_social_links_array_check;
alter table public.profiles
  add constraint profiles_social_links_array_check check (jsonb_typeof(social_links) = 'array');
alter table public.profiles
  drop constraint if exists profiles_music_links_array_check;
alter table public.profiles
  add constraint profiles_music_links_array_check check (jsonb_typeof(music_links) = 'array');

-- Remove the old database gate. New public registrations receive Collector
-- access by default; trusted collaborator invites may still provision Creator.
drop trigger if exists require_invite_for_new_user on auth.users;
drop function if exists public.require_invite_for_new_user();

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, display_name, role, password_set)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)),
    coalesce((select role from public.invites where email = lower(new.email)), 'collector'),
    coalesce(nullif(new.encrypted_password, ''), '') <> ''
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer set search_path = public;
