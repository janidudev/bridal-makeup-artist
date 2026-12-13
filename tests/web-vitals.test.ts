import { expect, it } from "vitest";
import { isVitalRoute, vitalRoute } from "@/lib/web-vitals-route";
import { vitalRecords, vitalsPayload } from "@/lib/web-vitals";

const metric = {
  name: "LCP",
  value: 1234.5,
  rating: "good",
  route: "/about",
  nav: "navigate",
};
const payload = (overrides = {}) => ({
  v: 1,
  device: "mobile",
  net: "4g",
  metrics: [metric],
  ...overrides,
});

it("reports a route pattern and never an identifier or secret token", () => {
  expect(vitalRoute("/quote/9f3a-secret-token-123")).toBe("/quote/[token]");
  expect(vitalRoute("/quote/abc/extra")).toBe("/quote/[token]");
  expect(vitalRoute("/admin/enquiries/7c1d2e")).toBe("/admin/enquiries/[id]");
  expect(vitalRoute("/admin/bookings/")).toBe("/admin/bookings");
  expect(vitalRoute("/admin/customers/42")).toBe("/admin/customers/[id]");
  expect(vitalRoute("/admin/private-area/anything")).toBe("/admin/other");
  expect(vitalRoute("/admin")).toBe("/admin");
  expect(vitalRoute("/about/")).toBe("/about");
  expect(vitalRoute("/unknown?email=a@b.c")).toBe("other");
  for (const path of [
    "/quote/9f3a-secret-token-123",
    "/admin/enquiries/7c1d2e",
    "/reset-password",
    "/",
  ])
    expect(vitalRoute(path)).not.toMatch(/9f3a|7c1d2e\b/);
});

it("accepts only already-normalised routes", () => {
  for (const route of [
    "/",
    "/book",
    "/quote/[token]",
    "/admin/enquiries/[id]",
    "other",
  ])
    expect(isVitalRoute(route)).toBe(true);
  for (const route of [
    "/quote/abc123",
    "/admin/enquiries/7c1d2e",
    "/anything",
    "",
  ])
    expect(isVitalRoute(route)).toBe(false);
});

it("rejects payloads that carry anything beyond the agreed fields", () => {
  expect(vitalsPayload.safeParse(payload()).success).toBe(true);
  expect(vitalsPayload.safeParse(payload({ userId: "u1" })).success).toBe(
    false,
  );
  expect(
    vitalsPayload.safeParse(
      payload({ metrics: [{ ...metric, url: "/quote/token" }] }),
    ).success,
  ).toBe(false);
  expect(
    vitalsPayload.safeParse(
      payload({ metrics: [{ ...metric, route: "/quote/token" }] }),
    ).success,
  ).toBe(false);
  expect(vitalsPayload.safeParse(payload({ metrics: [] })).success).toBe(false);
  expect(
    vitalsPayload.safeParse(payload({ metrics: Array(21).fill(metric) }))
      .success,
  ).toBe(false);
  expect(
    vitalsPayload.safeParse(
      payload({ metrics: [{ ...metric, name: "Custom" }] }),
    ).success,
  ).toBe(false);
  expect(
    vitalsPayload.safeParse(payload({ metrics: [{ ...metric, value: -1 }] }))
      .success,
  ).toBe(false);
  expect(
    vitalsPayload.safeParse(payload({ metrics: [{ ...metric, value: 1e9 }] }))
      .success,
  ).toBe(false);
  expect(vitalsPayload.safeParse(payload({ v: 2 })).success).toBe(false);
});

it("logs one flat record per metric with a coarse country and no other identity", () => {
  const records = vitalRecords(
    payload({ metrics: [metric, { ...metric, name: "CLS", value: 0.02 }] }),
    "LK",
    "abc1234",
  );
  expect(records).toHaveLength(2);
  expect(records[0]).toEqual({
    type: "web-vital",
    name: "LCP",
    value: 1234.5,
    rating: "good",
    route: "/about",
    nav: "navigate",
    device: "mobile",
    net: "4g",
    country: "LK",
    deployment: "abc1234",
  });
  expect(Object.keys(records[1]).sort()).toEqual(
    [
      "country",
      "deployment",
      "device",
      "name",
      "nav",
      "net",
      "rating",
      "route",
      "type",
      "value",
    ].sort(),
  );
});

it("falls back to an unknown country instead of trusting a malformed header", () => {
  expect(vitalRecords(payload(), null)[0].country).toBe("XX");
  expect(vitalRecords(payload(), "lk")[0].country).toBe("XX");
  expect(vitalRecords(payload(), "<script>")[0].country).toBe("XX");
  expect(vitalRecords(payload(), "AU")[0]).not.toHaveProperty("deployment");
});
