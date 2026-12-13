begin;

-- Anonymous real-user performance telemetry, kept apart from business records in its own schema.
-- Deliberately stores no IP address, cookie, user or customer identifier, user agent or full URL:
-- only the metric, its value, a normalised route pattern, a country code, a coarse device class
-- and the time. Retention (30 days) and a row cap are enforced by the application writer
-- (src/lib/backend/vitals-store.ts); nothing here references any business table.
create schema telemetry;

create table telemetry.web_vitals_events (
  id bigint generated always as identity primary key,
  recorded_at timestamptz not null default now(),
  metric text not null check (metric in ('CLS', 'FCP', 'INP', 'LCP', 'TTFB')),
  value double precision not null check (value >= 0 and value <= 600000),
  route text not null check (char_length(route) <= 60),
  country text not null check (country ~ '^[A-Z]{2}$'),
  device text not null check (device in ('mobile', 'desktop'))
);

-- Retention deletes and time-window reports.
create index web_vitals_events_recorded on telemetry.web_vitals_events (recorded_at);
-- p75/p95 reports grouped by metric, route, device and country within a time window.
create index web_vitals_events_report on telemetry.web_vitals_events (metric, route, device, country, recorded_at);

alter table telemetry.web_vitals_events enable row level security;
revoke all on schema telemetry from public;
revoke all on telemetry.web_vitals_events from public;

commit;
