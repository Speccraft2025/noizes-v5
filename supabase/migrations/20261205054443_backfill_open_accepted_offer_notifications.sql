insert into public.notifications (
  recipient_id,
  actor_id,
  type,
  title,
  body,
  href,
  entity_type,
  entity_id,
  dedupe_key
)
select
  o.offerer_id,
  a.owner_id,
  'offer_accepted',
  'Your offer was accepted',
  'The current custodian accepted your offer of ' || o.currency || ' ' || o.amount::text || '. You can now acquire the copy.',
  '/exchange/copy/' || o.acquisition_id::text,
  'offer',
  o.id,
  'offer_accepted:' || o.id::text
from public.offers o
join public.acquisitions a on a.id = o.acquisition_id
where o.status = 'accepted'
  and a.status = 'active'
  and a.owner_id <> o.offerer_id
on conflict (recipient_id, dedupe_key) do nothing;
