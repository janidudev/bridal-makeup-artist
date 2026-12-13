"use client";

import Link from "next/link";
import { Fragment, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleHelp,
  Heart,
  House,
  LoaderCircle,
  MapPin,
  Minus,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Duration, Field, Input, Loading, Media } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  addressSchema,
  contactSchema,
  readPhoto,
  submitEnquiry,
  type EnquiryInput,
} from "@/lib/commands";
import {
  blankAddress,
  compatible,
  estimateLabel,
  isTrialService,
  minutesOf,
  servicePrice,
  snapshot,
  uid,
  type Appointment,
  type Settings,
  type Workspace,
} from "@/lib/model";
import { announceEnquiry, commit, useWorkspace } from "@/lib/repository";
import { api } from "@/lib/http-client";
import { candidateStarts, preliminaryLines } from "@/lib/schedule";
import { useNow } from "@/lib/use-now";
import {
  addDays,
  dateLabel,
  dayOf,
  localInstants,
  timeLabel,
} from "@/lib/time";
import { AvailabilityCalendar } from "./availability-calendar";
import { MotionProvider, StepTransition } from "./editorial-motion";
import { useSlotQuery } from "./slot-query";

const events = [
  { name: "Wedding", icon: Heart },
  { name: "Engagement", icon: Sparkles },
  { name: "Bridal trial", icon: House },
  { name: "Special occasion", icon: Sparkles },
] as const;
type Event = (typeof events)[number]["name"];
const steps = ["Your event", "Services", "Location", "Your details"];
const headings = [
  "Tell us about your special day",
  "Create your beauty experience",
  "Where shall we get you ready?",
  "Let’s make it personal",
  "Review your enquiry",
];
const descriptions = [
  "Every beautiful moment starts with a little planning.",
  "Choose the services you and your bridal party need.",
  "Choose where you’d like to get ready.",
  "You’re almost there. Tell us how we can get in touch.",
  "Please check everything before submitting.",
];
const locationOptions = [
  {
    id: "mobile",
    label: "Come to my location",
    detail: "Hotel, home or wedding venue.",
    icon: MapPin,
  },
  {
    id: "studio",
    label: "Visit your studio",
    detail: "Get ready at the artist’s studio.",
    icon: House,
  },
  {
    id: "undecided",
    label: "I’m not sure yet",
    detail: "Confirm your location later.",
    icon: CircleHelp,
  },
] as const;
type Place = (typeof locationOptions)[number]["id"];
const DEFAULT_READY_TIME = "10:00";
const LATEST_READY_MINUTES = 21 * 60;
const readyPeriods = [
  { label: "Early morning", before: 8 * 60 },
  { label: "Morning", before: 12 * 60 },
  { label: "Afternoon", before: 17 * 60 },
  { label: "Evening", before: 24 * 60 },
];
function readyTimeGroups(
  settings: Pick<Settings, "locale" | "timeFormat" | "interval" | "earlyBridal">,
) {
  const [hour, minute] = (settings.earlyBridal || "05:00")
    .split(":")
    .map(Number);
  const step = Math.max(5, settings.interval || 15);
  const first = Math.min(hour * 60 + minute, 8 * 60);
  const format = new Intl.DateTimeFormat(settings.locale, {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
    hour12: settings.timeFormat === "12h",
  });
  const groups = readyPeriods.map(({ label }) => ({
    label,
    times: [] as { value: string; text: string }[],
  }));
  const minutes = new Set<number>();
  for (let at = first; at <= LATEST_READY_MINUTES; at += step) minutes.add(at);
  const [defaultHour, defaultMinute] = DEFAULT_READY_TIME.split(":").map(Number);
  minutes.add(defaultHour * 60 + defaultMinute);
  for (const at of [...minutes].sort((a, b) => a - b)) {
    const value =
      String(Math.floor(at / 60)).padStart(2, "0") +
      ":" +
      String(at % 60).padStart(2, "0");
    const group = readyPeriods.findIndex(({ before }) => at < before);
    groups[group].times.push({
      value,
      text: format.format(Date.UTC(2000, 0, 1, 0, at)),
    });
  }
  return groups.filter(({ times }) => times.length);
}
type Receipt = Pick<
  Appointment,
  "reference" | "day" | "start" | "readyBy" | "lines"
>;

export function BookingWizard({ embedded = false }: { embedded?: boolean }) {
  const { workspace, error } = useWorkspace("public");
  if (!workspace) return <Loading error={error} />;
  return (
    <MotionProvider>
      <Wizard workspace={workspace} embedded={embedded} />
    </MotionProvider>
  );
}

function Wizard({
  workspace,
  embedded,
}: {
  workspace: Workspace;
  embedded: boolean;
}) {
  const { settings } = workspace;
  const now = useNow();
  const today = dayOf(now, settings.timezone);
  const lastDay = addDays(today, settings.horizonDays);
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState("forward");
  const [event, setEvent] = useState<Event>("Wedding");
  const [day, setDay] = useState("");
  const [time, setTime] = useState(DEFAULT_READY_TIME);
  const [occurrence, setOccurrence] = useState(0);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [place, setPlace] = useState<Place>();
  const [address, setAddress] = useState({ ...blankAddress });
  const [start, setStart] = useState<string>();
  const [showAll, setShowAll] = useState(false);
  const [manual, setManual] = useState(false);
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [policy, setPolicy] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Receipt>();
  const request = useRef<string | undefined>(undefined);
  const inFlight = useRef(false);
  const body = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const contact = useForm({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: "", email: "", phone: "" },
    shouldUnregister: false,
  });
  const serverEnquiry = useMutation({
    mutationFn: (input: EnquiryInput) =>
      api<Receipt>("/api/enquiry", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: announceEnquiry,
    gcTime: 0,
  });

  const active = useMemo(
    () =>
      workspace.services.filter((service) => {
        if (
          !service.active ||
          !(
            compatible(service, "Salon", settings.mode) ||
            compatible(service, "Venue", settings.mode)
          )
        )
          return false;
        // The existing catalogue has a category and bridal flag. Trials have no separate type field.
        const trial = isTrialService(service);
        return event === "Bridal trial"
          ? trial
          : !trial && (event === "Wedding" || !service.bridal);
      }),
    [workspace.services, settings.mode, event],
  );
  const chosen = useMemo(
    () => active.filter((service) => quantities[service.id]),
    [active, quantities],
  );
  const lines = useMemo(
    () => chosen.map((service) => snapshot(service, quantities[service.id])),
    [chosen, quantities],
  );
  const canStudio =
    settings.mode !== "Mobile" &&
    chosen.every((service) => compatible(service, "Salon", settings.mode));
  const canMobile =
    settings.mode !== "Salon" &&
    chosen.every((service) => compatible(service, "Venue", settings.mode));
  const currentPlace =
    place === "undecided"
      ? place
      : place === "mobile" && canMobile
        ? place
        : place === "studio" && canStudio
          ? place
          : canStudio
            ? "studio"
            : "mobile";
  const location =
    currentPlace === "studio" || (currentPlace === "undecided" && canStudio)
      ? "Salon"
      : "Venue";
  const exactAddress = addressSchema.safeParse(address).success;
  const locationStatus =
    currentPlace === "undecided"
      ? "undecided"
      : currentPlace === "mobile" && !exactAddress
        ? "approximate"
        : undefined;
  const needsReadyBy =
    event === "Wedding" ||
    event === "Engagement" ||
    chosen.some((service) => service.bridal);
  const instants =
    needsReadyBy && day && time
      ? localInstants(day, time, settings.timezone)
      : [];
  const readyBy =
    instants[occurrence] === undefined
      ? undefined
      : new Date(instants[occurrence]).toISOString();
  const selectedQuantities = Object.fromEntries(
    lines.map(({ serviceId, quantity }) => [serviceId, quantity]),
  );
  const validDay = day >= today && day <= lastDay;
  const canCheck =
    step >= 2 &&
    step <= 4 &&
    validDay &&
    !!lines.length &&
    !locationStatus &&
    (!needsReadyBy || !!readyBy);
  const usedAddress = location === "Salon" ? blankAddress : address;
  const preview = useMemo(
    (): Appointment => ({
      id: "public-preview",
      reference: "",
      customerId: "",
      status: "New",
      created: "",
      day,
      lines,
      location,
      address: usedAddress,
      readyBy,
      eventType: event,
      notes: "",
      requirements: "",
      photos: [],
      activity: [],
      manualReview: false,
    }),
    [day, lines, location, usedAddress, readyBy, event],
  );
  const baseline = useMemo(
    (): Appointment => ({
      ...preview,
      location: "Salon",
      address: blankAddress,
      lines: preliminaryLines,
      readyBy: undefined,
    }),
    [preview],
  );
  const quote = useSlotQuery(
    {
      quantities: selectedQuantities,
      location,
      address: usedAddress,
      day,
      readyBy,
    },
    canCheck,
  );
  const slots = useMemo(
    () =>
      quote.online
        ? quote.starts
        : canCheck
          ? candidateStarts(workspace, preview, now)
          : [],
    [quote.online, quote.starts, canCheck, workspace, preview, now],
  );
  const chosenStart = needsReadyBy
    ? slots[0]
    : slots.find((slot) => slot === start);
  const total = estimateLabel(receipt?.lines ?? lines, settings);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const locationText =
    currentPlace === "undecided"
      ? "To be confirmed"
      : location === "Salon"
        ? settings.address || "Studio"
        : [address.venue, address.street, address.suburb, address.postcode]
            .filter(Boolean)
            .join(", ");

  function alignFittedEnquiry() {
    const shell = body.current?.closest(".v2-enquire, .consultation-page");
    if (!shell) return false;
    const viewport = shell.matches(".v2-enquire")
      ? "(min-height: 650px)"
      : "(min-width: 720px) and (min-height: 650px)";
    if (!window.matchMedia(viewport).matches) return false;
    const header = document
      .querySelector(".public-header")
      ?.getBoundingClientRect();
    const top = shell.getBoundingClientRect().top;
    const offset = top - (header?.height ?? 0);
    if (Math.abs(offset) > 1)
      window.scrollBy({ top: offset, behavior: "instant" });
    return true;
  }

  function go(next: number) {
    setError("");
    setDirection(next < step ? "back" : "forward");
    setStep(next);
    requestAnimationFrame(() => {
      body.current?.scrollTo({ top: 0 });
      heading.current?.focus({ preventScroll: true });
      if (alignFittedEnquiry()) return;
      const top = heading.current?.getBoundingClientRect().top;
      if (top !== undefined && (top < 85 || top > innerHeight / 2))
        heading.current?.scrollIntoView({ block: "start" });
    });
  }

  function clearTiming() {
    setStart(undefined);
    setManual(false);
    setShowAll(false);
  }

  async function advance() {
    if (step === 0 && (!validDay || (needsReadyBy && !readyBy))) {
      setError(
        !validDay
          ? "Choose an event date within the booking window."
          : "Choose a valid local ready-by time for your event.",
      );
      return;
    }
    if (step === 1 && (!count || (!canStudio && !canMobile))) {
      setError(
        !count
          ? "Select at least one service."
          : "Choose services that can be provided at the same location.",
      );
      return;
    }
    if (step === 2) {
      if (currentPlace === "mobile" && !locationText.trim()) {
        setError(
          "Enter a venue, address or suburb, or choose ‘I’m not sure yet’.",
        );
        return;
      }
      if (!locationStatus && !manual && !chosenStart) {
        setError(
          quote.pending
            ? "We’re still checking times. Please try again in a moment."
            : "Choose a time or ask the studio to review your request.",
        );
        return;
      }
    }
    if (step === 3) {
      if (!(await contact.trigger(undefined, { shouldFocus: true }))) return;
      if (!policy) {
        setError("Read and accept the enquiry terms and privacy information.");
        return;
      }
    }
    go(step + 1);
  }

  async function submit() {
    if (inFlight.current || !policy) return;
    inFlight.current = true;
    setError("");
    setBusy(true);
    try {
      request.current ??= uid();
      const input: EnquiryInput = {
        requestId: request.current,
        quantities: selectedQuantities,
        location,
        locationStatus,
        address: usedAddress,
        day,
        start: chosenStart,
        readyBy,
        details: contact.getValues(),
        eventType: event,
        notes,
        requirements: "",
        photos,
        policy,
        manual: manual || !!locationStatus,
      };
      const accepted = quote.online
        ? await serverEnquiry.mutateAsync(input)
        : await commit((latest) => submitEnquiry(latest, input));
      setReceipt(accepted);
      go(5);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "We couldn’t submit your enquiry. Please try again.",
      );
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  return (
    <section className="consultation" aria-label="Booking enquiry">
      {!embedded && (
        <header className="consultation-header">
          <p className="ed-kicker">{settings.name}</p>
          <h1 className="consultation-brand">Booking enquiry</h1>
        </header>
      )}
      {!receipt && (
        <ol className="consultation-progress" aria-label="Enquiry progress">
          {steps.map((label, index) => {
            const completed = index < step;
            return (
              <li key={label} data-completed={completed || undefined}>
                <button
                  type="button"
                  disabled={!completed || busy}
                  onClick={() => go(index)}
                  aria-current={index === step ? "step" : undefined}
                  aria-label={
                    index + 1 + ". " + label + (completed ? ", completed" : "")
                  }
                >
                  <span>
                    {completed ? (
                      <Check size={15} aria-hidden="true" />
                    ) : (
                      index + 1
                    )}
                  </span>
                  {label}
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <form
        className="consultation-form"
        onFocusCapture={() =>
          requestAnimationFrame(() => {
            const actions = body.current?.parentElement
              ?.querySelector(".consultation-actions")
              ?.getBoundingClientRect();
            if (actions && actions.bottom > innerHeight + 1)
              alignFittedEnquiry();
          })
        }
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step === 4) void submit();
          else if (step < 4) void advance();
        }}
      >
        <div className="consultation-body" ref={body}>
          <StepTransition step={step} direction={direction}>
            <div className="consultation-step" data-receipt={Boolean(receipt)}>
              {receipt && (
                <svg
                  className="consultation-success"
                  width="54"
                  height="54"
                  viewBox="0 0 54 54"
                  aria-hidden="true"
                >
                  <circle
                    cx="27"
                    cy="27"
                    r="25"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1"
                  />
                  <m.path
                    d="m16 27 7 7 15-15"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={reduced ? false : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.18 }}
                  />
                </svg>
              )}
              <div className="consultation-columns" data-step={step}>
                <div className="consultation-column">
                  <header className="consultation-step-heading">
                    <h2 tabIndex={-1} ref={heading}>
                      {receipt ? "Enquiry received" : headings[step]}
                    </h2>
                    <p>
                      {receipt
                        ? "Thank you, " +
                          contact.getValues("name").trim().split(/\s+/)[0] +
                          "."
                        : descriptions[step]}
                    </p>
                  </header>

                  {step === 0 && (
                    <>
                      <fieldset>
                        <legend>Event type</legend>
                        <div className="consultation-events">
                          {events.map(({ name, icon: Icon }) => (
                            <label key={name} className="consultation-choice">
                              <input
                                type="radio"
                                name="event"
                                checked={event === name}
                                onChange={() => {
                                  setEvent(name);
                                  clearTiming();
                                }}
                              />
                              <Icon size={19} aria-hidden="true" />
                              <span>{name}</span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                      <p className="consultation-selected-date">
                        {day && validDay
                          ? dateLabel(day, settings, {
                              weekday: "long",
                              day: "numeric",
                              month: "long",
                              year: "numeric",
                            })
                          : "Choose your event date in the calendar."}
                      </p>
                      {needsReadyBy ? (
                        <Field
                          label="What time do you need to be ready?"
                          hint="Choose when your hair and makeup need to be finished."
                        >
                          <select
                            className="consultation-time-select"
                            value={time}
                            onChange={(e) => {
                              setTime(e.target.value);
                              setOccurrence(0);
                              clearTiming();
                            }}
                          >
                            {readyTimeGroups(settings).map(
                              ({ label, times }) => (
                                <optgroup label={label} key={label}>
                                  {times.map(({ value, text }) => (
                                    <option value={value} key={value}>
                                      {text}
                                    </option>
                                  ))}
                                </optgroup>
                              ),
                            )}
                          </select>
                        </Field>
                      ) : (
                        <p className="consultation-note">
                          You’ll choose an appointment time after selecting your
                          services and location.
                        </p>
                      )}
                      {instants.length > 1 && (
                        <Field label="Which occurrence of this local time?">
                          <select
                            value={occurrence}
                            onChange={(e) => {
                              setOccurrence(Number(e.target.value));
                              clearTiming();
                            }}
                          >
                            <option value={0}>First occurrence</option>
                            <option value={1}>Second occurrence</option>
                          </select>
                        </Field>
                      )}
                    </>
                  )}

                  {step === 1 && (
                    <>
                      <ul className="consultation-services">
                        {active.map((service) => {
                          const quantity = quantities[service.id] ?? 0;
                          return (
                            <li
                              key={service.id}
                              data-selected={quantity > 0 || undefined}
                            >
                              <div>
                                <h3>{service.name}</h3>
                                <strong>
                                  {servicePrice(service, settings)}
                                </strong>
                                {service.description && (
                                  <details className="consultation-service-details">
                                    <summary
                                      aria-label={"About " + service.name}
                                    >
                                      Details
                                    </summary>
                                    <p>{service.description}</p>
                                  </details>
                                )}
                              </div>
                              <div
                                className="consultation-quantity"
                                aria-label={service.name + " quantity"}
                              >
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon"
                                  disabled={!quantity}
                                  aria-label={"Remove one " + service.name}
                                  onClick={() => {
                                    setQuantities((old) => ({
                                      ...old,
                                      [service.id]: quantity - 1,
                                    }));
                                    clearTiming();
                                  }}
                                >
                                  <Minus />
                                </Button>
                                <m.span
                                  key={quantity}
                                  initial={reduced ? false : { scale: 0.88 }}
                                  animate={{ scale: 1 }}
                                  transition={{
                                    type: "spring",
                                    stiffness: 420,
                                    damping: 28,
                                  }}
                                >
                                  {quantity}
                                </m.span>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon"
                                  disabled={quantity >= service.max}
                                  aria-label={
                                    (quantity ? "Add one " : "Add ") +
                                    service.name
                                  }
                                  onClick={() => {
                                    setQuantities((old) => ({
                                      ...old,
                                      [service.id]: quantity + 1,
                                    }));
                                    clearTiming();
                                  }}
                                >
                                  <Plus />
                                </Button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                      {!active.length && (
                        <p className="consultation-note">
                          No services are listed for this event type. Choose
                          another event or{" "}
                          <a href={"mailto:" + settings.email}>
                            contact the studio
                          </a>
                          .
                        </p>
                      )}
                    </>
                  )}

                  {step === 2 && (
                    <>
                      <fieldset>
                        <legend className="sr-only">
                          Getting-ready location
                        </legend>
                        <div className="consultation-places">
                          {locationOptions
                            .filter(({ id }) =>
                              id === "studio"
                                ? canStudio
                                : id === "mobile"
                                  ? canMobile
                                  : canStudio || canMobile,
                            )
                            .map(({ id, label, detail, icon: Icon }) => (
                              <label key={id} className="consultation-choice">
                                <input
                                  type="radio"
                                  name="place"
                                  checked={currentPlace === id}
                                  onChange={() => {
                                    setPlace(id);
                                    clearTiming();
                                  }}
                                />
                                <Icon size={19} aria-hidden="true" />
                                <span>
                                  <strong>{label}</strong>
                                  <small>
                                    {id === "studio" && settings.address
                                      ? settings.address
                                      : detail}
                                  </small>
                                </span>
                              </label>
                            ))}
                        </div>
                      </fieldset>
                    </>
                  )}

                  {step === 3 && (
                    <>
                      <div className="consultation-contact">
                        {(
                          [
                            ["name", "Full name", "text", "name"],
                            ["email", "Email address", "email", "email"],
                            ["phone", "Phone number", "tel", "tel"],
                          ] as const
                        ).map(([name, label, type, autoComplete]) => {
                          const message =
                            contact.formState.errors[name]?.message;
                          return (
                            <div key={name} className="field">
                              <label htmlFor={"consultation-" + name}>
                                {label}
                              </label>
                              <Input
                                id={"consultation-" + name}
                                autoComplete={autoComplete}
                                type={type}
                                aria-invalid={!!message}
                                aria-describedby={
                                  message
                                    ? "consultation-error-" + name
                                    : undefined
                                }
                                required
                                {...contact.register(name, {
                                  onChange: () => {
                                    if (message) void contact.trigger(name);
                                  },
                                })}
                              />
                              {message && (
                                <small
                                  role="alert"
                                  className="field-error"
                                  id={"consultation-error-" + name}
                                >
                                  {message}
                                </small>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      <details>
                        <summary>Add a note (optional)</summary>
                        <Field label="Anything else we should know?">
                          <textarea
                            maxLength={1500}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                          />
                        </Field>
                      </details>
                      <details>
                        <summary>Attach inspiration photos (optional)</summary>
                        <Field
                          label="Inspiration photos"
                          hint="Up to three JPG, PNG or WebP images, 5 MB per file."
                        >
                          <Input
                            type="file"
                            disabled={photoBusy || photos.length >= 3}
                            multiple
                            accept="image/jpeg,image/png,image/webp"
                            onChange={async (e) => {
                              const files = Array.from(e.target.files ?? []);
                              e.target.value = "";
                              setError("");
                              setPhotoBusy(true);
                              try {
                                const next = await Promise.all(
                                  files
                                    .slice(0, 3 - photos.length)
                                    .map(readPhoto),
                                );
                                setPhotos((current) =>
                                  [...current, ...next].slice(0, 3),
                                );
                              } catch (err) {
                                setError(
                                  err instanceof Error
                                    ? err.message
                                    : "Photos could not be read.",
                                );
                              } finally {
                                setPhotoBusy(false);
                              }
                            }}
                          />
                        </Field>
                        <div className="flex flex-wrap gap-2">
                          {photos.map((photo, index) => (
                            <div key={index} className="relative">
                              <Media
                                src={photo}
                                alt={"Inspiration " + (index + 1)}
                                className="size-20 rounded-lg object-cover"
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="absolute right-0 top-0"
                                aria-label={"Remove image " + (index + 1)}
                                onClick={() =>
                                  setPhotos((current) =>
                                    current.filter((_, i) => i !== index),
                                  )
                                }
                              >
                                <Trash2 />
                              </Button>
                            </div>
                          ))}
                        </div>
                      </details>
                      <div className="consultation-agreement">
                        <label className="consultation-check">
                          <input
                            type="checkbox"
                            checked={policy}
                            onChange={(e) => setPolicy(e.target.checked)}
                          />
                          I’ve read and accept the enquiry terms and privacy
                          information.
                        </label>
                        <div>
                          {settings.policy && (
                            <a
                              href="#enquiry-terms"
                              onClick={() => openPolicy("enquiry-terms")}
                            >
                              Enquiry terms
                            </a>
                          )}
                          <a
                            href="#enquiry-privacy"
                            onClick={() => openPolicy("enquiry-privacy")}
                          >
                            Privacy information
                          </a>
                        </div>
                      </div>
                    </>
                  )}

                  {step === 4 && (
                    <>
                      <div className="consultation-review">
                        {[
                          <Fragment key="event">
                            {event} · {dateLabel(day, settings)}
                            <br />
                            {readyBy
                              ? "Ready by " + timeLabel(readyBy, settings)
                              : chosenStart && timeLabel(chosenStart, settings)}
                          </Fragment>,
                          <ul key="services">
                            {lines.map((line) => (
                              <li key={line.serviceId}>
                                <span>
                                  {line.quantity} × {line.name}
                                </span>
                                <strong>
                                  {estimateLabel([line], settings)}
                                </strong>
                              </li>
                            ))}
                          </ul>,
                          <Fragment key="location">
                            {locationText}
                            {locationStatus === "approximate" && (
                              <>
                                <br />
                                Approximate location
                              </>
                            )}
                          </Fragment>,
                          <Fragment key="contact">
                            {contact.getValues("name")}
                            <br />
                            {contact.getValues("email")}
                            <br />
                            {contact.getValues("phone")}
                            {notes && (
                              <div className="consultation-review-notes">
                                {notes}
                              </div>
                            )}
                          </Fragment>,
                        ].map((content, index) => (
                          <m.section
                            key={steps[index]}
                            initial={reduced ? false : { opacity: 0.8, y: 3 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.14,
                              delay: reduced ? 0 : 0.02 * index,
                            }}
                          >
                            <header>
                              <h3>
                                {
                                  [
                                    "Your event",
                                    "Your services",
                                    "Location",
                                    "Contact details",
                                  ][index]
                                }
                              </h3>
                              <Button
                                type="button"
                                variant="ghost"
                                disabled={busy}
                                aria-label={
                                  "Edit " + steps[index].toLowerCase()
                                }
                                onClick={() => go(index)}
                              >
                                Edit
                              </Button>
                            </header>
                            <div>{content}</div>
                          </m.section>
                        ))}
                      </div>
                      <div className="consultation-estimate">
                        <span>Estimated total</span>
                        <strong>{total}</strong>
                      </div>
                      <p className="consultation-note">
                        Sending this enquiry does not confirm a booking. The
                        studio will contact you before reserving your
                        appointment.
                      </p>
                    </>
                  )}

                  {receipt && (
                    <>
                      <dl className="consultation-receipt">
                        <div>
                          <dt>Enquiry reference</dt>
                          <dd>{receipt.reference}</dd>
                        </div>
                        <div>
                          <dt>Event date</dt>
                          <dd>{dateLabel(receipt.day, settings)}</dd>
                        </div>
                        <div>
                          <dt>Service duration</dt>
                          <dd>
                            <Duration value={minutesOf(receipt)} />
                          </dd>
                        </div>
                        <div>
                          <dt>Estimated service total</dt>
                          <dd>{total}</dd>
                        </div>
                        <div>
                          <dt>Status</dt>
                          <dd>Awaiting studio review</dd>
                        </div>
                      </dl>
                      <p>
                        The studio will review your plans and get in touch using
                        the contact details you supplied.
                      </p>
                      <Button asChild>
                        <Link href="/#home">
                          Return to website <ArrowRight />
                        </Link>
                      </Button>
                    </>
                  )}
                </div>
                {step < 4 && (
                  <div className="consultation-column consultation-side">
                    {step === 0 && (
                      <>
                        <AvailabilityCalendar
                          workspace={workspace}
                          item={baseline}
                          quantities={{}}
                          bridal={false}
                          readyTime=""
                          now={now}
                          preliminary
                          onSelect={(selected) => {
                            setDay(selected);
                            setOccurrence(0);
                            clearTiming();
                          }}
                        />
                        <details className="consultation-direct-date">
                          <summary>Enter a date directly</summary>
                          <Field label="Event date">
                            <Input
                              type="date"
                              min={today}
                              max={lastDay}
                              value={day}
                              onChange={(e) => {
                                setDay(e.target.value);
                                setOccurrence(0);
                                clearTiming();
                              }}
                            />
                          </Field>
                        </details>
                      </>
                    )}
                    {step === 1 && (
                      <>
                        <EnquiryServices lines={lines} settings={settings} />
                        <div className="consultation-estimate" role="status">
                          <span>
                            {count} {count === 1 ? "service" : "services"} ·
                            Estimated service total
                          </span>
                          <m.strong
                            key={total}
                            initial={reduced ? false : { opacity: 0.68, y: 3 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.14 }}
                          >
                            {total}
                          </m.strong>
                          <p>
                            Final pricing will be confirmed by the studio.
                            {canMobile && " Travel may be quoted separately."}
                          </p>
                        </div>
                        <p>
                          Appointment timing depends on your services and where
                          you’ll get ready.
                        </p>
                      </>
                    )}
                    {step === 2 && (
                      <>
                        <h3>
                          {currentPlace === "mobile"
                            ? "Venue and timing"
                            : "Appointment timing"}
                        </h3>
                        <AnimatePresence initial={false}>
                          {currentPlace === "mobile" && (
                            <m.div
                              className="consultation-address"
                              initial={
                                reduced ? false : { opacity: 0, height: 0 }
                              }
                              animate={{ opacity: 1, height: "auto" }}
                              exit={
                                reduced ? undefined : { opacity: 0, height: 0 }
                              }
                              transition={{ duration: 0.16 }}
                            >
                              <Field
                                label="Venue name (optional)"
                                hint="A venue name or suburb is enough for an approximate location."
                              >
                                <Input
                                  maxLength={120}
                                  value={address.venue}
                                  onChange={(e) => {
                                    setAddress({
                                      ...address,
                                      venue: e.target.value,
                                    });
                                    clearTiming();
                                  }}
                                />
                              </Field>
                              <Field label="Street address">
                                <Input
                                  autoComplete="street-address"
                                  maxLength={160}
                                  value={address.street}
                                  onChange={(e) => {
                                    setAddress({
                                      ...address,
                                      street: e.target.value,
                                    });
                                    clearTiming();
                                  }}
                                />
                              </Field>
                              <div className="consultation-pair">
                                <Field label="Suburb">
                                  <Input
                                    autoComplete="address-level2"
                                    maxLength={120}
                                    value={address.suburb}
                                    onChange={(e) => {
                                      setAddress({
                                        ...address,
                                        suburb: e.target.value,
                                      });
                                      clearTiming();
                                    }}
                                  />
                                </Field>
                                <Field label="Postcode">
                                  <Input
                                    autoComplete="postal-code"
                                    inputMode="numeric"
                                    maxLength={16}
                                    value={address.postcode}
                                    onChange={(e) => {
                                      setAddress({
                                        ...address,
                                        postcode: e.target.value,
                                      });
                                      clearTiming();
                                    }}
                                  />
                                </Field>
                              </div>
                              <details className="consultation-direct-date">
                                <summary>
                                  Access or parking instructions (optional)
                                </summary>
                                <Field label="Location instructions">
                                  <Input
                                    maxLength={500}
                                    value={address.instructions}
                                    onChange={(e) =>
                                      setAddress({
                                        ...address,
                                        instructions: e.target.value,
                                      })
                                    }
                                  />
                                </Field>
                              </details>
                            </m.div>
                          )}
                        </AnimatePresence>
                        <div className="consultation-timing" aria-live="polite">
                          {locationStatus ? (
                            <p className="consultation-note">
                              The studio will review your date and discuss the
                              location with you before confirming a time.
                            </p>
                          ) : quote.pending ? (
                            <p className="consultation-note">
                              Checking times for your services…
                            </p>
                          ) : slots.length ? (
                            <>
                              <h3>
                                {needsReadyBy
                                  ? "Suggested start time"
                                  : "Choose an appointment time"}
                              </h3>
                              <div className="slot-grid">
                                {(showAll
                                  ? slots
                                  : slots.filter(
                                      (slot, index) =>
                                        index < 6 || slot === chosenStart,
                                    )
                                ).map((slot) => (
                                  <Button
                                    key={slot}
                                    type="button"
                                    variant={
                                      chosenStart === slot
                                        ? "default"
                                        : "outline"
                                    }
                                    aria-pressed={chosenStart === slot}
                                    onClick={() => {
                                      setStart(slot);
                                      setManual(false);
                                    }}
                                  >
                                    {timeLabel(slot, settings)}
                                  </Button>
                                ))}
                              </div>
                              {slots.length > 6 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  aria-expanded={showAll}
                                  onClick={() => setShowAll(!showAll)}
                                >
                                  {showAll
                                    ? "Show fewer times"
                                    : "Show all times"}
                                </Button>
                              )}
                            </>
                          ) : (
                            <p className="consultation-note">
                              {quote.error
                                ? "We couldn’t check exact times."
                                : "We couldn’t find a time for your selections."}{" "}
                              You can ask the studio to review your request.
                            </p>
                          )}
                          {!locationStatus && !quote.pending && (
                            <label className="consultation-check">
                              <input
                                type="checkbox"
                                checked={manual}
                                onChange={(e) => setManual(e.target.checked)}
                              />
                              Send a special request for manual review
                            </label>
                          )}
                        </div>
                      </>
                    )}
                    {step === 3 && (
                      <>
                        <h3>Your enquiry at a glance</h3>
                        <dl className="consultation-details-summary">
                          <div>
                            <dt>Event</dt>
                            <dd>
                              {event} · {dateLabel(day, settings)}
                            </dd>
                          </div>
                          {readyBy && (
                            <div>
                              <dt>Ready by</dt>
                              <dd>{timeLabel(readyBy, settings)}</dd>
                            </div>
                          )}
                          {chosenStart && !manual && (
                            <div>
                              <dt>Appointment time</dt>
                              <dd>{timeLabel(chosenStart, settings)}</dd>
                            </div>
                          )}
                          <div>
                            <dt>Location</dt>
                            <dd>{locationText}</dd>
                          </div>
                        </dl>
                        <EnquiryServices lines={lines} settings={settings} />
                        <div className="consultation-estimate">
                          <span>Estimated total</span>
                          <strong>{total}</strong>
                        </div>
                        <p className="consultation-note">
                          No payment is required today. Your artist will review
                          your enquiry and provide a personalised quotation.
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </StepTransition>
        </div>
        {error && (
          <p className="consultation-error" role="alert">
            {error}
          </p>
        )}
        {!receipt && (
          <footer className="consultation-actions">
            {step > 0 ? (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => go(step - 1)}
              >
                <ArrowLeft /> Back
              </Button>
            ) : (
              <span />
            )}
            <p aria-live="polite">
              {step < 4 ? "Step " + (step + 1) + " of 4" : "Final review"}
            </p>
            <Button type="submit" disabled={busy || photoBusy}>
              {busy ? (
                <>
                  <LoaderCircle className="consultation-spinner" /> Submitting…
                </>
              ) : (
                <>
                  {step === 4
                    ? "Submit my enquiry"
                    : step === 3
                      ? "Review enquiry"
                      : "Continue"}{" "}
                  <ArrowRight />
                </>
              )}
            </Button>
          </footer>
        )}
      </form>
    </section>
  );
}

function openPolicy(id: string) {
  const details = document.getElementById(id);
  if (details instanceof HTMLDetailsElement) details.open = true;
}
function EnquiryServices({
  lines,
  settings,
}: {
  lines: Appointment["lines"];
  settings: Workspace["settings"];
}) {
  return (
    <section className="consultation-selection" aria-label="Selected services">
      <h3>Selected services</h3>
      {lines.length ? (
        <>
          <ul>
            {lines.map((line) => (
              <li key={line.serviceId}>
                <span>
                  {line.quantity} × {line.name}
                </span>
                <strong>{estimateLabel([line], settings)}</strong>
              </li>
            ))}
          </ul>
          <p aria-live="polite">
            Estimated duration{" "}
            <strong>
              <Duration value={minutesOf({ lines })} />
            </strong>
          </p>
        </>
      ) : (
        <p>Choose a service to see your estimate.</p>
      )}
    </section>
  );
}
