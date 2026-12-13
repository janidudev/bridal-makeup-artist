import type { QuoteState } from "./quote-state";
export type Mode = "Salon" | "Mobile" | "Hybrid";
export type Location = "Salon" | "Home" | "Venue" | "Other";
export type Status =
  | "New"
  | "Under review"
  | "Awaiting response"
  | "Approved"
  | "Accepted"
  | "Declined"
  | "Confirmed"
  | "Completed"
  | "Cancelled";
export type Pricing = "Fixed" | "Starting from" | "Custom quote";
export interface Service {
  id: string;
  name: string;
  category: string;
  description: string;
  minutes: number;
  price: number;
  pricing: Pricing;
  locations: Mode;
  max: number;
  prep: number;
  active: boolean;
  bridal: boolean;
  image?: string;
}
export function isTrialService(service: Pick<Service, "name" | "category">) {
  return /\btrial\b/i.test(service.name + " " + service.category);
}
export interface Line {
  serviceId: string;
  name: string;
  quantity: number;
  minutes: number;
  price: number;
  pricing: Pricing;
  prep: number;
}
export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  preferences: string;
  requirements: string;
  notes: string;
}
export interface Address {
  venue: string;
  street: string;
  suburb: string;
  postcode: string;
  instructions: string;
}
export interface Activity {
  id: string;
  at: string;
  label: string;
  note?: string;
}
export interface Appointment {
  quote?: QuoteState;
  id: string;
  reference: string;
  customerId: string;
  requestId?: string;
  enquiryId?: string;
  status: Status;
  created: string;
  lines: Line[];
  location: Location;
  locationStatus?: "approximate" | "undecided";
  address: Address;
  day: string;
  start?: string;
  readyBy?: string;
  duration?: number;
  agreedPrice?: number;
  inbound?: number;
  outbound?: number;
  setupMinutes?: number;
  packingMinutes?: number;
  distance?: number;
  travelFee?: number;
  holdUntil?: string;
  eventType: string;
  requirements: string;
  notes: string;
  photos: string[];
  manualReview: boolean;
  activity: Activity[];
}
export interface Period {
  start: string;
  end: string;
}
export interface Block {
  id: string;
  label: string;
  start: string;
  end: string;
  kind: "Break" | "Personal" | "Blocked";
}
export interface Notice {
  id: string;
  at: string;
  title: string;
  message: string;
  href: string;
  read: boolean;
}
export interface CalendarPreferences {
  view: "day" | "week" | "month" | "agenda";
  weekStart: 0 | 1;
  startHour: number | null;
  endHour: number | null;
  timeFormat: "12h" | "24h" | null;
  interval: 15 | 30 | 60;
  snap?: 15 | 30 | 60;
  defaultDuration?: number;
  nowIndicator?: boolean;
  preparation?: boolean;
  packing?: boolean;
  monthOperations?: boolean;
  density: "comfortable" | "compact";
  enquiries: boolean;
  cancelled: boolean;
  logistics: boolean;
  weekends: boolean;
}
export interface Settings {
  calendar?: CalendarPreferences;
  name: string;
  artist: string;
  email: string;
  phone: string;
  address: string;
  departure: string;
  mode: Mode;
  timezone: string;
  currency: string;
  locale: string;
  timeFormat: "12h" | "24h";
  dateFormat: "Short" | "Long";
  accent: string;
  logo: string;
  policy: string;
  cancellation: string;
  notify: boolean;
  interval: number;
  holdMinutes: number;
  noticeHours: number;
  horizonDays: number;
  bufferBefore: number;
  bufferAfter: number;
  earlyBridal: string;
  weeks: Period[][];
  exceptions: Record<string, Period[]>;
  travel: number;
  traffic: number;
  setup: number;
  packing: number;
  maxDistance: number;
  travelFee: number;
  perKm: number;
  areas: string;
}
export interface Website {
  headline: string;
  intro: string;
  about: string;
  instagram: string;
  whatsapp: string;
  testimonials: { id: string; name: string; quote: string }[];
  portfolio: { id: string; src: string; alt: string }[];
}
export interface Workspace {
  settings: Settings;
  website: Website;
  customers: Customer[];
  services: Service[];
  enquiries: Appointment[];
  bookings: Appointment[];
  blocks: Block[];
  notices: Notice[];
}
export const blankAddress: Address = {
  venue: "",
  street: "",
  suburb: "",
  postcode: "",
  instructions: "",
};
export const uid = () => globalThis.crypto.randomUUID();
export const minutesOf = (item: Pick<Appointment, "duration" | "lines">) =>
  item.duration ??
  item.lines.reduce((total, line) => total + line.minutes * line.quantity, 0);
export const priceOf = (item: Pick<Appointment, "agreedPrice" | "lines">) =>
  item.agreedPrice ??
  item.lines.reduce((total, line) => total + line.price * line.quantity, 0);
const currencyFormatters = new Map<
  string,
  { formatter: Intl.NumberFormat; divisor: number }
>();

export function money(
  value: number,
  settings: Pick<Settings, "currency" | "locale">,
) {
  const key = JSON.stringify([settings.locale, settings.currency]);
  let cached = currencyFormatters.get(key);
  if (!cached) {
    const formatter = new Intl.NumberFormat(settings.locale, {
      style: "currency",
      currency: settings.currency,
    });
    cached = {
      formatter,
      divisor: 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2),
    };
    if (currencyFormatters.size >= 32)
      currencyFormatters.delete(currencyFormatters.keys().next().value!);
    currencyFormatters.set(key, cached);
  }
  return cached.formatter.format(value / cached.divisor);
}
export function servicePrice(
  service: Pick<Service, "pricing" | "price">,
  settings: Pick<Settings, "currency" | "locale">,
) {
  if (service.pricing === "Custom quote") return "Custom quote";
  return (
    (service.pricing === "Starting from" ? "From " : "") +
    money(service.price, settings)
  );
}
export function estimateLabel(
  lines: Line[],
  settings: Pick<Settings, "currency" | "locale">,
  travel = 0,
) {
  const total = priceOf({ lines }) + travel;
  if (lines.some((line) => line.pricing === "Custom quote"))
    return total ? money(total, settings) + " + quotation" : "Custom quote";
  return (
    (lines.some((line) => line.pricing === "Starting from") ? "From " : "") +
    money(total, settings)
  );
}
export function snapshot(service: Service, quantity: number): Line {
  return {
    serviceId: service.id,
    name: service.name,
    quantity,
    minutes: service.minutes,
    price: service.pricing === "Custom quote" ? 0 : service.price,
    pricing: service.pricing,
    prep: service.prep,
  };
}
export function compatible(service: Service, location: Location, mode: Mode) {
  const kind = location === "Salon" ? "Salon" : "Mobile";
  return (
    (mode === "Hybrid" || mode === kind) &&
    (service.locations === "Hybrid" || service.locations === kind)
  );
}
export function travelCharge(
  item: Pick<Appointment, "location" | "travelFee" | "distance">,
  settings: Pick<Settings, "travelFee" | "perKm">,
) {
  return item.location === "Salon"
    ? 0
    : (item.travelFee ??
        settings.travelFee + Math.round((item.distance ?? 0) * settings.perKm));
}
