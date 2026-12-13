import { addDays, clockOf, dayOf, instant } from "@/lib/time";
import {
  priceOf,
  travelCharge,
  type Appointment,
  type Workspace,
} from "@/lib/model";
import { calendarWorkingWindows, type Segment } from "@/lib/schedule";

export const periods = ["4 weeks", "3 months", "6 months"] as const;
export type OverviewPeriod = (typeof periods)[number];

export function bookingActivity(
  workspace: Workspace,
  today: string,
  period: OverviewPeriod,
  activity?: Record<string, number>,
) {
  const counts =
    activity ??
    workspace.bookings.reduce<Record<string, number>>((days, item) => {
      if (item.status !== "Cancelled")
        days[item.day] = (days[item.day] ?? 0) + 1;
      return days;
    }, {});
  const dates = Object.entries(counts);
  if (period === "4 weeks") {
    const start = addDays(today, -13);
    return Array.from({ length: 4 }, (_, index) => {
      const from = addDays(start, index * 7);
      const to = addDays(from, 6);
      return {
        date: from,
        month: false,
        count: dates.reduce(
          (total, [day, count]) =>
            day >= from && day <= to ? total + count : total,
          0,
        ),
      };
    });
  }
  const [year, month] = today.slice(0, 7).split("-").map(Number);
  const span = period === "3 months" ? 3 : 6;
  return Array.from({ length: span }, (_, index) => {
    const date = new Date(Date.UTC(year, month - span + index, 1))
      .toISOString()
      .slice(0, 10);
    return {
      date,
      month: true,
      count: dates.reduce(
        (total, [day, count]) =>
          day.startsWith(date.slice(0, 7)) ? total + count : total,
        0,
      ),
    };
  });
}

export function overviewRange(
  today: string,
  period: "Today" | "This week" | "This month",
) {
  const monday = addDays(
    today,
    -((new Date(today + "T12:00:00Z").getUTCDay() + 6) % 7),
  );
  if (period === "Today") return [today, today];
  if (period === "This week") return [monday, addDays(monday, 6)];
  const [year, month] = today.split("-").map(Number);
  return [
    today.slice(0, 7) + "-01",
    new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10),
  ];
}

export const isCountedBooking = (item: Appointment) =>
  item.status === "Confirmed" || item.status === "Completed";

export function bookedValue(workspace: Workspace, from: string, to: string) {
  return workspace.bookings
    .filter(
      (item) =>
        isCountedBooking(item) &&
        item.day >= from &&
        item.day <= to &&
        (item.agreedPrice !== undefined ||
          (item.lines.length > 0 &&
            item.lines.every((line) => line.pricing === "Fixed"))),
    )
    .reduce(
      (sum, item) =>
        sum + priceOf(item) + travelCharge(item, workspace.settings),
      0,
    );
}

export function monthlyBookingValue(workspace: Workspace, today: string) {
  const [from, to] = overviewRange(today, "This month");
  return bookedValue(workspace, from, to);
}

export function studioDaySchedule(
  workspace: Workspace,
  day: string,
  segments: Segment[],
) {
  const zone = workspace.settings.timezone;
  const start = Date.parse(instant(day, "00:00", zone) ?? "");
  const end = Date.parse(instant(addDays(day, 1), "00:00", zone) ?? "");
  const blocks = workspace.blocks.map((item) => ({
    id: item.id,
    itemId: item.id,
    kind: "block",
    title: item.label || item.kind,
    start: Date.parse(item.start),
    end: Date.parse(item.end),
  }));
  const reserved = [...segments, ...blocks]
    .filter((item) => item.start < end && item.end > start)
    .map((item) => ({
      ...item,
      start: Math.max(item.start, start),
      end: Math.min(item.end, end),
    }))
    .sort((a, b) => a.start - b.start);
  const entries: Segment[] = [];
  for (const item of reserved) {
    const travel = ["travel", "traffic", "prep"].includes(item.kind);
    const previous = entries.at(-1);
    if (
      travel &&
      previous?.kind === "travel" &&
      previous.itemId === item.itemId &&
      previous.end === item.start
    ) {
      previous.end = item.end;
    } else {
      entries.push(
        travel
          ? { ...item, kind: "travel", title: "Travel and preparation" }
          : item,
      );
    }
  }

  for (const [open, close] of calendarWorkingWindows(
    day,
    workspace.settings,
    false,
  )) {
    let cursor = Math.max(open, start);
    const until = Math.min(close, end);
    if (cursor >= until) continue;
    const addGap = (gapEnd: number) => {
      if (gapEnd - cursor < workspace.settings.interval * 60_000) return;
      entries.push({
        id: "open-" + cursor,
        itemId: "",
        kind: "open",
        title: "Open time",
        start: cursor,
        end: gapEnd,
      });
    };
    for (const item of reserved) {
      if (item.end <= cursor || item.start >= until) continue;
      addGap(item.start);
      cursor = Math.max(cursor, item.end);
    }
    addGap(until);
  }
  return entries.sort((a, b) => a.start - b.start);
}

export function studioStatus(
  workspace: Workspace,
  now: number,
  segments: Segment[],
) {
  const zone = workspace.settings.timezone;
  const day = dayOf(now, zone);
  const clock = clockOf(now, zone);
  if (
    workspace.blocks.some(
      (block) => Date.parse(block.start) <= now && Date.parse(block.end) > now,
    )
  )
    return "Time blocked";
  const working = [addDays(day, -1), day].some((date) => {
    const weekday = new Date(date + "T12:00:00Z").getUTCDay();
    return (
      workspace.settings.exceptions[date] ?? workspace.settings.weeks[weekday]
    ).some((period) => {
      const endDay = period.end <= period.start ? addDays(date, 1) : date;
      if (date !== day && endDay !== day) return false;
      if (date === day && clock < period.start) return false;
      const start = instant(date, period.start, zone);
      const end = instant(endDay, period.end, zone, true);
      return start && end && Date.parse(start) <= now && Date.parse(end) > now;
    });
  });
  if (!working) return "Outside studio hours";
  return segments.some((segment) => segment.start <= now && segment.end > now)
    ? "In an appointment"
    : "Studio available";
}
