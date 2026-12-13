import "server-only";
import { findCalendarOpening } from "@/features/admin/calendar-data";
import { timetable } from "@/lib/schedule";
import { addDays, dayOf, minute } from "@/lib/time";
import {
  type DashboardData,
  calendarWindow,
} from "@/features/admin/schedule-query";
import { initialWorkspace } from "@/lib/backend/repository";
import { sql } from "@/lib/backend/server";
import type { Workspace } from "@/lib/model";

export async function readScheduleWindow(month?: string, editor = false) {
  const db = sql();
  const calendar = month ? calendarWindow(month) : undefined;
  const [row] = await db<
    {
      settings: Workspace["settings"] | null;
      from: string;
      to: string;
      bookings: Workspace["bookings"];
      enquiries: Workspace["enquiries"];
      customers: Workspace["customers"];
      blocks: Workspace["blocks"];
    }[]
  >`
    with config as (
      select (select settings from studio.business where id=1) as settings
    ), local as (
      select settings, coalesce(settings->>'timezone','Australia/Sydney') as zone,
        (now() at time zone coalesce(settings->>'timezone','Australia/Sydney'))::date as today
      from config
    ), dates as (
      select settings, zone,
        coalesce(${calendar?.from ?? null}::date, date_trunc('month',today)::date-7) as day_from,
        coalesce(${calendar?.to ?? null}::date, (date_trunc('month',today)+interval '1 month')::date+7) as day_to
      from local
    ), bounds as (
      select *, day_from::timestamp at time zone zone as starts,
        day_to::timestamp at time zone zone as finishes
      from dates
    ), scheduled as not materialized (
      select id, starts_at from studio.appointments
      where status in ('Confirmed','Completed') or
        (hold_until>now() and status not in ('Accepted','Declined','Cancelled'))
    ), ids as (
      select id from studio.appointments,bounds
        where starts_at>=starts and starts_at<finishes
          and (not ${editor} or status in ('Confirmed','Completed')
            or (hold_until>now() and status not in ('Accepted','Declined','Cancelled')))
      union
      select appointment_id from studio.reservations,bounds
        where during && tstzrange(starts,finishes,'[)') and (expires_at is null or expires_at>now())
      union
      select id from (
        select id from scheduled,bounds where starts_at<starts order by starts_at desc,id limit 2
      ) previous
      union
      select id from (
        select id from scheduled,bounds where starts_at>=finishes order by starts_at,id limit 2
      ) following
      union
      select id from (
        select id from studio.appointments
        where ${!calendar} and kind='enquiries' and status in ('New','Under review')
        order by data->>'day',position,id limit 5
      ) recent
    ), selected as (
      select a.kind,a.customer_id,a.position,
        case when ${editor}
          then a.data - 'photos' - 'quote' - 'activity' - 'notes' - 'requirements'
          when ${Boolean(calendar)}
          then a.data - 'photos' - 'quote'
          else a.data - 'photos' - 'quote' - 'activity'
        end as data
      from ids join studio.appointments a using(id)
    )
    select settings, to_char(day_from,'YYYY-MM-DD') as "from",
      to_char(day_to-1,'YYYY-MM-DD') as "to",
      coalesce((select jsonb_agg(data order by position) from selected where kind='bookings'),'[]') as bookings,
      coalesce((select jsonb_agg(data order by position) from selected where kind='enquiries'),'[]') as enquiries,
      coalesce((select jsonb_agg(c.data-'preferences'-'requirements'-'notes') from studio.customers c
        where not ${editor} and c.id in (select customer_id from selected)),'[]') as customers,
      coalesce((select jsonb_agg(data) from studio.blocks
        where during && tstzrange(starts,finishes,'[)')),'[]') as blocks
    from bounds`;
  const defaults = initialWorkspace();
  return {
    workspace: {
      ...defaults,
      settings: row.settings ?? defaults.settings,
      bookings: row.bookings,
      enquiries: row.enquiries,
      customers: row.customers,
      blocks: row.blocks,
    },
    from: row.from,
    to: row.to,
  };
}

export async function readDashboard(): Promise<DashboardData> {
  const [schedule, [summary]] = await Promise.all([
    readScheduleWindow(),
    sql()<Omit<DashboardData, "workspace" | "from" | "to">[]>`
      with local as (
        select (now() at time zone coalesce(
          (select settings->>'timezone' from studio.business where id=1),
          'Australia/Sydney'))::date as today
      ), daily as (
        select data->>'day' as day,count(*)::integer as total
        from studio.appointments,local
        where kind='bookings' and status<>'Cancelled'
          and data->>'day'>=to_char(date_trunc('month',today)-interval '5 months','YYYY-MM-DD')
          and data->>'day'<=to_char(greatest(today+14, date_trunc('month',today)+interval '1 month'-interval '1 day'),'YYYY-MM-DD')
        group by 1
      )
      select count(*) filter (where kind='enquiries' and status='New')::integer as "newEnquiries",
        count(*) filter (where kind='bookings' and status='Completed')::integer as completed,
        count(*) filter (where kind='bookings' and status='Confirmed' and starts_at>=now())::integer as upcoming,
        count(*) filter (where kind='bookings' and status='Cancelled')::integer as cancelled,
        coalesce((select jsonb_object_agg(day,total) from daily),'{}') as activity
      from studio.appointments`,
  ]);
  return { ...schedule, ...summary };
}

export async function readBookingCounts(from: string, to: string) {
  const rows = await sql()<{ day: string; total: number }[]>`
    select data->>'day' as day, count(*)::integer as total
    from studio.appointments
    where kind='bookings' and status in ('Confirmed','Completed')
      and data->>'day'>=${from} and data->>'day'<=${to}
    group by 1`;
  return Object.fromEntries(rows.map(({ day, total }) => [day, total]));
}

export async function readNextCalendarOpening(
  after: number,
  duration: number,
  snap: number,
) {
  const now = Date.now();
  const { workspace } = await readScheduleWindow(undefined, true);
  const { timezone, horizonDays } = workspace.settings;
  const first = dayOf(Math.max(now, after), timezone);
  const last = addDays(dayOf(now, timezone), horizonDays);
  let month = "";
  let active = workspace;
  let segments: ReturnType<typeof timetable>["segments"] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) {
    if (day.slice(0, 7) !== month) {
      month = day.slice(0, 7);
      active = (await readScheduleWindow(month, true)).workspace;
      segments = timetable(active, now).segments;
    }
    const opening = findCalendarOpening(
      active,
      day,
      after,
      duration * minute,
      snap,
      now,
      segments,
    );
    if (opening) return opening;
  }
  return null;
}
