import { readFile } from "node:fs/promises";

const trace = JSON.parse(await readFile(process.argv[2], "utf8"));
const events = trace.traceEvents;
const marks = events.filter(({ name }) =>
  name?.startsWith("studio-navigation:"),
);
const mainThreads = new Set(marks.map(({ pid, tid }) => pid + ":" + tid));
const renderer = events.filter(
  ({ ph, pid, tid }) => ph === "X" && mainThreads.has(pid + ":" + tid),
);
const categories = {
  script: [
    "FunctionCall",
    "EvaluateScript",
    "RunMicrotasks",
    "v8.callFunction",
  ],
  styleAndLayout: ["UpdateLayoutTree", "Layout", "RecalculateStyles"],
  paint: ["Paint", "PrePaint", "PaintImage", "Layerize"],
  tasks: ["RunTask"],
};
function duration(events, first, last) {
  let end = first;
  let total = 0;
  for (const event of events.toSorted((a, b) => a.ts - b.ts)) {
    const from = Math.max(event.ts, end);
    const to = Math.min(event.ts + event.dur, last);
    if (to > from) {
      total += to - from;
      end = to;
    }
  }
  return Math.round(total / 100) / 10;
}
const navigation = marks.map(({ name, ts, pid, tid }, index) => {
  const end = Math.min(marks[index + 1]?.ts ?? Infinity, ts + 500_000);
  const matching = renderer.filter(
    (event) =>
      event.pid === pid &&
      event.tid === tid &&
      event.ts < end &&
      event.ts + event.dur > ts,
  );
  return {
    name: name.split(":")[1],
    ...Object.fromEntries(
      Object.entries(categories).map(([key, list]) => [
        key,
        duration(
          matching.filter((event) => list.includes(event.name)),
          ts,
          end,
        ),
      ]),
    ),
    longTasks: matching.filter(
      (event) => event.name === "RunTask" && event.dur > 50_000,
    ).length,
  };
});
const reactMeasures = events.filter(
  ({ name, cat }) => /react/i.test(cat ?? "") || /^commit/i.test(name ?? ""),
);
console.log(
  JSON.stringify(
    {
      navigation,
      reactMeasureNames: [
        ...new Set(reactMeasures.map(({ name }) => name)),
      ].slice(0, 30),
    },
    null,
    2,
  ),
);
