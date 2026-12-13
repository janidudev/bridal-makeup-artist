import type { EventCalendarProposedUpdate } from "@/components/reui/event-calendar/event-calendar-types";
import { saveBooking } from "@/lib/commands";
import { DomainError } from "@/lib/domain-error";
import { minutesOf, type Appointment, type Workspace } from "@/lib/model";
import { evaluate, type timetable } from "@/lib/schedule";
import { addDays, clockOf, dayOf, localInstants, minute } from "@/lib/time";
import type { StudioEvent } from "./calendar-data";

export function calendarBookingChange(
  workspace: Workspace,
  update: EventCalendarProposedUpdate<StudioEvent>,
): Appointment {
  const original = update.event.data?.appointment;
  if (!original || update.allDay)
    throw new DomainError("Choose a time for a confirmed booking.");
  return planBookingMove(workspace, original.id, {
    originalStart: original.start,
    originalReadyBy: original.readyBy,
    originalMinutes: minutesOf(original),
    start: update.start.toISOString(),
    end: update.end.toISOString(),
    resize: update.source === "resize-start" || update.source === "resize-end",
  });
}

export function planBookingMove(
  workspace: Workspace,
  id: string,
  change: {
    originalStart?: string;
    originalReadyBy?: string;
    originalMinutes: number;
    start: string;
    end: string;
    resize: boolean;
  },
): Appointment {
  const latest = workspace.bookings.find((item) => item.id === id);
  if (!latest?.start || latest.status !== "Confirmed")
    throw new DomainError("Choose a time for a confirmed booking.");
  if (
    latest.start !== change.originalStart ||
    latest.readyBy !== change.originalReadyBy ||
    minutesOf(latest) !== change.originalMinutes
  )
    throw new DomainError(
      "This booking changed. Open its latest details and try again.",
    );

  const zone = workspace.settings.timezone;
  const start = change.start;
  const day = dayOf(start, zone);
  let duration = latest.duration;
  if (change.resize) {
    duration = Math.round(
      (Date.parse(change.end) - Date.parse(change.start)) / minute,
    );
    const minimum = minutesOf({ ...latest, duration: undefined });
    if (duration < minimum)
      throw new DomainError(
        `Allow at least ${minimum} minutes for these services.`,
      );
    if (duration > 1440)
      throw new DomainError("A booking can be at most 24 hours long.");
  }
  let readyBy = latest.readyBy;
  if (readyBy && day !== dayOf(latest.start, zone)) {
    const dayDifference = Math.round(
      (Date.parse(day + "T00:00:00Z") -
        Date.parse(dayOf(latest.start, zone) + "T00:00:00Z")) /
        86_400_000,
    );
    const target = addDays(dayOf(readyBy, zone), dayDifference);
    const matches = localInstants(target, clockOf(readyBy, zone), zone);
    if (matches.length !== 1)
      throw new DomainError(
        "The ready-by time is affected by a clock change. Set it in the booking editor.",
      );
    readyBy = new Date(matches[0]).toISOString();
  }
  return {
    ...latest,
    start,
    day: readyBy ? dayOf(readyBy, zone) : day,
    readyBy,
    duration,
  };
}

export function previewBookingChange(
  workspace: Workspace,
  update: EventCalendarProposedUpdate<StudioEvent>,
  calendarPreview?: ReturnType<typeof timetable>,
) {
  try {
    const item = calendarBookingChange(workspace, update);
    const result = evaluate(workspace, item, {
      exclude: item.id,
      calendarPreview,
    });
    return result.ok ? undefined : result.reason;
  } catch (error) {
    return error instanceof Error ? error.message : "This time is unavailable.";
  }
}

export function commitBookingChange(
  workspace: Workspace,
  update: EventCalendarProposedUpdate<StudioEvent>,
) {
  return saveBooking(workspace, calendarBookingChange(workspace, update));
}
