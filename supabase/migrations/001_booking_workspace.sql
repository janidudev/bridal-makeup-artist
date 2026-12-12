begin;

create schema if not exists studio;
revoke all on schema studio from public, anon, authenticated;

create table studio.business (
  id smallint primary key default 1 check (id = 1),
  settings jsonb not null check (jsonb_typeof(settings) = 'object'),
  website jsonb not null check (jsonb_typeof(website) = 'object'),
  revision bigint not null default 0,
  updated_at timestamptz not null default now()
);
create table studio.artists (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table studio.customers (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index customers_email on studio.customers (lower(data->>'email'));
create index customers_phone on studio.customers ((data->>'phone'));

create table studio.services (
  id text primary key,
  data jsonb not null,
  position integer not null
);
create index services_category on studio.services ((data->>'category'));

create table studio.appointments (
  id text primary key,
  kind text not null check (kind in ('enquiries','bookings')),
  position integer not null,
  customer_id text not null references studio.customers(id) deferrable initially deferred,
  enquiry_id text references studio.appointments(id) deferrable initially deferred,
  request_id uuid unique,
  starts_at timestamptz,
  hold_until timestamptz,
  status text not null check (status in ('New','Under review','Awaiting response','Accepted','Declined','Confirmed','Completed','Cancelled')),
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index appointments_schedule on studio.appointments (starts_at) where status in ('Confirmed','Completed');
create index appointments_holds on studio.appointments (hold_until) where hold_until is not null;
create index appointments_customer on studio.appointments (customer_id);
create unique index one_booking_per_enquiry on studio.appointments (enquiry_id) where kind='bookings' and enquiry_id is not null;

create table studio.appointment_items (
  appointment_id text not null references studio.appointments(id) on delete cascade,
  position integer not null,
  snapshot jsonb not null,
  primary key (appointment_id, position)
);
create table studio.activity (
  id text primary key,
  appointment_id text not null references studio.appointments(id) on delete cascade,
  occurred_at timestamptz not null,
  position integer not null,
  data jsonb not null
);
create index activity_parent on studio.activity (appointment_id, position);

create table studio.blocks (
  id text primary key,
  during tstzrange not null check (not isempty(during)),
  data jsonb not null
);
create index blocks_during on studio.blocks using gist (during);
create table studio.reservations (
  id text primary key,
  appointment_id text not null references studio.appointments(id) on delete cascade,
  kind text not null,
  during tstzrange not null check (not isempty(during)),
  expires_at timestamptz,
  exclude using gist (during with &&)
);
create index reservations_expiry on studio.reservations (expires_at) where expires_at is not null;

create table studio.notifications (
  id text primary key,
  position integer not null,
  data jsonb not null
);
create table studio.request_limits (
  key text not null,
  bucket timestamptz not null,
  hits integer not null check (hits > 0),
  primary key (key, bucket)
);
create index request_limits_expiry on studio.request_limits (bucket);

do $$
declare relation record;
begin
  for relation in select tablename from pg_tables where schemaname='studio' loop
    execute format('alter table studio.%I enable row level security', relation.tablename);
    execute format('revoke all on studio.%I from public, anon, authenticated', relation.tablename);
  end loop;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('studio-inspiration', 'studio-inspiration', false, 5242880, array['image/jpeg','image/png','image/webp']),
  ('studio-portfolio', 'studio-portfolio', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

commit;

