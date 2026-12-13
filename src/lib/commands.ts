import { paymentSummary, quotedAppointment } from "./quote-state";
import { z } from "zod";
import { DomainError } from "./domain-error";
import {
  blankAddress,
  compatible,
  isTrialService,
  snapshot,
  travelCharge,
  uid,
  type Address,
  type Appointment,
  type Customer,
  type Location,
  type Workspace,
} from "./model";
import { evaluate } from "./schedule";
import { minute } from "./time";
export const contactSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(100),
  email: z.email("Enter a valid email").trim().max(254),
  phone: z
    .string()
    .trim()
    .refine(
      (value) =>
        /^\+?[0-9 ()-]{7,25}$/.test(value) &&
        value.replace(/\D/g, "").length >= 7,
      "Enter a valid phone number",
    ),
});
export const addressSchema = z.object({
  venue: z.string().max(120),
  street: z.string().trim().min(3, "Enter the street address").max(160),
  suburb: z.string().trim().min(2, "Enter the suburb").max(120),
  postcode: z.string().trim().min(3, "Enter the postcode").max(16),
  instructions: z.string().max(500),
});
export const validPhoto = (file: File) =>
  ["image/jpeg", "image/png", "image/webp"].includes(file.type) &&
  file.size <= 5 * 1024 * 1024;
export function readPhoto(file: File) {
  if (!validPhoto(file))
    return Promise.reject(
      new Error("Choose a JPG, PNG or WebP image up to 5 MB."),
    );
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The image could not be read."));
    reader.readAsDataURL(file);
  });
}
export const emailKey = (x: string) => x.trim().toLowerCase();
export function phoneKey(x: string) {
  const digits = x.replace(/\D/g, "");
  return digits.length === 10 && digits.startsWith("0")
    ? "61" + digits.slice(1)
    : digits;
}
export function upsertCustomer(
  workspace: Workspace,
  details: z.infer<typeof contactSchema>,
) {
  const verified = contactSchema.parse({
    ...details,
    email: details.email.trim(),
  });
  const em = workspace.customers.find(
    (c) => emailKey(c.email) === emailKey(verified.email),
  );
  const ph = workspace.customers.find(
    (c) => phoneKey(c.phone) === phoneKey(verified.phone),
  );
  if (em && (!ph || ph.id === em.id))
    return { customer: em, identityReview: false };
  if (ph && !em && emailKey(ph.email) === emailKey(verified.email))
    return { customer: ph, identityReview: false };
  const customer: Customer = {
    ...verified,
    id: uid(),
    preferences: "",
    requirements: "",
    notes: "",
  };
  workspace.customers.unshift(customer);
  return { customer, identityReview: Boolean(ph && ph.id !== em?.id) };
}
export interface EnquiryInput {
  requestId: string;
  quantities: Record<string, number>;
  location: Location;
  locationStatus?: Appointment["locationStatus"];
  address: Address;
  day: string;
  start?: string;
  readyBy?: string;
  details: z.infer<typeof contactSchema>;
  eventType: string;
  requirements: string;
  notes: string;
  photos: string[];
  policy: boolean;
  manual: boolean;
}
export function newAppointment(): Appointment {
  const id = uid();
  return {
    id,
    reference: "LB-" + id.slice(0, 6).toUpperCase(),
    customerId: "",
    status: "New",
    created: new Date().toISOString(),
    lines: [],
    location: "Salon",
    address: { ...blankAddress },
    day: "",
    eventType: "Wedding",
    requirements: "",
    notes: "",
    photos: [],
    manualReview: false,
    activity: [],
  };
}
export function notify(
  workspace: Workspace,
  title: string,
  message: string,
  href: string,
) {
  if (workspace.settings.notify)
    workspace.notices.unshift({
      id: uid(),
      at: new Date().toISOString(),
      title,
      message,
      href,
      read: false,
    });
}
export function log(item: Appointment, label: string, note?: string) {
  item.activity.push({ id: uid(), at: new Date().toISOString(), label, note });
}
export function submitEnquiry(
  workspace: Workspace,
  input: EnquiryInput,
  now = Date.now(),
) {
  const previous = workspace.enquiries.find(
    (item) => item.requestId === input.requestId,
  );
  if (previous) return previous;
  if (!input.policy)
    throw new DomainError("Acknowledge the booking policy before submitting.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.day))
    throw new DomainError("Choose an event date.");
  const lines = Object.entries(input.quantities)
    .filter(([, quantity]) => quantity > 0)
    .map(([id, quantity]) => {
      const service = workspace.services.find(
        (row) => row.id === id && row.active,
      );
      if (
        !service ||
        !compatible(service, input.location, workspace.settings.mode) ||
        !Number.isInteger(quantity) ||
        quantity > service.max
      )
        throw new DomainError(
          "A service or quantity has changed. Review your selections.",
        );
      return snapshot(service, quantity);
    });
  if (!lines.length) throw new DomainError("Choose at least one service.");
  const trials = workspace.services.filter((service) =>
    input.quantities[service.id] > 0 && isTrialService(service),
  );
  if (trials.length && trials.length !== lines.length)
    throw new DomainError("A bridal trial needs a separate enquiry.");
  if (
    input.locationStatus === "approximate" &&
    (input.location === "Salon" ||
      ![input.address.venue, input.address.street, input.address.suburb, input.address.postcode].some((part) => part.trim()))
  )
    throw new DomainError("Enter a venue, address or suburb for the studio to review.");
  if (
    input.notes.length > 1500 ||
    input.requirements.length > 1000 ||
    input.photos.length > 3
  )
    throw new DomainError(
      "Reduce the length of your notes or the number of photos.",
    );
  const address =
    input.locationStatus === "undecided" || input.location === "Salon"
      ? { ...blankAddress }
      : input.locationStatus === "approximate"
        ? input.address
        : addressSchema.parse(input.address);
  const item: Appointment = {
    ...newAppointment(),
    requestId: input.requestId,
    lines,
    location: input.location,
    locationStatus: input.locationStatus,
    address,
    day: input.day,
    start: input.locationStatus ? undefined : input.start,
    readyBy: input.readyBy,
    eventType: input.eventType,
    requirements: input.requirements,
    notes: input.notes,
    photos: input.photos,
  };
  const review = evaluate(workspace, item, { public: true, now });
  if (!review.ok && !input.manual && !input.locationStatus)
    throw new DomainError(
      review.reason + " You can submit a special request instead.",
    );
  const { customer, identityReview } = upsertCustomer(workspace, input.details);
  item.customerId = customer.id;
  item.manualReview = Boolean(input.locationStatus) || input.manual || !review.ok || identityReview;
  log(
    item,
    "Enquiry received",
    identityReview
      ? "Contact details match different customer records. Review before confirmation."
      : undefined,
  );
  workspace.enquiries.unshift(item);
  notify(
    workspace,
    "New booking enquiry",
    customer.name + " · " + item.reference,
    "/admin/enquiries/" + item.id,
  );
  return item;
}
export function checkSchedule(
  workspace: Workspace,
  item: Appointment,
  exclude?: string,
) {
  if (item.locationStatus)
    throw new DomainError("Confirm the appointment location before reserving a time.");
  if (
    !item.lines.length ||
    !workspace.customers.some((row) => row.id === item.customerId)
  )
    throw new DomainError("Select a customer and at least one service.");
  if (
    !item.start ||
    !item.day ||
    !item.lines.every((row) => row.quantity >= 1 && row.minutes > 0)
  )
    throw new DomainError("Enter a valid date, start time and services.");
  for (const value of [item.setupMinutes, item.packingMinutes]) {
    if (
      value !== undefined &&
      (!Number.isInteger(value) || value < 0 || value > 240)
    )
      throw new DomainError(
        "Enter preparation and packing times between 0 and 240 minutes.",
      );
  }
  const result = evaluate(workspace, item, { exclude });
  if (!result.ok) throw new DomainError(result.reason);
}
export function acceptEnquiry(workspace: Workspace, item: Appointment) {
  const current = workspace.enquiries.find((row) => row.id === item.id);
  if (current?.status === "Accepted") {
    const existing = workspace.bookings.find(
      (row) => row.enquiryId === current.id,
    );
    if (existing) return existing;
  }
  if (!current || ["Accepted", "Declined", "Cancelled"].includes(current.status))
    throw new DomainError("This enquiry is closed.");
  if (current.quote?.versions.length) {
    if (paymentSummary(current.quote).depositRemaining > 0)
      throw new DomainError(
        "Record the required deposit before confirming this wedding.",
      );
    item = quotedAppointment(
      { ...item, quote: current.quote },
      current.quote.versions.at(-1)!,
    );
  }
  checkSchedule(workspace, item, item.id);
  const booking: Appointment = {
    ...structuredClone(item),
    id: uid(),
    enquiryId: item.id,
    quote: undefined,
    requestId: undefined,
    activity: [],
    status: "Confirmed",
    travelFee: current.quote?.versions.length
      ? 0
      : travelCharge(item, workspace.settings),
    holdUntil: undefined,
    manualReview: false,
  };
  log(booking, "Booking confirmed");
  workspace.bookings.unshift(booking);
  Object.assign(current, item, {
    status: "Accepted",
    holdUntil: undefined,
    manualReview: false,
  });
  log(current, "Enquiry accepted");
  notify(
    workspace,
    "Booking confirmed",
    booking.reference,
    "/admin/bookings/" + booking.id,
  );
  return booking;
}
export function saveBooking(workspace: Workspace, item: Appointment) {
  const old = workspace.bookings.find((row) => row.id === item.id);
  if (old && old.status !== "Confirmed")
    throw new DomainError("This booking is closed.");
  checkSchedule(workspace, item, item.id);
  const copy: Appointment = {
    ...item,
    status: "Confirmed",
    travelFee: travelCharge(item, workspace.settings),
  };
  const title = !old
    ? "Booking confirmed"
    : old.start !== item.start
      ? "Booking rescheduled"
      : "Booking updated";
  log(copy, title);
  if (old) Object.assign(old, copy);
  else workspace.bookings.unshift(copy);
  notify(workspace, title, copy.reference, "/admin/bookings/" + copy.id);
  return copy;
}
export function holdEnquiry(workspace: Workspace, item: Appointment) {
  const old = workspace.enquiries.find((row) => row.id === item.id);
  if (!old || ["Accepted", "Declined", "Cancelled"].includes(old.status))
    throw new DomainError("This enquiry is closed.");
  checkSchedule(workspace, item, item.id);
  Object.assign(old, item, {
    holdUntil: new Date(
      Date.now() + workspace.settings.holdMinutes * minute,
    ).toISOString(),
  });
  log(old, "Temporary hold placed");
}
