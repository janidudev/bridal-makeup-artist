import type { CalendarEvent } from "@/components/reui/event-calendar/event-calendar-types";
import {
  minutesOf,
  type Appointment,
  type Block,
  type CalendarPreferences,
  type Workspace,
} from "@/lib/model";
import {
  calendarWorkingWindows,
  checkCalendarRange,
  type Segment,
} from "@/lib/schedule";
import { addDays, clockOf, dayOf, instant, minute } from "@/lib/time";

export type EventKind =
  | "appointment"
  | "enquiry"
  | "hold"
  | "travel"
  | "traffic"
  | "prep"
  | "setup"
  | "packing"
  | "break"
  | "personal"
  | "blocked"
  | "cancelled";
export type StudioEvent = {
  kind: EventKind;
  appointment?: Appointment;
  block?: Block;
  customer?: string;
  service?: string;
  location?: string;
  label?: string;
};

export const eventLabels: Record<EventKind, string> = {
  appointment: "Appointment",
  enquiry: "Enquiry",
  hold: "Temporary hold",
  travel: "Travel",
  traffic: "Traffic buffer",
  prep: "Preparation",
  setup: "Venue setup",
  packing: "Packing and buffer",
  break: "Break",
  personal: "Personal time",
  blocked: "Blocked time",
  cancelled: "Cancelled",
};
export const logistics = new Set<EventKind>([
  "travel",
  "traffic",
  "prep",
  "setup",
  "packing",
]);
export const agendaDays = 30;
export const defaults: CalendarPreferences = {
  view: "week",
  weekStart: 1,
  startHour: null,
  endHour: null,
  timeFormat: null,
  interval: 15,
  snap: 15,
  defaultDuration: 60,
  nowIndicator: true,
  preparation: false,
  packing: false,
  monthOperations: false,
  density: "comfortable",
  enquiries: true,
  cancelled: false,
  logistics: true,
  weekends: true,
};
export function calendarEvents(
  workspace: Workspace,
  segments: Segment[],
  now: number,
): CalendarEvent<StudioEvent>[] {
  const clients = new Map(
    workspace.customers.map((customer) => [customer.id, customer.name]),
  );
  const appointments = new Map(
    [...workspace.enquiries, ...workspace.bookings].map((item) => [
      item.id,
      item,
    ]),
  );
  const enquiries = new Set(workspace.enquiries.map((item) => item.id));
  const info = (item: Appointment, kind: EventKind): StudioEvent => ({
    kind,
    appointment: item,
    customer: clients.get(item.customerId) ?? item.reference,
    service: item.lines
      .map(
        (line) => line.name + (line.quantity > 1 ? " × " + line.quantity : ""),
      )
      .join(", "),
    location:
      item.location === "Salon"
        ? "Studio"
        : item.address.venue || item.address.suburb || item.location,
  });
  const event = (
    id: string,
    start: number,
    end: number,
    data: StudioEvent,
    allDay = false,
  ): CalendarEvent<StudioEvent> => ({
    id,
    start: new Date(start),
    end: new Date(end),
    allDay,
    readOnly:
      data.kind !== "appointment" || data.appointment?.status !== "Confirmed",
    resizable:
      data.kind === "appointment" &&
      data.appointment?.status === "Confirmed" &&
      !allDay &&
      end - start >= 15 * minute,
    data,
    title: ["appointment", "enquiry", "hold", "cancelled"].includes(data.kind)
      ? (data.customer ?? eventLabels[data.kind])
      : (data.block?.label ?? data.label ?? eventLabels[data.kind]),
    priority: data.kind === "appointment" || data.kind === "hold" ? 10 : 0,
    color: "var(--calendar-" + data.kind + "-edge)",
  });
  const projected = segments.flatMap((segment) => {
    const item = appointments.get(segment.itemId);
    if (!item) return [];
    const kinds: Record<string, EventKind> = {
      travel: "travel",
      traffic: "traffic",
      prep: "prep",
      packing: "packing",
    };
    const kind =
      segment.kind === "service"
        ? enquiries.has(item.id)
          ? "hold"
          : "appointment"
        : kinds[segment.kind];
    if (!kind) return [];
    if (
      kind === "prep" &&
      item.location !== "Salon" &&
      (item.setupMinutes ?? workspace.settings.setup) > 0
    ) {
      const setup = Math.max(
        segment.start,
        segment.end - (item.setupMinutes ?? workspace.settings.setup) * minute,
      );
      return [
        ...(setup > segment.start
          ? [event(segment.id, segment.start, setup, info(item, "prep"))]
          : []),
        event(segment.id + "-setup", setup, segment.end, info(item, "setup")),
      ];
    }
    const data = info(item, kind);
    if (kind === "travel" && item.location === "Salon")
      data.label = "Return to studio";
    return [event(segment.id, segment.start, segment.end, data)];
  });
  for (const item of workspace.enquiries) {
    if (
      !item.start ||
      ["Accepted", "Declined", "Cancelled"].includes(item.status) ||
      (item.holdUntil && Date.parse(item.holdUntil) > now)
    )
      continue;
    const start = Date.parse(item.start);
    projected.push(
      event(
        item.id,
        start,
        start + Math.max(1, minutesOf(item)) * minute,
        info(item, "enquiry"),
      ),
    );
  }
  for (const item of workspace.bookings) {
    if (!item.start || item.status !== "Cancelled") continue;
    const start = Date.parse(item.start);
    projected.push(
      event(
        item.id,
        start,
        start + Math.max(1, minutesOf(item)) * minute,
        info(item, "cancelled"),
      ),
    );
  }
  for (const block of workspace.blocks) {
    const kind =
      block.kind === "Personal"
        ? "personal"
        : block.kind === "Break"
          ? "break"
          : "blocked";
    const zone = workspace.settings.timezone;
    projected.push(
      event(
        block.id,
        Date.parse(block.start),
        Date.parse(block.end),
        { kind, block },
        clockOf(block.start, zone) === "00:00" &&
          clockOf(block.end, zone) === "00:00",
      ),
    );
  }
  return projected;
}

export function zonedDayLength(day: string, zone: string) {
  const start = Date.parse(instant(day, "00:00", zone) ?? "");
  const end = Date.parse(instant(addDays(day, 1), "00:00", zone) ?? "");
  return (end - start) / minute;
}

export function visibleHours(
  workspace: Workspace,
  prefs: CalendarPreferences,
  events: CalendarEvent<StudioEvent>[],
  date: Date,
  view: CalendarPreferences["view"],
) {
  const zone = workspace.settings.timezone;
  const day = dayOf(date, zone);
  const weekday = new Date(day + "T12:00:00Z").getUTCDay();
  const first =
    view === "week"
      ? addDays(day, -((weekday + 7 - prefs.weekStart) % 7))
      : day;
  const last = addDays(first, view === "week" ? 6 : 0);
  const days = Array.from({ length: view === "week" ? 7 : 1 }, (_, index) =>
    addDays(first, index),
  );
  const working = days.flatMap(
    (day) =>
      workspace.settings.exceptions[day] ??
      workspace.settings.weeks[new Date(day + "T12:00:00Z").getUTCDay()],
  );
  const hour = (clock: string) => Number(clock.slice(0, 2));
  const endHour = (clock: string) =>
    hour(clock) + (clock.endsWith(":00") ? 0 : 1);
  const workingStarts = working.map((period) => hour(period.start));
  const starts = [...workingStarts];
  const eventStarts: number[] = [];
  const ends = working.map((period) =>
    period.end <= period.start ? 24 : endHour(period.end),
  );
  // Include overnight hours from a working window that began the previous evening.
  const previous = addDays(first, -1);
  const carry = (
    workspace.settings.exceptions[previous] ??
    workspace.settings.weeks[new Date(previous + "T12:00:00Z").getUTCDay()]
  ).filter((period) => period.end <= period.start);
  if (carry.length) {
    starts.push(0);
    ends.push(...carry.map((period) => endHour(period.end)));
  }
  for (const event of events) {
    if (event.allDay) continue;
    const startDay = dayOf(event.start, zone);
    const endDay = dayOf(event.end.getTime() - 1, zone);
    if (startDay > last || endDay < first) continue;
    const eventStart = startDay < first ? 0 : hour(clockOf(event.start, zone));
    starts.push(eventStart);
    eventStarts.push(eventStart);
    ends.push(endDay > startDay ? 24 : endHour(clockOf(event.end, zone)) || 24);
  }
  if (workspace.settings.earlyBridal && working.length)
    starts.push(hour(workspace.settings.earlyBridal));
  const start = prefs.startHour ?? Math.max(0, Math.min(...starts, 8));
  const end = prefs.endHour ?? Math.min(24, Math.max(...ends, 17));
  const scroll = Math.max(
    start,
    Math.min(end - 1, Math.min(...workingStarts, ...eventStarts, 9)),
  );
  const clockChange =
    (view === "week" || view === "day") &&
    days.some((day) => {
      const length = zonedDayLength(day, zone);
      return Number.isFinite(length) && length !== 1440;
    });
  if (!clockChange)
    return {
      start,
      end: Math.min(24, Math.max(start + 1, end)),
      scroll,
      scrollLocal: scroll,
      clockChange,
    };
  const midnight = Date.parse(instant(day, "00:00", zone) ?? "");
  const elapsedHour = (hour: number) => {
    const local =
      hour === 24
        ? instant(addDays(day, 1), "00:00", zone)
        : instant(day, String(hour).padStart(2, "0") + ":00", zone);
    const result = (Date.parse(local ?? "") - midnight) / (60 * minute);
    return Number.isFinite(result) ? result : hour;
  };
  if (view === "day") {
    const firstHour = Math.floor(elapsedHour(start));
    return {
      start: firstHour,
      end: Math.max(firstHour + 1, Math.ceil(elapsedHour(end))),
      scroll: elapsedHour(scroll),
      scrollLocal: scroll,
      clockChange,
    };
  }
  // A single week gutter displays elapsed time. Leave room around either shift.
  return {
    start: Math.max(0, start - 1),
    end: Math.min(25, end + 1),
    scroll,
    scrollLocal: scroll,
    clockChange,
  };
}

export function findCalendarOpening(
  workspace: Workspace,
  day: string,
  notBefore: number,
  duration: number,
  snap: number,
  now: number,
  reservations: Segment[],
) {
  const zone = workspace.settings.timezone;
  const midnight = Date.parse(instant(day, "00:00", zone) ?? "");
  const nextMidnight = Date.parse(
    instant(addDays(day, 1), "00:00", zone) ?? "",
  );
  const increment = snap * minute;
  for (const [from, to] of calendarWorkingWindows(day, workspace.settings).sort(
    (a, b) => a[0] - b[0],
  )) {
    let start =
      midnight +
      Math.ceil(
        (Math.max(midnight, from, notBefore, now) - midnight) / increment,
      ) *
        increment;
    for (; start < nextMidnight && start + duration <= to; start += increment) {
      if (
        !checkCalendarRange(
          workspace,
          start,
          start + duration,
          now,
          reservations,
        )
      )
        return { start, end: start + duration };
    }
  }
}
