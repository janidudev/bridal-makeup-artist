"use client";
import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Minus,
  Plus,
  Trash2,
} from "lucide-react";
import {
  Duration,
  Empty,
  ErrorText,
  Field,
  Input,
  Loading,
  Media,
} from "@/components/shared";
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
  minutesOf,
  money,
  servicePrice,
  snapshot,
  travelCharge,
  uid,
  type Appointment,
  type Location,
  type Workspace,
} from "@/lib/model";
import { announceEnquiry, commit, useWorkspace } from "@/lib/repository";
import { api } from "@/lib/http-client";
import { useSlotQuery } from "./slot-query";
import { AvailabilityCalendar } from "./availability-calendar";
import { candidateStarts } from "@/lib/schedule";
import { useNow } from "@/lib/use-now";
import {
  addDays,
  dateLabel,
  dayOf,
  localInstants,
  timeLabel,
} from "@/lib/time";

const labels = ["Services", "Location", "Timing", "Your details", "Review"];
const locationOptions: { id: Location; label: string }[] = [
  { id: "Salon", label: "Studio appointment" },
  { id: "Home", label: "At home" },
  { id: "Venue", label: "Wedding venue" },
  { id: "Other", label: "Other location" },
];
const summaryMedia = "(max-width: 610px)";
function subscribeToSummary(listener: () => void) {
  const media = window.matchMedia(summaryMedia);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
export function BookingWizard() {
  const { workspace, error } = useWorkspace("public");
  return workspace ? (
    <Wizard workspace={workspace} />
  ) : (
    <Loading error={error} />
  );
}
function Wizard({ workspace }: { workspace: Workspace }) {
  const settings = workspace.settings;
  const now = useNow();
  const summaryOpen = useSyncExternalStore(
    subscribeToSummary,
    () => !window.matchMedia("(max-width: 610px)").matches,
    () => true,
  );
  const [step, setStep] = useState(0);
  const [maxStep, setMaxStep] = useState(0);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [location, setLocation] = useState<Location>(
    settings.mode === "Mobile" ? "Venue" : "Salon",
  );
  const [address, setAddress] = useState({ ...blankAddress });
  const [day, setDay] = useState("");
  const [showAllTimes, setShowAllTimes] = useState(false);
  const [readyTime, setReadyTime] = useState("");
  const [readyOccurrence, setReadyOccurrence] = useState(0);
  const [start, setStart] = useState<string>();
  const [manual, setManual] = useState(false);
  const [eventType, setEventType] = useState("Wedding");
  const [requirements, setRequirements] = useState("");
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [policy, setPolicy] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] =
    useState<
      Pick<Appointment, "id" | "reference" | "day" | "start" | "readyBy">
    >();
  const request = useRef<string | undefined>(undefined);
  const serverEnquiry = useMutation({
    mutationFn: (input: EnquiryInput) =>
      api<Pick<Appointment, "id" | "reference" | "day" | "start" | "readyBy">>(
        "/api/enquiry",
        { method: "POST", body: JSON.stringify(input) },
      ),
    onSuccess: announceEnquiry,
    gcTime: 0,
  });
  const heading = useRef<HTMLHeadingElement>(null);
  const contact = useForm({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: "", email: "", phone: "" },
    shouldUnregister: false,
  });
  function chooseDate(date: string) {
    setDay(date);
    setStart(undefined);
    setManual(false);
    setReadyOccurrence(0);
    setShowAllTimes(false);
  }
  const active = workspace.services.filter(
    (item) =>
      item.active &&
      (settings.mode === "Hybrid" ||
        item.locations === "Hybrid" ||
        settings.mode === item.locations),
  );
  const chosen = active.filter((item) => quantities[item.id]);
  const lines = useMemo(
    () =>
      workspace.services
        .filter((item) => item.active && quantities[item.id])
        .map((item) => snapshot(item, quantities[item.id])),
    [workspace.services, quantities],
  );
  const bridal = chosen.some((item) => item.bridal);
  const readyValues =
    bridal && day && readyTime
      ? localInstants(day, readyTime, settings.timezone)
      : [];
  const readyBy =
    readyValues[readyOccurrence] === undefined
      ? undefined
      : new Date(readyValues[readyOccurrence]).toISOString();
  const preview = useMemo(
    (): Appointment => ({
      id: "preview",
      reference: "",
      status: "New",
      customerId: "",
      created: "",
      lines,
      location,
      address,
      day,
      readyBy,
      eventType: "",
      requirements: "",
      notes: "",
      photos: [],
      manualReview: false,
      activity: [],
    }),
    [lines, location, address, day, readyBy],
  );
  const canQuote = Boolean(
    day && lines.length && (!bridal || readyBy) && step >= 2,
  );
  const remoteQuote = useSlotQuery(
    { quantities, location, address, day, readyBy },
    canQuote,
  );
  const slots = remoteQuote.online
    ? remoteQuote.starts
    : canQuote
      ? candidateStarts(workspace, preview, now)
      : [];
  const selectedStart = bridal
    ? slots[0]
    : start && slots.includes(start)
      ? start
      : undefined;
  const allowedLocations = locationOptions.filter(
    (option) =>
      chosen.every((item) => compatible(item, option.id, settings.mode)) &&
      (option.id === "Salon"
        ? settings.mode !== "Mobile"
        : settings.mode !== "Salon"),
  );
  const businessDay = dayOf(now, settings.timezone);
  const canEdit = step < labels.length;

  function go(index: number) {
    setError("");
    setStep(index);
    setMaxStep((value) => Math.max(value, index));
    requestAnimationFrame(() => heading.current?.focus());
  }
  function adjust(id: string, quantity: number) {
    setQuantities((current) => ({ ...current, [id]: quantity }));
    setMaxStep(0);
    setStart(undefined);
  }
  async function next() {
    setError("");
    if (step === 0 && (!lines.length || !allowedLocations.length)) {
      setError(
        lines.length
          ? "Choose services that are available at the same location."
          : "Select at least one service to continue.",
      );
      return;
    }
    if (
      step === 0 &&
      !allowedLocations.some((option) => option.id === location)
    )
      setLocation(allowedLocations[0].id);
    if (step === 1 && location !== "Salon") {
      const result = addressSchema.safeParse(address);
      if (!result.success) {
        setError(result.error.issues[0].message);
        return;
      }
    }
    if (
      step === 2 &&
      (!day ||
        day < businessDay ||
        day > addDays(businessDay, settings.horizonDays) ||
        (bridal && !readyBy) ||
        (!manual && !selectedStart))
    ) {
      setError(
        "Choose a valid date and time, or submit a special request for an unavailable time.",
      );
      return;
    }
    if (step === 3 && !(await contact.trigger())) return;
    go(step + 1);
  }
  async function submit() {
    setError("");
    setBusy(true);
    try {
      request.current ??= uid();
      const input: EnquiryInput = {
        requestId: request.current,
        quantities,
        location,
        address,
        day,
        start: selectedStart,
        readyBy,
        details: contact.getValues(),
        eventType: bridal ? eventType : "Special occasion",
        requirements,
        notes,
        photos,
        policy,
        manual,
      };
      const saved = remoteQuote.online
        ? await serverEnquiry.mutateAsync(input)
        : await commit((latest) => submitEnquiry(latest, input));
      setReceipt(saved);
      go(5);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "The enquiry could not be submitted.",
      );
    } finally {
      setBusy(false);
    }
  }
  const summary = (
    <div className="summary-lines text-sm">
      {lines.length ? (
        lines.map((line) => (
          <div key={line.serviceId}>
            <span>{line.name}</span>
            <span>× {line.quantity}</span>
          </div>
        ))
      ) : (
        <p className="muted">Select a service to see your estimate.</p>
      )}
      {lines.length > 0 && (
        <>
          <div className="divider">
            <span>Service duration</span>
            <strong>
              <Duration value={minutesOf(preview)} />
            </strong>
          </div>
          {location !== "Salon" && (
            <div>
              <span>Estimated travel</span>
              <strong>
                {money(travelCharge(preview, settings), settings)}
              </strong>
            </div>
          )}
          <div>
            <span>Estimated total</span>
            <strong>
              {estimateLabel(lines, settings, travelCharge(preview, settings))}
            </strong>
          </div>
        </>
      )}
      {day && (
        <div>
          <span>Event date</span>
          <strong>{dateLabel(day, settings)}</strong>
        </div>
      )}
      {selectedStart && (
        <div>
          <span>Proposed start</span>
          <strong>{timeLabel(selectedStart, settings)}</strong>
        </div>
      )}
      {readyBy && (
        <div>
          <span>Ready by</span>
          <strong>{timeLabel(readyBy, settings)}</strong>
        </div>
      )}
    </div>
  );
  return (
    <div className="book-layout">
      <div className="book-main">
        <h1 className="booking-title">
          {receipt ? "Enquiry received" : "Booking enquiry"}
        </h1>
        {!receipt && (
          <>
            <p className="muted mt-2">
              Share your appointment details and we’ll review your request.
            </p>
            <nav aria-label="Booking steps" className="steps">
              {labels.map((label, index) => (
                <button
                  key={label}
                  disabled={index > maxStep || index > step}
                  aria-current={step === index ? "step" : undefined}
                  onClick={() => go(index)}
                >
                  {index + 1}. {label}
                </button>
              ))}
            </nav>
          </>
        )}
        <div className={"booking-panel stack" + (receipt ? " mt-5" : "")}>
          <h2 tabIndex={-1} ref={heading}>
            {
              [
                "Choose your services",
                "Appointment location",
                "Date and timing",
                "Your contact information",
                "Review your enquiry",
                "Thank you for getting in touch",
              ][step]
            }
          </h2>
          {step === 0 && (
            <>
              {[...new Set(active.map((service) => service.category))].map(
                (category) => (
                  <section key={category}>
                    <h3>{category}</h3>
                    <div className="grid gap-2">
                      {active
                        .filter((item) => item.category === category)
                        .map((item) => {
                          const quantity = quantities[item.id] ?? 0;
                          return (
                            <div
                              key={item.id}
                              className={
                                "choice-row" + (quantity ? " selected" : "")
                              }
                            >
                              <div>
                                <strong>{item.name}</strong>
                                <p>{item.description}</p>
                                <p>
                                  {servicePrice(item, settings)} ·{" "}
                                  <Duration value={item.minutes} />
                                </p>
                              </div>
                              <div className="quantity">
                                {quantity ? (
                                  <>
                                    <Button
                                      variant="outline"
                                      size="icon"
                                      aria-label={"Remove one " + item.name}
                                      onClick={() =>
                                        adjust(item.id, quantity - 1)
                                      }
                                    >
                                      <Minus />
                                    </Button>
                                    <span aria-label={"Quantity " + quantity}>
                                      {quantity}
                                    </span>
                                    <Button
                                      variant="outline"
                                      size="icon"
                                      disabled={quantity >= item.max}
                                      aria-label={"Add one " + item.name}
                                      onClick={() =>
                                        adjust(item.id, quantity + 1)
                                      }
                                    >
                                      <Plus />
                                    </Button>
                                  </>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    aria-label={"Add " + item.name}
                                    onClick={() => adjust(item.id, 1)}
                                  >
                                    <Plus /> Add
                                  </Button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </section>
                ),
              )}
              {!active.length && (
                <Empty title="No services are currently available" />
              )}
            </>
          )}
          {step === 1 && (
            <>
              <div className="grid gap-2">
                {allowedLocations.map((option) => (
                  <label
                    className={
                      "choice-row " + (location === option.id ? "selected" : "")
                    }
                    key={option.id}
                  >
                    <span>
                      <strong>{option.label}</strong>
                      {option.id === "Salon" && <p>{settings.address}</p>}
                    </span>
                    <input
                      type="radio"
                      name="location"
                      checked={location === option.id}
                      onChange={() => {
                        setLocation(option.id);
                        setStart(undefined);
                        setManual(false);
                      }}
                    />
                  </label>
                ))}
              </div>
              {location !== "Salon" && (
                <div className="form-grid">
                  {(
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
                        {
                          venue: "Venue name (optional)",
                          street: "Street address",
                          suburb: "Suburb",
                          postcode: "Postcode",
                          instructions: "Access instructions (optional)",
                        }[key]
                      }
                    >
                      <Input
                        value={address[key]}
                        onChange={(e) =>
                          setAddress((value) => ({
                            ...value,
                            [key]: e.target.value,
                          }))
                        }
                      />
                    </Field>
                  ))}
                </div>
              )}
            </>
          )}
          {step === 2 && (
            <>
              <div className="form-grid">
                <Field label="Event date">
                  <Input
                    type="date"
                    min={businessDay}
                    max={addDays(businessDay, settings.horizonDays)}
                    value={day}
                    onChange={(e) => chooseDate(e.target.value)}
                  />
                </Field>
                {bridal && (
                  <Field label="What time do you need to be ready?">
                    <Input
                      type="time"
                      value={readyTime}
                      onChange={(e) => {
                        setReadyTime(e.target.value);
                        setReadyOccurrence(0);
                        setManual(false);
                      }}
                    />
                  </Field>
                )}
              </div>
              <AvailabilityCalendar
                workspace={workspace}
                item={preview}
                quantities={quantities}
                bridal={bridal}
                readyTime={readyTime}
                now={now}
                onSelect={chooseDate}
              />
              {readyValues.length > 1 && (
                <Field label="Which occurrence of this local time?">
                  <select
                    value={readyOccurrence}
                    onChange={(e) => setReadyOccurrence(Number(e.target.value))}
                  >
                    <option value={0}>First occurrence</option>
                    <option value={1}>Second occurrence</option>
                  </select>
                </Field>
              )}
              {day &&
                (!bridal || readyTime) &&
                (remoteQuote.pending ? (
                  <p role="status" className="muted small">
                    Checking available times…
                  </p>
                ) : slots.length ? (
                  <div>
                    <h3>
                      {bridal
                        ? "Proposed appointment start"
                        : "Choose a preferred start"}
                    </h3>
                    <div className="slot-grid" id="available-start-times">
                      {(showAllTimes
                        ? slots
                        : slots.filter(
                            (value, index) =>
                              index < 6 || value === selectedStart,
                          )
                      ).map((value) => (
                        <Button
                          key={value}
                          variant={
                            selectedStart === value ? "default" : "outline"
                          }
                          size="sm"
                          aria-pressed={selectedStart === value}
                          onClick={() => {
                            setStart(value);
                            setManual(false);
                          }}
                        >
                          {timeLabel(value, settings)}
                        </Button>
                      ))}
                    </div>
                    {slots.length > 6 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-controls="available-start-times"
                        aria-expanded={showAllTimes}
                        onClick={() => {
                          setShowAllTimes(!showAllTimes);
                        }}
                      >
                        {showAllTimes
                          ? "Show fewer times"
                          : "Show all " + slots.length + " times"}
                      </Button>
                    )}
                    <p className="muted mt-2 small">
                      Times are shown in {settings.timezone} and require
                      confirmation.
                    </p>
                  </div>
                ) : (
                  <div className="callout">
                    {remoteQuote.error ??
                      "There’s no online estimate for your selections."}{" "}
                    You can send a special request for the artist to review.
                  </div>
                ))}
              {day && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={manual}
                    onChange={(e) => setManual(e.target.checked)}
                  />
                  Send a special request for manual review
                </label>
              )}
            </>
          )}
          {step === 3 && (
            <>
              <div className="form-grid">
                <Field
                  label="Full name"
                  error={contact.formState.errors.name?.message}
                >
                  <Input autoComplete="name" {...contact.register("name")} />
                </Field>
                <Field
                  label="Email"
                  error={contact.formState.errors.email?.message}
                >
                  <Input
                    type="email"
                    autoComplete="email"
                    {...contact.register("email")}
                  />
                </Field>
                <Field
                  label="Phone or WhatsApp"
                  error={contact.formState.errors.phone?.message}
                >
                  <Input
                    type="tel"
                    autoComplete="tel"
                    {...contact.register("phone")}
                  />
                </Field>
                {bridal && (
                  <Field label="Event type">
                    <select
                      value={eventType}
                      onChange={(e) => setEventType(e.target.value)}
                    >
                      {[
                        "Wedding",
                        "Bridal trial",
                        "Special occasion",
                        "Other",
                      ].map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </Field>
                )}
                {bridal && (
                  <Field label="Special requirements">
                    <textarea
                      maxLength={1000}
                      value={requirements}
                      onChange={(e) => setRequirements(e.target.value)}
                    />
                  </Field>
                )}
                <Field label="Additional notes (optional)">
                  <textarea
                    maxLength={1500}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </Field>
              </div>
              <details className="studio-disclosure">
                <summary>Attach inspiration photos (optional)</summary>
                <Field
                  label="Inspiration photos (optional)"
                  hint="Up to three JPG, PNG or WebP files, 5 MB each."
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
                          files.slice(0, 3 - photos.length).map(readPhoto),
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
                        className="w-20 h-20 rounded-lg object-cover"
                      />
                      <Button
                        className="absolute top-0 right-0 !min-h-7 !w-7 !min-w-7"
                        variant="outline"
                        size="icon"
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
            </>
          )}
          {step === 4 && (
            <>
              <div className="summary-lines">
                {summary}
                <div>
                  <span>Location</span>
                  <strong>
                    {location === "Salon"
                      ? settings.address
                      : [
                          address.venue,
                          address.street,
                          address.suburb,
                          address.postcode,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                  </strong>
                </div>
                <div>
                  <span>Customer</span>
                  <strong>{contact.getValues("name")}</strong>
                </div>
                <div>
                  <span>Email</span>
                  <strong>{contact.getValues("email")}</strong>
                </div>
                <div>
                  <span>Phone</span>
                  <strong>{contact.getValues("phone")}</strong>
                </div>
                {requirements && (
                  <div>
                    <span>Special requirements</span>
                    <strong>{requirements}</strong>
                  </div>
                )}
                {notes && (
                  <div>
                    <span>Notes</span>
                    <strong>{notes}</strong>
                  </div>
                )}
              </div>
              <p className="callout">{settings.policy}</p>
              <label className="check">
                <input
                  type="checkbox"
                  checked={policy}
                  onChange={(e) => setPolicy(e.target.checked)}
                />
                I’ve read and accept the booking policy.
              </label>
            </>
          )}
          {receipt && (
            <>
              <div className="flex items-center gap-2 font-semibold">
                <Check size={19} /> Reference {receipt.reference}
              </div>
              <p>
                We’ve received your enquiry for{" "}
                {dateLabel(receipt.day, settings)}. Your appointment is awaiting
                artist confirmation.
              </p>
              <p>
                The studio will use the contact details you provided to discuss
                availability and pricing.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button asChild>
                  <Link href="/">Back to the website</Link>
                </Button>
                <Button variant="outline" asChild>
                  <a href={"mailto:" + settings.email}>Contact the studio</a>
                </Button>
              </div>
            </>
          )}
          <ErrorText>{error}</ErrorText>
          {canEdit && (
            <div className="booking-actions">
              <div>
                {step > 0 && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => go(step - 1)}
                  >
                    <ArrowLeft /> Back
                  </Button>
                )}
              </div>
              {step < 4 ? (
                <Button disabled={photoBusy} onClick={next}>
                  Continue <ArrowRight />
                </Button>
              ) : (
                <Button disabled={busy || !policy} onClick={submit}>
                  {busy ? "Submitting…" : "Submit booking enquiry"}{" "}
                  <ArrowRight />
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
      <details className="book-summary" open={summaryOpen}>
        <summary>Your booking summary</summary>
        {summary}
      </details>
    </div>
  );
}
