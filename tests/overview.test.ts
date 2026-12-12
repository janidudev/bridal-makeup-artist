import { expect, it } from "vitest";
import { seed } from "@/lib/seed";
import {
  bookingActivity,
  monthlyBookingValue,
  studioDaySchedule,
} from "@/features/admin/overview-data";
const now = Date.parse("2030-06-15T01:00:00Z");
const today = "2030-06-15";

it("computes chart counts from appointment dates and excludes cancellations", () => {
  const workspace = seed(now);
  const baseline = bookingActivity(workspace, today, "4 weeks").reduce(
    (sum, bucket) => sum + bucket.count,
    0,
  );
  const scheduled = workspace.bookings.find((item) => item.day === today)!;
  scheduled.status = "Cancelled";
  expect(
    bookingActivity(workspace, today, "4 weeks").reduce(
      (sum, bucket) => sum + bucket.count,
      0,
    ),
  ).toBe(baseline - 1);
  workspace.bookings = [];
  expect(bookingActivity(workspace, today, "6 months")).toHaveLength(6);
  expect(
    bookingActivity(workspace, today, "6 months").every(
      (point) => point.count === 0,
    ),
  ).toBe(true);
});
it("uses real agreed booking value and excludes bookings from other months", () => {
  const workspace = seed(now);
  const appointment = workspace.bookings[0];
  appointment.day = today;
  appointment.agreedPrice = 24500;
  workspace.bookings = [
    appointment,
    { ...appointment, id: "next", day: "2030-07-15" },
    { ...appointment, id: "cancelled", status: "Cancelled" },
  ];
  expect(monthlyBookingValue(workspace, today)).toBe(24500);
});

it("excludes unagreed starting prices and marks blocked time separately from open time", () => {
  const workspace = seed(now);
  const appointment = workspace.bookings[0];
  appointment.lines = appointment.lines.map((line) => ({
    ...line,
    pricing: "Starting from",
  }));
  workspace.bookings = [appointment];
  expect(monthlyBookingValue(workspace, today)).toBe(0);
  workspace.blocks = [
    {
      id: "break",
      kind: "Break",
      label: "Lunch",
      start: "2030-06-15T02:00:00Z",
      end: "2030-06-15T03:00:00Z",
    },
  ];
  const rows = studioDaySchedule(workspace, today, []);
  const lunch = rows.find((entry) => entry.id === "break")!;
  expect(lunch.kind).toBe("block");
  const gaps = rows.filter((entry) => entry.kind === "open");
  expect(gaps.length).toBeGreaterThan(0);
  expect(
    gaps.every((entry) => entry.end <= lunch.start || entry.start >= lunch.end),
  ).toBe(true);
});
