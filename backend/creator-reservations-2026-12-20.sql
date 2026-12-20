-- Private roster. Seed separately, without committing names or recipient details.
-- A digest binds each random link to its intended verified email. Never save a bearer URL.
create table if not exists public.creator_reservations (
  id uuid primary key default gen_random_uuid(),
  artist_name text not null check (length(btrim(artist_name)) between 1 and 80),
  created_at timestamptz not null default now(),
  claim_digest text unique check (claim_digest ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz,
  claimed_by uuid unique references public.profiles(id) on delete set null,
  claimed_at timestamptz,
  check ((claim_digest is null) = (expires_at is null)),
  check (claimed_by is null or claimed_at is not null),
  check (claimed_at is null or claim_digest is null)
);
create unique index if not exists creator_reservations_name_key
  on public.creator_reservations (lower(btrim(artist_name)));
alter table public.creator_reservations enable row level security;
revoke all on public.creator_reservations from public, anon, authenticated, service_role;
grant select, update (claim_digest, expires_at, claimed_at, claimed_by)
  on public.creator_reservations to service_role;

insert into public.schema_migrations (filename)
  values ('creator-reservations-2026-12-20.sql') on conflict (filename) do nothing;
