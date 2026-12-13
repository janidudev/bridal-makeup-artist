// Aggregates top-level script time in a Chromium trace by script file, per navigation target.
// usage: node trace_by_script.mjs <trace.json> [windowMs=1200]
import { readFileSync } from "node:fs";
const trace = JSON.parse(readFileSync(process.argv[2], "utf8")).traceEvents;
const windowMs = Number(process.argv[3] ?? 1200);
const marks = trace.filter((e) => e.name?.startsWith("studio-navigation:")).sort((a, b) => a.ts - b.ts);
const mainKeys = new Set(marks.map((m) => m.pid + ":" + m.tid));
const calls = trace.filter((e) => e.ph === "X" && e.name === "FunctionCall" && mainKeys.has(e.pid + ":" + e.tid) && e.dur).sort((a, b) => a.ts - b.ts);
const perRoute = {};
marks.forEach((m, i) => {
  const route = m.name.split(":")[1];
  const end = Math.min(m.ts + windowMs * 1000, marks[i + 1]?.ts ?? Infinity);
  let top = -Infinity;
  for (const c of calls) {
    if (c.ts < m.ts || c.ts >= end) continue;
    if (c.ts + c.dur <= top) continue; // nested inside an already counted call
    top = c.ts + c.dur;
    const url = (c.args?.data?.url ?? "(none)").split("/").pop().split("?")[0] || "(inline)";
    const bucket = (perRoute[route] ??= {});
    bucket[url] = (bucket[url] ?? 0) + c.dur / 1000;
  }
});
for (const [route, files] of Object.entries(perRoute)) {
  const runs = marks.filter((m) => m.name.endsWith(":" + route)).length;
  const total = Object.values(files).reduce((a, b) => a + b, 0) / runs;
  console.log(`\n${route}: ${Math.round(total)} ms top-level script per visit (average of ${runs}, traced)`);
  for (const [f, ms] of Object.entries(files).sort((a, b) => b[1] - a[1]).slice(0, 7)) console.log("   " + (ms / runs).toFixed(1).padStart(7) + " ms  " + f);
}
