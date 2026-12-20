-- Apply after creator-reservations-2026-12-20.sql and the collector signup migration.
-- Auth creates profiles via handle_new_user. Only normal profile edits go through browser roles.
revoke all on public.profiles, public.kyc_submissions, public.invites from public, anon, authenticated;
grant select (id, email, display_name, avatar_url, role, bio, location, created_at, updated_at,
  is_admin, kyc_status, kyc_submitted_at, kyc_reviewed_at, kyc_reject_reason,
  signing_public_key, password_set, social_links, music_links) on public.profiles to authenticated;
grant update (display_name, avatar_url, bio, location, social_links, music_links)
  on public.profiles to authenticated;
grant select (id, user_id, status, reject_reason, submitted_at, reviewed_at, request_type)
  on public.kyc_submissions to authenticated;
-- Publication mutations must pass the app's service-side package and identity checks.
revoke insert, update, delete, truncate, references, trigger on public.releases from public, anon, authenticated;
alter function public.protect_privileged_profile_columns() security invoker;

alter table public.kyc_submissions add column if not exists notice_version text;
create unique index if not exists kyc_one_pending_per_user
  on public.kyc_submissions(user_id) where status='pending';

-- Runs in the same transaction as the submission or the review. Only the server can mutate KYC.
create or replace function public.sync_creator_review() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  prior text;
begin
  select kyc_status into strict prior from public.profiles where id = new.user_id for update;
  if tg_op = 'INSERT' then
    if new.status <> 'pending' or coalesce(prior,'unverified') not in ('unverified','rejected')
       or new.reviewer_id is not null or new.reviewed_at is not null then
      raise exception 'Invalid application state';
    end if;
    if new.id_document_path is null or new.selfie_path is null
       or split_part(new.id_document_path,'/',1) <> new.user_id::text
       or split_part(new.selfie_path,'/',1) <> new.user_id::text then
      raise exception 'Missing application documents';
    end if;
    update public.profiles set kyc_status='pending', kyc_submitted_at=new.submitted_at,
      kyc_reject_reason=null, kyc_reviewed_at=null, kyc_reviewer_id=null where id=new.user_id;
  else
    if old.status <> 'pending' or new.user_id <> old.user_id or new.status not in ('approved','rejected')
       or prior is distinct from 'pending' or new.reviewed_at is null or new.reviewer_id = new.user_id
       or not exists (select 1 from public.profiles where id=new.reviewer_id and is_admin is true) then
      raise exception 'Invalid review';
    end if;
    update public.profiles set kyc_status=new.status, kyc_reviewed_at=new.reviewed_at,
      kyc_reviewer_id=new.reviewer_id,
      kyc_reject_reason=case when new.status='rejected' then new.reject_reason end,
      role=case when new.status='approved' and new.request_type='creator_account' then 'creator' else role end
      where id=new.user_id;
  end if;
  return new;
end;
$$;
revoke all on function public.sync_creator_review() from public, anon, authenticated;
grant execute on function public.sync_creator_review() to service_role;
drop trigger if exists sync_creator_review on public.kyc_submissions;
create trigger sync_creator_review after insert or update of status on public.kyc_submissions
  for each row execute function public.sync_creator_review();

-- A reservation supplies a default stage name, never an entitlement.
create or replace function public.set_claimed_stage_name() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.claimed_at is null and new.claimed_by is not null then
    if old.claim_digest is null or old.expires_at <= now() then raise exception 'Inactive invitation'; end if;
    update public.profiles set display_name=new.artist_name
      where id=new.claimed_by and coalesce(kyc_status,'unverified') in ('unverified','rejected');
    if not found then raise exception 'Ineligible account'; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.set_claimed_stage_name() from public, anon, authenticated;
grant execute on function public.set_claimed_stage_name() to service_role;
drop trigger if exists set_claimed_stage_name on public.creator_reservations;
create trigger set_claimed_stage_name after update of claimed_by on public.creator_reservations
  for each row execute function public.set_claimed_stage_name();
insert into public.schema_migrations(filename) values ('creator-review-2026-12-20.sql') on conflict do nothing;
