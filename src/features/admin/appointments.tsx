"use client";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { AdminPrefetchLink as Link, schedulePrefetch } from "./prefetch";
import {
  ArrowRight,
  CalendarCheck,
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
  ErrorText,
  Field,
  Input,
  Media,
  PageHeader,
  SearchInput,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  bookingCustomersQuery,
  type CustomerOption,
  type AppointmentDetail,
} from "./appointment-query";
import { calendarQuery } from "./schedule-query";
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
import { api } from "@/lib/http-client";
import { privateSessionVersion } from "@/lib/private-session";
import { publishStudioChanges } from "@/lib/query-provider";
import { commit, markLegacyWorkspaceStale } from "@/lib/repository";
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
import { decideEnquiry, enquiryDecisions, type EnquiryDecision } from "@/lib/enquiry-actions";
import { EnquiryManagement, enquiryActionDetails } from "./enquiry-management";
import { quotedAppointment } from "@/lib/quote-state";
import { ownerQuoteQuery } from "./queries";
import { enquiryActionPlan, type EnquiryAction } from "./enquiry-action-plan";
import { AppointmentActivity } from "./appointment-activity";

const locationNames: Location[] = ["Salon", "Home", "Venue", "Other"];
const loadQuotePanel = () => import("./quote-panel");
const QuotePanel = dynamic(() => loadQuotePanel().then((module) => module.QuotePanel));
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

const eventNames = ["Wedding", "Bridal trial", "Special occasion", "Other"];
type ActivityAction =
  | "Propose alternative"
  | "Request information"
  | "Record customer reply"
  | "Add private note";
const activityTitles: Record<ActivityAction, string> = {
  "Propose alternative": "Suggest another date or time",
  "Request information": "Request information",
  "Record customer reply": "Add customer reply",
  "Add private note": "Add internal note",
};
const errorValue = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong.";
function editableSignature(value: Appointment) {
  return JSON.stringify([
    value.customerId, value.day, value.start, value.readyBy, value.eventType,
    value.location, value.locationStatus, value.duration, value.agreedPrice,
    value.inbound, value.outbound, value.setupMinutes, value.packingMinutes,
    value.distance, value.travelFee, value.notes, value.requirements,
    [value.address.venue, value.address.street, value.address.suburb, value.address.postcode, value.address.instructions],
    value.lines.map((line) => [line.serviceId, line.name, line.quantity, line.minutes, line.price, line.pricing, line.prep]),
  ]);
}
export function AppointmentEditor({
  workspace,
  item,
  kind,
  calendar,
  detailUpdatedAt,
  emailActivity,
  scheduleRange,
}: {
  workspace: Workspace;
  item?: Appointment;
  detailUpdatedAt?: number;
  emailActivity?: Record<string, string>;
  scheduleRange?: { from: string; to: string };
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
  const [decision, setDecision] = useState<EnquiryDecision>();
  const [confirmDirect, setConfirmDirect] = useState(false);
  const [pendingAction, setPendingAction] = useState<EnquiryAction>();
  const [quoteIntent, setQuoteIntent] = useState<"edit" | "send" | "confirm">();
  const quoteAction = useRef<(action: "edit" | "send" | "confirm") => void>(null);
  const [openNewQuote, setOpenNewQuote] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<
    "Cancel booking" | "Mark completed" | undefined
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
  const draftActivity = useRef(item?.activity.at(-1)?.id);
  const [message, setMessage] = useState<ActivityAction>();
  const [note, setNote] = useState("");
  const noteRequest = useRef<{ note: string; id: string } | undefined>(
    undefined,
  );
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState("");
  const now = useNow();
  const settings = workspace.settings;
  const isEnquiry = kind === "enquiries";
  const closed =
    !!item &&
    ["Accepted", "Declined", "Completed", "Cancelled"].includes(item.status);
  const owner = useOwnerScope();
  const appointmentWrite = useMutation({
    scope: { id: [owner, kind, item?.id ?? "new"].join(":") },
    gcTime: 0,
    mutationFn: (write: () => Promise<Appointment>) => write(),
  });
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerTerm, setCustomerTerm] = useState("");
  const [pickedCustomer, setPickedCustomer] = useState<CustomerOption>();
  const [newClient, setNewClient] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setCustomerTerm(customerSearch.trim()), 200);
    return () => clearTimeout(timer);
  }, [customerSearch]);
  const customerQuery = useQuery({
    ...bookingCustomersQuery(owner, customerTerm),
    enabled: Boolean(owner && !closed && !newClient && (!item || customerTerm)),
  });
  const customerOptions = [
    ...new Map(
      [
        ...workspace.customers,
        ...(customerQuery.data ?? []),
        ...(pickedCustomer ? [pickedCustomer] : []),
      ].map((row) => [row.id, row]),
    ).values(),
  ];
  const customer = customerOptions.find((row) => row.id === draft.customerId);
  const confirmed =
    isEnquiry && item?.status === "Accepted"
      ? workspace.bookings.find((row) => row.enquiryId === item.id)
      : undefined;
  const [contact, setContact] = useState({ name: "", email: "", phone: "" });
  const [byDeadline, setByDeadline] = useState(
    !item && !calendar && Boolean(draft.readyBy),
  );
  const [sourceItem, setSourceItem] = useState(item);
  if (item !== sourceItem) {
    setSourceItem(item);
    if (item && sourceItem && editableSignature(draft) === editableSignature(sourceItem)) {
      setDraft(structuredClone(item));
    }
  }
  const duration = minutesOf(draft);
  const latestQuote = item?.quote?.versions.at(-1);
  const autoStart =
    byDeadline && draft.readyBy && duration > 0
      ? new Date(Date.parse(draft.readyBy) - duration * minute).toISOString()
      : draft.start;
  const activity = item?.activity ?? draft.activity;
  const material = useMemo(() => ({ ...draft, start: autoStart, activity }), [draft, autoStart, activity]);
  const dirty = Boolean(isEnquiry && !closed && item && editableSignature(draft) !== editableSignature(item));
  const latestActivity = item?.activity.at(-1)?.id;
  useEffect(() => {
    if (!dirty) draftActivity.current = latestActivity;
  }, [dirty, latestActivity]);
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => event.preventDefault();
    const navigate = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target || link.download || link.matches('[href^="#"]') || link.href === location.href) return;
      if (!window.confirm("Leave this enquiry with unsaved changes?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", navigate, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", navigate, true);
    };
  }, [dirty]);
  const startTime = draft.start ? clockOf(draft.start, settings.timezone) : "";
  const readyTime = draft.readyBy
    ? clockOf(draft.readyBy, settings.timezone)
    : "";
  const startDay = material.start
    ? dayOf(material.start, settings.timezone)
    : material.day;
  const outsideRange = Boolean(
    owner &&
    scheduleRange &&
    startDay &&
    (startDay < scheduleRange.from ||
      startDay > scheduleRange.to ||
      material.day < scheduleRange.from ||
      material.day > scheduleRange.to),
  );
  const previewRange = useQuery({
    ...calendarQuery(owner, startDay.slice(0, 7)),
    enabled: outsideRange && !closed && /^\d{4}-\d{2}-\d{2}$/.test(startDay),
  });
  const previewWorkspace = outsideRange ? previewRange.data : workspace;
  const appointmentId = item?.id;
  const schedule = useMemo(() =>
    previewWorkspace && !closed && material.start && material.lines.length > 0
      ? evaluate(previewWorkspace, material, { exclude: appointmentId, now })
      : undefined, [previewWorkspace, closed, material, appointmentId, now]);
  const quoted = useMemo(() => latestQuote?.state === "Accepted" ? quotedAppointment(material, latestQuote) : undefined,
    [latestQuote, material]);
  const quotedDay = quoted?.start ? dayOf(quoted.start, settings.timezone) : quoted?.day ?? "";
  const quoteOutsideRange = Boolean(owner && quotedDay && scheduleRange && (quotedDay < scheduleRange.from || quotedDay > scheduleRange.to));
  const quotePreview = useQuery({
    ...calendarQuery(owner, quotedDay.slice(0, 7)),
    enabled: quoteOutsideRange,
  });
  const quoteWorkspace = quoteOutsideRange ? quotePreview.data : workspace;
  const quoteSchedule = useMemo(() => quoted && quoteWorkspace
    ? evaluate(quoteWorkspace, quoted, { exclude: appointmentId, now })
    : undefined, [quoted, quoteWorkspace, appointmentId, now]);
  const segmentPreview = useMemo(() => previewWorkspace && material.lines.length
    ? timetable(previewWorkspace, now, material, appointmentId).segments.filter((segment) => segment.itemId === material.id)
    : [], [previewWorkspace, material, now, appointmentId]);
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
    Boolean(previewWorkspace) &&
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
    scoped?: () => Promise<Appointment>,
    privateNote = false,
  ) {
    if (saveInFlight.current) return;
    saveInFlight.current = true;
    calendar?.onSaving(true);
    setError("");
    setBusy(true);
    try {
      const session = privateSessionVersion();
      const saved = await (scoped ? appointmentWrite.mutateAsync(scoped) : commit(command));
      if (session !== privateSessionVersion()) return;
      if (scoped && saved) markLegacyWorkspaceStale();
      if (scoped && saved?.id === item?.id && saved) {
        const key = ["admin", owner, kind, "detail", saved.id];
        await queryClient.cancelQueries({ queryKey: key });
        if (session !== privateSessionVersion()) return;
        queryClient.setQueriesData<AppointmentDetail>(
          { queryKey: key },
          (current) => {
            if (
              !current?.item ||
              !current.item.activity.every(
                ({ id }, index) => id === saved.activity[index]?.id,
              )
            )
              return current;
            if (!privateNote && current.item.customerId !== saved.customerId)
              return current;
            return {
              ...current,
              item: privateNote
                ? { ...current.item, activity: saved.activity }
                : saved,
            };
          },
        );
      }
      if (scoped && saved) {
        if (privateNote) {
          publishStudioChanges(["appointment-activity"]);
          noteRequest.current = undefined;
        } else {
          publishStudioChanges([
            kind,
            "notifications",
            ...(isEnquiry && saved.id !== item?.id ? ["bookings" as const] : []),
            ...(saved.customerId !== item?.customerId ? ["customers" as const] : []),
          ]);
          void queryClient.invalidateQueries({
            queryKey: ["admin", owner, "customers", "record", saved.customerId],
          });
        }
      }
      if (
        saved &&
        saved.id === item?.id &&
        (!privateNote || saved.activity.at(-2)?.id === draftActivity.current)
      )
        draftActivity.current = saved.activity.at(-1)?.id;
      if (saved) {
        setDraft((current) =>
          privateNote
            ? { ...current, activity: saved.activity }
            : structuredClone(saved),
        );
      }
      toast.success(text);
      if (saved && calendar) calendar.onSaved();
      else if (destination && saved) router.push(destination(saved));
      setMessage(undefined);
      setConfirm(undefined);
      setDecision(undefined);
      setConfirmDirect(false);
      setNote("");
    } catch (error) {
      setError(errorValue(error));
    } finally {
      saveInFlight.current = false;
      setPendingAction(undefined);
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
      Object.assign(row, structuredClone(material), {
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
  function saveRemote(
    action:
      | "accept"
      | "save"
      | "decline"
      | "approve"
      | "cancelEnquiry"
      | "cancel"
      | "complete"
      | "edit"
      | "hold"
      | "review"
      | "alternative"
      | "releaseHold"
      | "information"
      | "reply",
    customerMessage = note,
  ) {
    const values = {
      ...material,
      quote: undefined,
      activity: undefined,
      photos: undefined,
    };
    // Quote, image and activity data already belong to the authoritative record.
    const payload = {
      action,
      expectedActivity: draftActivity.current,
      note: ["alternative", "information", "reply", "approve", "decline", "cancelEnquiry"].includes(action)
        ? customerMessage.trim() || undefined
        : undefined,
      ...(["accept", "save", "edit", "hold", "review", "alternative"].includes(
        action,
      )
        ? {
            draft: values,
            contact: newClient ? contact : undefined,
            window: hasOpenWindow
              ? { from: windowStart, to: windowEnd }
              : undefined,
          }
        : {}),
    };
    return api<Appointment>(
      `/api/admin/appointments/${kind}/${encodeURIComponent(item?.id ?? "new")}`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  }
  const saveAction = !closed && !isEnquiry && (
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
            owner ? () => saveRemote("save") : undefined,
          )
        }
      >
        <Check /> {item ? "Save booking" : "Create booking"}
      </Button>
  );
  const holdActive = Boolean(item?.holdUntil && Date.parse(item.holdUntil) > now);
  const estimate = estimateLabel(draft.lines, settings, travelCharge(draft, settings));
  const management = item && isEnquiry ? enquiryActionPlan(item, {
    hasBooking: Boolean(confirmed),
    holdActive,
    scheduleReady: Boolean(schedule?.ok),
    confirmationReady: Boolean(customer && (latestQuote ? quoteSchedule?.ok : schedule?.ok)),
  }) : undefined;
  function openActivity(action: ActivityAction) {
    setError("");
    setNote("");
    setMessage(action);
  }
  function openQuotation(action: "edit" | "send" | "confirm") {
    if (quoteAction.current) quoteAction.current(action);
    else if (action === "edit" && !latestQuote) setOpenNewQuote(true);
    else setQuoteIntent(action);
  }
  function manage(action: EnquiryAction) {
    if (!management || saveInFlight.current || (dirty && action !== "note" && action !== "alternative")) return;
    if (![management.primary, ...management.supporting, ...management.negative, ...management.more].includes(action)) return;
    setError("");
    switch (action) {
      case "approve":
      case "decline":
      case "cancelEnquiry":
        setNote("");
        setDecision(action);
        break;
      case "createQuote":
      case "editQuote":
      case "sendQuote":
        openQuotation(action === "sendQuote" ? "send" : "edit");
        break;
      case "confirm":
        if (latestQuote) openQuotation("confirm");
        else setConfirmDirect(true);
        break;
      case "hold":
      case "release": {
        const hold = action === "hold";
        setPendingAction(action);
        void run((latest) => {
          if (!hold) return update(latest, (row) => {
            row.holdUntil = undefined;
            log(row, "Hold released");
          }, false);
          holdEnquiry(latest, material);
          return latest.enquiries.find((row) => row.id === draft.id);
        }, hold ? "Time reserved temporarily" : "Temporary reservation released",
        undefined, owner ? () => saveRemote(hold ? "hold" : "releaseHold") : undefined);
        break;
      }
      default:
        openActivity({
          request: "Request information",
          alternative: "Propose alternative",
          reply: "Record customer reply",
          note: "Add private note",
        }[action] as ActivityAction);
    }
  }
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
          {item && !isEnquiry && <Badge status={item.status} />}
          {item?.holdUntil && Date.parse(item.holdUntil) > now && (
            <Badge status="Held" />
          )}
          {saveAction}
        </PageHeader>
      )}
      {!management && !confirm && <ErrorText>{error}</ErrorText>}
      {item && management && (
        <div className="mb-4">
          <EnquiryManagement
            status={item.status === "Accepted"
              ? confirmed?.status === "Cancelled" ? "Booking cancelled" : confirmed?.status === "Completed" ? "Booking completed" : confirmed ? "Booking confirmed" : "Accepted"
              : item.status === "Awaiting response" ? "Awaiting reply" : item.status}
            facts={[
              { label: "Event date", value: draft.day ? dateLabel(draft.day, settings) : "To be agreed" },
              { label: "Ready by", value: draft.readyBy ? timeLabel(draft.readyBy, settings) : "To be agreed" },
              { label: "Service duration", value: duration ? <Duration value={duration} /> : "To be agreed" },
              { label: "Estimated total", value: estimate },
            ]}
            plan={management}
            booking={confirmed && <Button asChild variant="positive"><Link href={"/admin/bookings/" + confirmed.id}>{confirmed.status === "Confirmed" ? "View confirmed booking" : "View booking"} <ArrowRight aria-hidden="true" /></Link></Button>}
            busy={busy}
            blocked={dirty}
            pending={pendingAction}
            error={!decision && !message && !confirmDirect ? error : undefined}
            onAction={manage}
            prefetchQuotation={() => {
              void loadQuotePanel().catch(() => undefined);
              if (owner) schedulePrefetch(queryClient, ownerQuoteQuery(owner, item.id), 0);
            }}
          />
        </div>
      )}
      {item && (openNewQuote || quoteIntent || item.quote?.versions.length || (!isEnquiry && item.enquiryId)) && (
        <QuotePanel
          enquiryId={isEnquiry ? item.id : item.enquiryId}
          appointment={material}
          settings={settings}
          initialQuote={
            isEnquiry && item && detailUpdatedAt
              ? { source: item, bookingId: confirmed?.id }
              : undefined
          }
          initialQuoteUpdatedAt={detailUpdatedAt}
          manageRef={isEnquiry ? quoteAction : undefined}
          requestedAction={quoteIntent}
          onRequestedAction={() => setQuoteIntent(undefined)}
          beginMutation={() => {
            if (saveInFlight.current || dirty) return false;
            saveInFlight.current = true;
            setBusy(true);
            return true;
          }}
          endMutation={() => { saveInFlight.current = false; setBusy(false); }}
          recipient={customer?.email}
          blocked={busy || dirty}
          startEditing={openNewQuote && !latestQuote}
        />
      )}
      <div className="detail-grid mt-3">
        <div className="surface">
          <section className="form-section scroll-mt-20" id="appointment">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2>Customer and appointment</h2>
              {isEnquiry && !closed && (
                <div className="flex flex-wrap items-center gap-2">
                  {dirty && <span className="small muted" role="status">Unsaved changes</span>}
                  {dirty && <Button variant="ghost" onClick={() => {
                    if (item) {
                      draftActivity.current = item.activity.at(-1)?.id;
                      setDraft(structuredClone(item));
                    }
                    setError("");
                  }} disabled={busy}>Discard changes</Button>}
                  <Button variant={dirty ? "default" : "outline"} disabled={!dirty || busy} onClick={() =>
                    run((latest) => update(latest, (row) => {
                      if (holdActive) {
                        const checked = evaluate(latest, row, { exclude: row.id });
                        if (!checked.ok) throw new Error(checked.reason);
                      }
                      log(row, "Enquiry edited");
                    }), "Changes saved", undefined, owner ? () => saveRemote("edit") : undefined)}>
                    <Check /> {busy ? "Saving…" : "Save changes"}
                  </Button>
                </div>
              )}
            </div>
            <fieldset disabled={closed} className="form-grid">
              {owner && !closed && !newClient && (
                <div className="wide">
                  <Field label="Find an existing customer">
                    <SearchInput
                      value={customerSearch}
                      onChange={(value) =>
                        setCustomerSearch(value.slice(0, 100))
                      }
                      placeholder="Search by name, email or phone"
                    />
                  </Field>
                  {customerQuery.isError && (
                    <ErrorText>{customerQuery.error.message}</ErrorText>
                  )}
                  {customerQuery.isFetching && (
                    <small role="status">Finding customers…</small>
                  )}
                </div>
              )}
              {!newClient && (
                <Field label="Customer">
                  <select
                    value={draft.customerId}
                    onChange={(e) => {
                      setPickedCustomer(
                        customerOptions.find(({ id }) => id === e.target.value),
                      );
                      change({ customerId: e.target.value });
                    }}
                  >
                    <option value="">Select customer</option>
                    {customerOptions.map((row) => (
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
                    {
                      " Confirm the location with them before holding or booking a time."
                    }
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-2"
                    disabled={
                      draft.location !== "Salon" &&
                      !(
                        draft.address.street.trim() &&
                        draft.address.suburb.trim() &&
                        draft.address.postcode.trim()
                      )
                    }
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
              {outsideRange && !closed && !previewWorkspace && (
                <p className="muted small" role="status">
                  {previewRange.isError
                    ? "Schedule preview unavailable. Saving checks the current schedule."
                    : "Checking schedule…"}
                </p>
              )}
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
          {item && !isEnquiry && (
            <section className="surface">
              <div className="panel-heading"><h2>Manage booking</h2></div>
              <div className="form-section flex flex-wrap gap-2">
                {!closed && (
                  <>
                    <Button variant="outline" disabled={busy} onClick={() => setConfirm("Mark completed")}>Mark completed</Button>
                    <Button variant="neutral" disabled={busy} onClick={() => setConfirm("Cancel booking")}>Cancel booking</Button>
                  </>
                )}
                <Button variant="neutral" disabled={busy} onClick={() => setMessage("Add private note")}>Add internal note</Button>
              </div>
            </section>
          )}
          {item && <AppointmentActivity entries={item.activity} settings={settings} emailActivity={emailActivity} />}
        </div>
      </div>
      {message && (
        <Dialog
          open
          onChange={(value) => {
            if (!value && !busy) {
              setMessage(undefined);
              setNote("");
              setError("");
            }
          }}
          title={activityTitles[message]}
        >
          <div className="stack mt-4">
            <Field
              label={
                message === "Add private note"
                  ? "Internal note"
                  : message === "Record customer reply" ? "Customer reply" : "Message to customer"
              }
            >
              <textarea
                name="activity-message"
                disabled={busy}
                value={note}
                maxLength={2000}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
            {dirty && message === "Propose alternative" && <p className="small muted">Your changes will be saved with the suggestion.</p>}
            <p className="muted small">
              {message === "Add private note" || message === "Record customer reply"
                ? "Saved in the studio’s activity history."
                : owner && customer?.email ? "A customer email will be queued after you send this." : "This message will be saved in the activity history."}
            </p>
            <ErrorText>{error}</ErrorText>
            <Button
              disabled={!note.trim() || busy || (dirty && message !== "Add private note" && message !== "Propose alternative")}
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
                  message === "Request information" ? "Information requested" : message === "Propose alternative" ? "Alternative recorded" : message === "Add private note" ? "Internal note added" : "Customer reply added",
                  undefined,
                  owner && item && message === "Add private note"
                    ? () => {
                        const trimmed = note.trim();
                        if (noteRequest.current?.note !== trimmed) {
                          noteRequest.current = {
                            note: trimmed,
                            id: crypto.randomUUID(),
                          };
                        }
                        return api<Appointment>(
                          `/api/admin/appointments/${kind}/${encodeURIComponent(item.id)}`,
                          {
                            method: "PATCH",
                            body: JSON.stringify({
                              note: trimmed,
                              requestId: noteRequest.current.id,
                            }),
                          },
                        );
                      }
                    : owner
                      ? () =>
                          saveRemote(
                            message === "Propose alternative"
                              ? "alternative"
                              : message === "Request information"
                                ? "information"
                                : "reply",
                          )
                      : undefined,
                  message === "Add private note",
                )
              }
            >
              {busy ? "Saving…" : message === "Request information" ? "Send request" : message === "Propose alternative" ? "Send suggestion" : "Save to activity"}
            </Button>
          </div>
        </Dialog>
      )}
      {confirmDirect && item && (
        <Dialog open onChange={(open) => { if (!open && !busy) { setConfirmDirect(false); setError(""); } }}
          title="Confirm booking"
          description="We?ll check the latest availability, then reserve the appointment and update the booking history.">
          <p className="my-4 text-sm">
            {[customer?.name, dateLabel(material.day, settings), material.start && timeLabel(material.start, settings)]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {owner && customer?.email && <p className="small muted">A confirmation email will be queued for {customer.email}.</p>}
          <ErrorText>{error}</ErrorText>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => { setConfirmDirect(false); setError(""); }}>Go back</Button>
            <Button variant="positive" disabled={busy || dirty || !management?.supporting.includes("confirm")} onClick={() =>
              void run((latest) => acceptEnquiry(latest, material), "Booking confirmed",
                (saved) => "/admin/bookings/" + saved.id, owner ? () => saveRemote("accept") : undefined)}>
              <CalendarCheck aria-hidden="true" /> {busy ? "Checking availability…" : "Confirm booking"}
            </Button>
          </div>
        </Dialog>
      )}
      {decision && item && (
        <Dialog open onChange={(open) => {
          if (!open && !busy) { setDecision(undefined); setNote(""); setError(""); }
        }} title={enquiryActionDetails[decision].label} description={
          decision === "approve"
            ? "Approval lets you prepare a quotation. The customer’s date stays unconfirmed."
            : decision === "cancelEnquiry"
              ? item.quote?.versions.some(({ sharedAt }) => sharedAt)
                ? "This closes the enquiry and disables its private quotation link."
                : "This closes the enquiry and removes it from your active work."
              : "This closes the enquiry. The customer can make a new enquiry if their plans change."
        }>
          <div className="stack mt-4">
            <dl className="grid gap-1 text-sm">
              <div><dt className="inline font-medium">Customer </dt><dd className="inline">{customer?.name ?? "Customer"}</dd></div>
              <div><dt className="inline font-medium">Event date </dt><dd className="inline">{draft.day ? dateLabel(draft.day, settings) : "To be agreed"}</dd></div>
              {decision === "approve" && (
                <>
                  <div><dt className="inline font-medium">Services </dt><dd className="inline">{draft.lines.map((line) => line.quantity + " × " + line.name).join(", ") || "To be agreed"}</dd></div>
                  <div><dt className="inline font-medium">Estimated total </dt><dd className="inline">{estimate}</dd></div>
                </>
              )}
            </dl>
            {decision === "approve" && schedule && !schedule.ok && <p className="callout">{schedule.reason}</p>}
            {decision !== "approve" && holdActive && <p className="small muted">The temporary reservation will be released.</p>}
            <p className="small muted">{owner && customer?.email ? "A message will be queued for " + customer.email + "." : "This action updates the enquiry history."}</p>
            <Field label={decision === "approve" ? "Message to customer (optional)" : "Reason to share with customer (optional)"}>
              <textarea name="customer-message" value={note} maxLength={2000} disabled={busy} onChange={(event) => setNote(event.target.value)} />
            </Field>
            {decision === "decline" && !note && <div className="flex flex-wrap gap-2">
              {["Unavailable on the requested date", "Outside my service area", "Unable to accommodate the requested services"].map((reason) =>
                <Button key={reason} size="sm" variant="outline" disabled={busy} onClick={() => setNote(reason)}>{reason}</Button>)}
            </div>}
            <ErrorText>{error}</ErrorText>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" disabled={busy} onClick={() => { setDecision(undefined); setNote(""); setError(""); }}>Go back</Button>
              <Button variant={decision === "approve" ? "positive" : "destructive"} disabled={busy || dirty || !management || ![management.primary, ...management.supporting, ...management.negative].includes(decision)}
              onClick={() => run((latest) => {
                const row = latest.enquiries.find(({ id }) => id === item.id);
                if (!row) throw new Error("This enquiry is unavailable.");
                return decideEnquiry(latest, row, decision, note);
              }, enquiryDecisions[decision].label, undefined, owner ? () => saveRemote(decision) : undefined)}>
              {decision === "approve" && <CalendarCheck />} {busy ? "Saving…" : enquiryActionDetails[decision].label}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
      {confirm && (
        <Confirm
          title={confirm}
          variant={confirm === "Mark completed" ? "positive" : "destructive"}
          busy={busy}
          onClose={() => setConfirm(undefined)}
          onConfirm={() =>
            run(
              (latest) =>
                update(
                  latest,
                  (row) => {
                    row.status =
                      confirm === "Cancel booking" ? "Cancelled" : "Completed";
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
                : "Booking cancelled",
              undefined,
              owner
                ? () =>
                    saveRemote(
                      confirm === "Cancel booking" ? "cancel" : "complete",
                    )
                : undefined,
            )
          }
        >
          {confirm === "Mark completed"
            ? "Record the appointment in the customer’s completed history."
            : "This will cancel the booking and release the reserved time. Handle any payments or refunds separately."}
          <ErrorText>{error}</ErrorText>
        </Confirm>
      )}
    </>
  );
}
