"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Appointment, Workspace } from "@/lib/model";
import { monthAvailability, type AvailabilityState } from "@/lib/schedule";
import { addDays, dateLabel, dayOf } from "@/lib/time";
import { useAvailabilityQuery, useMonthPrefetch } from "./slot-query";

const labels: Record<AvailabilityState, string> = {
  available: "Available",
  limited: "Limited",
  full: "Fully booked",
  unavailable: "Unavailable",
  review: "Needs review",
};
function moveMonth(month: string, amount: number) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + amount, 1))
    .toISOString()
    .slice(0, 10);
}

export function AvailabilityCalendar({
  workspace,
  item,
  quantities,
  bridal,
  readyTime,
  now,
  onSelect,
  preliminary = false,
}: {
  workspace: Workspace;
  item: Appointment;
  quantities: Record<string, number>;
  bridal: boolean;
  readyTime: string;
  now: number;
  onSelect: (day: string) => void;
  preliminary?: boolean;
}) {
  const settings = workspace.settings;
  const today = dayOf(now, settings.timezone);
  const max = addDays(today, settings.horizonDays);
  const [browsed, setBrowsed] = useState<{ month: string; selected: string }>();
  const first =
    browsed?.selected === item.day
      ? browsed.month
      : (item.day || today).slice(0, 7) + "-01";
  const browse = (month: string) => setBrowsed({ month, selected: item.day });
  const next = moveMonth(first, 1);
  const previous = moveMonth(first, -1);
  const end = addDays(next, -1);
  const count = Number(end.slice(-2));
  const offset = (new Date(first + "T12:00:00Z").getUTCDay() + 6) % 7;
  const input = {
    quantities,
    day: first,
    location: item.location,
    address: item.address,
    month: true,
    preliminary: preliminary ? true : undefined,
    readyTime: readyTime || undefined,
  } as const;
  const query = useAvailabilityQuery<{
    days: Record<string, AvailabilityState>;
  }>(input, true);
  const prefetch = useMonthPrefetch();
  const warm = (month: string) => {
    if (month <= max && moveMonth(month, 1) > today)
      void prefetch({ ...input, day: month });
  };
  const local = useMemo(
    () =>
      query.online
        ? undefined
        : monthAvailability(workspace, item, first, now, bridal, readyTime),
    [query.online, workspace, item, first, now, bridal, readyTime],
  );
  const states = query.data?.days ?? local;
  return (
    <section
      className="public-availability"
      aria-label="Appointment availability"
    >
      <div className="public-availability-heading">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label="Previous month"
          disabled={first <= today}
          onPointerEnter={() => warm(previous)}
          onFocus={() => warm(previous)}
          onClick={() => browse(previous)}
        >
          <ChevronLeft />
        </Button>
        <h3 aria-live="polite">
          {dateLabel(first, settings, { month: "long", year: "numeric" })}
        </h3>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label="Next month"
          disabled={next > max}
          onPointerEnter={() => warm(next)}
          onFocus={() => warm(next)}
          onClick={() => browse(next)}
        >
          <ChevronRight />
        </Button>
      </div>
      {bridal && !readyTime && (
        <p className="muted small">
          Enter your ready-by time to check which dates fit.
        </p>
      )}
      {(query.pending || query.refreshing) && (
        <p className="muted small" role="status">
          {query.refreshing ? "Updating availability…" : "Checking dates…"}
        </p>
      )}
      {query.error && (
        <p className="muted small" role="status">
          {query.error} Select a date to check its times separately.
        </p>
      )}
      {preliminary && (
        <p className="muted small">
          General studio availability. We’ll check your exact options after you
          select services and a location.
        </p>
      )}
      <div
        className="public-availability-grid"
        key={first}
        onKeyDown={(event) => {
          if (!(event.target instanceof HTMLButtonElement)) return;
          const offsets: Record<string, number> = {
            ArrowLeft: -1,
            ArrowRight: 1,
            ArrowUp: -7,
            ArrowDown: 7,
          };
          const offset = offsets[event.key];
          const day = event.target.dataset.date;
          if (!offset || !day) return;
          event.preventDefault();
          event.currentTarget
            .querySelector<HTMLButtonElement>(
              '[data-date="' + addDays(day, offset) + '"]:not(:disabled)',
            )
            ?.focus();
        }}
      >
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
          <span key={day} aria-hidden="true">
            {day}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={"blank-" + i} aria-hidden="true" />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const day = addDays(first, i);
          const state = states?.[day];
          return (
            <button
              key={day}
              type="button"
              aria-pressed={day === item.day}
              aria-label={
                dateLabel(day, settings) + (state ? ", " + labels[state] : "")
              }
              data-state={state}
              data-date={day}
              disabled={day < today || day > max}
              onClick={() => {
                setBrowsed(undefined);
                onSelect(day);
              }}
            >
              {i + 1}
              {state && (
                <span className="public-availability-dot" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
      <ul className="public-availability-legend">
        {Object.entries(labels).map(([state, label]) => (
          <li key={state} data-state={state}>
            <span aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}
