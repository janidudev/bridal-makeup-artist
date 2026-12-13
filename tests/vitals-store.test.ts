import { beforeEach, expect, it, vi } from "vitest";

type Call = { text: string; values: unknown[] };
const calls: Call[] = [];
let failNext: { code: string } | undefined;
let countOver = false;

// A stand-in for the postgres.js client: callable as a tagged template (a statement) and as a
// helper (db(rows, ...columns)) that describes a multi-row insert.
function fakeDb(
  strings: TemplateStringsArray | unknown[],
  ...values: unknown[]
) {
  if (!("raw" in strings)) return { rows: strings, columns: values };
  if (failNext) {
    const error = failNext;
    failNext = undefined;
    return Promise.reject(error);
  }
  const text = strings.join("?").replace(/\s+/g, " ").trim();
  calls.push({ text, values });
  return Promise.resolve(
    text.includes("count(*)") ? [{ over: countOver }] : [],
  );
}
vi.mock("@/lib/backend/db", () => ({ sql: () => fakeDb }));
vi.mock("server-only", () => ({}));

const record = (name: string, value: number) => ({
  type: "web-vital" as const,
  name,
  value,
  rating: "good",
  route: "/about",
  nav: "navigate",
  device: "mobile" as const,
  net: "4g",
  country: "LK",
});

async function load() {
  vi.resetModules();
  return import("@/lib/backend/vitals-store");
}

beforeEach(() => {
  calls.length = 0;
  failNext = undefined;
  countOver = false;
  vi.restoreAllMocks();
});

it("writes a whole beacon as one multi-row insert holding only the agreed columns", async () => {
  const { storeVitals } = await load();
  await storeVitals([record("LCP", 1200), record("CLS", 0.02)] as never, 1_000);
  const inserts = calls.filter((call) =>
    call.text.startsWith("insert into telemetry.web_vitals_events"),
  );
  expect(inserts).toHaveLength(1);
  const [{ rows, columns }] = inserts[0].values as [
    { rows: Record<string, unknown>[]; columns: string[] },
  ];
  expect(columns).toEqual(["metric", "value", "route", "country", "device"]);
  expect(rows).toEqual([
    {
      metric: "LCP",
      value: 1200,
      route: "/about",
      country: "LK",
      device: "mobile",
    },
    {
      metric: "CLS",
      value: 0.02,
      route: "/about",
      country: "LK",
      device: "mobile",
    },
  ]);
  for (const row of rows)
    expect(Object.keys(row).sort()).toEqual([
      "country",
      "device",
      "metric",
      "route",
      "value",
    ]);
});

it("never throws, then pauses for a minute after a database failure", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const { storeVitals } = await load();
  failNext = { code: "42P01" };
  await expect(
    storeVitals([record("LCP", 1)] as never, 10_000),
  ).resolves.toBeUndefined();
  expect(warn).toHaveBeenCalledTimes(1);
  expect(String(warn.mock.calls[0][0])).toContain("42P01");
  await storeVitals([record("LCP", 1)] as never, 40_000); // inside the pause
  expect(calls).toHaveLength(0);
  await storeVitals([record("LCP", 1)] as never, 71_000); // pause over
  expect(calls.some((call) => call.text.startsWith("insert into"))).toBe(true);
});

it("ignores an empty beacon", async () => {
  const { storeVitals } = await load();
  await storeVitals([], 1_000);
  expect(calls).toHaveLength(0);
});

it("purges 30-day-old rows hourly, and the oldest rows only when over the cap", async () => {
  const { storeVitals, RETENTION_DAYS, MAX_ROWS } = await load();
  expect(RETENTION_DAYS).toBe(30);
  await storeVitals([record("LCP", 1)] as never, 1_000);
  const first = calls.map((call) => call.text);
  expect(
    first.some((text) => text.includes("recorded_at < now() - make_interval")),
  ).toBe(true);
  expect(first.some((text) => text.includes("order by id desc offset"))).toBe(
    false,
  );
  expect(
    calls.find((call) => call.text.includes("make_interval"))!.values,
  ).toContain(30);

  calls.length = 0;
  await storeVitals([record("LCP", 1)] as never, 60_000); // within the hour: no maintenance
  expect(
    calls.map((call) => call.text).some((text) => text.startsWith("delete")),
  ).toBe(false);

  calls.length = 0;
  countOver = true;
  await storeVitals([record("LCP", 1)] as never, 3_700_000); // next hour, over the cap
  const texts = calls.map((call) => call.text);
  expect(texts.some((text) => text.includes("order by id desc offset"))).toBe(
    true,
  );
  expect(calls.find((call) => call.text.includes("offset"))!.values).toContain(
    MAX_ROWS,
  );
});
