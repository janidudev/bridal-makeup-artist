"use client";
import { RenderingProfile } from "@/lib/rendering-profile";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  ArrowRight,
  CalendarDays,
  CalendarCheck,
  Clock3,
  Inbox,
  Plus,
  Wallet,
} from "lucide-react";
import { Badge, Empty, Initials } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { money, type Workspace } from "@/lib/model";
import { dateLabel, dayOf, clockOf } from "@/lib/time";
import { timetable } from "@/lib/schedule";
import { useNow } from "@/lib/use-now";
import { TodaySchedule } from "./today-schedule";
import { WeekAtAGlance } from "./week-at-a-glance";
import type { DashboardData } from "./schedule-query";
import {
  bookingActivity,
  bookedValue,
  isCountedBooking,
  overviewRange,
  periods,
  studioStatus,
  type OverviewPeriod,
} from "./overview-data";

const BookingChart = dynamic(
  () => import("./booking-chart").then((module) => module.BookingChart),
  {
    ssr: false,
    loading: () => (
      <div className="booking-chart" aria-label="Loading booking chart" />
    ),
  },
);

function PanelHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <div className="overview-panel-head">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

const datePeriods = ["Today", "This week", "This month"] as const;

export function Overview({
  workspace,
  dashboard,
}: {
  workspace: Workspace;
  dashboard?: DashboardData;
}) {
  const now = useNow();
  const [period, setPeriod] = useState<OverviewPeriod>("4 weeks");
  const [datePeriod, setDatePeriod] =
    useState<(typeof datePeriods)[number]>("This month");
  const { settings, enquiries, bookings, customers } = workspace;
  const today = dayOf(now, settings.timezone);
  const expiredHoldThrough = enquiries.reduce((latest, item) => {
    const expiry = Date.parse(item.holdUntil ?? "");
    return expiry <= now ? Math.max(latest, expiry) : latest;
  }, 0);
  const { segments } = useMemo(
    () => timetable(workspace, expiredHoldThrough),
    [workspace, expiredHoldThrough],
  );
  const open = studioStatus(workspace, now, segments);
  const hour = Number(clockOf(now, settings.timezone).slice(0, 2));
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const name = settings.artist.trim().split(/\s+/)[0];
  const upcoming = bookings
    .filter(
      (item) =>
        item.status === "Confirmed" &&
        item.start &&
        Date.parse(item.start) >= now,
    )
    .sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""));
  const scheduled = bookings.filter(isCountedBooking);
  const [from, to] = overviewRange(today, datePeriod);
  const current = scheduled.filter(
    (item) => item.day >= from && item.day <= to,
  );
  const range = "&from=" + from + "&to=" + to;
  const fresh = enquiries.filter((item) => item.status === "New");
  const metrics = [
    {
      label: "New enquiries",
      value: String(dashboard?.newEnquiries ?? fresh.length),
      detail: "Awaiting first review",
      icon: Inbox,
      href: "/admin/enquiries?status=New",
      tone: "mint",
    },
    {
      label: "Total bookings",
      value: String(current.length),
      detail: datePeriod,
      icon: CalendarDays,
      href: "/admin/bookings?scope=scheduled" + range,
      tone: "lime",
    },
    {
      label: "Booked value",
      value: money(bookedValue(workspace, from, to), settings),
      detail: datePeriod + " · Known prices",
      icon: Wallet,
      href: "/admin/bookings?scope=value" + range,
      tone: "fresh",
    },
    {
      label: "Completed appointments",
      value: String(
        current.filter((item) => item.status === "Completed").length,
      ),
      detail: datePeriod,
      icon: CalendarCheck,
      href: "/admin/bookings?status=Completed" + range,
      tone: "sage",
    },
  ];
  const chart = useMemo(
    () =>
      bookingActivity(workspace, today, period, dashboard?.activity).map(
        (point) => ({
          label: dateLabel(
            point.date,
            settings,
            point.month
              ? { month: "short" }
              : { day: "numeric", month: "short" },
          ),
          count: point.count,
        }),
      ),
    [workspace, today, period, dashboard?.activity, settings],
  );
  const breakdown = [
    {
      label: "Completed",
      count:
        dashboard?.completed ??
        bookings.filter((item) => item.status === "Completed").length,
      color: "var(--chart-completed)",
      href: "/admin/bookings?status=Completed",
    },
    {
      label: "Upcoming",
      count: dashboard?.upcoming ?? upcoming.length,
      color: "var(--chart-upcoming)",
      href: "/admin/bookings?scope=upcoming",
    },
    {
      label: "Cancelled",
      count:
        dashboard?.cancelled ??
        bookings.filter((item) => item.status === "Cancelled").length,
      color: "var(--chart-cancelled)",
      href: "/admin/bookings?status=Cancelled",
    },
  ];
  const total = breakdown.reduce((sum, row) => sum + row.count, 0);
  let cumulative = 0;
  const ring = breakdown
    .filter((row) => row.count > 0)
    .map((row) => {
      const from = cumulative;
      cumulative += (row.count / total) * 360;
      const gap =
        breakdown.filter((item) => item.count > 0).length > 1
          ? Math.min(3, (cumulative - from) / 4)
          : 0;
      return (
        row.color +
        " " +
        from +
        "deg " +
        (cumulative - gap) +
        "deg" +
        (gap
          ? ", #fff " + (cumulative - gap) + "deg " + cumulative + "deg"
          : "")
      );
    })
    .join(", ");
  const recent = enquiries
    .filter((item) => item.status === "New" || item.status === "Under review")
    .sort((a, b) => a.day.localeCompare(b.day))
    .slice(0, 5);
  return (
    <div className="studio-overview">
      <div className="overview-welcome">
        <div>
          <h1 aria-label="Overview">
            {greeting}
            {name && (
              <>
                , <em>{name}</em>
              </>
            )}
          </h1>
          <p>Here’s what’s happening with your bookings today.</p>
        </div>
        <div className="overview-shortcuts">
          <div className="overview-date">
            <CalendarDays size={15} />
            <span>
              {dateLabel(today, settings, {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
            <span className="studio-status">
              <i data-available={open === "Studio available"} />
              {open}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" asChild>
              <Link href="/admin/calendar?block=1">
                <Clock3 /> Block time
              </Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/admin/bookings/new">
                <Plus /> New booking
              </Link>
            </Button>
          </div>
        </div>
      </div>
      <div
        className="chart-periods overview-date-periods"
        role="group"
        aria-label="Dashboard date range"
      >
        {datePeriods.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={datePeriod === value}
            onClick={() => setDatePeriod(value)}
          >
            {value}
          </button>
        ))}
      </div>
      <div className="studio-metrics">
        {metrics.map(({ label, value, detail, icon: Icon, href, tone }) => (
          <Link href={href} className={"studio-metric " + tone} key={label}>
            <div className="studio-metric-label">
              <span className="metric-icon">
                <Icon size={16} />
              </span>
              <strong>{label}</strong>
              <ArrowRight className="metric-arrow" size={14} />
            </div>
            <span className="studio-metric-value tabular">{value}</span>
            <span className="studio-metric-detail">{detail}</span>
          </Link>
        ))}
      </div>
      <div className="studio-dashboard-grid">
        <section
          className="surface overview-panel"
          aria-label="Booking overview"
        >
          <PanelHeader
            title="Booking overview"
            subtitle="Bookings by appointment date"
          >
            <div
              className="chart-periods"
              role="group"
              aria-label="Booking chart period"
            >
              {periods.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={period === value}
                  onClick={() => setPeriod(value)}
                >
                  {value}
                </button>
              ))}
            </div>
          </PanelHeader>
          {chart.some((bucket) => bucket.count > 0) ? (
            <>
              <RenderingProfile id="Overview chart">
                <BookingChart data={chart} />
              </RenderingProfile>
              <div className="sr-only" id="booking-activity">
                Booking activity.{" "}
                {chart
                  .map((point) => point.label + ": " + point.count)
                  .join(", ")}
                .
              </div>
            </>
          ) : (
            <Empty
              title="No bookings in this period"
              detail="Try another period or add a booking to see activity."
            />
          )}
        </section>
        <section className="surface overview-panel">
          <PanelHeader
            title="Booking status"
            subtitle="Completed, upcoming and cancelled"
          />
          {total ? (
            <>
              <div
                className="status-chart"
                role="img"
                aria-label={
                  total +
                  " bookings. " +
                  breakdown
                    .map((row) => row.label + ": " + row.count)
                    .join(", ")
                }
                style={
                  {
                    "--ring": "conic-gradient(from -90deg, " + ring + ")",
                  } as CSSProperties
                }
              >
                <div className="status-chart-hole">
                  <strong>{total}</strong>
                  <span>Total bookings</span>
                </div>
              </div>
              <div className="status-chart-labels">
                {breakdown.map((row) => (
                  <Link key={row.label} href={row.href}>
                    <i style={{ background: row.color }} />
                    {row.label}
                    <strong>{row.count}</strong>
                  </Link>
                ))}
              </div>
            </>
          ) : (
            <Empty
              title="No bookings to show"
              detail="Confirmed and completed appointments appear here."
            />
          )}
        </section>
        <TodaySchedule
          workspace={workspace}
          today={today}
          now={now}
          segments={segments}
        />
        <WeekAtAGlance
          bookings={scheduled}
          settings={settings}
          today={today}
          coverage={dashboard}
        />
        <section className="surface overview-panel recent-panel">
          <PanelHeader
            title="Enquiries needing attention"
            subtitle="New requests and enquiries under review"
          >
            <Link href="/admin/enquiries" className="inline-link">
              View all <ArrowRight size={13} />
            </Link>
          </PanelHeader>
          {recent.length ? (
            <div>
              {recent.map((item) => {
                const customer = customers.find(
                  (row) => row.id === item.customerId,
                );
                return (
                  <Link
                    key={item.id}
                    href={"/admin/enquiries/" + item.id}
                    className="recent-enquiry"
                  >
                    <Initials name={customer?.name ?? ""} />
                    <span className="recent-enquiry-person">
                      <strong>{customer?.name ?? item.reference}</strong>
                      <small>{item.lines[0]?.name}</small>
                    </span>
                    <span className="recent-enquiry-meta">
                      <Badge status={item.status} />
                      <small>
                        {dateLabel(item.day, settings, {
                          day: "numeric",
                          month: "short",
                        })}
                      </small>
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <Empty
              title="You are up to date"
              detail="New customer requests will appear here."
            />
          )}
        </section>
      </div>
    </div>
  );
}
