"use client";
import { QuotePanel } from "./quote-panel";
import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Clock3,
  Plus,
  Trash2,
  UserRound,
  UserRoundPlus,
} from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Confirm,
  Duration,
  Empty,
  ErrorText,
  Field,
  Input,
  Initials,
  Loading,
  Media,
  PageHeader,
  SearchInput,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DataTable, type Column } from "./data-table";
import {
  appointmentListQuery,
  initialAppointmentParams,
  type AppointmentListRow,
  type AppointmentParams,
} from "./appointment-query";
import { useOwnerScope } from "./server-state";
import {
  acceptEnquiry,
  holdEnquiry,
  log,
  newAppointment,
  notify,
  saveBooking,
  contactSchema,
  upsertCustomer,
} from "@/lib/commands";
import {
  blankAddress,
  compatible,
  estimateLabel,
  minutesOf,
  money,
  priceOf,
  snapshot,
  travelCharge,
  type Appointment,
  type Location,
  type Workspace,
} from "@/lib/model";
import { commit } from "@/lib/repository";
import { evaluate, timetable } from "@/lib/schedule";
import {
  clockOf,
  dateLabel,
  dayOf,
  instant,
  localInstants,
  minute,
  timeLabel,
} from "@/lib/time";
import { useNow } from "@/lib/use-now";
import editorStyles from "./appointment-editor.module.css";

const locationNames: Location[] = ["Salon", "Home", "Venue", "Other"];
const openWindowError =
  "The service, travel, preparation and packing must fit inside the selected window.";

function fitsOpenWindow(
  segments: ReturnType<typeof timetable>["segments"],
  from: number,
  to: number,
) {
  return (
    segments.length > 0 &&
    segments.every((segment) => segment.start >= from && segment.end <= to)
  );
}

export function AppointmentList(props: {
  workspace?: Workspace;
  kind: "enquiries" | "bookings";
}) {
  const params = useSearchParams();
  const initial = initialAppointmentParams(params);
  return (
    <AppointmentTable
      key={props.kind + JSON.stringify(initial)}
      {...props}
      initial={initial}
    />
  );
}

function AppointmentTable({
  workspace,
  kind,
  initial,
}: {
  workspace?: Workspace;
  kind: "enquiries" | "bookings";
  initial: AppointmentParams;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(initial.status);
  const [fromDate, setFromDate] = useState(initial.from);
  const [month, setMonth] = useState(initial.month);
  const [scope, setScope] = useState(initial.scope);
  const [toDate, setToDate] = useState(initial.to);
  const [debounced, setDebounced] = useState("");
  const [sorting, setSorting] = useState<{ id: string; desc: boolean }[]>([]);
  const [pagination, setPagination] = useState({ page: 1, filter: "" });
  const owner = useOwnerScope();
  useEffect(() => {
    if (!owner) return;
    const timer = setTimeout(
      () => setDebounced(search.trim().slice(0, 100)),
      250,
    );
    return () => clearTimeout(timer);
  }, [owner, search]);
  const sort = (sorting[0]?.id ?? "") as AppointmentParams["sort"];
  const direction = sorting[0]?.desc ? "desc" : "asc";
  const filter = JSON.stringify([
    debounced,
    status,
    fromDate,
    toDate,
    month,
    scope,
    sort,
    direction,
  ]);
  const page = pagination.filter === filter ? pagination.page : 1;
  const remote = useQuery({
    ...appointmentListQuery(owner, kind, {
      search: debounced,
      status,
      from: fromDate,
      to: toDate,
      month,
      scope,
      sort,
      direction,
      page,
    }),
    enabled: Boolean(owner),
  });
  const now = useNow();
  const isEnquiry = kind === "enquiries";
  const rows = useMemo(
    () =>
      (workspace?.[kind] ?? []).flatMap((item): AppointmentListRow[] => {
        const customer = workspace?.customers.find(
          (row) => row.id === item.customerId,
        );
        const matches =
          (!status ||
            (status === "Closed"
              ? ["Accepted", "Declined"].includes(item.status)
              : item.status === status)) &&
          (!month || item.day.startsWith(month)) &&
          (scope !== "upcoming" ||
            (item.status === "Confirmed" &&
              item.start &&
              Date.parse(item.start) >= now)) &&
          (!["value", "scheduled"].includes(scope) ||
            item.status === "Confirmed" ||
            item.status === "Completed") &&
          (!fromDate || item.day >= fromDate) &&
          (!toDate || item.day <= toDate) &&
          [
            customer?.name,
            customer?.email,
            item.reference,
            ...item.lines.map((line) => line.name),
          ]
            .join(" ")
            .toLowerCase()
            .includes(search.toLowerCase().trim());
        return matches
          ? [{ ...item, customerName: customer?.name ?? "Unknown customer" }]
          : [];
      }),
    [workspace, status, fromDate, toDate, search, kind, month, scope, now],
  );
  const list = owner ? (remote.data?.rows ?? []) : rows;
  const settings = remote.data?.settings ?? workspace?.settings;
  if (!settings) return <Loading error={remote.error?.message} />;
  const columns: Column<AppointmentListRow>[] = [
    {
      id: "customer",
      header: "Customer",
      accessorFn: (item) => item.customerName,
      cell: ({ row, getValue }) => (
        <div className="table-identity">
          <Initials name={String(getValue() ?? "Unknown customer")} />
          <div>
            <Link
              className="strong hover:underline"
              href={"/admin/" + kind + "/" + row.original.id}
            >
              {String(getValue() ?? "Unknown customer")}
            </Link>
            <small>{row.original.reference}</small>
          </div>
        </div>
      ),
    },
    {
      id: "services",
      header: "Services",
      accessorFn: (item) =>
        item.lines
          .map(
            (line) =>
              line.name + (line.quantity > 1 ? " × " + line.quantity : ""),
          )
          .join(", "),
      cell: ({ getValue }) => (
        <span className="block max-w-48 truncate" title={String(getValue())}>
          {String(getValue())}
        </span>
      ),
    },
    {
      accessorKey: "day",
      header: "Event date",
      cell: ({ row }) => (
        <>
          {dateLabel(row.original.day, settings)}
          {row.original.start && (
            <small>{timeLabel(row.original.start, settings)}</small>
          )}
        </>
      ),
    },
    {
      id: "estimate",
      header: isEnquiry ? "Estimate" : "Price",
      accessorFn: (item) => priceOf(item) + travelCharge(item, settings),
      cell: ({ row }) =>
        row.original.agreedPrice === undefined
          ? estimateLabel(
              row.original.lines,
              settings,
              travelCharge(row.original, settings),
            )
          : money(
              priceOf(row.original) + travelCharge(row.original, settings),
              settings,
            ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <Badge
            status={
              row.original.status === "Awaiting response"
                ? "Awaiting reply"
                : row.original.status
            }
          />
          {row.original.holdUntil &&
            Date.parse(row.original.holdUntil) > now && <Badge status="Held" />}
          {row.original.manualReview && <Badge status="Manual review" />}
        </div>
      ),
    },
    {
      id: "open",
      header: "Open",
      cell: ({ row }) => (
        <Button asChild variant="ghost" size="icon">
          <Link
            aria-label={"Open " + row.original.reference}
            href={"/admin/" + kind + "/" + row.original.id}
          >
            <ArrowRight />
          </Link>
        </Button>
      ),
    },
  ];
  return (
    <>
      <PageHeader
        title={isEnquiry ? "Enquiries" : "Bookings"}
        description={
          isEnquiry
            ? "Review booking requests and confirm appointments."
            : "Manage confirmed appointments and booking history."
        }
      >
        {isEnquiry ? (
          <Button variant="outline" asChild>
            <Link href="/book">
              Open enquiry form <ArrowRight />
            </Link>
          </Button>
        ) : (
          <Button asChild>
            <Link href="/admin/bookings/new">
              <Plus /> New booking
            </Link>
          </Button>
        )}
      </PageHeader>
      <nav
        aria-label={isEnquiry ? "Enquiry status" : "Booking status"}
        className="studio-page-tabs"
      >
        {(isEnquiry
          ? [
              ["All enquiries", ""],
              ["New", "?status=New"],
              ["Under review", "?status=Under+review"],
              ["Awaiting reply", "?status=Awaiting+response"],
              ["Closed", "?status=Closed"],
            ]
          : [
              ["All bookings", ""],
              ["Upcoming", "?scope=upcoming"],
              ["Completed", "?status=Completed"],
              ["Cancelled", "?status=Cancelled"],
            ]
        ).map(([label, query]) => (
          <Link
            key={label}
            href={"/admin/" + kind + query}
            aria-current={
              (query ? params.toString() === query.slice(1) : !params.size)
                ? "page"
                : undefined
            }
          >
            {label}
          </Link>
        ))}
        <span className="muted small">
          {remote.data?.total ?? rows.length}{" "}
          {isEnquiry ? "enquiries" : "bookings"}
        </span>
      </nav>
      {owner && remote.isError && <ErrorText>{remote.error.message}</ErrorText>}
      <DataTable
        refreshing={remote.isFetching}
        mobileColumns={["customer", "services", "day", "status", "open"]}
        data={list}
        pageSize={owner ? 25 : undefined}
        remote={
          owner
            ? {
                page,
                total: remote.data?.total ?? 0,
                sorting,
                setSorting,
                setPage: (next) => setPagination({ page: next, filter }),
              }
            : undefined
        }
        columns={columns}
        empty={
          isEnquiry
            ? "No enquiries match these filters"
            : "No bookings match these filters"
        }
        controls={
          <>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={isEnquiry ? "Search enquiries" : "Search bookings"}
            />
            <label className="flex items-center gap-1 text-xs muted">
              From{" "}
              <Input
                type="date"
                aria-label="Event date from"
                value={fromDate}
                max={toDate || undefined}
                className="!w-auto"
                onChange={(e) => setFromDate(e.target.value)}
              />
            </label>
            <label className="flex items-center gap-1 text-xs muted">
              To{" "}
              <Input
                type="date"
                aria-label="Event date to"
                value={toDate}
                min={fromDate || undefined}
                className="!w-auto"
                onChange={(e) => setToDate(e.target.value)}
              />
            </label>
            {!isEnquiry && (
              <>
                {month && (
                  <span className="badge green">
                    {dateLabel(month + "-01", settings, {
                      month: "long",
                      year: "numeric",
                    })}
                  </span>
                )}
              </>
            )}
            {(search || scope || month || status || fromDate || toDate) && (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch("");
                  setStatus("");
                  setFromDate("");
                  setToDate("");
                  setMonth("");
                  setScope("");
                  if (params.size) router.replace("/admin/" + kind);
                }}
              >
                Clear filters
              </Button>
            )}
          </>
        }
      />
    </>
  );
}

const eventNames = ["Wedding", "Bridal trial", "Special occasion", "Other"];
type ActivityAction =
  | "Propose alternative"
  | "Request information"
  | "Record customer reply"
  | "Add private note";
const errorValue = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong.";
export function AppointmentEditor({
  workspace,
  item,
  kind,
  calendar,
}: {
  workspace: Workspace;
  item?: Appointment;
  kind: "enquiries" | "bookings";
  calendar?: {
    day: string;
    start: string;
    duration: number;
    onSaved: () => void;
    onSaving: (saving: boolean) => void;
    copy?: Appointment;
    footer?: HTMLDivElement | null;
  };
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [draft, setDraft] = useState<Appointment>(() =>
    item
      ? structuredClone(item)
      : {
          ...newAppointment(),
          ...(calendar?.copy && {
            eventType: calendar.copy.eventType,
            address: structuredClone(calendar.copy.address),
            lines: structuredClone(calendar.copy.lines),
            notes: calendar.copy.notes,
            requirements: calendar.copy.requirements,
          }),
          day:
            calendar?.day ??
            params.get("day") ??
            dayOf(Date.now(), workspace.settings.timezone),
          start: calendar?.start ?? params.get("start") ?? undefined,
          duration:
            calendar?.duration ??
            (/^\d{1,4}$/.test(params.get("duration") ?? "") &&
            Number(params.get("duration")) > 0 &&
            Number(params.get("duration")) <= 1440
              ? Number(params.get("duration"))
              : undefined),
          customerId:
            calendar?.copy?.customerId ?? params.get("customer") ?? "",
          location:
            calendar?.copy?.location ??
            (workspace.settings.mode === "Mobile" ? "Venue" : "Salon"),
        },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<
    "Decline enquiry" | "Cancel booking" | "Mark completed" | undefined
  >(() =>
    item?.status === "Confirmed"
      ? params.get("action") === "cancel"
        ? "Cancel booking"
        : params.get("action") === "complete"
          ? "Mark completed"
          : undefined
      : undefined,
  );
  const [calendarDuration, setCalendarDuration] = useState(
    !item && !calendar?.copy && (Boolean(calendar) || params.has("duration")),
  );
  const [drawnDuration, setDrawnDuration] = useState<number>();
  const saveInFlight = useRef(false);
  const [message, setMessage] = useState<ActivityAction>();
  const [note, setNote] = useState("");
  const [selected, setSelected] = useState("");
  const now = useNow();
  const settings = workspace.settings;
  const isEnquiry = kind === "enquiries";
  const closed =
    !!item &&
    ["Accepted", "Declined", "Completed", "Cancelled"].includes(item.status);
  const customer = workspace.customers.find(
    (row) => row.id === draft.customerId,
  );
  const confirmed =
    isEnquiry && item?.status === "Accepted"
      ? workspace.bookings.find((row) => row.enquiryId === item.id)
      : undefined;
  const [newClient, setNewClient] = useState(false);
  const [contact, setContact] = useState({ name: "", email: "", phone: "" });
  const [byDeadline, setByDeadline] = useState(
    !item && !calendar && Boolean(draft.readyBy),
  );
  const duration = minutesOf(draft);
  const autoStart =
    byDeadline && draft.readyBy && duration > 0
      ? new Date(Date.parse(draft.readyBy) - duration * minute).toISOString()
      : draft.start;
  const material = {
    ...draft,
    start: autoStart,
    activity: item?.activity ?? draft.activity,
  };
  const startTime = draft.start ? clockOf(draft.start, settings.timezone) : "";
  const readyTime = draft.readyBy
    ? clockOf(draft.readyBy, settings.timezone)
    : "";
  const schedule =
    !closed && material.start && material.lines.length > 0
      ? evaluate(workspace, material, { exclude: item?.id, now })
      : undefined;
  const segmentPreview = material.lines.length
    ? timetable(workspace, now, material, item?.id).segments.filter(
        (segment) => segment.itemId === draft.id,
      )
    : [];
  const windowStart = Date.parse(params.get("windowStart") ?? "");
  const windowEnd = Date.parse(params.get("windowEnd") ?? "");
  const hasOpenWindow =
    !item &&
    !isEnquiry &&
    !calendar &&
    Number.isFinite(windowStart) &&
    Number.isFinite(windowEnd) &&
    windowStart < windowEnd;
  const outsideOpenWindow =
    hasOpenWindow &&
    material.lines.length > 0 &&
    !fitsOpenWindow(segmentPreview, windowStart, windowEnd);
  function change(values: Partial<Appointment>) {
    setDraft((current) => ({ ...current, ...values }));
  }
  function setDate(day: string) {
    change({
      day,
      start:
        startTime && day
          ? instant(day, startTime, settings.timezone)
          : undefined,
      readyBy:
        readyTime && day
          ? instant(day, readyTime, settings.timezone)
          : undefined,
    });
  }
  async function run(
    command: (latest: Workspace) => Appointment | undefined,
    text: string,
    destination?: (value: Appointment) => string,
  ) {
    if (saveInFlight.current) return;
    saveInFlight.current = true;
    calendar?.onSaving(true);
    setError("");
    setBusy(true);
    try {
      const saved = await commit(command);
      if (saved) setDraft(structuredClone(saved));
      toast.success(text);
      if (saved && calendar) calendar.onSaved();
      else if (destination && saved) router.push(destination(saved));
      setMessage(undefined);
      setConfirm(undefined);
      setNote("");
    } catch (error) {
      setError(errorValue(error));
    } finally {
      saveInFlight.current = false;
      calendar?.onSaving(false);
      setBusy(false);
    }
  }
  function update(
    latest: Workspace,
    updater: (row: Appointment) => void,
    persistDraft = true,
  ) {
    const row = latest[kind].find((value) => value.id === draft.id);
    if (!row) throw new Error("This record is unavailable.");
    if (
      ["Accepted", "Declined", "Completed", "Cancelled"].includes(row.status) &&
      message !== "Add private note"
    )
      throw new Error("This record is closed.");
    if (persistDraft) {
      const activity = row.activity;
      Object.assign(row, structuredClone(draft), {
        activity,
        quote: row.quote,
        status: row.status,
        holdUntil: row.holdUntil,
      });
    }
    updater(row);
    return row;
  }
  const startOptions =
    draft.day && startTime
      ? localInstants(draft.day, startTime, settings.timezone)
      : [];
  const saveAction =
    !closed &&
    !(isEnquiry && item?.quote?.versions.length) &&
    (isEnquiry ? (
      <Button
        disabled={busy}
        onClick={() =>
          run(
            (latest) => acceptEnquiry(latest, material),
            "Booking confirmed",
            (saved) => "/admin/bookings/" + saved.id,
          )
        }
      >
        <Check /> Confirm booking
      </Button>
    ) : (
      <Button
        disabled={
          busy || (hasOpenWindow && (!schedule?.ok || outsideOpenWindow))
        }
        onClick={() =>
          run(
            (latest) => {
              if (hasOpenWindow) {
                const segments = timetable(
                  latest,
                  Date.now(),
                  material,
                ).segments.filter((segment) => segment.itemId === material.id);
                if (!fitsOpenWindow(segments, windowStart, windowEnd))
                  throw new Error(openWindowError);
              }
              if (!newClient) return saveBooking(latest, material);
              const validated = contactSchema.safeParse(contact);
              if (!validated.success)
                throw new Error(
                  "Enter the new customer's name, email and phone number.",
                );
              const { customer, identityReview } = upsertCustomer(
                latest,
                validated.data,
              );
              if (identityReview)
                throw new Error(
                  "The email and phone match different customer details. Check the contact information.",
                );
              return saveBooking(latest, {
                ...material,
                customerId: customer.id,
              });
            },
            item ? "Booking saved" : "Booking created",
            (saved) => "/admin/bookings/" + saved.id,
          )
        }
      >
        <Check /> {item ? "Save booking" : "Create booking"}
      </Button>
    ));
  return (
    <>
      {calendar ? (
        calendar.footer &&
        createPortal(
          <div className="flex flex-wrap items-center gap-3">
            {material.lines.length > 0 && (
              <span className="muted small">
                <Duration value={minutesOf(material)} /> ·{" "}
                {material.agreedPrice === undefined
                  ? estimateLabel(
                      material.lines,
                      settings,
                      travelCharge(material, settings),
                    )
                  : money(
                      priceOf(material) + travelCharge(material, settings),
                      settings,
                    )}
              </span>
            )}
            {saveAction}
          </div>,
          calendar.footer,
        )
      ) : (
        <PageHeader
          title={item ? (customer?.name ?? item.reference) : "New booking"}
          description={
            item
              ? [
                  item.reference,
                  draft.eventType,
                  draft.day ? dateLabel(draft.day, settings) : "",
                ]
                  .filter(Boolean)
                  .join(" · ")
              : hasOpenWindow
                ? "Selected window: " +
                  dateLabel(dayOf(windowStart, settings.timezone), settings) +
                  ", " +
                  timeLabel(windowStart, settings) +
                  " to " +
                  timeLabel(windowEnd, settings)
                : "Create an appointment received outside the website."
          }
        >
          {item && <Badge status={item.status} />}
          {item?.holdUntil && Date.parse(item.holdUntil) > now && (
            <Badge status="Held" />
          )}
          {confirmed && (
            <Button variant="outline" asChild>
              <Link href={"/admin/bookings/" + confirmed.id}>
                Open confirmed booking <ArrowRight />
              </Link>
            </Button>
          )}
          {saveAction}
        </PageHeader>
      )}
      <ErrorText>{error}</ErrorText>
      {item && (
        <QuotePanel
          enquiryId={isEnquiry ? item.id : item.enquiryId}
          appointment={material}
          settings={settings}
        />
      )}
      <div className="detail-grid mt-3">
        <div className="surface">
          <section className="form-section scroll-mt-20" id="appointment">
            <h2>Customer and appointment</h2>
            <fieldset disabled={closed} className="form-grid">
              {!newClient && (
                <Field label="Customer">
                  <select
                    value={draft.customerId}
                    onChange={(e) => change({ customerId: e.target.value })}
                  >
                    <option value="">Select customer</option>
                    {workspace.customers.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              {!item && (
                <Button
                  variant="outline"
                  className={editorStyles.customerSwitch}
                  data-existing={newClient || undefined}
                  onClick={() => {
                    setNewClient(!newClient);
                    if (!newClient) change({ customerId: "" });
                  }}
                >
                  {newClient ? (
                    <UserRound aria-hidden="true" />
                  ) : (
                    <UserRoundPlus aria-hidden="true" />
                  )}
                  {newClient ? "Choose an existing customer" : "Add a customer"}
                </Button>
              )}
              {newClient && (
                <div className="wide form-grid">
                  <Field label="Customer name">
                    <Input
                      value={contact.name}
                      autoComplete="name"
                      onChange={(event) =>
                        setContact({ ...contact, name: event.target.value })
                      }
                    />
                  </Field>
                  <Field label="Customer email">
                    <Input
                      type="email"
                      value={contact.email}
                      autoComplete="email"
                      onChange={(event) =>
                        setContact({ ...contact, email: event.target.value })
                      }
                    />
                  </Field>
                  <Field label="Customer phone">
                    <Input
                      type="tel"
                      value={contact.phone}
                      autoComplete="tel"
                      onChange={(event) =>
                        setContact({ ...contact, phone: event.target.value })
                      }
                    />
                  </Field>
                </div>
              )}
              {item && (
                <Field label="Event type">
                  <select
                    value={draft.eventType}
                    onChange={(e) => change({ eventType: e.target.value })}
                  >
                    {[...new Set([...eventNames, draft.eventType])].map(
                      (value) => (
                        <option key={value}>{value}</option>
                      ),
                    )}
                  </select>
                </Field>
              )}
              <Field label="Event date">
                <Input
                  type="date"
                  value={draft.day}
                  onChange={(e) => setDate(e.target.value)}
                />
              </Field>
              {!item && (
                <Field label="Schedule by">
                  <select
                    value={byDeadline ? "ready" : "start"}
                    onChange={(event) => {
                      setByDeadline(event.target.value === "ready");
                      if (event.target.value === "start")
                        change({ readyBy: undefined });
                    }}
                  >
                    <option value="start">Start time</option>
                    <option value="ready">Ready-by time</option>
                  </select>
                </Field>
              )}
              {!byDeadline && (
                <Field label="Start time">
                  <Input
                    type="time"
                    value={startTime}
                    onChange={(e) => {
                      const value = e.target.value;
                      change({
                        start: instant(draft.day, value, settings.timezone),
                      });
                      if (
                        value &&
                        !instant(draft.day, value, settings.timezone)
                      )
                        setError(
                          "This local time is unavailable on the selected date.",
                        );
                    }}
                  />
                </Field>
              )}
              {!byDeadline && startOptions.length > 1 && (
                <Field label="Repeated local time">
                  <select
                    value={draft.start}
                    onChange={(e) => change({ start: e.target.value })}
                  >
                    {startOptions.map((value, index) => (
                      <option key={value} value={new Date(value).toISOString()}>
                        {index ? "Second occurrence" : "First occurrence"}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              {(item || byDeadline) && (
                <Field label="Ready by">
                  <Input
                    type="time"
                    value={readyTime}
                    onChange={(e) =>
                      change({
                        readyBy: instant(
                          draft.day,
                          e.target.value,
                          settings.timezone,
                          true,
                        ),
                      })
                    }
                  />
                </Field>
              )}
              <Field label="Location">
                <select
                  value={draft.location}
                  onChange={(e) =>
                    change({
                      location: e.target.value as Location,
                      address:
                        e.target.value === "Salon"
                          ? { ...blankAddress }
                          : draft.address,
                    })
                  }
                >
                  {locationNames
                    .filter(
                      (value) =>
                        value === draft.location ||
                        (value === "Salon"
                          ? settings.mode !== "Mobile"
                          : settings.mode !== "Salon"),
                    )
                    .map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                </select>
              </Field>
              {draft.location !== "Salon" &&
                (
                  [
                    "venue",
                    "street",
                    "suburb",
                    "postcode",
                    "instructions",
                  ] as const
                ).map((key) => (
                  <Field
                    key={key}
                    label={
                      key === "street"
                        ? "Street address"
                        : key[0].toUpperCase() + key.slice(1)
                    }
                  >
                    <Input
                      value={draft.address[key]}
                      onChange={(e) =>
                        change({
                          address: { ...draft.address, [key]: e.target.value },
                        })
                      }
                    />
                  </Field>
                ))}
              {draft.locationStatus && (
                <div className="callout sm:col-span-2">
                  <p>
                    {draft.locationStatus === "undecided"
                      ? "The customer has not chosen a location."
                      : "The customer supplied an approximate location."}
                    {" Confirm the location with them before holding or booking a time."}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-2"
                    disabled={draft.location !== "Salon" && !(draft.address.street.trim() && draft.address.suburb.trim() && draft.address.postcode.trim())}
                    onClick={() => change({ locationStatus: undefined })}
                  >
                    Mark location confirmed
                  </Button>
                </div>
              )}
            </fieldset>
            {customer && (
              <p className="muted small mt-3">
                <Link
                  className="underline"
                  href={"/admin/customers/" + customer.id}
                >
                  {customer.email}
                </Link>{" "}
                · {customer.phone}
              </p>
            )}
          </section>
          <section className="form-section">
            <h2>Services and pricing</h2>
            <fieldset disabled={closed} className="stack">
              {draft.lines.map((line, index) => (
                <div
                  key={line.serviceId}
                  className="grid grid-cols-[minmax(0,1fr)_65px_36px] items-center gap-2"
                >
                  <div>
                    <strong>{line.name}</strong>
                    <div className="muted small">
                      {line.minutes} min each ·{" "}
                      {line.pricing === "Custom quote"
                        ? "Custom quote"
                        : money(line.price, settings)}
                    </div>
                  </div>
                  <Input
                    aria-label={line.name + " quantity"}
                    type="number"
                    min={1}
                    max={
                      workspace.services.find(
                        (row) => row.id === line.serviceId,
                      )?.max ?? 20
                    }
                    value={line.quantity}
                    onChange={(e) =>
                      change({
                        lines: draft.lines.map((row, i) =>
                          i === index
                            ? {
                                ...row,
                                quantity: Math.max(1, Number(e.target.value)),
                              }
                            : row,
                        ),
                      })
                    }
                  />
                  <Button
                    aria-label={"Remove " + line.name}
                    size="icon"
                    variant="outline"
                    className={editorStyles.remove}
                    onClick={() =>
                      change({
                        lines: draft.lines.filter((_, i) => i !== index),
                      })
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
              {!closed && (
                <div className="flex gap-2">
                  <select
                    aria-label="Add service"
                    className="input"
                    value={selected}
                    onChange={(e) => setSelected(e.target.value)}
                  >
                    <option value="">Select a service</option>
                    {workspace.services
                      .filter(
                        (row) =>
                          row.active &&
                          compatible(row, draft.location, settings.mode) &&
                          !draft.lines.some(
                            (line) => line.serviceId === row.id,
                          ),
                      )
                      .map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.name}
                        </option>
                      ))}
                  </select>
                  <Button
                    variant="outline"
                    disabled={!selected}
                    onClick={() => {
                      const service = workspace.services.find(
                        (row) => row.id === selected,
                      );
                      if (service)
                        change({
                          lines: [...draft.lines, snapshot(service, 1)],
                          ...(calendarDuration ? { duration: undefined } : {}),
                        });
                      if (service && calendarDuration) {
                        setDrawnDuration(minutesOf(draft));
                        setCalendarDuration(false);
                      }
                      setSelected("");
                    }}
                  >
                    <Plus /> Add
                  </Button>
                </div>
              )}
              {drawnDuration !== undefined &&
                drawnDuration !== minutesOf(draft) && (
                  <p className="muted small" role="status">
                    Selected time was {drawnDuration} min. Selected services now
                    reserve {minutesOf(draft)} min.
                  </p>
                )}
              <details
                className={"studio-disclosure " + editorStyles.adjustment}
              >
                <summary>
                  <ChevronRight size={16} aria-hidden="true" /> Adjust booking
                  details
                </summary>
                <div className={"form-grid " + editorStyles.fields}>
                  <Field label="Adjust appointment duration (minutes)">
                    <Input
                      type="number"
                      min={1}
                      max={1440}
                      value={draft.duration ?? ""}
                      placeholder={String(minutesOf(draft))}
                      onChange={(e) => {
                        setCalendarDuration(false);
                        setDrawnDuration(undefined);
                        change({
                          duration: e.target.value
                            ? Number(e.target.value)
                            : undefined,
                        });
                      }}
                    />
                  </Field>
                  <Field label={"Booking price (" + settings.currency + ")"}>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={
                        draft.agreedPrice === undefined
                          ? ""
                          : draft.agreedPrice / 100
                      }
                      placeholder={(priceOf(draft) / 100).toFixed(2)}
                      onChange={(e) =>
                        change({
                          agreedPrice: e.target.value
                            ? Math.round(Number(e.target.value) * 100)
                            : undefined,
                        })
                      }
                    />
                  </Field>
                </div>
              </details>
            </fieldset>
          </section>
          {draft.location !== "Salon" && (
            <details className="form-section studio-disclosure">
              <summary>Adjust travel estimates</summary>
              <fieldset
                disabled={closed}
                className={"form-grid " + editorStyles.fields}
              >
                {(
                  [
                    {
                      key: "inbound",
                      label: "Travel time to appointment (minutes)",
                    },
                    {
                      key: "outbound",
                      label: "Travel time to next appointment (minutes)",
                    },
                    { key: "distance", label: "Travel distance (km)" },
                    {
                      key: "setupMinutes",
                      label: "Preparation time (minutes)",
                    },
                    { key: "packingMinutes", label: "Packing time (minutes)" },
                    {
                      key: "travelFee",
                      label:
                        "Travel charge override (" + settings.currency + ")",
                    },
                  ] as const
                ).map(({ key, label }) => (
                  <Field key={key} label={label}>
                    <Input
                      type="number"
                      min={0}
                      step={
                        key === "distance" || key === "travelFee" ? 0.01 : 1
                      }
                      value={
                        draft[key] === undefined
                          ? ""
                          : draft[key] / (key === "travelFee" ? 100 : 1)
                      }
                      onChange={(e) =>
                        change({
                          [key]: e.target.value
                            ? Math.round(Number(e.target.value) * 100) /
                              (key === "travelFee" ? 1 : 100)
                            : undefined,
                        })
                      }
                    />
                  </Field>
                ))}
              </fieldset>
            </details>
          )}
          <section className="form-section">
            <h2>{item ? "Notes and inspiration" : "Notes"}</h2>
            <div className="stack">
              <Field label={item ? "Customer notes" : "Notes (optional)"}>
                <textarea
                  disabled={closed}
                  value={draft.notes}
                  onChange={(e) => change({ notes: e.target.value })}
                />
              </Field>
              {item && (
                <Field label="Special requirements">
                  <textarea
                    disabled={closed}
                    value={draft.requirements}
                    onChange={(e) => change({ requirements: e.target.value })}
                  />
                </Field>
              )}
              {draft.photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {draft.photos.map((photo, index) => (
                    <Media
                      key={photo}
                      src={photo}
                      alt={"Inspiration " + (index + 1)}
                      className="aspect-square w-full rounded-lg object-cover"
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
        <div className="stack">
          <section className="surface">
            <div className="panel-heading">
              <h2>Schedule and estimate</h2>
              <Clock3 size={15} className="muted" />
            </div>
            <div className="form-section stack">
              {outsideOpenWindow ? (
                <p className="callout" role="status">
                  {openWindowError}
                </p>
              ) : (
                schedule && (
                  <p
                    className={
                      schedule.ok ? "text-green-800 text-xs" : "callout"
                    }
                  >
                    {schedule.ok ? "Schedule check passed" : schedule.reason}
                  </p>
                )
              )}
              {item?.manualReview && (
                <p className="callout">This enquiry requires manual review.</p>
              )}
              <div className="summary-lines text-xs">
                {segmentPreview.map((segment) => (
                  <div key={segment.id}>
                    <span>
                      {segment.kind === "service" ? "Services" : segment.title}
                    </span>
                    <strong>
                      {timeLabel(segment.start, settings)} to{" "}
                      {timeLabel(segment.end, settings)}
                      {dayOf(segment.start, settings.timezone) !== draft.day
                        ? " · " +
                          dateLabel(
                            dayOf(segment.start, settings.timezone),
                            settings,
                            { day: "numeric", month: "short" },
                          )
                        : ""}
                    </strong>
                  </div>
                ))}
                <div className="divider">
                  <span>Duration</span>
                  <strong>
                    <Duration value={minutesOf(draft)} />
                  </strong>
                </div>
                {draft.location !== "Salon" && (
                  <div>
                    <span>Travel charge</span>
                    <strong>
                      {money(travelCharge(draft, settings), settings)}
                    </strong>
                  </div>
                )}
                <div>
                  <span>Total</span>
                  <strong>
                    {draft.agreedPrice === undefined
                      ? estimateLabel(
                          draft.lines,
                          settings,
                          travelCharge(draft, settings),
                        )
                      : money(
                          priceOf(draft) + travelCharge(draft, settings),
                          settings,
                        )}
                  </strong>
                </div>
              </div>
            </div>
          </section>
          {item && (
            <section className="surface">
              <div className="panel-heading">
                <h2>Actions</h2>
              </div>
              <div className="form-section flex flex-wrap gap-2">
                {!closed && isEnquiry && (
                  <>
                    <details className="studio-disclosure w-full">
                      <summary>More enquiry actions</summary>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            run(
                              (latest) =>
                                update(latest, (row) => {
                                  if (
                                    row.holdUntil &&
                                    Date.parse(row.holdUntil) > Date.now()
                                  ) {
                                    const result = evaluate(latest, row, {
                                      exclude: row.id,
                                    });
                                    if (!result.ok)
                                      throw new Error(result.reason);
                                  }
                                  log(row, "Enquiry edited");
                                }),
                              "Enquiry saved",
                            )
                          }
                        >
                          Save edits
                        </Button>
                        <Button
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            run(
                              (latest) =>
                                update(latest, (row) => {
                                  row.status = "Under review";
                                  log(row, "Review started");
                                }),
                              "Enquiry under review",
                            )
                          }
                        >
                          Start review
                        </Button>
                        <Button
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            run((latest) => {
                              holdEnquiry(latest, material);
                              return latest.enquiries.find(
                                (row) => row.id === draft.id,
                              );
                            }, "Temporary hold placed")
                          }
                        >
                          Hold slot
                        </Button>
                        {item.holdUntil && (
                          <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              run(
                                (latest) =>
                                  update(
                                    latest,
                                    (row) => {
                                      row.holdUntil = undefined;
                                      log(row, "Hold released");
                                    },
                                    false,
                                  ),
                                "Hold released",
                              )
                            }
                          >
                            Release hold
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          onClick={() => setMessage("Request information")}
                        >
                          Request information
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => setMessage("Record customer reply")}
                        >
                          Record customer reply
                        </Button>
                      </div>
                    </details>
                    <Button
                      variant="outline"
                      onClick={() => setMessage("Propose alternative")}
                    >
                      Suggest another time
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setConfirm("Decline enquiry")}
                    >
                      Decline enquiry
                    </Button>
                  </>
                )}
                {!closed && !isEnquiry && (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => setConfirm("Mark completed")}
                    >
                      Mark completed
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setConfirm("Cancel booking")}
                    >
                      Cancel booking
                    </Button>
                  </>
                )}
                <Button
                  variant="outline"
                  onClick={() => setMessage("Add private note")}
                >
                  Add private note
                </Button>
              </div>
            </section>
          )}
          {item && (
            <section className="surface">
              <div className="panel-heading">
                <h2>Activity</h2>
              </div>
              <div className="form-section stack">
                {[...item.activity].reverse().map((entry) => (
                  <div key={entry.id} className="text-xs">
                    <strong>{entry.label}</strong>
                    <p className="muted">
                      {dateLabel(dayOf(entry.at, settings.timezone), settings)}{" "}
                      · {timeLabel(entry.at, settings)}
                    </p>
                    {entry.note && (
                      <p className="mt-1 whitespace-pre-wrap">{entry.note}</p>
                    )}
                  </div>
                ))}
                {!item.activity.length && <Empty title="No activity yet" />}
              </div>
            </section>
          )}
        </div>
      </div>
      {message && (
        <Dialog
          open
          onChange={(value) => {
            if (!value) {
              setMessage(undefined);
              setNote("");
            }
          }}
          title={message}
        >
          <div className="stack mt-4">
            <Field
              label={
                message === "Add private note"
                  ? "Private note"
                  : "Message or call summary"
              }
            >
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
            <p className="muted small">
              Recorded in the activity history. Use your usual contact channel
              for customer messages.
            </p>
            <ErrorText>{error}</ErrorText>
            <Button
              disabled={!note.trim() || busy}
              onClick={() =>
                run(
                  (latest) =>
                    update(
                      latest,
                      (row) => {
                        if (message === "Propose alternative") {
                          const result = evaluate(latest, row, {
                            exclude: row.id,
                          });
                          if (!result.ok) throw new Error(result.reason);
                          row.status = "Awaiting response";
                          row.holdUntil = undefined;
                        }
                        if (message === "Request information")
                          row.status = "Awaiting response";
                        if (message === "Record customer reply")
                          row.status = "Under review";
                        log(row, message, note.trim());
                        if (message !== "Add private note")
                          notify(
                            latest,
                            message,
                            row.reference,
                            "/admin/enquiries/" + row.id,
                          );
                      },
                      message === "Propose alternative",
                    ),
                  "Activity recorded",
                )
              }
            >
              Save activity
            </Button>
          </div>
        </Dialog>
      )}
      {confirm && (
        <Confirm
          title={confirm}
          busy={busy}
          onClose={() => setConfirm(undefined)}
          onConfirm={() =>
            run(
              (latest) =>
                update(
                  latest,
                  (row) => {
                    row.status =
                      confirm === "Decline enquiry"
                        ? "Declined"
                        : confirm === "Cancel booking"
                          ? "Cancelled"
                          : "Completed";
                    row.holdUntil = undefined;
                    log(row, row.status);
                    notify(
                      latest,
                      row.status,
                      row.reference,
                      "/admin/" + kind + "/" + row.id,
                    );
                  },
                  false,
                ),
              confirm === "Mark completed"
                ? "Booking completed"
                : confirm === "Decline enquiry"
                  ? "Enquiry declined"
                  : "Booking cancelled",
            )
          }
        >
          {confirm === "Mark completed"
            ? "Record the appointment in the customer’s completed history."
            : "This will close the record and release any reserved time."}
          <ErrorText>{error}</ErrorText>
        </Confirm>
      )}
    </>
  );
}
