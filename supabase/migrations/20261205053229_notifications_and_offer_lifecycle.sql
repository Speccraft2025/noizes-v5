create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  type text not null check (type in (
    'offer_submitted',
    'offer_updated',
    'offer_accepted',
    'offer_declined',
    'offer_superseded',
    'offer_expired',
    'offer_withdrawn',
    'resale_completed'
  )),
  title text not null,
  body text not null,
  href text not null check (left(href, 1) = '/' and substring(href from 1 for 2) <> '//'),
  entity_type text not null,
  entity_id uuid not null,
  dedupe_key text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint notifications_recipient_dedupe_key unique (recipient_id, dedupe_key)
);

create index if not exists notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);

create index if not exists notifications_unread_recipient_idx
  on public.notifications (recipient_id)
  where read_at is null;

alter table public.notifications enable row level security;

revoke all on table public.notifications from public, anon, authenticated;
grant select, update (read_at) on table public.notifications to authenticated;
grant select, insert, update on table public.notifications to service_role;

create policy "Recipients can read their notifications"
  on public.notifications for select to authenticated
  using ((select auth.uid()) = recipient_id);

create policy "Recipients can mark their notifications read"
  on public.notifications for update to authenticated
  using ((select auth.uid()) = recipient_id)
  with check ((select auth.uid()) = recipient_id);

create or replace function public.notify_offer_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  seller_id uuid;
  release_title text;
  artist_name text;
  recipient_id uuid;
  actor_id uuid;
  notification_type text;
  notification_title text;
  notification_body text;
  notification_href text;
  notification_key text;
begin
  select a.owner_id,
         coalesce(nullif(r.title, ''), 'Authenticated copy'),
         coalesce(nullif(r.artist_name, ''), 'Noizes')
    into seller_id, release_title, artist_name
    from public.acquisitions a
    left join public.releases r on r.id = a.release_id
   where a.id = new.acquisition_id;

  if seller_id is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'active' then
      return new;
    end if;
    recipient_id := seller_id;
    actor_id := new.offerer_id;
    notification_type := 'offer_submitted';
    notification_title := 'New offer received';
    notification_body := format(
      '%s — %s offered %s %s for your copy.',
      artist_name,
      release_title,
      new.currency,
      new.amount::text
    );
    notification_href := '/collection';
    notification_key := 'offer_submitted:' || new.id::text;
  elsif tg_op = 'UPDATE' then
    if old.status = 'active' and new.status = 'accepted' then
      recipient_id := new.offerer_id;
      actor_id := seller_id;
      notification_type := 'offer_accepted';
      notification_title := 'Your offer was accepted';
      notification_body := 'The current custodian accepted your offer of ' || new.currency || ' ' || new.amount::text || '. You can now acquire the copy.';
      notification_href := '/exchange/copy/' || new.acquisition_id::text;
      notification_key := 'offer_accepted:' || new.id::text;
    elsif old.status = 'active' and new.status = 'declined' then
      recipient_id := new.offerer_id;
      actor_id := seller_id;
      notification_type := 'offer_declined';
      notification_title := 'Your offer was declined';
      notification_body := 'The current custodian declined your offer for ' || artist_name || ' — ' || release_title || '.';
      notification_href := '/exchange/copy/' || new.acquisition_id::text;
      notification_key := 'offer_declined:' || new.id::text;
    elsif old.status = 'active' and new.status = 'superseded' then
      recipient_id := new.offerer_id;
      actor_id := seller_id;
      notification_type := 'offer_superseded';
      notification_title := 'Another offer was accepted';
      notification_body := 'Your offer for ' || artist_name || ' — ' || release_title || ' is no longer active.';
      notification_href := '/exchange/copy/' || new.acquisition_id::text;
      notification_key := 'offer_superseded:' || new.id::text;
    elsif old.status in ('active', 'accepted') and new.status = 'expired' then
      recipient_id := new.offerer_id;
      actor_id := null;
      notification_type := 'offer_expired';
      notification_title := 'Your offer expired';
      notification_body := 'The copy changed custodians before your offer was accepted.';
      notification_href := '/exchange/copy/' || new.acquisition_id::text;
      notification_key := 'offer_expired:' || new.id::text;
    elsif old.status = 'active' and new.status = 'withdrawn' then
      recipient_id := seller_id;
      actor_id := new.offerer_id;
      notification_type := 'offer_withdrawn';
      notification_title := 'An offer was withdrawn';
      notification_body := 'An offer of ' || new.currency || ' ' || new.amount::text || ' for ' || artist_name || ' — ' || release_title || ' was withdrawn.';
      notification_href := '/collection';
      notification_key := 'offer_withdrawn:' || new.id::text;
    elsif old.status = 'active' and new.status = 'active' and new.amount is distinct from old.amount then
      recipient_id := seller_id;
      actor_id := new.offerer_id;
      notification_type := 'offer_updated';
      notification_title := 'An offer was updated';
      notification_body := 'The offer for ' || artist_name || ' — ' || release_title || ' is now ' || new.currency || ' ' || new.amount::text || '.';
      notification_href := '/collection';
      notification_key := 'offer_updated:' || new.id::text || ':' || txid_current()::text;
    else
      return new;
    end if;
  else
    return new;
  end if;

  if recipient_id is null or recipient_id = actor_id then
    return new;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, type, title, body, href, entity_type, entity_id, dedupe_key
  ) values (
    recipient_id, actor_id, notification_type, notification_title, notification_body,
    notification_href, 'offer', new.id, notification_key
  ) on conflict (recipient_id, dedupe_key) do nothing;

  return new;
end;
$$;

revoke all on function public.notify_offer_lifecycle() from public, anon, authenticated;

create trigger offers_notify_lifecycle
  after insert or update of status, amount on public.offers
  for each row execute function public.notify_offer_lifecycle();

create or replace function public.notify_resale_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  release_title text;
  artist_name text;
  amount_text text;
begin
  if old.status is not distinct from new.status
     or new.kind <> 'resale'
     or new.status <> 'succeeded'
     or new.offer_id is null
     or new.buyer_id is null
     or new.seller_id is null then
    return new;
  end if;

  select coalesce(nullif(title, ''), 'Authenticated copy'),
         coalesce(nullif(artist_name, ''), 'Noizes')
    into release_title, artist_name
    from public.releases
   where id = new.release_id;

  release_title := coalesce(release_title, 'Authenticated copy');
  artist_name := coalesce(artist_name, 'Noizes');
  amount_text := new.currency || ' ' || to_char(new.amount_subunits / 100.0, 'FM9999999990.00');

  insert into public.notifications (
    recipient_id, actor_id, type, title, body, href, entity_type, entity_id, dedupe_key
  ) values
    (
      new.buyer_id, new.seller_id, 'resale_completed', 'Purchase complete',
      'Payment of ' || amount_text || ' is confirmed. You now hold ' || artist_name || ' — ' || release_title || '.',
      '/collection', 'payment', new.id, 'resale_completed:' || new.reference || ':buyer'
    ),
    (
      new.seller_id, new.buyer_id, 'resale_completed', 'Resale complete',
      'Payment of ' || amount_text || ' is confirmed and custody of ' || artist_name || ' — ' || release_title || ' has transferred.',
      '/collection', 'payment', new.id, 'resale_completed:' || new.reference || ':seller'
    )
  on conflict (recipient_id, dedupe_key) do nothing;

  update public.offers
     set status = 'completed'
   where id = new.offer_id and status = 'accepted';

  return new;
end;
$$;

revoke all on function public.notify_resale_completion() from public, anon, authenticated;

create trigger payment_intents_notify_resale_completion
  after update of status on public.payment_intents
  for each row execute function public.notify_resale_completion();
