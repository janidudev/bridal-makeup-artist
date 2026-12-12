import { describe, expect, it } from "vitest";
import { checkCalendarRange, timetable } from "@/lib/schedule";
import { seed } from "@/lib/seed";
import { addDays, clockOf, dayOf, instant, minute } from "@/lib/time";
import {
  calendarEvents,
  defaults,
  findCalendarOpening,
  visibleHours,
  zonedDayLength,
} from "@/features/admin/calendar-data";

import { calendarBookingChange } from "@/features/admin/calendar-booking";

const now = Date.parse("2030-07-15T20:30:00Z");
describe("Calendar integration", () => {
  it("reserves travel, confirmed bookings, blocks and active holds but not pending enquiries", () => {
    const workspace = seed(now);
    const { timezone } = workspace.settings;
    const venueTravel = timetable(workspace, now).segments.find(
      (segment) => segment.kind === "travel",
    )!;
    expect(
      checkCalendarRange(workspace, venueTravel.start, venueTravel.end, now),
    ).toContain("reserved travel");
    const enquiry = workspace.enquiries.find(
      (item) => item.id === "inquiry-2",
    )!;
    const when = Date.parse(enquiry.start!);
    expect(
      checkCalendarRange(workspace, when, when + 15 * minute, now),
    ).toBeUndefined();
    enquiry.holdUntil = new Date(now + 60 * minute).toISOString();
    expect(
      checkCalendarRange(workspace, when, when + 15 * minute, now),
    ).toContain("hold");
    expect(
      checkCalendarRange(
        workspace,
        when,
        when + 15 * minute,
        now + 61 * minute,
      ),
    ).toBeUndefined();
    const day = addDays(dayOf(now, timezone), 50);
    const early = Date.parse(instant(day, "03:00", timezone)!);
    expect(
      checkCalendarRange(workspace, early, early + 15 * minute, now),
    ).toContain("outside working");
    workspace.blocks.push({
      id: "break-test",
      label: "Personal",
      start: instant(day, "10:00", timezone)!,
      end: instant(day, "11:00", timezone)!,
      kind: "Break",
    });
    const blocked = Date.parse(workspace.blocks[0].start);
    expect(
      checkCalendarRange(workspace, blocked, blocked + 15 * minute, now),
    ).toContain("blocked time");
  });
  it("splits existing preparation at setup without changing its reserved bounds", () => {
    const workspace = seed(now);
    const reserved = timetable(workspace, now).segments;
    const prep = reserved.find(
      (segment) =>
        segment.kind === "prep" &&
        workspace.bookings.some(
          (item) => item.id === segment.itemId && item.location !== "Salon",
        ),
    )!;
    const projected = calendarEvents(workspace, reserved, now);
    const phases = projected.filter(
      (event) =>
        event.data?.appointment?.id === prep.itemId &&
        ["prep", "setup"].includes(event.data.kind),
    );
    expect(phases[0].start.getTime()).toBe(prep.start);
    expect(phases.at(-1)?.end.getTime()).toBe(prep.end);
    expect(phases.some((event) => event.data?.kind === "setup")).toBe(true);
  });
  it("keeps the full local day through both Sydney daylight-saving transitions", () => {
    const workspace = seed(now);
    const zone = workspace.settings.timezone;
    const prefs = { ...defaults, startHour: 0, endHour: 24 };
    for (const [day, length] of [
      ["2030-04-07", 1500],
      ["2030-10-06", 1380],
    ] as const) {
      expect(zonedDayLength(day, zone)).toBe(length);
      const date = new Date(instant(day, "12:00", zone)!);
      expect(visibleHours(workspace, prefs, [], date, "day")).toMatchObject({
        start: 0,
        end: length / 60,
        clockChange: true,
      });
    }
  });
  it("moves a ready-by booking across a Sydney clock change without changing its local deadline or duration", () => {
    const workspace = seed(now);
    const { timezone } = workspace.settings;
    const booking = workspace.bookings[0];
    booking.day = "2030-10-05";
    booking.start = instant(booking.day, "08:00", timezone);
    booking.readyBy = instant(booking.day, "11:00", timezone);
    const event = calendarEvents(
      workspace,
      timetable(workspace, now).segments,
      now,
    ).find(
      (row) =>
        row.data?.kind === "appointment" &&
        row.data.appointment?.id === booking.id,
    )!;
    const start = new Date(instant("2030-10-06", "08:00", timezone)!);
    const end = new Date(start.getTime() + 90 * minute);
    const moved = calendarBookingChange(workspace, {
      event,
      occurrence: null,
      start,
      end,
      allDay: false,
      source: "drag",
    });
    expect(moved.day).toBe("2030-10-06");
    expect(clockOf(moved.readyBy!, timezone)).toBe("11:00");
    expect(moved.duration).toBe(booking.duration);
    expect(booking.day).toBe("2030-10-05");
  });

  it("rejects resize below the service duration and rejects a stale gesture", () => {
    const workspace = seed(now);
    const booking = workspace.bookings[0];
    const event = calendarEvents(
      workspace,
      timetable(workspace, now).segments,
      now,
    ).find(
      (row) =>
        row.data?.kind === "appointment" &&
        row.data.appointment?.id === booking.id,
    )!;
    const edit = {
      event,
      occurrence: null,
      start: event.start,
      end: new Date(event.end.getTime() - 15 * minute),
      allDay: false,
      source: "resize-end" as const,
    };
    expect(() => calendarBookingChange(workspace, edit)).toThrow(
      "Allow at least 90 minutes",
    );
    const latest = structuredClone(workspace);
    latest.bookings[0].start = new Date(
      event.start.getTime() + 15 * minute,
    ).toISOString();
    expect(() => calendarBookingChange(latest, edit)).toThrow(
      "This booking changed",
    );
  });

  it("matches cached drag previews to authoritative travel recalculation", () => {
    const workspace = seed(now);
    const original = timetable(workspace, now);
    const originalBooking = workspace.bookings[1];
    const before = dayOf(originalBooking.start!, workspace.settings.timezone);
    const start = instant(
      addDays(before, 1),
      "11:00",
      workspace.settings.timezone,
    );
    const moved = { ...originalBooking, day: addDays(before, 1), start };
    expect(timetable(workspace, now, moved, moved.id, original)).toEqual(
      timetable(workspace, now, moved, moved.id),
    );
  });

  it("includes overnight reservations in the automatic visible hours", () => {
    const workspace = seed(now);
    const zone = workspace.settings.timezone;
    const day = dayOf(now, zone);
    const previous = addDays(day, -1);
    const event = {
      id: "overnight",
      title: "Travel",
      start: new Date(instant(previous, "23:00", zone)!),
      end: new Date(instant(day, "01:00", zone)!),
    };
    const result = visibleHours(
      workspace,
      defaults,
      [event],
      new Date(now),
      "day",
    );
    expect(result.start).toBe(0);
    expect(result.end).toBeGreaterThan(7);
  });
});

it("finds a usable default across split hours and skips closed or fully reserved days", () => {
  const workspace = seed(now);
  const day = "2030-07-16";
  const zone = workspace.settings.timezone;
  const at = (time: string) => Date.parse(instant(day, time, zone)!);
  workspace.settings.earlyBridal = "";
  workspace.settings.exceptions[day] = [
    { start: "09:00", end: "10:00" },
    { start: "13:00", end: "16:00" },
  ];
  const options = (after: number) =>
    findCalendarOpening(workspace, day, after, 60 * minute, 15, now, []);
  expect(options(at("09:10"))).toEqual({
    start: at("13:00"),
    end: at("14:00"),
  });
  workspace.blocks = [
    {
      id: "whole-afternoon",
      label: "Reserved studio",
      kind: "Blocked",
      start: instant(day, "13:00", zone)!,
      end: instant(day, "16:00", zone)!,
    },
  ];
  expect(options(at("09:10"))).toBeUndefined();
  workspace.settings.exceptions[day] = [];
  expect(options(at("08:00"))).toBeUndefined();
});
