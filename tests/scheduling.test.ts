import { describe, expect, it } from "vitest";
import {
  acceptEnquiry,
  holdEnquiry,
  newAppointment,
  saveBooking,
  submitEnquiry,
} from "@/lib/commands";
import {
  blankAddress,
  estimateLabel,
  minutesOf,
  money,
  snapshot,
  travelCharge,
  type Appointment,
  type Workspace,
} from "@/lib/model";
import {
  candidateStarts,
  evaluate,
  monthAvailability,
  timetable,
} from "@/lib/schedule";
import { seed } from "@/lib/seed";
import { dateLabel, instant, localInstants, timeLabel } from "@/lib/time";
const zone = "Australia/Sydney";
const day = "2030-06-15";
const now = Date.parse("2030-06-01T00:00:00Z");
const time = (clock: string, date = day) => instant(date, clock, zone)!;
function setup(): Workspace {
  const workspace = seed(now);
  workspace.enquiries = [];
  workspace.bookings = [];
  workspace.notices = [];
  return workspace;
}
function item(
  workspace: Workspace,
  clock: string,
  options: Partial<Appointment> = {},
): Appointment {
  return {
    ...newAppointment(),
    status: "Confirmed",
    customerId: workspace.customers[0].id,
    day,
    start: time(clock),
    lines: [snapshot(workspace.services[5], 1)],
    ...options,
  };
}
describe("scheduling and estimates", () => {
  it("handles Sydney missing and repeated local times", () => {
    expect(localInstants("2027-10-03", "02:30", zone)).toHaveLength(0);
    const repeated = localInstants("2027-04-04", "02:30", zone);
    expect(repeated).toHaveLength(2);
    expect(repeated[1] - repeated[0]).toBe(3600000);
  });
  it("prices group quantities and mixed quotation services", () => {
    const workspace = setup();
    const lines = [
      snapshot(workspace.services[0], 1),
      snapshot(workspace.services[2], 3),
      snapshot(workspace.services[3], 1),
    ];
    expect(minutesOf(item(workspace, "08:00", { lines }))).toBe(405);
    expect(estimateLabel(lines, workspace.settings)).toMatch(/From.*1,040/);
    lines.push(
      snapshot({ ...workspace.services[6], pricing: "Custom quote" }, 1),
    );
    expect(estimateLabel(lines, workspace.settings)).toContain("+ quotation");
  });
  it("checks incoming and outgoing legs when inserting a mobile appointment", () => {
    const workspace = setup();
    workspace.settings.traffic = 15;
    workspace.settings.travel = 45;
    const mobile = {
      location: "Venue",
      address: {
        ...blankAddress,
        street: "10 Banksia Rd",
        suburb: "Sydney",
        postcode: "2000",
      },
    } as const;
    workspace.bookings = [item(workspace, "08:00"), item(workspace, "11:45")];
    expect(
      evaluate(workspace, item(workspace, "09:35", mobile), { now }).ok,
    ).toBe(false);
    expect(
      evaluate(workspace, item(workspace, "10:25", mobile), { now }).ok,
    ).toBe(false);
    workspace.bookings[1].start = time("13:00");
    expect(
      evaluate(workspace, item(workspace, "10:25", mobile), { now }).ok,
    ).toBe(true);
  });
  it("skips blocked periods and releases expired holds", () => {
    const workspace = setup();
    const held = item(workspace, "10:00", {
      status: "Under review",
      holdUntil: new Date(now + 3600000).toISOString(),
    });
    workspace.enquiries = [held];
    expect(evaluate(workspace, item(workspace, "10:00"), { now }).ok).toBe(
      false,
    );
    expect(
      evaluate(workspace, item(workspace, "10:00"), { now: now + 3600001 }).ok,
    ).toBe(true);
    workspace.settings.exceptions[day] = [];
    expect(
      candidateStarts(workspace, item(workspace, "10:00"), now),
    ).toHaveLength(0);
  });
  it("resolves setup and travel across midnight when working periods allow it", () => {
    const workspace = setup();
    const previous = "2030-06-14";
    workspace.settings.exceptions[previous] = [
      { start: "21:00", end: "04:00" },
    ];
    workspace.settings.exceptions[day] = [{ start: "00:00", end: "05:00" }];
    const appointment = item(workspace, "00:30", {
      location: "Venue",
      readyBy: time("01:30"),
      address: {
        ...blankAddress,
        street: "10 Banksia Rd",
        suburb: "Sydney",
        postcode: "2000",
      },
    });
    expect(candidateStarts(workspace, appointment, now)).toEqual([
      time("00:30"),
    ]);
    expect(
      timetable(workspace, now, appointment).segments[0].start,
    ).toBeLessThan(Date.parse(time("00:00")));
  });
  it("snapshots service price and travel fees when confirming", () => {
    const workspace = setup();
    const enquiry = item(workspace, "10:00", {
      status: "New",
      location: "Venue",
      address: {
        ...blankAddress,
        street: "10 Banksia Rd",
        suburb: "Sydney",
        postcode: "2000",
      },
    });
    workspace.enquiries = [enquiry];
    holdEnquiry(workspace, enquiry);
    const booking = acceptEnquiry(workspace, enquiry);
    expect(booking.lines[0].price).toBe(15500);
    expect(booking.status).toBe("Confirmed");
    const fee = travelCharge(booking, workspace.settings);
    expect(() => saveBooking(workspace, item(workspace, "10:00"))).toThrow();
    workspace.services[5].price = 99000;
    workspace.settings.travelFee = 99000;
    expect(booking.lines[0].price).toBe(15500);
    expect(travelCharge(booking, workspace.settings)).toBe(fee);
    booking.status = "Cancelled";
    expect(evaluate(workspace, item(workspace, "10:00"), { now }).ok).toBe(
      true,
    );
  });
  it("links returning customers and makes a submitted request idempotent", () => {
    const workspace = setup();
    const customer = workspace.customers[0];
    const input = {
      requestId: "request-1",
      quantities: { event: 1 },
      location: "Salon" as const,
      address: { ...blankAddress },
      day,
      start: time("10:00"),
      details: customer,
      eventType: "Other",
      requirements: "",
      notes: "",
      photos: [],
      policy: true,
      manual: false,
    };
    const enquiry = submitEnquiry(workspace, input, now);
    expect(submitEnquiry(workspace, input, now).id).toBe(enquiry.id);
    expect(enquiry.customerId).toBe(customer.id);
    expect(workspace.enquiries).toHaveLength(1);
  });
});

it("classifies monthly availability from service duration, reservations and working hours", () => {
  const workspace = setup();
  const short = item(workspace, "09:00", { duration: 60 });
  workspace.settings.exceptions[day] = [{ start: "09:00", end: "11:30" }];
  workspace.settings.exceptions["2030-06-16"] = [];
  expect(
    monthAvailability(workspace, short, "2030-06-01", now, false)[day],
  ).toBe("available");
  expect(
    monthAvailability(
      workspace,
      { ...short, duration: 120 },
      "2030-06-01",
      now,
      false,
    )[day],
  ).toBe("limited");
  workspace.bookings = [{ ...short, id: "existing", duration: 130 }];
  const dates = monthAvailability(workspace, short, "2030-06-01", now, false);
  expect(dates[day]).toBe("full");
  expect(dates["2030-06-16"]).toBe("unavailable");
  expect(
    monthAvailability(
      workspace,
      { ...short, location: "Venue" },
      "2030-06-01",
      now,
      false,
    )[day],
  ).toBe("review");
});

it("rejects same-day mobile starts if travel has already needed to begin", () => {
  const workspace = setup();
  const draft = item(workspace, "10:00", {
    location: "Venue",
    inbound: 40,
    address: {
      ...blankAddress,
      street: "14 Banksia Street",
      postcode: "2000",
    },
  });
  expect(
    evaluate(workspace, draft, { now: Date.parse(time("09:45")) }),
  ).toMatchObject({
    ok: false,
    reason: "Travel or preparation would need to start in the past.",
  });
});

it("preserves district time, calendar formats and currency minor units with reused formatters", () => {
  const sample = "2030-10-05T20:00:00Z";
  const formats = {
    timezone: zone,
    locale: "en-AU",
    dateFormat: "Short",
    timeFormat: "12h",
  } as const;
  expect(timeLabel(sample, formats)).toBe(
    new Intl.DateTimeFormat("en-AU", {
      timeZone: zone,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(sample)),
  );
  expect(timeLabel(sample, { ...formats, timeFormat: "24h" })).toBe("07:00");
  const date = "2030-10-06";
  expect(dateLabel(date, formats, { weekday: "long" })).toBe("Sunday");
  expect(money(1250, { locale: "en-AU", currency: "AUD" })).toBe("$12.50");
  expect(money(1250, { locale: "ja-JP", currency: "JPY" })).toBe("￥1,250");
  expect(money(1250, { locale: "en-AU", currency: "AUD" })).toBe("$12.50");
});
