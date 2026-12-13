"use client";

import { AdminPrefetchLink as Link } from "./prefetch";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { enAU } from "date-fns/locale";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/reui/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/reui/ui/popover";
import type { Appointment, Settings } from "@/lib/model";
import { addDays, dateLabel, dateRange } from "@/lib/time";
import { overviewRange } from "./overview-data";
import { bookingCountsQuery } from "./schedule-query";
import { useOwnerScope } from "./server-state";
import styles from "./week-at-a-glance.module.css";

type View = "week" | "month";

function monthShift(day: string, amount: number) {
  const [year, month, date] = day.split("-").map(Number);
  const last = new Date(Date.UTC(year, month + amount, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + amount, Math.min(date, last)))
    .toISOString()
    .slice(0, 10);
}

export function WeekAtAGlance({
  bookings,
  settings,
  today,
  coverage,
}: {
  bookings: Appointment[];
  settings: Settings;
  today: string;
  coverage?: { from: string; to: string };
}) {
  const [view, setView] = useState<View>("week");
  const [anchor, setAnchor] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const [pickerOpen, setPickerOpen] = useState(false);
  const day = anchor ?? today;
  const [from, to] = overviewRange(
    day,
    view === "week" ? "This week" : "This month",
  );
  const month = view === "month";
  const days = dateRange(from, to);
  const [monday, sunday] = overviewRange(from, "This week");
  const owner = useOwnerScope();
  const needsCounts = Boolean(
    coverage && (from < coverage.from || to > coverage.to),
  );
  const counts = useQuery({
    ...bookingCountsQuery(owner, from, to),
    enabled: Boolean(owner) && needsCounts,
  });
  const bookingCounts = new Map<string, number>();
  for (const item of bookings) {
    if (item.day >= from && item.day <= to) {
      bookingCounts.set(item.day, (bookingCounts.get(item.day) ?? 0) + 1);
    }
  }
  const rangeFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(settings.locale, {
        timeZone: "UTC",
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    [settings.locale],
  );
  const caption = rangeFormat.formatRange(
    new Date(from + "T12:00:00Z"),
    new Date(to + "T12:00:00Z"),
  );
  const periodLabel = month
    ? dateLabel(day, settings, { month: "long", year: "numeric" })
    : caption;

  function step(amount: number) {
    setAnchor(month ? monthShift(day, amount) : addDays(day, amount * 7));
  }

  return (
    <section
      className={"surface overview-week " + styles.panel}
      aria-labelledby="week-glance-title"
    >
      <header className={styles.header}>
        <div className={styles.heading}>
          <span className={styles.icon}>
            <CalendarDays size={22} aria-hidden="true" />
          </span>
          <div>
            <h2 id="week-glance-title">Your week at a glance</h2>
            <p aria-live="polite">{periodLabel}</p>
          </div>
        </div>
        <div className={styles.controls}>
          <div className={styles.navigation}>
            <Button
              variant="outline"
              size="icon"
              onClick={() => step(-1)}
              aria-label={"Previous " + view}
            >
              <ChevronLeft />
            </Button>
            <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={styles.range}
                  aria-label={"Choose date, " + periodLabel}
                >
                  <CalendarDays /> <span>{periodLabel}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="center"
                aria-label="Choose a date"
                className={styles.picker}
              >
                <Calendar
                  mode="single"
                  locale={enAU}
                  weekStartsOn={1}
                  defaultMonth={new Date(day + "T12:00:00")}
                  today={new Date(today + "T12:00:00")}
                  selected={new Date(day + "T12:00:00")}
                  onSelect={(date) => {
                    if (!date) return;
                    const next = format(date, "yyyy-MM-dd");
                    setAnchor(next);
                    setSelected(next);
                    setPickerOpen(false);
                  }}
                  autoFocus
                />
              </PopoverContent>
            </Popover>
            <Button
              variant="outline"
              size="icon"
              onClick={() => step(1)}
              aria-label={"Next " + view}
            >
              <ChevronRight />
            </Button>
          </div>
          <div
            className={styles.toggle}
            role="group"
            aria-label="Schedule view"
          >
            <Button
              variant="ghost"
              onClick={() => setView("week")}
              aria-pressed={!month}
            >
              <LayoutGrid /> Week
            </Button>
            <Button
              variant="ghost"
              onClick={() => setView("month")}
              aria-pressed={month}
            >
              <CalendarDays /> Month
            </Button>
          </div>
        </div>
      </header>
      {month && (
        <div className={styles.weekdays} aria-hidden="true">
          {dateRange(monday, sunday).map((date) => (
            <span key={date}>
              {dateLabel(date, settings, { weekday: "short" })}
            </span>
          ))}
        </div>
      )}
      <ul
        className={month ? styles.monthGrid : styles.weekGrid}
        aria-label={month ? "Days this month" : "Days this week"}
      >
        {days.map((date, index) => {
          const count = needsCounts
            ? (counts.data?.[date] ?? 0)
            : (bookingCounts.get(date) ?? 0);
          const waiting = needsCounts && !counts.data;
          const countLabel = waiting
            ? counts.isError
              ? "Booking count unavailable"
              : "Loading bookings"
            : count + (count === 1 ? " booking" : " bookings");
          const isToday = date === today;
          const isSelected = date === selected;
          const column =
            month && index === 0
              ? ((new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7) + 1
              : undefined;
          return (
            <li key={date} style={{ gridColumnStart: column }}>
              <Link
                className={styles.day}
                href={"/admin/calendar?day=" + date}
                prefetch={false}
                data-booked={count > 0 || undefined}
                data-selected={isSelected || undefined}
                aria-current={isToday ? "date" : undefined}
                aria-label={
                  dateLabel(date, settings, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  }) +
                  ", " +
                  countLabel +
                  (isSelected ? ", selected" : "")
                }
                onClick={() => setSelected(date)}
              >
                <span className={styles.card}>
                  {!month && (
                    <span className={styles.dayName}>
                      {dateLabel(date, settings, { weekday: "short" })}
                    </span>
                  )}
                  <time dateTime={date} className={styles.dayNumber}>
                    {Number(date.slice(-2))}
                  </time>
                  <span className={styles.count}>
                    <span>{waiting ? "–" : count}</span>
                    <span className={styles.countWord}>
                      {count === 1 ? " booking" : " bookings"}
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
