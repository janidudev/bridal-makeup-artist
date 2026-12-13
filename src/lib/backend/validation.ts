import { quoteStateSchema } from "@/lib/quote-state";
import { z } from "zod";
import { contactSchema } from "@/lib/commands";
const text = (max = 1000) => z.string().max(max);
const id = z.string().regex(/^[a-z0-9-]{1,100}$/i);
const day = z.iso.date();
const clock = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const timestamp = z.iso.datetime({ offset: true });
const integer = (max: number, min = 0) => z.number().int().min(min).max(max);
const mode = z.enum(["Salon", "Mobile", "Hybrid"]);
const location = z.enum(["Salon", "Home", "Venue", "Other"]);
const image = z
  .string()
  .max(7_000_000)
  .regex(
    /^(?:$|data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$|\/(?:bridal-(?:editorial|portrait)\.webp|api\/media\/[a-z0-9-]+)$)/i,
  );
const address = z.object({
  venue: text(120),
  street: text(160),
  suburb: text(120),
  postcode: text(16),
  instructions: text(500),
});
const status = z.enum([
  "New",
  "Under review",
  "Awaiting response",
  "Approved",
  "Accepted",
  "Declined",
  "Confirmed",
  "Completed",
  "Cancelled",
]);
const pricing = z.enum(["Fixed", "Starting from", "Custom quote"]);
const amount = integer(10_000_000);
const line = z.object({
  serviceId: id,
  name: text(120),
  quantity: integer(30, 1),
  minutes: integer(1440, 1),
  price: amount,
  pricing,
  prep: integer(600),
});
const activity = z.object({
  id,
  at: timestamp,
  label: text(120),
  note: text(2000).optional(),
});
const period = z
  .object({ start: clock, end: clock })
  .refine((period) => period.start !== period.end);
export const settingsSchema = z
  .object({
    name: text(120),
    artist: text(120),
    email: text(254),
    phone: text(40),
    address: text(300),
    departure: text(300),
    mode,
    timezone: text(80),
    currency: z.string().regex(/^[A-Z]{3}$/),
    locale: text(35),
    timeFormat: z.enum(["12h", "24h"]),
    calendar: z
      .object({
        view: z.enum(["day", "week", "month", "agenda"]),
        weekStart: z.union([z.literal(0), z.literal(1)]),
        startHour: integer(23).nullable(),
        endHour: integer(24, 1).nullable(),
        timeFormat: z.enum(["12h", "24h"]).nullable(),
        interval: z.union([z.literal(15), z.literal(30), z.literal(60)]),
        snap: z.union([z.literal(15), z.literal(30), z.literal(60)]).optional(),
        defaultDuration: integer(1440, 15).optional(),
        nowIndicator: z.boolean().optional(),
        preparation: z.boolean().optional(),
        packing: z.boolean().optional(),
        monthOperations: z.boolean().optional(),
        density: z.enum(["comfortable", "compact"]),
        enquiries: z.boolean(),
        cancelled: z.boolean(),
        logistics: z.boolean(),
        weekends: z.boolean(),
      })
      .refine(
        (value) =>
          value.startHour === null ||
          value.endHour === null ||
          value.startHour < value.endHour,
      )
      .optional(),
    dateFormat: z.enum(["Short", "Long"]),
    accent: z.string().regex(/^#[0-9a-f]{6}$/i),
    logo: image,
    policy: text(5000),
    cancellation: text(5000),
    notify: z.boolean(),
    interval: integer(120, 5),
    holdMinutes: integer(1440, 5),
    noticeHours: integer(720),
    horizonDays: integer(730, 1),
    bufferBefore: integer(180),
    bufferAfter: integer(180),
    earlyBridal: z.union([clock, z.literal("")]),
    weeks: z.array(z.array(period).max(12)).length(7),
    exceptions: z.record(day, z.array(period).max(12)),
    travel: integer(600),
    traffic: integer(240),
    setup: integer(240),
    packing: integer(240),
    maxDistance: integer(2000),
    travelFee: amount,
    perKm: amount,
    areas: text(3000),
  })
  .superRefine((settings, context) => {
    try {
      new Intl.DateTimeFormat(settings.locale, { timeZone: settings.timezone });
    } catch {
      context.addIssue({
        code: "custom",
        message: "Choose a valid locale and time zone.",
      });
    }
  });
export const websiteSchema = z.object({
  headline: text(180),
  intro: text(500),
  about: text(8000),
  instagram: z.union([
    z.literal(""),
    z
      .string()
      .max(254)
      .regex(/^https:\/\/(www\.)?instagram\.com\//i),
  ]),
  whatsapp: z
    .string()
    .max(24)
    .regex(/^[0-9+ ()-]*$/),
  testimonials: z
    .array(z.object({ id, name: text(120), quote: text(1000) }))
    .max(100),
  portfolio: z.array(z.object({ id, src: image, alt: text(200) })).max(40),
});
export const serviceSchema = z.object({
  id,
  name: text(120),
  category: text(120),
  description: text(1200),
  minutes: integer(1440, 1),
  price: amount,
  pricing,
  locations: mode,
  max: integer(30, 1),
  prep: integer(600),
  active: z.boolean(),
  bridal: z.boolean(),
  image: image.optional(),
});
export const customerSchema = contactSchema.extend({
  id,
  preferences: text(3000),
  requirements: text(3000),
  notes: text(5000),
});
const appointment = z.object({
  quote: quoteStateSchema.optional(),
  id,
  reference: text(40),
  customerId: id,
  requestId: z.uuid().optional(),
  enquiryId: id.optional(),
  status,
  created: timestamp,
  lines: z.array(line).min(1).max(30),
  location,
  locationStatus: z.enum(["approximate", "undecided"]).optional(),
  address,
  day,
  start: timestamp.optional(),
  readyBy: timestamp.optional(),
  duration: integer(1440, 1).optional(),
  agreedPrice: amount.optional(),
  inbound: integer(600).optional(),
  outbound: integer(600).optional(),
  setupMinutes: integer(240).optional(),
  packingMinutes: integer(240).optional(),
  distance: z.number().min(0).max(2000).optional(),
  travelFee: amount.optional(),
  holdUntil: timestamp.optional(),
  eventType: text(120),
  requirements: text(1000),
  notes: text(1500),
  photos: z.array(image).max(3),
  manualReview: z.boolean(),
  activity: z.array(activity).max(2000),
});
export const appointmentDraftSchema = appointment
  .omit({
    quote: true,
    requestId: true,
    enquiryId: true,
    status: true,
    created: true,
    reference: true,
    holdUntil: true,
    activity: true,
    manualReview: true,
    photos: true,
  })
  .extend({ customerId: z.union([id, z.literal("")]) });

export const blockSchema = z
  .object({
    id,
    label: text(120),
    start: timestamp,
    end: timestamp,
    kind: z.enum(["Break", "Personal", "Blocked"]),
  })
  .refine((row) => Date.parse(row.start) < Date.parse(row.end));
const notice = z.object({
  id,
  at: timestamp,
  title: text(120),
  message: text(500),
  href: z
    .string()
    .max(200)
    .regex(/^\/admin(?:\/[a-z0-9-]+)*$/i),
  read: z.boolean(),
});
export const workspaceSchema = z.object({
  settings: settingsSchema,
  website: websiteSchema,
  customers: z.array(customerSchema).max(12000),
  services: z.array(serviceSchema).max(500),
  enquiries: z.array(appointment).max(12000),
  bookings: z.array(appointment).max(12000),
  blocks: z.array(blockSchema).max(5000),
  notices: z.array(notice).max(12000),
});
export const patchSchema = z.object({
  revision: integer(Number.MAX_SAFE_INTEGER),
  workspace: workspaceSchema,
});
export const timingSchema = z.object({
  quantities: z
    .record(id, integer(30))
    .refine((values) => Object.keys(values).length <= 30),
  location,
  address,
  day,
  readyBy: timestamp.optional(),
});
export const availabilityQuerySchema = timingSchema
  .extend({
    month: z.literal(true).optional(),
    readyTime: clock.optional(),
    preliminary: z.literal(true).optional(),
  })
  .refine(
    (query) =>
      (!query.month || query.day.endsWith("-01")) &&
      (!query.preliminary || Boolean(query.month)),
  );
export const enquirySchema = timingSchema.extend({
  locationStatus: z.enum(["approximate", "undecided"]).optional(),
  requestId: z.uuid(),
  start: timestamp.optional(),
  details: contactSchema,
  eventType: text(120),
  requirements: text(1000),
  notes: text(1500),
  photos: z.array(image.refine((value) => value.startsWith("data:"))).max(3),
  policy: z.literal(true),
  manual: z.boolean(),
});
