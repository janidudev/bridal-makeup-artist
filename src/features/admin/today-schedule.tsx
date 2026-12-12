"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Car,
  Check,
  Clock3,
  Ellipsis,
  Package,
  Plus,
  Scissors,
  UserRound,
} from "lucide-react";
import { Empty, Loading } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/reui/ui/dropdown-menu";
import type { Workspace } from "@/lib/model";
import { calendarWorkingWindows, type Segment } from "@/lib/schedule";
import { dateLabel, dayOf, minute, timeLabel } from "@/lib/time";
import { studioDaySchedule } from "./overview-data";
import styles from "./today-schedule.module.css";

const icons = {
  open: Scissors,
  service: UserRound,
  packing: Package,
  travel: Car,
};
const newBooking = "/admin/bookings/new";

export function TodayScheduleFallback({ error }: { error?: string }) {
  if (error) {
    return (
      <section
        className={"surface " + styles.panel}
        aria-label="Today's schedule"
      >
        <Loading error={error} />
      </section>
    );
  }
  return (
    <section
      className={"surface " + styles.panel}
      aria-busy="true"
      aria-label="Today's schedule"
    >
      <div role="status" className="sr-only">
        Loading today&apos;s schedule
      </div>
      <div className={styles.header}>
        <h2>Today&rsquo;s schedule</h2>
      </div>
      <ol className={styles.timeline} aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <li key={index} className={styles.row}>
            <span className={styles.marker} />
            <span className={styles.skeletonTime} />
            <span className={styles.skeletonCard} />
          </li>
        ))}
      </ol>
    </section>
  );
}

export function TodaySchedule({
  workspace,
  today,
  now,
  segments,
}: {
  workspace: Workspace;
  today: string;
  now: number;
  segments: Segment[];
}) {
  const { settings, bookings, enquiries, customers } = workspace;
  const rows = studioDaySchedule(workspace, today, segments);
  const count = rows.filter(
    (row) =>
      row.kind === "service" &&
      bookings.some((booking) => booking.id === row.itemId),
  ).length;
  const working = calendarWorkingWindows(today, settings, false).some(
    ([from, to]) =>
      dayOf(from, settings.timezone) === today ||
      dayOf(to - 1, settings.timezone) === today,
  );
  const formattedDay = dateLabel(today, settings, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return (
    <section
      className={"surface schedule-panel " + styles.panel}
      aria-labelledby="today-schedule-title"
    >
      <header className={styles.header}>
        <div className={styles.heading}>
          <span className={styles.headerIcon}>
            <CalendarDays size={22} aria-hidden="true" />
          </span>
          <div>
            <h2 id="today-schedule-title">Today&rsquo;s schedule</h2>
            <p>
              {count} {count === 1 ? "appointment" : "appointments"} &middot;{" "}
              <time dateTime={today}>{formattedDay}</time>
            </p>
          </div>
        </div>
        <div className={styles.actions}>
          <Button variant="outline" asChild>
            <Link href="/admin/calendar">
              <CalendarDays /> View calendar
            </Link>
          </Button>
          <Button asChild>
            <Link href={newBooking}>
              <Plus /> New booking
            </Link>
          </Button>
        </div>
      </header>
      {!rows.length && (
        <Empty
          title={working ? "No appointments today" : "Studio closed today"}
          detail={
            working
              ? "No open windows are shown for today."
              : "View the calendar to see upcoming working days."
          }
        />
      )}
      {rows.length > 0 && !count && (
        <p className={styles.note}>No appointments scheduled today.</p>
      )}
      {rows.length > 0 && (
        <ol className={styles.timeline}>
          {rows.map((row) => {
            const booking = bookings.find((item) => item.id === row.itemId);
            const item =
              booking ?? enquiries.find((entry) => entry.id === row.itemId);
            const customer = customers.find(
              (entry) => entry.id === item?.customerId,
            );
            const open = row.kind === "open";
            const service = row.kind === "service";
            const phase =
              row.end <= now
                ? "past"
                : row.start <= now
                  ? "current"
                  : "upcoming";
            const interval = settings.interval * minute;
            const nextStart =
              row.start +
              Math.max(0, Math.ceil((now - row.start) / interval)) * interval;
            const bookable = open && nextStart + interval <= row.end;
            const href = item
              ? "/admin/" + (booking ? "bookings/" : "enquiries/") + item.id
              : bookable
                ? newBooking +
                  "?" +
                  new URLSearchParams({
                    day: today,
                    start: new Date(nextStart).toISOString(),
                    windowStart: new Date(row.start).toISOString(),
                    windowEnd: new Date(row.end).toISOString(),
                  })
                : undefined;
            const title = service ? (customer?.name ?? row.title) : row.title;
            const detail =
              service && item
                ? row.title +
                  " \u00b7 " +
                  (item.location === "Salon" ? "Studio" : item.location)
                : open
                  ? bookable
                    ? "Check service and travel fit"
                    : phase === "past"
                      ? "Earlier today"
                      : "Too little time left to book"
                  : customer?.name;
            const status = open
              ? "Open"
              : service && item
                ? booking
                  ? item.status
                  : "Held"
                : "Reserved";
            const Icon = icons[row.kind as keyof typeof icons] ?? Clock3;
            const from = timeLabel(row.start, settings);
            const to = timeLabel(row.end, settings);
            const summary = (
              <>
                <span className={styles.rowIcon}>
                  <Icon size={19} aria-hidden="true" />
                </span>
                <span className={styles.description}>
                  <strong>{title}</strong>
                  {detail && <small>{detail}</small>}
                </span>
                <span className={styles.badge} data-status={status}>
                  {open && <i aria-hidden="true" />}
                  {(status === "Confirmed" || status === "Completed") && (
                    <Check size={13} aria-hidden="true" />
                  )}
                  {status}
                </span>
              </>
            );
            return (
              <li
                className={styles.row}
                data-phase={phase}
                data-kind={row.kind}
                key={row.id}
              >
                <span className={styles.marker}>
                  <span className="sr-only">
                    {phase === "current"
                      ? "In progress"
                      : phase === "past"
                        ? "Past"
                        : "Upcoming"}
                  </span>
                </span>
                <span className={styles.times}>
                  <time dateTime={new Date(row.start).toISOString()}>
                    {from}
                  </time>
                  <time dateTime={new Date(row.end).toISOString()}>{to}</time>
                </span>
                <div className={styles.card}>
                  {href ? (
                    <Link
                      className={styles.summary}
                      href={href}
                      aria-label={
                        open
                          ? "Book open time, " + from + " to " + to
                          : undefined
                      }
                    >
                      {summary}
                    </Link>
                  ) : (
                    <div className={styles.summary}>{summary}</div>
                  )}
                  {item && href && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="outline"
                          size="icon"
                          className={styles.more}
                          aria-label={
                            "Actions for " +
                            title +
                            " at " +
                            from +
                            (!service && customer ? ", " + customer.name : "")
                          }
                        >
                          <Ellipsis size={19} />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent className={styles.menu} align="end">
                        <DropdownMenuItem asChild>
                          <Link href={href}>
                            {booking ? "View booking" : "View enquiry"}
                          </Link>
                        </DropdownMenuItem>
                        {booking?.status === "Confirmed" && (
                          <>
                            <DropdownMenuItem asChild>
                              <Link href={href + "#appointment"}>
                                Edit or reschedule
                              </Link>
                            </DropdownMenuItem>
                            {customer?.email && (
                              <DropdownMenuItem asChild>
                                <a href={"mailto:" + customer.email}>
                                  Email customer
                                </a>
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem variant="destructive" asChild>
                              <Link href={href + "?action=cancel"}>
                                Cancel booking
                              </Link>
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <footer className={styles.footer}>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/admin/customers/new">
            <Plus /> Add customer
          </Link>
        </Button>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/book">
            Open enquiry form <ArrowRight />
          </Link>
        </Button>
      </footer>
    </section>
  );
}
