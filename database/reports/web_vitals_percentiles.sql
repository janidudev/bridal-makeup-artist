-- Read-only reports on telemetry.web_vitals_events. Paste into the Neon SQL editor.
-- Change the interval to widen or narrow the window. These are not migrations and are never
-- applied by scripts/migrate-db.mjs.
-- web.dev "good" thresholds for p75: LCP 2500 ms, INP 200 ms, CLS 0.1, FCP 1800 ms, TTFB 800 ms.

-- 1. p75 and p95 by country (the input to the region-migration decision)
select metric, country, count(*) as samples,
       round(percentile_cont(0.75) within group (order by value)::numeric, 3) as p75,
       round(percentile_cont(0.95) within group (order by value)::numeric, 3) as p95
from telemetry.web_vitals_events
where recorded_at >= now() - interval '7 days'
group by metric, country
order by metric, samples desc;

-- 2. p75 and p95 by route
select metric, route, count(*) as samples,
       round(percentile_cont(0.75) within group (order by value)::numeric, 3) as p75,
       round(percentile_cont(0.95) within group (order by value)::numeric, 3) as p95
from telemetry.web_vitals_events
where recorded_at >= now() - interval '7 days'
group by metric, route
order by metric, samples desc;

-- 3. p75 and p95 by device category
select metric, device, count(*) as samples,
       round(percentile_cont(0.75) within group (order by value)::numeric, 3) as p75,
       round(percentile_cont(0.95) within group (order by value)::numeric, 3) as p95
from telemetry.web_vitals_events
where recorded_at >= now() - interval '7 days'
group by metric, device
order by metric, device;

-- 4. Any combination, for example LCP by country and device on the home page
select country, device, count(*) as samples,
       round(percentile_cont(0.75) within group (order by value)::numeric, 0) as p75_ms,
       round(percentile_cont(0.95) within group (order by value)::numeric, 0) as p95_ms
from telemetry.web_vitals_events
where metric = 'LCP' and route = '/' and recorded_at >= now() - interval '30 days'
group by country, device
order by samples desc;

-- Manual retention check or purge (the application also does this hourly):
-- delete from telemetry.web_vitals_events where recorded_at < now() - interval '30 days';
