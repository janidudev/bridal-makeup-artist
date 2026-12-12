import {
  blankAddress,
  snapshot,
  type Appointment,
  type Customer,
  type Service,
  type Settings,
  type Workspace,
} from "./model";
import { addDays, dayOf, instant } from "./time";
const settings: Settings = {
  name: "Lumière Bridal",
  artist: "Isabelle Martin",
  email: "hello@lumiere.example",
  phone: "+61 400 555 018",
  address: "18 Wattle Lane, Paddington NSW 2021",
  departure: "",
  mode: "Hybrid",
  timezone: "Australia/Sydney",
  currency: "AUD",
  locale: "en-AU",
  accent: "#704435",
  logo: "",
  timeFormat: "12h",
  dateFormat: "Short",
  policy:
    "Appointments are confirmed after review. Estimates may change based on the services and travel required.",
  cancellation:
    "Please contact the studio as soon as possible if your plans change.",
  notify: true,
  interval: 15,
  holdMinutes: 120,
  noticeHours: 24,
  horizonDays: 365,
  bufferBefore: 0,
  bufferAfter: 10,
  earlyBridal: "04:30",
  weeks: Array.from({ length: 7 }, () => [{ start: "07:00", end: "19:00" }]),
  exceptions: {},
  travel: 40,
  traffic: 15,
  setup: 15,
  packing: 15,
  maxDistance: 0,
  travelFee: 6500,
  perKm: 0,
  areas: "Paddington, Sydney, Surry Hills, Bondi, 2021, 2000, 2010, 2026",
};
const service = (
  id: string,
  name: string,
  category: string,
  description: string,
  price: number,
  minutes: number,
  options: Partial<Service> = {},
): Service => ({
  id,
  name,
  category,
  description,
  price,
  minutes,
  pricing: "Fixed",
  locations: "Hybrid",
  max: 1,
  prep: 0,
  active: true,
  bridal: false,
  ...options,
});
const services: Service[] = [
  service(
    "bridal",
    "Bridal hair & makeup",
    "Bridal",
    "A tailored bridal look with professional hair styling and a finish designed to last throughout the day.",
    48000,
    180,
    { bridal: true, pricing: "Starting from" },
  ),
  service(
    "bride",
    "Bridal makeup",
    "Bridal",
    "Skin preparation, individually chosen lashes and a camera-ready makeup application.",
    29000,
    105,
    { bridal: true },
  ),
  service(
    "maids",
    "Bridesmaid makeup",
    "Bridal party",
    "A coordinated look tailored to each member of your bridal party.",
    14500,
    60,
    { max: 8, bridal: true },
  ),
  service(
    "family",
    "Family member makeup",
    "Bridal party",
    "A polished, comfortable look tailored to each family member.",
    12500,
    45,
    { max: 6, bridal: true },
  ),
  service(
    "trial",
    "Bridal trial",
    "Studio & events",
    "A studio appointment to work through your hair and makeup preferences before your wedding.",
    18500,
    90,
    { locations: "Salon" },
  ),
  service(
    "event",
    "Event makeup",
    "Studio & events",
    "Makeup for celebrations, photographs and special occasions.",
    15500,
    60,
    { max: 3 },
  ),
  service(
    "hair",
    "Event hair styling",
    "Add-ons",
    "Soft waves, a sleek finish or a simple updo to complete your appointment.",
    8500,
    45,
    { max: 6 },
  ),
];
const names = [
  "Charlotte Nguyen",
  "Amelia Brooks",
  "Emily Chen",
  "Olivia Patel",
  "Sophie Walker",
  "Mia Thompson",
  "Isla Bennett",
  "Grace Lim",
  "Ava Wilson",
  "Harper Singh",
  "Zoe King",
  "Ruby O’Connor",
];
export function seed(now = Date.now()): Workspace {
  const today = dayOf(now, settings.timezone);
  const customers: Customer[] = names.map((name, i) => ({
    id: "customer-" + i,
    name,
    email: name.toLowerCase().split(" ")[0] + "@example.com",
    phone: "+61 400 555 " + (101 + i),
    preferences: i === 0 ? "Soft neutral tones" : "",
    requirements: "",
    notes: "",
  }));
  const make = (
    id: string,
    index: number,
    offset: number,
    time: string,
    status: Appointment["status"],
    serviceIndex: number,
    location: Appointment["location"] = "Salon",
  ): Appointment => {
    const day = addDays(today, offset);
    const created = new Date(now - index * 9700_000 - 1800_000).toISOString();
    return {
      id,
      customerId: customers[index].id,
      day,
      start: instant(day, time, settings.timezone),
      reference: "LB-" + (1048 + index),
      status,
      created,
      lines: [snapshot(services[serviceIndex], serviceIndex === 2 ? 3 : 1)],
      location,
      address:
        location === "Salon"
          ? blankAddress
          : {
              venue: "The Wattle Room",
              street: "25 Banksia Parade",
              suburb: "Paddington",
              postcode: "2021",
              instructions: "Please use the side entrance.",
            },
      eventType: serviceIndex < 4 ? "Wedding" : "Special occasion",
      requirements: "",
      notes:
        status === "New"
          ? "I’d love to discuss a soft, natural look for the day."
          : "",
      photos: [],
      manualReview: false,
      activity: [
        {
          id: id + "-a",
          at: created,
          label: status === "New" ? "Enquiry received" : status,
        },
      ],
    };
  };
  const enquiries = [
    make("inquiry-1", 0, 12, "08:00", "New", 0, "Venue"),
    make("inquiry-2", 1, 8, "11:00", "Under review", 4),
    make("inquiry-3", 2, 19, "08:30", "New", 2, "Home"),
    make("inquiry-4", 3, 28, "13:30", "Awaiting response", 1),
    make("inquiry-5", 4, 35, "10:00", "New", 5),
  ];
  const bookings = [
    make("booking-1", 5, 0, "09:00", "Confirmed", 4),
    make("booking-2", 6, 0, "13:00", "Confirmed", 5, "Venue"),
    make("booking-3", 7, 2, "08:30", "Confirmed", 0, "Venue"),
    make("booking-4", 8, 4, "10:00", "Confirmed", 1),
    make("booking-5", 9, 7, "15:00", "Confirmed", 5),
    make("booking-6", 10, -4, "11:00", "Completed", 4),
  ];
  return {
    settings: structuredClone(settings),
    services: structuredClone(services),
    customers,
    enquiries,
    bookings,
    blocks: [],
    notices: enquiries
      .slice(0, 3)
      .map((item) => ({
        id: item.id + "-notice",
        at: item.created,
        title: "New booking enquiry",
        message: customers.find((c) => c.id === item.customerId)?.name ?? "",
        href: "/admin/enquiries/" + item.id,
        read: false,
      })),
    website: {
      headline: "Feel like yourself, beautifully.",
      intro:
        "Bridal hair and makeup in Sydney, for the way you want to feel on your wedding day.",
      about:
        "I’m Isabelle, a Sydney bridal makeup artist. I work with you to create a look that feels comfortable in person, photographs beautifully and still feels like you. Appointments are available at my Paddington studio and at wedding venues across Sydney.",
      instagram: "",
      whatsapp: "61400555018",
      testimonials: [
        {
          id: "t1",
          name: "Georgia L.",
          quote:
            "Isabelle made the whole morning feel easy. I loved how my makeup looked in person and in every photo.",
        },
      ],
      portfolio: [
        {
          id: "p1",
          src: "/bridal-editorial.webp",
          alt: "Bride with softly pinned hair and natural peach-toned makeup",
        },
        {
          id: "p2",
          src: "/bridal-portrait.webp",
          alt: "Bride with a natural curly bun, pearl earrings and warm bronzed makeup",
        },
      ],
    },
  };
}
