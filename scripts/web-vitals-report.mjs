// Read-only p75 / p95 report of real-user Web Vitals from telemetry.web_vitals_events.
//   pnpm vitals:report                              # last 7 days, by country, by route, by device
//   pnpm vitals:report --days 30 --metric LCP,INP   # choose window and metrics
//   pnpm vitals:report --group route,device         # one custom breakdown instead
//   pnpm vitals:report --min 20                     # hide groups with fewer than 20 samples
import postgres from "postgres";

const connection =
  process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connection) {
  console.error("Set DATABASE_URL to your Neon connection string in .env.");
  process.exit(1);
}
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf("--" + name);
  return at >= 0 && args[at + 1] ? args[at + 1] : fallback;
};
const metrics = ["CLS", "FCP", "INP", "LCP", "TTFB"];
const dimensions = ["country", "route", "device"];
const days = Number(option("days", "7"));
const minimum = Number(option("min", "1"));
const chosen = option("metric", metrics.join(","))
  .split(",")
  .map((m) => m.trim().toUpperCase());
const groups = args.includes("--group")
  ? [
      option("group", "")
        .split(",")
        .map((g) => g.trim()),
    ]
  : dimensions.map((dimension) => [dimension]);
if (
  !Number.isInteger(days) ||
  days < 1 ||
  days > 365 ||
  !Number.isInteger(minimum) ||
  minimum < 1
)
  throw new Error("--days must be 1 to 365 and --min a positive integer.");
for (const metric of chosen)
  if (!metrics.includes(metric)) throw new Error("Unknown metric " + metric);
for (const group of groups)
  for (const column of group)
    if (!dimensions.includes(column))
      throw new Error("Unknown group column " + column);

// Thresholds from web.dev: [good up to, poor from].
const limits = {
  LCP: [2500, 4000],
  INP: [200, 500],
  CLS: [0.1, 0.25],
  FCP: [1800, 3000],
  TTFB: [800, 1800],
};
const grade = (metric, value) =>
  value <= limits[metric][0]
    ? "good"
    : value <= limits[metric][1]
      ? "needs work"
      : "poor";
const round = (metric, value) =>
  metric === "CLS" ? value.toFixed(3) : String(Math.round(value));

const sql = postgres(connection, { max: 1, prepare: false });
try {
  await sql.begin("read only", async (tx) => {
    const [window] = await tx`
      select count(*)::int as n, min(recorded_at) as first, max(recorded_at) as last
      from telemetry.web_vitals_events where recorded_at >= now() - make_interval(days => ${days})`;
    console.log(
      `Web Vitals, last ${days} day(s): ${window.n} samples` +
        (window.n
          ? ` (${window.first.toISOString().slice(0, 16)}Z to ${window.last.toISOString().slice(0, 16)}Z)`
          : ""),
    );
    if (!window.n) return;
    for (const group of groups) {
      console.log(`\n== by ${group.join(" + ")} ==`);
      const rows = await tx`
        select metric, ${tx(group)}, count(*)::int as samples,
          percentile_cont(0.75) within group (order by value) as p75,
          percentile_cont(0.95) within group (order by value) as p95
        from telemetry.web_vitals_events
        where recorded_at >= now() - make_interval(days => ${days}) and metric in ${tx(chosen)}
        group by metric, ${tx(group)}
        having count(*) >= ${minimum}
        order by metric, ${tx(group)}`;
      const header = [
        "metric",
        ...group,
        "samples",
        "p75",
        "p95",
        "p75 vs web.dev",
      ];
      const body = rows.map((r) =>
        [
          r.metric,
          ...group.map((g) => r[g]),
          r.samples,
          round(r.metric, r.p75),
          round(r.metric, r.p95),
          grade(r.metric, r.p75),
        ].map(String),
      );
      const widths = header.map((h, i) =>
        Math.max(h.length, ...body.map((b) => b[i].length)),
      );
      const line = (cells) =>
        cells.map((c, i) => c.padEnd(widths[i])).join("  ");
      console.log(line(header));
      for (const row of body) console.log(line(row));
      if (!body.length) console.log("(no group has enough samples)");
    }
  });
} finally {
  await sql.end();
}
