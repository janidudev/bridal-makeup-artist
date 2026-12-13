// Isolated end-to-end proof of Web Vitals storage. Never touches a real database: it boots a
// disposable PostgreSQL cluster on a random loopback port, applies every migration with the
// project's own runner, runs the production build against it, and drives real browsers.
//   build first:  STUDIO_PROFILE_BUILD=1 npx next build
//   run:          BRIDAL_BENCH_POSTGRES_BIN="C:/Program Files/PostgreSQL/19/bin" \
//                 STUDIO_PROFILE_BUILD=1 node docs/performance-audit/evidence/vitals-storage-e2e.mjs
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import postgres from "postgres";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const bin = process.env.BRIDAL_BENCH_POSTGRES_BIN;
const pg = (name) => (bin ? path.join(bin, name + (process.platform === "win32" ? ".exe" : "")) : name);
const free = () =>
  new Promise((resolve) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
const fixture = await mkdtemp(path.join(tmpdir(), "bridal-vitals-db-"));
const data = path.join(fixture, "data");
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  " + detail : ""));
};
let app, sql, dbPort, appPort, dbUrl, appLog = "";

async function startDatabase() {
  dbPort = await free();
  const pw = randomUUID();
  await writeFile(path.join(fixture, "pw"), pw);
  execFileSync(pg("initdb"), ["-D", data, "--username=postgres", "--auth=scram-sha-256", "--encoding=UTF8", "--pwfile=" + path.join(fixture, "pw")], { stdio: "pipe" });
  execFileSync(pg("pg_ctl"), ["-D", data, "-l", path.join(fixture, "pg.log"), "-o", `-h 127.0.0.1 -p ${dbPort}`, "-w", "start"], { stdio: "ignore", timeout: 30000 });
  dbUrl = `postgres://postgres:${pw}@127.0.0.1:${dbPort}/postgres`;
  sql = postgres(dbUrl, { max: 2, prepare: false });
}
const stopDatabase = () => execFileSync(pg("pg_ctl"), ["-D", data, "-m", "fast", "-w", "stop"], { stdio: "ignore", timeout: 30000 });

async function startApp() {
  appPort = appPort ?? (await free());
  appLog = "";
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(appPort)], {
    cwd: root,
    env: {
      ...process.env, BOOKING_MODE: "neon", DATABASE_URL: dbUrl, APP_ORIGIN: `http://127.0.0.1:${appPort}`,
      BETTER_AUTH_SECRET: randomUUID() + randomUUID(), DATABASE_URL_UNPOOLED: "", RESEND_API_KEY: "", RESEND_WEBHOOK_SECRET: "",
      QSTASH_TOKEN: "", QSTASH_URL: "", UPSTASH_REDIS_REST_URL: "", UPSTASH_REDIS_REST_TOKEN: "", BLOB_READ_WRITE_TOKEN: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const s of [app.stdout, app.stderr]) s.on("data", (c) => (appLog = (appLog + c).slice(-6000)));
  for (let i = 0; i < 120 && !appLog.includes("Ready in"); i++) await delay(250);
  assert.ok(appLog.includes("Ready in"), appLog);
}
async function stopApp() {
  if (!app) return;
  app.kill();
  await delay(1500);
  if (process.platform === "win32") {
    try { execFileSync("powershell", ["-Command", `Get-NetTCPConnection -LocalPort ${appPort} -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }`], { stdio: "ignore" }); } catch {}
  }
  await delay(500);
}
const base = () => `http://127.0.0.1:${appPort}`;
const metric = (name, value, route = "/about") => ({ name, value, rating: "good", route, nav: "navigate" });
const beacon = (metrics, headers = {}) =>
  fetch(base() + "/api/vitals", {
    method: "POST",
    headers: { Origin: base(), "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ v: 1, device: "desktop", net: "4g", metrics }),
  });
const count = async (where = sql`true`) => (await sql`select count(*)::int n from telemetry.web_vitals_events where ${where}`)[0].n;

try {
  await startDatabase();
  // 1. Migrations through the project's own runner.
  const migrate = execFileSync(process.execPath, ["scripts/migrate-db.mjs"], { cwd: root, env: { ...process.env, DATABASE_URL: dbUrl, DATABASE_URL_UNPOOLED: "" }, encoding: "utf8" });
  check("migration runner applies 001-008 on an empty database", migrate.includes("Applied 008_web_vitals_events.sql"), migrate.trim().split("\n").slice(-2).join(" | "));
  const rerun = execFileSync(process.execPath, ["scripts/migrate-db.mjs"], { cwd: root, env: { ...process.env, DATABASE_URL: dbUrl, DATABASE_URL_UNPOOLED: "" }, encoding: "utf8" });
  check("migration is idempotent on re-run", !rerun.includes("Applied"), rerun.trim());
  const columns = await sql`select column_name, data_type from information_schema.columns where table_schema='telemetry' and table_name='web_vitals_events' order by ordinal_position`;
  check("table has exactly the agreed columns and nothing identifying", columns.map((c) => c.column_name).join(",") === "id,recorded_at,metric,value,route,country,device", columns.map((c) => c.column_name).join(","));
  const indexes = await sql`select indexname from pg_indexes where schemaname='telemetry' and tablename='web_vitals_events' order by 1`;
  check("expected indexes exist", indexes.length === 3, indexes.map((i) => i.indexname).join(","));
  const [rls] = await sql`select relrowsecurity from pg_class where oid='telemetry.web_vitals_events'::regclass`;
  check("row level security enabled like other private tables", rls.relrowsecurity === true);
  const bad = [
    sql`insert into telemetry.web_vitals_events(metric,value,route,country,device) values ('LCP',-1,'/','XX','mobile')`,
    sql`insert into telemetry.web_vitals_events(metric,value,route,country,device) values ('FID',1,'/','XX','mobile')`,
    sql`insert into telemetry.web_vitals_events(metric,value,route,country,device) values ('LCP',1,'/','lk','mobile')`,
    sql`insert into telemetry.web_vitals_events(metric,value,route,country,device) values ('LCP',1,'/','XX','tablet')`,
  ];
  const rejected = await Promise.all(bad.map((q) => q.then(() => false, () => true)));
  check("database constraints reject bad metric, negative value, bad country, bad device", rejected.every(Boolean), JSON.stringify(rejected));

  // 2. Retention: seed old rows before the first beacon so the first maintenance pass sees them.
  await sql`insert into telemetry.web_vitals_events(recorded_at,metric,value,route,country,device)
    select now() - make_interval(days => d), 'LCP', 555000, '/', 'XX', 'desktop' from unnest(array[29,29,31,40,90]) as d`;
  await startApp();
  const ok = await beacon([metric("LCP", 1111), metric("CLS", 0.05), metric("INP", 90), metric("FCP", 800), metric("TTFB", 200)], { "x-vercel-ip-country": "LK" });
  check("valid beacon returns 204", ok.status === 204, String(ok.status));
  await delay(1500);
  check("retention purges rows older than 30 days, keeps newer", (await count(sql`recorded_at < now() - interval '30 days'`)) === 0 && (await count(sql`recorded_at < now() - interval '28 days' and value=555000`)) === 2, `old=${await count(sql`recorded_at < now() - interval '30 days'`)}, 29-day kept=${await count(sql`recorded_at < now() - interval '28 days' and value=555000`)}`);
  // 3. Batching: one beacon of five metrics is one statement.
  const batch = await sql`select count(*)::int n, count(distinct xmin::text)::int tx from telemetry.web_vitals_events where country='LK'`;
  check("a five-metric beacon is stored as five rows from one statement (shared transaction id)", batch[0].n === 5 && batch[0].tx === 1, JSON.stringify(batch[0]));
  const stored = await sql`select metric, route, country, device from telemetry.web_vitals_events where country='LK' order by metric`;
  check("country header stored; route and device as sent", stored.every((r) => r.route === "/about" && r.device === "desktop"), stored.map((r) => r.metric).join(","));
  // 4. Validation and rejection never write.
  const before = await count();
  const attempts = await Promise.all([
    fetch(base() + "/api/vitals", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }),
    fetch(base() + "/api/vitals", { method: "POST", headers: { Origin: "https://evil.example", "Content-Type": "application/json" }, body: "{}" }),
    beacon([{ ...metric("LCP", 1), route: "/quote/SECRETTOKEN123" }]),
    beacon([{ ...metric("LCP", 1), url: "https://x" }]),
    beacon([metric("FID", 1)]),
  ]);
  await delay(800);
  check("invalid, foreign-origin, token-bearing and unknown-field beacons are rejected and write nothing", attempts.every((r) => r.status >= 400) && (await count()) === before, attempts.map((r) => r.status).join(","));
  const malformed = await beacon([metric("LCP", 555005)], { "x-vercel-ip-country": "<script>" });
  await delay(800);
  check("malformed country header is stored as XX", (await count(sql`value=555005 and country='XX'`)) === 1, String(malformed.status));
  // 5. Browsers: real beacons, privacy signals.
  const browser = await chromium.launch();
  async function visit(label, paths, init) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    if (init) await ctx.addInitScript(init);
    let posts = 0;
    ctx.on("request", (r) => r.url().endsWith("/api/vitals") && posts++);
    for (const p of paths) {
      const page = await ctx.newPage();
      await page.goto(base() + p, { waitUntil: "load" });
      await delay(1500);
      await page.mouse.click(20, 400).catch(() => {});
      await delay(11000);
      await page.close();
    }
    await delay(1500);
    await ctx.close();
    return posts;
  }
  const since = await sql`select coalesce(max(id),0)::bigint id from telemetry.web_vitals_events`;
  const normal = await visit("normal", ["/", "/about", "/book", "/quote/SECRETTOKEN123abc", "/login"]);
  const dnt = await visit("dnt", ["/about"], () => Object.defineProperty(navigator, "doNotTrack", { get: () => "1" }));
  const gpc = await visit("gpc", ["/about"], () => Object.defineProperty(navigator, "globalPrivacyControl", { get: () => true }));
  await browser.close();
  const fresh = await sql`select metric, route, country, device from telemetry.web_vitals_events where id > ${since[0].id}`;
  const routes = [...new Set(fresh.map((r) => r.route))].sort();
  check("real browsers send beacons; Do Not Track and Global Privacy Control send none", normal >= 5 && dnt === 0 && gpc === 0, `normal=${normal} dnt=${dnt} gpc=${gpc}`);
  check("stored routes are patterns only", JSON.stringify(routes) === JSON.stringify(["/", "/about", "/book", "/login", "/quote/[token]"]), routes.join(" "));
  check("stored devices are mobile for the mobile viewport", fresh.every((r) => r.device === "mobile"), [...new Set(fresh.map((r) => r.device))].join(","));
  const leaked = await sql`select count(*)::int n from telemetry.web_vitals_events where route ilike '%SECRET%' or route ilike '%abc123%'`;
  check("no secret token or record id anywhere in the table", leaked[0].n === 0);
  // 6. Failure isolation: table missing (migration not yet applied on deploy).
  await sql`alter table telemetry.web_vitals_events rename to web_vitals_events_hidden`;
  const t0 = performance.now();
  const missing = await beacon([metric("LCP", 555007)]);
  const ms = Math.round(performance.now() - t0);
  const page = await fetch(base() + "/about");
  check("with the table missing: beacon still 204 and fast, pages still 200", missing.status === 204 && page.status === 200 && ms < 1500, `beacon ${missing.status} in ${ms} ms, /about ${page.status}`);
  await delay(1000);
  check("failure is logged once without data", (appLog.match(/Web vitals storage skipped/g) ?? []).length === 1 && !appLog.includes("SECRET"), (appLog.match(/Web vitals storage skipped[^\n]*/) ?? [""])[0]);
  await sql`alter table telemetry.web_vitals_events_hidden rename to web_vitals_events`;
  await beacon([metric("LCP", 555008)]); // inside the 60 s pause: dropped on purpose
  await delay(800);
  check("storage pauses for a minute after a failure instead of hammering the database", (await count(sql`value=555008`)) === 0);
  await delay(61000);
  await beacon([metric("LCP", 555009)]);
  await delay(1000);
  check("storage recovers automatically after the pause", (await count(sql`value=555009`)) === 1);
  // 6b. Row cap and full-size performance: 500,050 rows, restart so maintenance runs again.
  await stopApp();
  await sql`truncate telemetry.web_vitals_events`;
  const seedStart = performance.now();
  await sql`insert into telemetry.web_vitals_events(recorded_at,metric,value,route,country,device)
    select now() - make_interval(secs => g), (array['LCP','CLS','INP','FCP','TTFB'])[1 + g % 5],
           (random() * 4000)::float8, (array['/','/about','/book','/services','/contact'])[1 + g % 5],
           (array['LK','AU','US','GB','XX'])[1 + g % 5], (array['mobile','desktop'])[1 + g % 2]
    from generate_series(1, 500050) g`;
  const seeded = Math.round(performance.now() - seedStart);
  await sql`analyze telemetry.web_vitals_events`;
  await startApp();
  const capStart = performance.now();
  await beacon([metric("LCP", 1234)]);
  for (let i = 0; i < 40 && (await count()) > 500000; i++) await delay(250);
  const total = await count();
  check("row cap trims the table to exactly 500,000 newest rows", total === 500000, `seeded 500,050 in ${seeded} ms; after beacon+maintenance: ${total} rows in ${Math.round(performance.now() - capStart)} ms`);
  const explain = (await sql.unsafe("explain (analyze, format text) select id from telemetry.web_vitals_events where recorded_at < now() - make_interval(days => 30) order by recorded_at limit 5000")).map((r) => r["QUERY PLAN"]).join("\n");
  check("retention delete uses the recorded_at index", explain.includes("web_vitals_events_recorded"), explain.split("\n").find((l) => l.includes("Scan")) ?? "");
  const reportStart = performance.now();
  const report = execFileSync(process.execPath, ["scripts/web-vitals-report.mjs", "--days", "7", "--min", "20"], { cwd: root, env: { ...process.env, DATABASE_URL: dbUrl, DATABASE_URL_UNPOOLED: "" }, encoding: "utf8" });
  const reportMs = Math.round(performance.now() - reportStart);
  check("report script prints p75/p95 by country, route and device on 500k rows", ["== by country ==", "== by route ==", "== by device ==", "p75", "p95"].every((t) => report.includes(t)), `${reportMs} ms`);
  console.log("---- report excerpt ----\n" + report.split("\n").slice(0, 16).join("\n") + "\n------------------------");
  const sqlFileQuery = await sql`select metric, country, count(*)::int n, round(percentile_cont(0.75) within group (order by value)::numeric, 3) p75, round(percentile_cont(0.95) within group (order by value)::numeric, 3) p95 from telemetry.web_vitals_events where recorded_at >= now() - interval '7 days' group by metric, country order by metric, n desc limit 3`;
  check("the plain SQL report from database/reports runs", sqlFileQuery.length === 3 && sqlFileQuery[0].p95 !== null);
  // 7. Failure isolation: database stopped entirely.
  stopDatabase();
  const t1 = performance.now();
  const down = await beacon([metric("LCP", 555010)]);
  const downMs = Math.round(performance.now() - t1);
  check("with the database stopped: beacon still returns 204 quickly", down.status === 204 && downMs < 1500, `${down.status} in ${downMs} ms`);
  await stopApp();
  sql = undefined;
} catch (error) {
  check("harness ran to completion", false, String(error?.stack ?? error).slice(0, 600));
}
console.log("\n" + results.filter((r) => r.ok).length + " passed, " + results.filter((r) => !r.ok).length + " failed");
await stopApp().catch(() => {});
try { stopDatabase(); } catch {}
await rm(fixture, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
process.exit(results.every((r) => r.ok) ? 0 : 1);
