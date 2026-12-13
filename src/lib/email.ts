import { estimateLabel, money, type Appointment, type Settings } from "./model";
import { quoteTotal, type QuoteVersion } from "./quote-state";
import { dateLabel, dayOf, timeLabel } from "./time";
import type { EmailAction, EmailContent } from "./studio/email-template";

const messages = {
  "Enquiry received": [
    "Thank you for getting in touch",
    "We’ve received your enquiry and will review the details and studio availability.",
    "We’ll be in touch about the next steps. Your date will be reserved after the studio confirms your booking.",
  ],
  "Enquiry approved": [
    "Your enquiry has been approved",
    "We’ve reviewed your enquiry and can take it to the next stage.",
    "Please reply to discuss the quotation and booking requirements. Your booking will be confirmed separately.",
  ],
  "Enquiry declined": [
    "An update on your enquiry",
    "Thank you for considering the studio. We’re unable to accommodate your request.",
    "If your plans change, you’re welcome to send another enquiry.",
  ],
  "Enquiry cancelled": [
    "Your enquiry has been closed",
    "This enquiry has been cancelled and requires no further action.",
    "Please contact the studio if you’d like to enquire again.",
  ],
  "Additional information requested": [
    "A few details before we can proceed",
    "Thank you for sharing your plans. We’d love to clarify a few details before we continue.",
    "Reply to this email with the requested details.",
  ],
  "Alternative proposed": [
    "A different time to consider",
    "We’ve put together an alternative for your appointment.",
    "Please reply if the proposed time suits. The studio will confirm availability before reserving it.",
  ],
  "Booking confirmed": [
    "Your booking is confirmed",
    "We’re looking forward to getting you ready. Your appointment details are below.",
    "Keep this email for your records and reply if your plans change.",
  ],
  "Booking rescheduled": [
    "Your appointment time has changed",
    "Your booking has been rescheduled. The updated details are below.",
    "Please update your calendar and reply if anything needs clarifying.",
  ],
  "Booking cancelled": [
    "Your booking has been cancelled",
    "Your appointment has been cancelled. Thank you for letting us be part of your planning.",
    "Please reply if you have questions about the cancellation or your payments.",
  ],
  "Upcoming appointment": [
    "We’ll see you soon",
    "A quick reminder about your upcoming appointment. Your details are below.",
    "Please reply if any of your plans have changed.",
  ],
} as const;

export type AppointmentEmailEvent = keyof typeof messages;
export const appointmentEmailEvents = Object.keys(
  messages,
) as AppointmentEmailEvent[];

export function emailBrand(settings: Settings, origin?: string): EmailContent {
  let logo: string | undefined;
  try {
    const url = new URL(settings.logo, origin);
    // The authenticated media route cannot be embedded in customer email.
    if (settings.logo && !url.pathname.startsWith("/api/media/"))
      logo = url.href;
  } catch {
    // The brand text also works where images are unavailable.
  }
  return {
    artist: settings.artist,
    email: settings.email,
    phone: settings.phone,
    locale: settings.locale,
    accent: settings.accent,
    logo,
    website: origin,
  };
}

export function emailMessage(
  settings: Settings,
  subject: string,
  content: EmailContent,
  action?: EmailAction,
) {
  return {
    subject,
    business: settings.name,
    replyTo: settings.email,
    content,
    action,
    text: [
      content.heading,
      content.greeting,
      content.message,
      content.facts?.map(({ label, value }) => label + ": " + value).join("\n"),
      content.items
        ?.map(({ name, quantity, rate, total }) =>
          [quantity + " × " + name, rate && rate + " each", total]
            .filter(Boolean)
            .join(" · "),
        )
        .join("\n"),
      content.amounts
        ?.map(({ label, value }) => label + ": " + value)
        .join("\n"),
      content.next,
      action && action.label + ": " + action.href,
      content.artist && "Warmly,\n" + content.artist,
      settings.name,
      settings.email,
      settings.phone,
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

type DetailSettings = Pick<
  Settings,
  "locale" | "dateFormat" | "timezone" | "timeFormat"
>;

function timeDetails(instant: string, settings: DetailSettings) {
  return (
    dateLabel(dayOf(instant, settings.timezone), settings) +
    ", " +
    timeLabel(instant, settings) +
    " (" +
    settings.timezone +
    ")"
  );
}

function locationText(
  location: Appointment["location"],
  address: Appointment["address"],
  settings: Settings,
) {
  if (location === "Salon") return settings.address || "At the studio";
  return [address.venue, address.street, address.suburb, address.postcode]
    .filter(Boolean)
    .join(", ");
}

export function appointmentEmail(
  event: AppointmentEmailEvent,
  item: Appointment,
  settings: Settings,
  customer: string,
  options: {
    previous?: Appointment;
    origin?: string;
    message?: string;
    owner?: boolean;
  } = {},
) {
  const [heading, message, next] = messages[event];
  const confirmed = [
    "Booking confirmed",
    "Booking rescheduled",
    "Booking cancelled",
    "Upcoming appointment",
  ].includes(event);
  const includeStart = confirmed || event === "Alternative proposed";
  const location =
    item.locationStatus === "undecided"
      ? "To be confirmed"
      : locationText(item.location, item.address, settings);
  const facts = [
    { label: "Reference", value: item.reference },
    { label: "Event", value: item.eventType },
    { label: "Event date", value: item.day && dateLabel(item.day, settings) },
    {
      label: "Previous appointment",
      value:
        event === "Booking rescheduled" && options.previous?.start
          ? timeDetails(options.previous.start, settings)
          : "",
    },
    {
      label:
        event === "Alternative proposed"
          ? "Proposed appointment"
          : "Appointment",
      value:
        includeStart && item.start ? timeDetails(item.start, settings) : "",
    },
    {
      label: "Ready by",
      value: item.readyBy ? timeLabel(item.readyBy, settings) : "",
    },
    { label: "Location", value: location },
    { label: "Customer", value: options.owner ? customer : "" },
  ].filter(({ value }) => Boolean(value));
  const nextSteps = [
    options.message,
    next,
    event === "Booking cancelled" ? settings.cancellation : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const content = {
    ...emailBrand(settings, options.origin),
    role: options.owner ? ("owner" as const) : ("customer" as const),
    heading: options.owner ? event : heading,
    preheader: message,
    status: event,
    greeting:
      "Hi " +
      ((options.owner ? settings.artist : customer).trim().split(/\s+/)[0] ||
        "there") +
      ",",
    message: options.owner ? "A studio record has been updated." : message,
    facts,
    items: options.owner
      ? undefined
      : item.lines.map((line) => ({
          name: line.name,
          quantity: line.quantity,
          total:
            confirmed || line.pricing === "Custom quote"
              ? undefined
              : estimateLabel([line], settings),
        })),
    next: options.owner ? undefined : nextSteps,
  };
  return emailMessage(
    settings,
    (options.owner ? event : heading) + " · " + item.reference,
    content,
  );
}

export function bridalQuoteEmail(
  item: Appointment,
  version: QuoteVersion,
  settings: Settings,
  customer: string,
  origin: string,
  href: string,
) {
  const scope = version.scope;
  const format = {
    ...settings,
    currency: version.currency,
    timezone: version.timezone,
  };
  const price = (amount: number) => money(amount, format);
  const total = quoteTotal(scope);
  const heading =
    version.version === 1
      ? "Your bridal beauty quotation"
      : "Your revised bridal beauty quotation";
  return emailMessage(
    settings,
    heading + " · " + item.reference,
    {
      ...emailBrand(settings, origin),
      heading,
      preheader: "Review the services, pricing and payment terms for your day.",
      status: "Quotation " + version.version,
      greeting: "Hi " + (customer.trim().split(/\s+/)[0] || "there") + ",",
      message:
        "We’ve prepared the following proposal for your day. You can review the full details and reply through your private quote link.",
      facts: [
        { label: "Reference", value: item.reference },
        { label: "Event date", value: dateLabel(scope.day, format) },
        ...(version.expiresAt
          ? [
              {
                label: "Quote link expires",
                value: dateLabel(
                  dayOf(version.expiresAt, format.timezone),
                  format,
                ),
              },
            ]
          : []),
        ...(scope.readyBy
          ? [{ label: "Ready by", value: timeLabel(scope.readyBy, format) }]
          : []),
        {
          label: "Location",
          value:
            locationText(scope.location, scope.address, settings) ||
            "To be confirmed",
        },
      ],
      items: scope.lines.map((line) => ({
        name: line.name,
        quantity: line.quantity,
        rate: price(line.rate),
        total: price(line.rate * line.quantity),
      })),
      amounts: [
        { label: "Quote total", value: price(total) },
        ...(scope.depositRequired
          ? [
              { label: "Required deposit", value: price(scope.deposit) },
              {
                label: "Balance after deposit",
                value: price(total - scope.deposit),
              },
            ]
          : []),
        { label: "Balance due", value: dateLabel(scope.balanceDue, format) },
      ],
      next: [
        "Accepting this quotation does not confirm your date. The studio will confirm separately after checking availability and any required deposit.",
        scope.terms,
      ]
        .filter(Boolean)
        .join("\n\n"),
    },
    { href, label: "View your quotation" },
  );
}
