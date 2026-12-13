"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { AdminPrefetchLink as Link } from "./prefetch";
import { Dialog as Primitive } from "radix-ui";
import { ArrowRight, Mail, Phone, X } from "lucide-react";
import { toast } from "sonner";
import { Badge, ErrorText, Field, Input } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { api } from "@/lib/http-client";
import { publishStudioChanges } from "@/lib/query-provider";
import { useOwnerScope, useSaveConfiguration } from "./server-state";
import { configurationQuery } from "./configuration-query";
import { useQuery } from "@tanstack/react-query";
import { commit, markLegacyWorkspaceStale } from "@/lib/repository";
import {
  estimateLabel,
  minutesOf,
  money,
  priceOf,
  travelCharge,
  type Appointment,
  type CalendarPreferences,
  type Settings,
  type Workspace,
} from "@/lib/model";
import {
  clockOf,
  dateLabel,
  dayOf,
  instant,
  minute,
  timeLabel,
} from "@/lib/time";
import { eventLabels, type StudioEvent } from "./calendar-data";
const AppointmentEditor = dynamic(
  () => import("./appointments").then((module) => module.AppointmentEditor),
  {
    ssr: false,
    loading: () => (
      <p className="p-4" role="status">
        Loading booking form…
      </p>
    ),
  },
);
import { commitBookingChange, previewBookingChange } from "./calendar-booking";
import type { EventCalendarProposedUpdate } from "@/components/reui/event-calendar/event-calendar-types";

export function CalendarSettings({
  prefs,
  settings,
  onSave,
  onClose,
}: {
  prefs: CalendarPreferences;
  settings: Settings;
  onSave: (prefs: CalendarPreferences) => void;
  onClose: () => void;
}) {
  const owner = useOwnerScope();
  const configuration = useQuery({
    ...configurationQuery(owner, "settings"),
    enabled: Boolean(owner),
    staleTime: 0,
  });
  const save = useSaveConfiguration("settings");
  const [values, setValues] = useState(prefs);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const update = (part: Partial<CalendarPreferences>) =>
    setValues((old) => ({ ...old, ...part }));
  const hourLabels = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => i + from);
  return (
    <Dialog
      open
      onChange={(open) => !open && onClose()}
      title="Calendar settings"
      description="Choose how the studio calendar displays dates, times and events."
    >
      <form
        className="stack mt-4"
        onSubmit={async (event) => {
          event.preventDefault();
          if (
            values.startHour !== null &&
            values.endHour !== null &&
            values.startHour >= values.endHour
          ) {
            setError("The visible end time must be after the start.");
            return;
          }
          setBusy(true);
          setError("");
          try {
            if (owner) {
              if (!configuration.data)
                throw new Error("Calendar settings are still loading.");
              await save.mutateAsync({
                page: "settings",
                revision: configuration.data.revision,
                settings: { calendar: values },
              });
            } else {
              await commit((workspace) => {
                workspace.settings.calendar = values;
              });
            }
            toast.success("Calendar settings saved");
            onSave(values);
          } catch (err) {
            setError(
              err instanceof Error
                ? err.message
                : "Calendar settings could not be saved.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="form-grid">
          <Field label="Default view">
            <select
              value={values.view}
              onChange={(e) =>
                update({ view: e.target.value as CalendarPreferences["view"] })
              }
            >
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
              <option value="agenda">Agenda</option>
            </select>
          </Field>
          <Field label="Week starts on">
            <select
              value={values.weekStart}
              onChange={(e) =>
                update({ weekStart: e.target.value === "1" ? 1 : 0 })
              }
            >
              <option value={1}>Monday</option>
              <option value={0}>Sunday</option>
            </select>
          </Field>
          <Field label="Visible start">
            <select
              value={values.startHour ?? ""}
              onChange={(e) =>
                update({
                  startHour:
                    e.target.value === "" ? null : Number(e.target.value),
                })
              }
            >
              <option value="">Automatic</option>
              {hourLabels(0, 23).map((hour) => (
                <option key={hour} value={hour}>
                  {String(hour).padStart(2, "0")}:00
                </option>
              ))}
            </select>
          </Field>
          <Field label="Visible end">
            <select
              value={values.endHour ?? ""}
              onChange={(e) =>
                update({
                  endHour:
                    e.target.value === "" ? null : Number(e.target.value),
                })
              }
            >
              <option value="">Automatic</option>
              {hourLabels(1, 24).map((hour) => (
                <option key={hour} value={hour}>
                  {String(hour).padStart(2, "0")}:00
                </option>
              ))}
            </select>
          </Field>
          <Field label="Time format">
            <select
              value={values.timeFormat ?? ""}
              onChange={(e) =>
                update({
                  timeFormat: (e.target.value ||
                    null) as CalendarPreferences["timeFormat"],
                })
              }
            >
              <option value="">Business setting ({settings.timeFormat})</option>
              <option value="12h">12-hour</option>
              <option value="24h">24-hour</option>
            </select>
          </Field>
          <Field label="Slot interval">
            <select
              value={values.interval}
              onChange={(e) =>
                update({
                  interval: Number(
                    e.target.value,
                  ) as CalendarPreferences["interval"],
                })
              }
            >
              {[15, 30, 60].map((value) => (
                <option key={value} value={value}>
                  {value} minutes
                </option>
              ))}
            </select>
          </Field>
          <Field label="Drag snapping">
            <select
              value={values.snap ?? 15}
              onChange={(e) =>
                update({
                  snap: Number(e.target.value) as CalendarPreferences["snap"],
                })
              }
            >
              {[15, 30, 60].map((value) => (
                <option value={value} key={value}>
                  {value} minutes
                </option>
              ))}
            </select>
          </Field>
          <Field label="Default booking duration">
            <Input
              type="number"
              min={15}
              max={1440}
              required
              value={values.defaultDuration ?? 60}
              onChange={(e) =>
                update({ defaultDuration: e.target.valueAsNumber })
              }
            />
          </Field>
          <Field label="Density">
            <select
              value={values.density}
              onChange={(e) =>
                update({
                  density: e.target.value as CalendarPreferences["density"],
                })
              }
            >
              <option value="comfortable">Comfortable</option>
              <option value="compact">Compact</option>
            </select>
          </Field>
        </div>
        <div className="form-grid">
          {(
            [
              ["enquiries", "Show pending enquiries"],
              ["cancelled", "Show cancelled appointments"],
              ["logistics", "Show travel and traffic"],
              ["preparation", "Show preparation and setup"],
              ["packing", "Show packing and buffers"],
              ["monthOperations", "Show operational segments in Month"],
              ["nowIndicator", "Show current time indicator"],
              ["weekends", "Show weekends"],
            ] as const
          ).map(([key, label]) => (
            <label className="check" key={key}>
              <input
                type="checkbox"
                checked={values[key] ?? true}
                onChange={(event) => update({ [key]: event.target.checked })}
              />
              {label}
            </label>
          ))}
        </div>
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            Save calendar settings
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export type SelectedRange = { start: number; end: number };
export function SlotActions({
  selected,
  settings,
  check,
  checkBlock,
  nextOpening,
  onBlock,
  onBook,
  onClose,
}: {
  selected: SelectedRange;
  settings: Settings;
  check: (start: number, end: number) => string | undefined;
  checkBlock: (start: number, end: number) => string | undefined;
  nextOpening: (
    after: number,
    signal: AbortSignal,
  ) => Promise<SelectedRange | null>;
  onBlock: (range: SelectedRange) => void;
  onBook: (range: SelectedRange) => void;
  onClose: () => void;
}) {
  const zone = settings.timezone;
  const local = (time: number) => dayOf(time, zone) + "T" + clockOf(time, zone);
  const [startAt, setStartAt] = useState(local(selected.start));
  const [endAt, setEndAt] = useState(local(selected.end));
  const parse = (value: string, initial: number, latest = false) => {
    if (value === local(initial)) return initial;
    const [day, time] = value.split("T");
    return Date.parse(instant(day ?? "", time ?? "", zone, latest) ?? "");
  };
  const start = parse(startAt, selected.start);
  const end = parse(endAt, selected.end, true);
  const error = check(start, end);
  const blockError = checkBlock(start, end);
  const [noOpening, setNoOpening] = useState(false);
  const [finding, setFinding] = useState(false);
  const [openingError, setOpeningError] = useState("");
  const openingSearch = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => openingSearch.current?.abort(), []);
  return (
    <Dialog
      open
      onChange={(open) => !open && onClose()}
      title="Calendar time slot"
      description={
        dateLabel(dayOf(selected.start, zone), settings) +
        " · " +
        settings.timezone
      }
    >
      <div className="stack mt-4">
        <div className="form-grid">
          <Field label="Start">
            <Input
              type="datetime-local"
              disabled={finding}
              value={startAt}
              onChange={(event) => setStartAt(event.target.value)}
            />
          </Field>
          <Field label="End">
            <Input
              type="datetime-local"
              disabled={finding}
              value={endAt}
              onChange={(event) => setEndAt(event.target.value)}
            />
          </Field>
        </div>
        <ErrorText>{openingError || error || blockError}</ErrorText>
        {noOpening && (
          <p role="status">
            No eligible opening was found within the booking horizon.
          </p>
        )}
        {error && (
          <Button
            variant="outline"
            className="justify-self-start"
            disabled={finding}
            onClick={async () => {
              openingSearch.current?.abort();
              const controller = new AbortController();
              openingSearch.current = controller;
              setOpeningError("");
              setFinding(true);
              try {
                const range = await nextOpening(
                  Number.isFinite(start) ? start : selected.start,
                  controller.signal,
                );
                if (controller.signal.aborted) return;
                setNoOpening(!range);
                if (range) {
                  setStartAt(local(range.start));
                  setEndAt(local(range.end));
                }
              } catch (error) {
                if (!controller.signal.aborted)
                  setOpeningError(
                    error instanceof Error
                      ? error.message
                      : "Unable to find an opening.",
                  );
              } finally {
                if (!controller.signal.aborted) setFinding(false);
              }
            }}
          >
            {finding ? "Finding an opening…" : "Next available time"}
          </Button>
        )}
        <p className="muted small">
          The booking editor checks the selected services, location and travel
          before confirmation.
        </p>
        <div className="flex flex-wrap gap-2 justify-end">
          <Button
            variant="outline"
            disabled={!!blockError}
            onClick={() => onBlock({ start, end })}
          >
            Block this time
          </Button>
          <Button disabled={!!error} onClick={() => onBook({ start, end })}>
            New booking <ArrowRight />
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export function CalendarBookingDrawer({
  workspace,
  range,
  scheduleRange,
  copy,
  onClose,
}: {
  workspace: Workspace;
  range: SelectedRange;
  scheduleRange?: { from: string; to: string };
  copy?: Appointment;
  onClose: () => void;
}) {
  const settings = workspace.settings;
  const day = dayOf(range.start, settings.timezone);
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [previousFocus] = useState(() => document.activeElement);
  return (
    <Primitive.Root open onOpenChange={(open) => !open && !saving && onClose()}>
      <Primitive.Portal>
        <Primitive.Overlay className="dialog-overlay" />
        <Primitive.Content
          className="calendar-sheet calendar-booking-drawer"
          onCloseAutoFocus={(event) => {
            const target =
              previousFocus instanceof HTMLElement &&
              previousFocus.isConnected &&
              previousFocus !== document.body
                ? previousFocus
                : document.getElementById("calendar-select-time");
            if (target) {
              event.preventDefault();
              target.focus({ preventScroll: true });
            }
          }}
        >
          <header>
            <div>
              <Primitive.Title>New booking</Primitive.Title>
              <Primitive.Description>
                {dateLabel(day, settings)} · {timeLabel(range.start, settings)}{" "}
                to {timeLabel(range.end, settings)}
              </Primitive.Description>
            </div>
            <Primitive.Close asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close new booking"
                disabled={saving}
              >
                <X />
              </Button>
            </Primitive.Close>
          </header>
          <div className="calendar-booking-body">
            <AppointmentEditor
              workspace={workspace}
              kind="bookings"
              scheduleRange={scheduleRange}
              calendar={{
                day,
                start: new Date(range.start).toISOString(),
                duration: Math.round((range.end - range.start) / minute),
                onSaved: onClose,
                onSaving: setSaving,
                copy,
                footer,
              }}
            />
          </div>
          <footer>
            <Primitive.Close asChild>
              <Button variant="outline" disabled={saving}>
                Cancel
              </Button>
            </Primitive.Close>
            <div ref={setFooter} />
          </footer>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

export function BookingChangeDialog({
  workspace,
  update,
  onClose,
}: {
  workspace: Workspace;
  update: EventCalendarProposedUpdate<StudioEvent>;
  onClose: () => void;
}) {
  const owner = useOwnerScope();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const settings = workspace.settings;
  const format = (date: Date) =>
    dateLabel(dayOf(date, settings.timezone), settings) +
    " · " +
    timeLabel(date.getTime(), settings);
  const moving = update.source === "drag";
  const invalid = previewBookingChange(workspace, update);
  return (
    <Dialog
      open
      title={moving ? "Reschedule booking" : "Change booking duration"}
      onChange={(open) => {
        if (!open && !busy) onClose();
      }}
      description={update.event.title}
    >
      <form
        className="stack mt-4"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || invalid) return;
          setBusy(true);
          setError("");
          try {
            const item = update.event.data?.appointment;
            if (owner && item) {
              await api(
                "/api/admin/appointments/bookings/" +
                  encodeURIComponent(item.id),
                {
                  method: "POST",
                  body: JSON.stringify({
                    action: "move",
                    start: update.start.toISOString(),
                    end: update.end.toISOString(),
                    originalStart: item.start,
                    originalReadyBy: item.readyBy,
                    originalMinutes: minutesOf(item),
                    resize: !moving,
                  }),
                },
              );
              markLegacyWorkspaceStale();
              publishStudioChanges(["bookings", "customers", "notifications"]);
            } else {
              await commit((latest) => commitBookingChange(latest, update));
            }
            toast.success(
              moving ? "Booking rescheduled" : "Booking duration updated",
            );
            onClose();
          } catch (failure) {
            setError(
              failure instanceof Error
                ? failure.message
                : "The booking could not be saved.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <dl className="calendar-change-summary">
          <div>
            <dt>Current start</dt>
            <dd>{format(update.event.start)}</dd>
          </div>
          <div>
            <dt>Proposed start</dt>
            <dd>{format(update.start)}</dd>
          </div>
          <div>
            <dt>Proposed end</dt>
            <dd>{format(update.end)}</dd>
          </div>
          <div>
            <dt>Duration</dt>
            <dd>
              {Math.round(
                (update.end.getTime() - update.start.getTime()) / minute,
              )}{" "}
              min
            </dd>
          </div>
        </dl>
        <p className="muted small">
          Travel and preparation are recalculated for the new time.
        </p>
        <ErrorText>{error || invalid}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !!invalid}>
            {busy ? "Saving…" : "Confirm change"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function AppointmentSheet({
  data,
  workspace,
  settings,
  events,
  onClose,
  onDuplicate,
}: {
  data: StudioEvent;
  workspace: Workspace;
  settings: Settings;
  events: { start: Date; end: Date; data?: StudioEvent }[];
  onClose: () => void;
  onDuplicate: (item: Appointment) => void;
}) {
  const item = data.appointment;
  if (!item) return null;
  const contact = workspace.customers.find(
    (customer) => customer.id === item.customerId,
  );
  const enquiry = workspace.enquiries.some((row) => row.id === item.id);
  const href = "/admin/" + (enquiry ? "enquiries/" : "bookings/") + item.id;
  const travel = travelCharge(item, settings);
  const eventRows = events
    .filter((event) => event.data?.appointment?.id === item.id)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  const privateNotes = item.activity.filter(
    (entry) => entry.label.toLowerCase().includes("private note") && entry.note,
  );
  const stamp = (date: Date) =>
    timeLabel(date.getTime(), settings) +
    (dayOf(date, settings.timezone) !== item.day
      ? " (" +
        dateLabel(dayOf(date, settings.timezone), settings, {
          day: "numeric",
          month: "short",
        }) +
        ")"
      : "");
  return (
    <Primitive.Root open onOpenChange={(open) => !open && onClose()}>
      <Primitive.Portal>
        <Primitive.Overlay className="dialog-overlay" />
        <Primitive.Content className="calendar-sheet">
          <header>
            <div>
              <Primitive.Title>{data.customer}</Primitive.Title>
              <Primitive.Description>
                {item.reference} · {dateLabel(item.day, settings)}
              </Primitive.Description>
            </div>
            <Primitive.Close asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close appointment details"
              >
                <X />
              </Button>
            </Primitive.Close>
          </header>
          <div className="calendar-sheet-body stack">
            <div className="flex flex-wrap items-center gap-2">
              <Badge status={item.status} />
              {data.kind === "hold" && <Badge status="Held" />}
              <span className="muted small">{eventLabels[data.kind]}</span>
            </div>
            <section>
              <h3>Customer contact</h3>
              <div className="stack">
                {contact?.email && (
                  <a href={"mailto:" + contact.email}>
                    <Mail size={16} />
                    {contact.email}
                  </a>
                )}
                {contact?.phone && (
                  <a href={"tel:" + contact.phone}>
                    <Phone size={16} />
                    {contact.phone}
                  </a>
                )}
                {!contact?.email && !contact?.phone && (
                  <p className="muted">No contact details on file.</p>
                )}
              </div>
            </section>
            <section>
              <h3>Appointment</h3>
              <dl>
                <div>
                  <dt>Time</dt>
                  <dd>
                    {item.start
                      ? timeLabel(item.start, settings) +
                        " to " +
                        timeLabel(
                          Date.parse(item.start) + minutesOf(item) * minute,
                          settings,
                        )
                      : "To be arranged"}
                  </dd>
                </div>
                {item.readyBy && (
                  <div>
                    <dt>Ready by</dt>
                    <dd>{timeLabel(item.readyBy, settings)}</dd>
                  </div>
                )}
                <div>
                  <dt>Location</dt>
                  <dd>
                    {item.location === "Salon"
                      ? settings.address || "Studio"
                      : [
                          item.address.venue,
                          item.address.street,
                          item.address.suburb,
                          item.address.postcode,
                        ]
                          .filter(Boolean)
                          .join(", ") || item.location}
                  </dd>
                </div>
                <div>
                  <dt>{enquiry ? "Estimated total" : "Booking value"}</dt>
                  <dd>
                    {enquiry
                      ? estimateLabel(item.lines, settings, travel)
                      : money(priceOf(item) + travel, settings)}
                  </dd>
                </div>
              </dl>
              <ul className="mt-3 grid gap-1">
                {item.lines.map((line, index) => (
                  <li key={line.serviceId + "-" + index}>
                    {line.name} × {line.quantity}
                  </li>
                ))}
              </ul>
            </section>
            {eventRows.length > 0 && (
              <section>
                <h3>Schedule and travel</h3>
                <dl>
                  {eventRows.map((event, index) => (
                    <div key={index}>
                      <dt>
                        {event.data!.label ?? eventLabels[event.data!.kind]}
                      </dt>
                      <dd>
                        {stamp(event.start)} to {stamp(event.end)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {(item.notes || item.requirements) && (
              <section>
                <h3>Customer notes</h3>
                {item.notes && (
                  <p className="whitespace-pre-wrap">{item.notes}</p>
                )}
                {item.requirements && (
                  <p className="mt-1 whitespace-pre-wrap">
                    {item.requirements}
                  </p>
                )}
              </section>
            )}
            {privateNotes.length > 0 && (
              <section>
                <h3>Private artist notes</h3>
                {privateNotes.map((entry) => (
                  <p key={entry.id} className="whitespace-pre-wrap">
                    {entry.note}
                  </p>
                ))}
              </section>
            )}
          </div>
          <footer>
            <Button asChild variant="positive">
              <Link href={href}>
                {enquiry ? "Manage enquiry" : "View booking"} <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            {!enquiry && (
              <Button variant="outline" onClick={() => onDuplicate(item)}>
                Duplicate booking
              </Button>
            )}
            {!enquiry && item.status === "Confirmed" && (
              <>
                <Button variant="scheduling" asChild>
                  <Link href={href + "#appointment"}>Edit or reschedule</Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href={href + "?action=complete"}>Mark completed</Link>
                </Button>
                <Button variant="neutral" asChild>
                  <Link href={href + "?action=cancel"}>Cancel booking</Link>
                </Button>
              </>
            )}
          </footer>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
