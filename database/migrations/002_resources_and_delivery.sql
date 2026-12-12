begin;

create function studio.normalized_phone(phone text) returns text
language sql immutable strict parallel safe as $$
  select case when length(digits)=10 and left(digits,1)='0' then '61'||substr(digits,2)
    else digits end from (select regexp_replace(phone,'[^0-9]','','g') as digits) normalized
$$;
create index customers_phone_key on studio.customers (studio.normalized_phone(data->>'phone'));
create index customers_email_key on studio.customers (lower(trim(data->>'email')));

create index appointments_directory on studio.appointments (kind, status, created_at desc, id);
create index appointments_range on studio.appointments (starts_at, id) where starts_at is not null;
create index notifications_unread on studio.notifications (id) where (data->>'read') = 'false';
create index notifications_position on studio.notifications (position, id);

create view studio.notification_feed as
with upcoming as (
  select
    'upcoming-'||a.id||'-'||(extract(epoch from a.starts_at)*1000)::bigint as id,
    greatest(a.created_at, a.starts_at-interval '48 hours') as at,
    concat_ws(' · ',c.data->>'name',a.data->>'reference') as message,
    '/admin/bookings/'||a.id as href
  from studio.appointments a
  join studio.customers c on c.id=a.customer_id
  where a.kind='bookings' and a.status='Confirmed'
    and exists(select 1 from studio.business where id=1 and settings->>'notify'='true')
    and a.starts_at>now() and a.starts_at<=now()+interval '48 hours'
)
select n.id,n.data from studio.notifications n
where n.id not like 'upcoming-%' or exists(
  select 1 from studio.appointments a where a.status='Confirmed'
    and n.id='upcoming-'||a.id||'-'||(extract(epoch from a.starts_at)*1000)::bigint
)
union all
select u.id,jsonb_build_object('id',u.id,'at',to_char(u.at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'title','Upcoming appointment','message',u.message,'href',u.href,'read',false)
from upcoming u where not exists(select 1 from studio.notifications n where n.id=u.id);

create table studio.resource_revisions (
  topic text primary key,
  version bigint not null default 0
);

create table studio.email_outbox (
  id uuid primary key,
  event_key text unique not null,
  payload jsonb not null,
  status text not null default 'pending'
    check (status in ('pending', 'sending', 'sent', 'failed', 'review')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  first_attempt_at timestamptz,
  lease_until timestamptz,
  provider_id text unique,
  delivery_status text,
  delivery_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
create index outbox_due on studio.email_outbox (available_at)
  where status in ('pending', 'sending');

create table studio.email_webhook_events (
  id text primary key,
  occurred_at timestamptz not null,
  provider_id text not null,
  event_type text not null
);
create index email_webhook_provider on studio.email_webhook_events (provider_id, occurred_at desc);

alter table studio.resource_revisions enable row level security;
alter table studio.email_outbox enable row level security;
alter table studio.email_webhook_events enable row level security;
revoke all on studio.resource_revisions, studio.email_outbox, studio.email_webhook_events, studio.notification_feed from public;

commit;
