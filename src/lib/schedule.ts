import { addMinutes } from "date-fns";
import {
  minutesOf,
  type Appointment,
  type Workspace,
  type Settings,
} from "./model";
import { addDays, dayOf, dateRange, localInstants, minute } from "./time";
export interface Segment {
  id: string;
  kind: string;
  title: string;
  start: number;
  end: number;
  itemId: string;
}
const overlaps = (a: number, b: number, x: number, y: number) => a < y && x < b;
const ms = (value?: string) => (value ? Date.parse(value) : NaN);
const samePlace = (a: Appointment | undefined, b: Appointment) => {
  if (!a) return b.location === "Salon";
  if (a.location === "Salon" || b.location === "Salon")
    return a.location === b.location;
  const place = (x: Appointment) =>
    [x.address.street, x.address.suburb, x.address.postcode]
      .join(" ")
      .trim()
      .toLowerCase();
  return Boolean(place(a)) && place(a) === place(b);
};
function needsTravelEstimate(item: Appointment, settings: Settings) {
  if (item.location === "Salon") return false;
  if (!item.address.street || !item.address.postcode) return true;
  if (
    settings.maxDistance &&
    item.distance !== undefined &&
    item.distance > settings.maxDistance
  )
    return true;
  if (item.inbound !== undefined) return false;
  const area = [item.address.suburb, item.address.postcode].map((value) =>
    value.trim().toLowerCase(),
  );
  return (
    !settings.travel ||
    (settings.maxDistance > 0 && item.distance === undefined) ||
    !settings.areas
      .split(",")
      .some(
        (value) => value.trim() && area.includes(value.trim().toLowerCase()),
      )
  );
}
function basePrep(item: Appointment, settings: Settings) {
  return (
    settings.bufferBefore +
    Math.max(0, ...item.lines.map((l) => l.prep)) +
    (item.location !== "Salon" ? (item.setupMinutes ?? settings.setup) : 0)
  );
}
function basePack(item: Appointment, settings: Settings) {
  return (
    settings.bufferAfter +
    (item.location !== "Salon" ? (item.packingMinutes ?? settings.packing) : 0)
  );
}
function active(workspace: Workspace, now: number) {
  return [
    ...workspace.bookings.filter(
      (item) => item.status === "Confirmed" || item.status === "Completed",
    ),
    ...workspace.enquiries.filter(
      (item) =>
        item.status !== "Accepted" &&
        item.status !== "Declined" &&
        item.status !== "Cancelled" &&
        ms(item.holdUntil) > now,
    ),
  ].filter((item) => item.start);
}
function appointmentSegments(
  item: Appointment,
  previous: Appointment | undefined,
  settings: Settings,
) {
  const segments: Segment[] = [];
  const add = (kind: string, title: string, start: number, end: number) => {
    if (end > start)
      segments.push({
        id: item.id + "-" + kind,
        kind,
        title,
        start,
        end,
        itemId: item.id,
      });
  };
  const start = ms(item.start);
  const end = start + minutesOf(item) * minute;
  const prepStart = start - basePrep(item, settings) * minute;
  const previousEnd = previous
    ? ms(previous.start) + minutesOf(previous) * minute
    : -Infinity;
  const nearby =
    previous &&
    (dayOf(previous.start!, settings.timezone) ===
      dayOf(start, settings.timezone) ||
      start - previousEnd < 6 * 60 * minute)
      ? previous
      : undefined;
  const override = item.inbound ?? nearby?.outbound;
  const travel = samePlace(nearby, item)
    ? 0
    : (override ?? settings.travel) + settings.traffic;
  const travelStart = prepStart - travel * minute;
  const traffic = travel ? settings.traffic : 0;
  add("travel", "Travel", travelStart, prepStart - traffic * minute);
  add("traffic", "Traffic buffer", prepStart - traffic * minute, prepStart);
  add("prep", "Preparation", prepStart, start);
  add("service", item.lines[0]?.name ?? "Appointment", start, end);
  add(
    "packing",
    "Packing and buffer",
    end,
    end + basePack(item, settings) * minute,
  );
  return segments;
}

interface Timetable {
  segments: Segment[];
  items: Appointment[];
}

export function timetable(
  workspace: Workspace,
  now = Date.now(),
  candidate?: Appointment,
  exclude?: string,
  original?: Timetable,
): Timetable {
  const items = (original?.items ?? active(workspace, now)).filter(
    (item) =>
      item.id !== exclude &&
      (!exclude || item.enquiryId !== exclude) &&
      item.id !== candidate?.id,
  );
  if (candidate?.start) items.push(candidate);
  items.sort((a, b) => ms(a.start) - ms(b.start));

  if (!original)
    return {
      items,
      segments: items.flatMap((item, index) =>
        appointmentSegments(item, items[index - 1], workspace.settings),
      ),
    };

  // A reservation depends on the appointment and its immediate predecessor.
  // During a gesture, reuse all phases whose inputs are unchanged.
  const predecessors = new Map(
    original.items.map((item, index) => [item, original.items[index - 1]]),
  );
  const cached = new Map<string, Segment[]>();
  for (const segment of original.segments) {
    const phases = cached.get(segment.itemId) ?? [];
    phases.push(segment);
    cached.set(segment.itemId, phases);
  }
  const segments = items.flatMap((item, index) => {
    const previous = items[index - 1];
    if (predecessors.has(item) && predecessors.get(item) === previous)
      return cached.get(item.id) ?? [];
    return appointmentSegments(item, previous, workspace.settings);
  });
  return { segments, items };
}

function windows(day: string, settings: Settings, bridal: boolean) {
  const periods =
    settings.exceptions[day] ??
    settings.weeks[new Date(day + "T12:00:00Z").getUTCDay()];
  return periods.flatMap((period, index) => {
    const early =
      bridal &&
      index === 0 &&
      settings.earlyBridal &&
      settings.earlyBridal < period.start
        ? settings.earlyBridal
        : period.start;
    const number = localInstants(day, early, settings.timezone)[0];
    const nextDay = period.end <= period.start;
    const end = localInstants(
      nextDay ? addDays(day, 1) : day,
      period.end,
      settings.timezone,
    ).at(-1);
    return number !== undefined && end !== undefined ? [[number, end]] : [];
  });
}
export function calendarWorkingWindows(
  day: string,
  settings: Settings,
  bridal = true,
) {
  return [addDays(day, -1), day].flatMap((date) =>
    windows(date, settings, bridal),
  );
}

function fitsWorkingHours(
  from: number,
  to: number,
  settings: Settings,
  bridal: boolean,
) {
  const fromDay = dayOf(from, settings.timezone);
  const toDay = dayOf(to - 1, settings.timezone);
  const permitted = dateRange(addDays(fromDay, -1), toDay)
    .flatMap((day) => windows(day, settings, bridal))
    .sort((a, b) => a[0] - b[0]);
  let covered = from;
  for (const [open, close] of permitted) {
    if (open <= covered && close > covered) covered = close;
  }
  return covered >= to;
}

/** Check the requested time alone. The booking editor still evaluates service, buffers and travel. */
export function checkCalendarRange(
  workspace: Workspace,
  from: number,
  to: number,
  now: number,
  reservations = timetable(workspace, now).segments,
) {
  if (
    !Number.isFinite(from) ||
    !Number.isFinite(to) ||
    to <= from ||
    to - from > 24 * 60 * minute
  )
    return "Choose a start and end time within a 24-hour period.";
  if (from < now) return "This time has already passed.";
  if (
    workspace.blocks.some((block) =>
      overlaps(from, to, ms(block.start), ms(block.end)),
    )
  )
    return "This range overlaps blocked time or a break.";
  const collision = reservations.find((segment) =>
    overlaps(from, to, segment.start, segment.end),
  );
  if (collision)
    return collision.kind === "service"
      ? "This range overlaps an appointment or temporary hold for " +
          collision.title +
          "."
      : "This range overlaps reserved travel or preparation (" +
          collision.title +
          ").";
  if (!fitsWorkingHours(from, to, workspace.settings, true))
    return "This range falls outside working hours.";
  return undefined;
}

export function evaluate(
  workspace: Workspace,
  item: Appointment,
  opts: {
    now?: number;
    public?: boolean;
    exclude?: string;
    calendarPreview?: Timetable;
  } = {},
) {
  const now = opts.now ?? Date.now();
  const settings = workspace.settings;
  if (item.locationStatus)
    return { ok: false, reason: "Confirm the appointment location before reserving a time." };
  const start = ms(item.start);
  if (!item.start || !Number.isFinite(start) || minutesOf(item) <= 0)
    return {
      ok: false,
      reason: "Choose a valid appointment time and service.",
    };
  if (start < now + (opts.public ? settings.noticeHours * 60 : 0) * minute)
    return {
      ok: false,
      reason: "This time is in the past or inside the booking notice period.",
    };
  if (
    opts.public &&
    dayOf(start, settings.timezone) >
      addDays(dayOf(now, settings.timezone), settings.horizonDays)
  )
    return {
      ok: false,
      reason: "This date is beyond the advance booking period.",
    };
  if (item.readyBy && start + minutesOf(item) * minute > ms(item.readyBy))
    return {
      ok: false,
      reason: "The services would finish after the ready-by time.",
    };
  if (item.location !== "Salon") {
    if (!item.address.street || !item.address.postcode)
      return { ok: false, reason: "A complete mobile address is required." };
    if (
      settings.maxDistance &&
      item.distance !== undefined &&
      item.distance > settings.maxDistance
    )
      return {
        ok: false,
        reason: "The entered distance exceeds the service limit.",
      };
    if (needsTravelEstimate(item, settings))
      return {
        ok: false,
        reason: "The artist needs to review the travel estimate.",
      };
  }
  const original = opts.calendarPreview ?? timetable(workspace, now);
  const { segments, items } = timetable(
    workspace,
    now,
    item,
    opts.exclude,
    opts.calendarPreview,
  );
  const affected = new Set([item.id]);
  const next = items[items.findIndex((value) => value.id === item.id) + 1];
  if (next) affected.add(next.id);
  const updatedById = new Map(segments.map((segment) => [segment.id, segment]));
  for (const old of original.segments) {
    if (old.itemId === item.id || old.itemId === opts.exclude) continue;
    const updated = updatedById.get(old.id);
    if (updated?.start !== old.start || updated?.end !== old.end)
      affected.add(old.itemId);
  }
  for (const entry of items.filter((value) => affected.has(value.id))) {
    const own = segments.filter((segment) => segment.itemId === entry.id);
    const from = own[0]?.start;
    const to = own.at(-1)?.end;
    if (from === undefined || to === undefined) continue;
    if (entry.id === item.id && from < now)
      return {
        ok: false,
        reason: "Travel or preparation would need to start in the past.",
      };
    if (!fitsWorkingHours(from, to, settings, Boolean(entry.readyBy)))
      return {
        ok: false,
        reason: "The appointment or travel falls outside working hours.",
      };
    if (
      workspace.blocks.some((block) =>
        overlaps(from, to, ms(block.start), ms(block.end)),
      )
    )
      return {
        ok: false,
        reason: "The appointment or travel overlaps blocked time.",
      };
    if (
      segments.some(
        (segment) =>
          segment.itemId !== entry.id &&
          overlaps(from, to, segment.start, segment.end),
      )
    )
      return {
        ok: false,
        reason:
          "There is insufficient time between appointments for preparation and travel.",
      };
  }
  return { ok: true, reason: "" };
}
export function candidateStarts(
  workspace: Workspace,
  item: Appointment,
  now = Date.now(),
  limit = Infinity,
  calendarPreview = timetable(workspace, now),
) {
  if (item.readyBy) {
    const start = addMinutes(
      new Date(item.readyBy),
      -minutesOf(item),
    ).toISOString();
    return evaluate(
      workspace,
      { ...item, start },
      { now, public: true, calendarPreview },
    ).ok
      ? [start]
      : [];
  }
  const starts = new Set<string>();
  for (const [from, to] of windows(item.day, workspace.settings, false)) {
    for (
      let time = from;
      time < to;
      time += Math.max(5, workspace.settings.interval) * minute
    ) {
      if (dayOf(time, workspace.settings.timezone) !== item.day) continue;
      const start = new Date(time).toISOString();
      if (
        evaluate(
          workspace,
          { ...item, start },
          { now, public: true, calendarPreview },
        ).ok
      )
        starts.add(start);
      if (starts.size >= limit) return [...starts];
    }
  }
  return [...starts];
}

export type AvailabilityState =
  "available" | "limited" | "full" | "unavailable" | "review";

// This short internal appointment indicates general capacity before services are selected.
export const preliminaryLines: Appointment["lines"] = [
  { serviceId: "capacity-probe", name: "", quantity: 1, minutes: 30, price: 0, pricing: "Fixed", prep: 0 },
];

export function monthAvailability(
  workspace: Workspace,
  item: Appointment,
  month: string,
  now: number,
  bridal: boolean,
  readyTime?: string,
): Record<string, AvailabilityState> {
  const { settings } = workspace;
  const zone = settings.timezone;
  const today = dayOf(now, zone);
  const horizon = addDays(today, settings.horizonDays);
  const reserved = timetable(workspace, now);
  const empty = { ...workspace, bookings: [], enquiries: [] };
  const emptySchedule: Timetable = { items: [], segments: [] };
  const outcomes: Record<string, AvailabilityState> = {};
  const prefix = month.slice(0, 7);
  const needsTravelReview = needsTravelEstimate(item, settings);
  for (
    let day = prefix + "-01";
    day.startsWith(prefix);
    day = addDays(day, 1)
  ) {
    const ready =
      bridal && readyTime ? localInstants(day, readyTime, zone) : [];
    if (
      day < today ||
      day > horizon ||
      !windows(day, settings, bridal).length
    ) {
      outcomes[day] = "unavailable";
      continue;
    }
    if (needsTravelReview || (bridal && ready.length !== 1)) {
      outcomes[day] = "review";
      continue;
    }
    const quote = {
      ...item,
      day,
      readyBy: bridal ? new Date(ready[0]).toISOString() : undefined,
    };
    const starts = candidateStarts(workspace, quote, now, 4, reserved);
    outcomes[day] =
      starts.length > 3
        ? "available"
        : starts.length
          ? "limited"
          : candidateStarts(empty, quote, now, 1, emptySchedule).length
            ? "full"
            : "unavailable";
  }
  return outcomes;
}
