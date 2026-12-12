"use client";

import { useMemo } from "react";
import { CalendarDays, Plus, UserRound } from "lucide-react";
import type { CalendarEvent } from "@/components/reui/event-calendar/event-calendar-types";
import { Badge } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { type Settings } from "@/lib/model";
import { addDays, dateLabel, dayOf, minute, timeLabel } from "@/lib/time";
import { CalendarEventMenu } from "./calendar-event-menu";
import {
  agendaDays,
  eventLabels,
  logistics,
  type StudioEvent,
} from "./calendar-data";

export function CalendarAgenda({
  date,
  events,
  settings,
  onOpen,
  onBook,
}: {
  date: Date;
  events: CalendarEvent<StudioEvent>[];
  settings: Settings;
  onOpen: (event: StudioEvent) => void;
  onBook: (day: string) => void;
}) {
  const zone = settings.timezone;
  const first = dayOf(date, zone);
  const last = addDays(first, agendaDays - 1);
  const groups = useMemo(() => {
    const result = new Map<string, CalendarEvent<StudioEvent>[]>();
    const sorted = events.toSorted(
      (a, b) => a.start.getTime() - b.start.getTime(),
    );
    for (const event of sorted) {
      let day = dayOf(event.start, zone);
      const end = dayOf(event.end.getTime() - 1, zone);
      if (day < first) day = first;
      for (; day <= last && day <= end; day = addDays(day, 1)) {
        const bucket = result.get(day) ?? [];
        bucket.push(event);
        result.set(day, bucket);
      }
    }
    return [...result.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [events, first, last, zone]);

  const formatTime = (event: CalendarEvent<StudioEvent>) =>
    event.allDay
      ? "All day"
      : timeLabel(event.start.getTime(), settings) +
        " to " +
        timeLabel(event.end.getTime(), settings);

  return (
    <div
      className="studio-agenda"
      data-slot="event-calendar-content"
      data-view="agenda"
    >
      {groups.length === 0 && (
        <div className="agenda-empty">
          <CalendarDays size={24} aria-hidden="true" />
          <h2>No events in this period</h2>
          <p>Choose another date or add a booking to the calendar.</p>
          <Button variant="outline" onClick={() => onBook(first)}>
            <Plus /> New booking
          </Button>
        </div>
      )}
      {groups.map(([day, rows]) => {
        const main = rows.filter((event) => !logistics.has(event.data!.kind));
        const bookingCount = main.filter(
          ({ data }) => data!.kind === "appointment",
        ).length;
        const bookedMinutes = main.reduce(
          (sum, event) =>
            event.data!.kind === "appointment"
              ? sum +
                Math.round(
                  (event.end.getTime() - event.start.getTime()) / minute,
                )
              : sum,
          0,
        );
        const label = dateLabel(day, settings, {
          day: "numeric",
          month: "short",
          year: "numeric",
        });
        const dayName = dateLabel(day, settings, { weekday: "long" });
        const shortDay = dateLabel(day, settings, { weekday: "short" });
        const tileDate = dateLabel(day, settings, {
          day: "numeric",
          month: "short",
        });
        const related = new Map<string, CalendarEvent<StudioEvent>[]>();
        for (const event of rows) {
          if (!logistics.has(event.data!.kind)) continue;
          const id = event.data!.appointment!.id;
          const phases = related.get(id) ?? [];
          phases.push(event);
          related.set(id, phases);
        }
        const mainIds = new Set(main.map(({ data }) => data!.appointment?.id));
        const standalone = rows.filter(
          (event) =>
            logistics.has(event.data!.kind) &&
            !mainIds.has(event.data!.appointment?.id),
        );
        return (
          <section
            key={day}
            className="agenda-day"
            aria-label={dayName + ", " + label}
            data-slot="event-calendar-agenda-day"
          >
            <header className="agenda-date">
              <div>
                <h2>{shortDay}</h2>
                <time dateTime={day}>{tileDate}</time>
              </div>
              <span>
                {bookingCount} {bookingCount === 1 ? "booking" : "bookings"}
                {bookedMinutes > 0 &&
                  ` · ${Math.floor(bookedMinutes / 60)}h ${bookedMinutes % 60}m`}
              </span>
              <button
                type="button"
                aria-label={`New booking on ${label}`}
                title="New booking"
                onClick={() => onBook(day)}
              >
                <Plus size={17} aria-hidden="true" />
              </button>
            </header>
            {main.map((event) => {
              const data = event.data!;
              const phases = related.get(data.appointment?.id ?? "");
              return (
                <div
                  key={event.id}
                  className="agenda-entry"
                  data-kind={data.kind}
                >
                  <button
                    type="button"
                    className="agenda-row studio-event-chip"
                    onClick={() => onOpen(data)}
                  >
                    <span className="studio-event-time">
                      {formatTime(event)}
                    </span>
                    <span className="agenda-client">
                      <span className="agenda-customer-icon">
                        <UserRound aria-hidden="true" size={16} />
                      </span>
                      <span className="agenda-client-copy">
                        <strong>{event.title}</strong>
                        {(data.service || data.location) && (
                          <small>
                            {[data.service, data.location]
                              .filter(Boolean)
                              .join(" \u00b7 ")}
                          </small>
                        )}
                      </span>
                    </span>
                    {data.appointment && (
                      <Badge
                        status={
                          data.kind === "hold"
                            ? "Held"
                            : data.appointment.status
                        }
                      />
                    )}
                  </button>
                  <CalendarEventMenu
                    event={data}
                    onOpen={() => onOpen(data)}
                    className="agenda-menu"
                  />
                  {phases && (
                    <details className="agenda-operations">
                      <summary>
                        {phases.length}{" "}
                        {phases.length === 1
                          ? "schedule segment"
                          : "schedule segments"}{" "}
                        <span className="sr-only">for {event.title}</span>
                      </summary>
                      <ul>
                        {phases.map((phase) => (
                          <li key={phase.id} data-kind={phase.data!.kind}>
                            <button
                              type="button"
                              onClick={() => onOpen(phase.data!)}
                            >
                              <span
                                data-kind={phase.data!.kind}
                                className="agenda-phase-dot"
                              />
                              <span className="studio-event-time">
                                {formatTime(phase)}
                              </span>
                              <strong>{phase.title}</strong>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              );
            })}
            {standalone.map((event) => (
              <button
                className="agenda-standalone"
                data-kind={event.data!.kind}
                type="button"
                key={event.id}
                onClick={() => onOpen(event.data!)}
              >
                <span
                  data-kind={event.data!.kind}
                  className="agenda-phase-dot"
                />
                <span className="studio-event-time">{formatTime(event)}</span>
                <strong>{eventLabels[event.data!.kind]}</strong>
                <span>{event.data!.customer}</span>
              </button>
            ))}
          </section>
        );
      })}
    </div>
  );
}
