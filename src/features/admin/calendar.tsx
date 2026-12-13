"use client";
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { appointmentDetailQuery } from "./appointment-query";
import { useOwnerScope } from "./server-state";
import { useSearchParams } from "next/navigation";
import { enAU } from "date-fns/locale";
import {
  Ban,
  Car,
  Check,
  Package,
  CalendarClock,
  ChevronDown,
  Clock3,
  Plus,
  Settings2,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { BlockEditor } from "./block-editor";
import { Empty, Loading, PageHeader } from "@/components/shared";
import { api } from "@/lib/http-client";
import { configurationQuery } from "./configuration-query";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/reui/ui/popover";
import {
  EventCalendar,
  type EventCalendarApi,
  type EventCalendarRenderEventProps,
} from "@/components/reui/event-calendar/event-calendar";
import type {
  EventCalendarOccurrence,
  EventCalendarProposedUpdate,
} from "@/components/reui/event-calendar/event-calendar-types";
import { EventCalendarContent } from "@/components/reui/event-calendar/event-calendar-content";
import {
  EventCalendarDatePicker,
  EventCalendarNav,
  EventCalendarNavNext,
  EventCalendarNavPrev,
  EventCalendarNavToday,
  EventCalendarTitle,
} from "@/components/reui/event-calendar/event-calendar-nav";
import { minutesOf } from "@/lib/model";
import type {
  Appointment,
  Block,
  CalendarPreferences,
  Settings,
  Workspace,
} from "@/lib/model";
import {
  calendarWorkingWindows,
  checkCalendarRange,
  timetable,
} from "@/lib/schedule";
import {
  addDays,
  dateLabel,
  dayOf,
  instant,
  minute,
  timeLabel,
} from "@/lib/time";
import { useExpiredHoldThrough } from "@/lib/use-expired-holds";
import {
  agendaDays,
  calendarEvents,
  defaults,
  eventLabels,
  findCalendarOpening,
  logistics,
  visibleHours,
  zonedDayLength,
  type EventKind,
  type StudioEvent,
} from "./calendar-data";
import {
  AppointmentSheet,
  BookingChangeDialog,
  CalendarBookingDrawer,
  CalendarSettings,
  SlotActions,
  type SelectedRange,
} from "./calendar-panels";
import { CalendarEventMenu } from "./calendar-event-menu";
import { CalendarAgenda } from "./calendar-agenda";
import { previewBookingChange } from "./calendar-booking";
import "./calendar.css";

const narrow = () => window.matchMedia("(max-width: 650px)");
function subscribeWidth(listener: () => void) {
  const media = narrow();
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
const desktopViews = ["day", "week", "month", "agenda"] as const;
const viewLabels = {
  day: "Day",
  week: "Week",
  month: "Month",
  agenda: "Agenda",
};
const filterOptions: [EventKind, string][] = [
  ["appointment", "Appointments"],
  ["enquiry", "Pending enquiries"],
  ["hold", "Temporary holds"],
  ["travel", "Travel and traffic"],
  ["prep", "Preparation and setup"],
  ["packing", "Packing and buffers"],
  ["blocked", "Blocks and breaks"],
  ["cancelled", "Cancelled bookings"],
];
const shortTitles: Partial<Record<EventKind, string>> = {
  packing: "Packing",
  traffic: "Traffic",
};
const filterGroup = (kind: EventKind) => {
  if (kind === "traffic") return "travel";
  if (kind === "setup") return "prep";
  if (kind === "personal" || kind === "break") return "blocked";
  return kind;
};
function chronologicalOrder(
  left: EventCalendarOccurrence<StudioEvent>,
  right: EventCalendarOccurrence<StudioEvent>,
) {
  return (
    left.start.getTime() - right.start.getTime() ||
    left.end.getTime() - right.end.getTime() ||
    left.key.localeCompare(right.key)
  );
}
function chip(
  { occurrence, segment, view }: EventCalendarRenderEventProps<StudioEvent>,
  settings: Settings,
) {
  const data = occurrence.event.data;
  if (!data) return null;
  const busy = logistics.has(data.kind);
  const timeline = view === "day" || view === "week";
  const minutes =
    (segment.endMin ?? 0) - (segment.startMin ?? 0) ||
    (occurrence.end.getTime() - occurrence.start.getTime()) / minute;
  const time = occurrence.allDay
    ? "All day"
    : timeLabel(occurrence.start.getTime(), settings);
  const visibleMinutes =
    segment.endMin === undefined
      ? minutes
      : segment.endMin - (segment.startMin ?? 0);
  const short = timeline && !occurrence.allDay && visibleMinutes < 22;
  const details = [data.service, view === "day" ? data.location : undefined]
    .filter(Boolean)
    .join(" \u00b7 ");
  const Icon =
    data.kind === "travel" ? Car : data.kind === "packing" ? Package : Clock3;
  const status = data.kind === "hold" ? "Held" : data.appointment?.status;
  return (
    <div
      className="studio-event-chip"
      data-kind={data.kind}
      data-status={status}
      data-presentation={timeline ? view : "month"}
      data-short={short}
      data-logistics={busy || undefined}
    >
      <span className="studio-event-first">
        {(busy || short) && <Icon aria-hidden="true" size={13} />}
        <strong>
          {short
            ? (shortTitles[data.kind] ?? occurrence.event.title)
            : occurrence.event.title}
        </strong>
      </span>
      {timeline && !busy && visibleMinutes >= 42 && details && (
        <span className="studio-event-meta">{details}</span>
      )}
      <span className="studio-event-time">
        {timeline && !short && !busy && <Clock3 aria-hidden="true" size={12} />}
        {time}
        {timeline && minutes >= 22 && !occurrence.allDay && (
          <span className="studio-event-end">
            {" "}
            to {timeLabel(occurrence.end.getTime(), settings)}
          </span>
        )}
      </span>
      {view === "day" && !busy && status && visibleMinutes >= 42 && (
        <span className="calendar-chip-status">
          {["Confirmed", "Completed"].includes(status) && (
            <Check aria-hidden="true" size={12} />
          )}{" "}
          {status}
        </span>
      )}
    </div>
  );
}

type CalendarProps = {
  workspace: Workspace;
  onSelectedDay?: (day: string) => void;
  onPeriodIntent?: (day: string) => void;
  loadingRange?: boolean;
  rangeError?: string;
};

export function CalendarSurface(
  props: Omit<CalendarProps, "workspace"> & { workspace?: Workspace },
) {
  return props.workspace ? (
    <CalendarPage {...props} workspace={props.workspace} />
  ) : (
    <Loading error={props.rangeError} />
  );
}

export function CalendarPage({
  workspace,
  onSelectedDay,
  onPeriodIntent,
  loadingRange,
  rangeError,
}: CalendarProps) {
  const search = useSearchParams();
  const stored = useMemo(
    () => ({ ...defaults, ...workspace.settings.calendar }),
    [workspace.settings.calendar],
  );
  const snap = stored.snap ?? 15;
  const defaultDuration = (stored.defaultDuration ?? 60) * minute;
  const mobile = useSyncExternalStore(
    subscribeWidth,
    () => narrow().matches,
    () => false,
  );
  const [linkedDate] = useState(() => {
    const day = search.get("day");
    return day ? instant(day, "12:00", workspace.settings.timezone) : undefined;
  });
  const [selectedView, setView] = useState<CalendarPreferences["view"]>();
  const preferredView =
    linkedDate || (mobile && stored.view === "week") ? "day" : stored.view;
  const view = selectedView ?? preferredView;
  const [date, setDate] = useState(() => new Date(linkedDate ?? Date.now()));
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [segmentsOpen, setSegmentsOpen] = useState(false);
  const [override, setOverride] = useState<Partial<Record<EventKind, boolean>>>(
    {},
  );
  const [selected, setSelected] = useState<SelectedRange>();
  const [booking, setBooking] = useState<
    SelectedRange & { copy?: Appointment }
  >();
  const [change, setChange] =
    useState<EventCalendarProposedUpdate<StudioEvent>>();
  const [block, setBlock] = useState<Partial<Block> | undefined>(() =>
    search.get("block") ? {} : undefined,
  );
  const [detail, setDetail] = useState<StudioEvent>();
  const owner = useOwnerScope();
  const calendar = useRef<EventCalendarApi<StudioEvent> | null>(null);
  const settings = useMemo(
    () => ({
      ...workspace.settings,
      timeFormat: stored.timeFormat ?? workspace.settings.timeFormat,
    }),
    [stored.timeFormat, workspace.settings],
  );
  const zone = settings.timezone;
  function selectDate(value: Date) {
    setDate(value);
    onSelectedDay?.(dayOf(value, zone));
  }
  function prefetchPeriod(direction: -1 | 1) {
    if (!onPeriodIntent) return;
    const day = dayOf(date, zone);
    if (view !== "month") {
      const length = view === "agenda" ? agendaDays : view === "week" ? 7 : 1;
      onPeriodIntent(addDays(day, direction * length));
      return;
    }
    const [year, month] = day.split("-").map(Number);
    onPeriodIntent(
      new Date(Date.UTC(year, month - 1 + direction, 1))
        .toISOString()
        .slice(0, 10),
    );
  }
  const zoneAbbreviation = new Intl.DateTimeFormat(settings.locale, {
    timeZone: zone,
    timeZoneName: "short",
  })
    .formatToParts(date)
    .find((part) => part.type === "timeZoneName")?.value;
  const renderChip = useCallback(
    (props: EventCalendarRenderEventProps<StudioEvent>) =>
      chip(props, settings),
    [settings],
  );
  const expiredHoldThrough = useExpiredHoldThrough(workspace.enquiries);
  const reservationTimetable = useMemo(
    () => timetable(workspace, expiredHoldThrough),
    [workspace, expiredHoldThrough],
  );
  const all = useMemo(
    () =>
      calendarEvents(
        workspace,
        reservationTimetable.segments,
        expiredHoldThrough,
      ),
    [workspace, reservationTimetable, expiredHoldThrough],
  );
  const filters = useMemo<Partial<Record<EventKind, boolean>>>(
    () => ({
      enquiry: stored.enquiries,
      cancelled: stored.cancelled,
      travel: stored.logistics,
      prep: stored.preparation ?? stored.logistics,
      packing: stored.packing ?? stored.logistics,
      ...override,
    }),
    [override, stored],
  );
  const events = useMemo(
    () =>
      all.filter((event) => {
        const kind = event.data!.kind;
        return (
          (view !== "month" ||
            stored.monthOperations ||
            !logistics.has(kind)) &&
          filters[filterGroup(kind)] !== false
        );
      }),
    [all, filters, stored.monthOperations, view],
  );
  const { start, end, scroll, scrollLocal, clockChange } = useMemo(
    () => visibleHours(workspace, stored, all, date, view),
    [workspace, stored, all, date, view],
  );
  const needsLocalDay = (value: Date) =>
    view === "week" &&
    clockChange &&
    zonedDayLength(dayOf(value, zone), zone) !== 1440;
  const clockChangeMessage =
    "Open Day view to edit this time on the clock-change date.";
  const choices = [...desktopViews];
  const dateTimePattern = settings.timeFormat === "24h" ? "HH:mm" : "h:mm a";
  const check = (from: number, to: number) =>
    loadingRange
      ? "The calendar is loading this date."
      : checkCalendarRange(
          workspace,
          from,
          to,
          Date.now(),
          reservationTimetable.segments,
        );
  function showBooking(range: SelectedRange & { copy?: Appointment }) {
    setSelected(undefined);
    setBooking(range);
    calendar.current?.select({
      slot: {
        start: new Date(range.start),
        end: new Date(range.end),
        allDay: false,
      },
    });
  }
  function closeBooking() {
    setBooking(undefined);
    calendar.current?.clearSelection();
  }
  function openEvent(data: StudioEvent) {
    if (data.block) setBlock(data.block);
    else setDetail(data);
  }
  const opening = (day: string, after = Date.now()) =>
    findCalendarOpening(
      workspace,
      day,
      after,
      defaultDuration,
      snap,
      Date.now(),
      reservationTimetable.segments,
    );
  async function nextOpening(after: number, signal: AbortSignal) {
    if (owner) {
      const params = new URLSearchParams({
        after: String(after),
        duration: String(defaultDuration / minute),
        snap: String(snap),
      });
      return api<SelectedRange | null>(
        "/api/admin/schedule/opening?" + params,
        { signal },
      );
    }
    const first = dayOf(Math.max(Date.now(), after), zone);
    for (let offset = 0; offset <= workspace.settings.horizonDays; offset++) {
      const range = opening(addDays(first, offset), after);
      if (range) return range;
    }
    return null;
  }
  function reportUnavailable(range: SelectedRange, reason: string) {
    toast.error(reason, {
      action: { label: "Select time", onClick: () => setSelected(range) },
    });
  }
  function propose(from: number, to: number, clicked = false) {
    const error = check(from, to);
    if (error) {
      reportUnavailable({ start: from, end: to }, error);
      return;
    }
    const desiredEnd = clicked ? from + defaultDuration : to;
    showBooking({
      start: from,
      end: check(from, desiredEnd) ? to : desiredEnd,
    });
  }
  function suggestedRange(day: string) {
    const now = Date.now();
    const zoneStart = Date.parse(instant(day, "00:00", zone) ?? "");
    const normal = Date.parse(
      instant(day, String(scrollLocal).padStart(2, "0") + ":00", zone) ?? "",
    );
    const slot = snap * minute;
    const current = zoneStart + Math.ceil((now - zoneStart) / slot) * slot;
    const from = Math.max(
      normal || zoneStart,
      dayOf(now, zone) === day ? current : zoneStart,
    );
    return {
      start: Number.isFinite(from) ? from : now,
      end: (Number.isFinite(from) ? from : now) + defaultDuration,
    };
  }
  const selectedDay = dayOf(date, zone);
  const daySegments = segmentsOpen
    ? all.filter(
        (event) =>
          logistics.has(event.data!.kind) &&
          dayOf(event.start, zone) <= selectedDay &&
          dayOf(event.end.getTime() - 1, zone) >= selectedDay,
      )
    : [];
  function chooseTime() {
    const day = dayOf(date, zone);
    const range = opening(day);
    if (range) {
      setSelected(range);
      return;
    }
    const start = Date.parse(instant(day, "09:00", zone) ?? "") || Date.now();
    setSelected({ start, end: start + defaultDuration });
  }
  function beginOnDay(day: string) {
    const range = opening(day);
    if (range) showBooking(range);
    else {
      const fallback = suggestedRange(day);
      setSelected(fallback);
    }
  }
  function dayHeader(day: Date, isToday: boolean, navigates: boolean) {
    const key = dayOf(day, zone);
    const changes = navigates && zonedDayLength(key, zone) !== 1440;
    const content = (
      <>
        <span>{dateLabel(key, settings, { weekday: "short" })}</span>
        <strong data-current={isToday || undefined}>
          {Number(key.slice(-2))}
        </strong>
        {changes && <small>Clock change</small>}
      </>
    );
    return navigates ? (
      <button
        type="button"
        className="calendar-day-link"
        aria-label={`Open ${dateLabel(key, settings, { weekday: "long", day: "numeric", month: "long" })}`}
        onClick={() => {
          selectDate(day);
          setView("day");
        }}
      >
        {content}
      </button>
    ) : (
      <div className="calendar-day-link">{content}</div>
    );
  }

  return (
    <section
      className="studio-calendar-page"
      aria-label="Studio calendar"
      aria-busy={loadingRange || undefined}
    >
      <PageHeader
        title="Calendar"
        description="Plan appointments, travel and time away from the studio."
      >
        <Button variant="outline" onClick={() => setBlock({})}>
          <Ban /> Block time
        </Button>
        <Button
          disabled={loadingRange}
          onClick={() => beginOnDay(dayOf(date, zone))}
        >
          <Plus /> New booking
        </Button>
      </PageHeader>
      <EventCalendar<StudioEvent>
        apiRef={calendar}
        events={events}
        eventOrder={view === "month" ? chronologicalOrder : undefined}
        view={view}
        onViewChange={(value) => {
          if (choices.includes(value as CalendarPreferences["view"]))
            setView(value as CalendarPreferences["view"]);
        }}
        date={date}
        onDateChange={selectDate}
        views={choices}
        timeZone={zone}
        scrollbars={mobile && view === "week" ? "native" : "custom"}
        locale={enAU}
        weekStartsOn={stored.weekStart}
        dayStartHour={start}
        dayEndHour={end}
        scrollToHour={scroll}
        interval={stored.interval}
        slotDuration={snap}
        snapDuration={snap}
        viewSettings={{
          weekends: view === "day" || stored.weekends,
          nowIndicator: stored.nowIndicator,
        }}
        agendaDayCount={agendaDays}
        fixedWeeks={false}
        interactions={{
          selectSlot: !loadingRange,
          drag: !loadingRange,
          resize: !loadingRange && (view === "day" || view === "week"),
        }}
        canDropEvent={(update) =>
          needsLocalDay(update.start) || needsLocalDay(update.event.start)
            ? clockChangeMessage
            : (previewBookingChange(workspace, update, reservationTimetable) ??
              true)
        }
        onEventUpdate={(update) => {
          const error = previewBookingChange(workspace, update);
          if (error) toast.error(error);
          else setChange(update);
          return false;
        }}
        navTooltips={false}
        eventTooltip
        dayClassName={(day) =>
          [
            dayOf(day, zone) === dayOf(date, zone)
              ? "calendar-selected-date"
              : "",
            [0, 6].includes(
              new Date(dayOf(day, zone) + "T12:00:00Z").getUTCDay(),
            )
              ? "calendar-weekend"
              : "",
          ].join(" ")
        }
        renderDayHeader={({ day, view, isToday }) =>
          view === "month"
            ? undefined
            : dayHeader(day, isToday, view === "week")
        }
        renderTimeGutterSlot={({ time, minute: slotMinute }) =>
          slotMinute % 30 === 0 ? timeLabel(time.getTime(), settings) : false
        }
        renderDayColumnBackground={({ day, boundsStartMin, boundsEndMin }) => {
          const midnight = day.getTime();
          const span = boundsEndMin - boundsStartMin;
          const windows = calendarWorkingWindows(
            dayOf(day, zone),
            workspace.settings,
          );
          const open = windows
            .map(([from, to]) => [
              Math.max(boundsStartMin, (from - midnight) / minute),
              Math.min(boundsEndMin, (to - midnight) / minute),
            ])
            .filter(([from, to]) => to > from)
            .sort(([a], [b]) => a - b);
          let next = boundsStartMin;
          const gaps = [];
          for (const [from, to] of [...open, [boundsEndMin, boundsEndMin]]) {
            if (from > next) gaps.push([next, from]);
            next = Math.max(to, next);
          }
          return gaps.map(([from, to]) => (
            <div
              aria-hidden="true"
              className="calendar-closed-hours"
              key={from}
              style={{
                top: ((from - boundsStartMin) / span) * 100 + "%",
                height: ((to - from) / span) * 100 + "%",
              }}
            />
          ));
        }}
        showDayAddButton={!mobile}
        maxEventsPerCell="auto"
        i18n={{
          formats: {
            dayTitle: "EEE, d MMM yyyy",
            monthTitle: "MMMM yyyy",
            timeGridDayHeader: "EEE d MMM",
            timeGutter: dateTimePattern,
            timeGutterMinute: dateTimePattern,
            eventTime: dateTimePattern,
            moreDayHeader: "EEEE, d MMMM",
          },
          functions: {
            formatEventTime: (from, to, allDay) =>
              allDay
                ? "All day"
                : timeLabel(from.getTime(), settings) +
                  " to " +
                  timeLabel(to.getTime(), settings),
            formatTitle: (view, { date, activeRange }) => {
              if (view === "month")
                return dateLabel(dayOf(date, zone), settings, {
                  month: "long",
                  year: "numeric",
                });
              if (view === "day")
                return dateLabel(dayOf(date, zone), settings, {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                });
              const first = dayOf(activeRange.start, zone);
              const last = addDays(first, view === "week" ? 6 : agendaDays - 1);
              const from = dateLabel(
                first,
                settings,
                first.slice(0, 4) === last.slice(0, 4)
                  ? { day: "numeric", month: "short" }
                  : undefined,
              );
              return (
                from +
                " – " +
                dateLabel(last, settings, {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              );
            },
          },
        }}
        onSlotClick={(slot) => {
          const day = dayOf(slot.date, zone);
          if (slot.dateHeader || needsLocalDay(slot.date)) {
            selectDate(slot.date);
            setView("day");
          } else if (slot.view === "month") {
            beginOnDay(day);
          } else if (!slot.allDay) {
            propose(
              slot.date.getTime(),
              slot.date.getTime() + snap * minute,
              true,
            );
          }
        }}
        onInvalidSlot={(slot, reason) =>
          reportUnavailable(
            { start: slot.start.getTime(), end: slot.end.getTime() },
            reason,
          )
        }
        onSelectSlot={(slot) =>
          propose(slot.start.getTime(), slot.end.getTime())
        }
        canSelectSlot={(slot) =>
          slot.allDay
            ? false
            : needsLocalDay(slot.start)
              ? clockChangeMessage
              : (check(slot.start.getTime(), slot.end.getTime()) ?? true)
        }
        onEventClick={(occurrence, event) => {
          const data = occurrence.event.data;
          if (!data) return;
          event.preventDefault();
          openEvent(data);
        }}
        renderEvent={renderChip}
        slotHint={(slot) =>
          "+ New booking at " + timeLabel(slot.getTime(), settings)
        }
        renderTimedActions={({ occurrence, startMin, endMin }) => {
          const data = occurrence.event.data;
          if (
            view !== "day" ||
            !data?.appointment ||
            logistics.has(data.kind) ||
            (endMin ?? 0) - (startMin ?? 0) < 42
          )
            return null;
          return (
            <CalendarEventMenu
              className="calendar-event-actions"
              event={data}
              onOpen={() => openEvent(data)}
            />
          );
        }}
        renderEventTooltip={({ occurrence }) => (
          <div className="calendar-tooltip">
            <strong>{occurrence.event.title}</strong>
            <span>
              {occurrence.event.data && eventLabels[occurrence.event.data.kind]}{" "}
              · {timeLabel(occurrence.start.getTime(), settings)} to{" "}
              {timeLabel(occurrence.end.getTime(), settings)}
            </span>
            {occurrence.event.data?.service && (
              <span>{occurrence.event.data.service}</span>
            )}
            {occurrence.event.data?.location && (
              <span>{occurrence.event.data.location}</span>
            )}
          </div>
        )}
        className="surface studio-calendar"
        data-density={stored.density}
        data-studio-view={view}
      >
        <EventCalendarNav
          className="studio-calendar-toolbar"
          showViewSwitcher={false}
        >
          <div className="calendar-toolbar-primary">
            <div className="calendar-date-cluster">
              <div className="calendar-nav-buttons">
                <EventCalendarNavToday>Today</EventCalendarNavToday>
                <EventCalendarNavPrev
                  onMouseEnter={() => prefetchPeriod(-1)}
                  onFocus={() => prefetchPeriod(-1)}
                  onPointerDown={() => prefetchPeriod(-1)}
                />
                <EventCalendarNavNext
                  onMouseEnter={() => prefetchPeriod(1)}
                  onFocus={() => prefetchPeriod(1)}
                  onPointerDown={() => prefetchPeriod(1)}
                />
              </div>
              <EventCalendarTitle className="calendar-period" />
              <EventCalendarDatePicker mode="single" aria-label="Go to date" />
            </div>
            <div
              className="calendar-views"
              role="group"
              aria-label="Calendar view"
            >
              {choices.map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={view === value}
                  onClick={() => setView(value)}
                >
                  {viewLabels[value]}
                </button>
              ))}
            </div>
          </div>
          <div className="calendar-toolbar-secondary">
            <div className="calendar-zone">
              <CalendarClock size={16} aria-hidden="true" />
              <span>
                {zone.replace("_", " ")}
                {zoneAbbreviation && ` (${zoneAbbreviation})`}
              </span>
              {clockChange && view === "week" && (
                <span className="calendar-clock-note">
                  Open the marked day for its local time axis.
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {(view === "day" || view === "week") && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSegmentsOpen(true)}
                >
                  <Clock3 aria-hidden="true" /> Schedule segments
                </Button>
              )}
              <Button
                id="calendar-select-time"
                size="sm"
                variant="ghost"
                onClick={chooseTime}
              >
                <Plus /> Select time
              </Button>
              <Popover>
                <PopoverTrigger asChild>
                  <Button size="sm" variant="outline">
                    <SlidersHorizontal /> Filters <ChevronDown size={14} />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  className="calendar-filter"
                  aria-labelledby="calendar-filter-heading"
                >
                  <h3 id="calendar-filter-heading">Visible events</h3>
                  {filterOptions.map(([key, label]) => (
                    <label className="check" key={key}>
                      <input
                        type="checkbox"
                        checked={filters[key] !== false}
                        onChange={(event) =>
                          setOverride((old) => ({
                            ...old,
                            [key]: event.target.checked,
                          }))
                        }
                      />
                      <i data-kind={key} />
                      {label}
                    </label>
                  ))}
                </PopoverContent>
              </Popover>
              <Button
                size="sm"
                variant="ghost"
                aria-label="Calendar settings"
                title="Calendar settings"
                onClick={() => setPrefsOpen(true)}
              >
                <Settings2 />
                <span className="hidden sm:inline">Settings</span>
              </Button>
            </div>
          </div>
        </EventCalendarNav>
        {loadingRange || rangeError ? (
          <Loading error={rangeError} />
        ) : view === "agenda" ? (
          <CalendarAgenda
            date={date}
            events={events}
            settings={settings}
            onOpen={openEvent}
            onBook={beginOnDay}
          />
        ) : (
          <EventCalendarContent className="studio-calendar-body" />
        )}
      </EventCalendar>
      {segmentsOpen && (
        <Dialog
          open
          onChange={setSegmentsOpen}
          title="Schedule segments"
          description={dateLabel(dayOf(date, zone), settings)}
        >
          <ul className="calendar-segment-list">
            {daySegments.map((event) => (
              <li key={event.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSegmentsOpen(false);
                    openEvent(event.data!);
                  }}
                >
                  <strong>{event.title}</strong>
                  <span>
                    {timeLabel(event.start.getTime(), settings)} to{" "}
                    {timeLabel(event.end.getTime(), settings)}
                    {event.data?.customer ? " / " + event.data.customer : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!daySegments.length && (
            <Empty title="No schedule segments on this date" />
          )}
        </Dialog>
      )}
      {prefsOpen && (
        <CalendarSettings
          prefs={stored}
          settings={settings}
          onClose={() => setPrefsOpen(false)}
          onSave={(value) => {
            setOverride({});
            setView(value.view);
            setPrefsOpen(false);
          }}
        />
      )}
      {selected && (
        <SlotActions
          selected={selected}
          settings={settings}
          check={(start, end) =>
            checkCalendarRange(
              workspace,
              start,
              end,
              Date.now(),
              reservationTimetable.segments,
            )
          }
          nextOpening={nextOpening}
          checkBlock={(start, end) =>
            !Number.isFinite(start) ||
            !Number.isFinite(end) ||
            end <= start ||
            end - start > 24 * 60 * minute
              ? "Choose a start and end time within a 24-hour period."
              : reservationTimetable.segments.some(
                    (row) => start < row.end && end > row.start,
                  )
                ? "This block overlaps an appointment, travel or an active hold."
                : undefined
          }
          onBook={showBooking}
          onClose={() => setSelected(undefined)}
          onBlock={(range) => {
            setSelected(undefined);
            setBlock({
              start: new Date(range.start).toISOString(),
              end: new Date(range.end).toISOString(),
            });
          }}
        />
      )}
      {booking && (
        <BookingOverlay
          workspace={workspace}
          range={booking}
          onClose={closeBooking}
        />
      )}
      {change && (
        <BookingChangeDialog
          workspace={workspace}
          update={change}
          onClose={() => setChange(undefined)}
        />
      )}
      {detail && (
        <AppointmentSheet
          data={detail}
          workspace={workspace}
          settings={settings}
          events={all}
          onClose={() => setDetail(undefined)}
          onDuplicate={(item) => {
            setDetail(undefined);
            const range = suggestedRange(dayOf(date, zone));
            showBooking({
              ...range,
              end: range.start + minutesOf(item) * minute,
              copy: item,
            });
          }}
        />
      )}
      {block && (
        <BlockOverlay
          workspace={workspace}
          block={block}
          onClose={() => setBlock(undefined)}
        />
      )}
    </section>
  );
}

function BookingOverlay({
  workspace,
  range,
  onClose,
}: {
  workspace: Workspace;
  range: SelectedRange & { copy?: Appointment };
  onClose: () => void;
}) {
  const owner = useOwnerScope();
  const context = useQuery({
    ...appointmentDetailQuery(
      owner,
      "bookings",
      "new",
      dayOf(range.start, workspace.settings.timezone),
      range.copy?.customerId ?? "",
    ),
    enabled: Boolean(owner),
  });
  const basis = owner ? context.data?.workspace : workspace;
  if (!basis)
    return (
      <Dialog
        open
        title="Loading appointment details"
        onChange={(open) => !open && onClose()}
      >
        <Loading error={context.error?.message} />
      </Dialog>
    );
  return (
    <CalendarBookingDrawer
      workspace={basis}
      scheduleRange={context.data}
      range={range}
      copy={range.copy}
      onClose={onClose}
    />
  );
}

function BlockOverlay({
  workspace,
  block,
  onClose,
}: {
  workspace: Workspace;
  block: Partial<Block>;
  onClose: () => void;
}) {
  const owner = useOwnerScope();
  const configuration = useQuery({
    ...configurationQuery(owner, "availability"),
    enabled: Boolean(owner),
    staleTime: 0,
  });
  if (owner && !configuration.data)
    return (
      <Dialog
        open
        title="Loading availability"
        onChange={(open) => !open && onClose()}
      >
        <Loading error={configuration.error?.message} />
      </Dialog>
    );
  return (
    <BlockEditor
      workspace={workspace}
      revision={configuration.data?.revision}
      block={block}
      onClose={onClose}
    />
  );
}
