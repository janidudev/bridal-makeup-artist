import "server-only";
import { sql } from "./db";
import type { vitalRecords } from "@/lib/web-vitals";

type VitalRecord = ReturnType<typeof vitalRecords>[number];

// Telemetry storage policy. The table lives in its own schema and references no business data.
export const RETENTION_DAYS = 30;
// Bounds storage even if the public endpoint is abused: oldest rows beyond this are removed.
// Real traffic is a few thousand rows per day, so this leaves a large margin.
export const MAX_ROWS = 500_000;
const MAINTENANCE_EVERY_MS = 3_600_000;
const PAUSE_AFTER_FAILURE_MS = 60_000;
const PURGE_BATCH = 5000;

let nextMaintenance = 0;
let pausedUntil = 0;

/**
 * Stores one beacon's metrics with a single multi-row insert on the existing pool.
 * Never throws: telemetry must not affect the website. After a failure (for example before
 * the migration is applied, or during a database outage) it stops trying for a minute.
 */
export async function storeVitals(records: VitalRecord[], now = Date.now()) {
  if (!records.length || now < pausedUntil) return;
  try {
    const db = sql();
    await db`insert into telemetry.web_vitals_events ${db(
      records.map((record) => ({
        metric: record.name,
        value: record.value,
        route: record.route,
        country: record.country,
        device: record.device,
      })),
      "metric",
      "value",
      "route",
      "country",
      "device",
    )}`;
    if (now >= nextMaintenance) {
      nextMaintenance = now + MAINTENANCE_EVERY_MS;
      await maintain(db);
    }
  } catch (error) {
    pausedUntil = now + PAUSE_AFTER_FAILURE_MS;
    const code = (error as { code?: string } | undefined)?.code ?? "unknown";
    console.warn(
      `Web vitals storage skipped for 60 s (database error ${code}).`,
    );
  }
}

async function maintain(db: ReturnType<typeof sql>) {
  await db`delete from telemetry.web_vitals_events where id in (
    select id from telemetry.web_vitals_events
    where recorded_at < now() - make_interval(days => ${RETENTION_DAYS})
    order by recorded_at limit ${PURGE_BATCH})`;
  const [{ over }] = await db<{ over: boolean }[]>`
    select count(*) > ${MAX_ROWS} as over from (
      select 1 from telemetry.web_vitals_events limit ${MAX_ROWS + 1}) capped`;
  if (over)
    await db`delete from telemetry.web_vitals_events where id <= (
      select id from telemetry.web_vitals_events order by id desc offset ${MAX_ROWS} limit 1)`;
}
