import { z } from "zod";
import { DomainError } from "./domain-error";
import { minutesOf, type Appointment, type Settings } from "./model";

const amount = z.number().int().min(0).max(100_000_000);
export const quoteLineSchema = z
  .object({
    id: z.uuid(),
    kind: z.enum(["Service", "Charge"]),
    name: z.string().trim().min(1).max(160),
    quantity: z.number().int().min(1).max(100),
    rate: amount,
    serviceId: z.string().max(100).optional(),
    minutes: z.number().int().min(0).max(1440),
    prep: z.number().int().min(0).max(600),
  })
  .refine(
    (line) =>
      line.kind !== "Service" || Boolean(line.serviceId && line.minutes > 0),
    "Choose a service with a duration.",
  );
const addressSchema = z.object({
  venue: z.string().max(120),
  street: z.string().max(160),
  suburb: z.string().max(120),
  postcode: z.string().max(16),
  instructions: z.string().max(500),
});
export const quoteScopeSchema = z
  .object({
    day: z.iso.date(),
    location: z.enum(["Salon", "Home", "Venue", "Other"]),
    address: addressSchema,
    start: z.iso.datetime({ offset: true }).optional(),
    readyBy: z.iso.datetime({ offset: true }).optional(),
    lines: z.array(quoteLineSchema).min(1).max(60),
    depositRequired: z.boolean(),
    deposit: amount,
    balanceDue: z.iso.date(),
    terms: z.string().max(2000),
  })
  .refine(
    (scope) => scope.lines.some((line) => line.kind === "Service"),
    "Include at least one service.",
  )
  .refine(
    (scope) =>
      !scope.depositRequired ||
      (scope.deposit > 0 && scope.deposit <= quoteTotal(scope)),
    "Enter a deposit above zero and no more than the quote total.",
  )
  .refine(
    (scope) => quoteTotal(scope) <= 100_000_000,
    "The quote total is too large.",
  );
export const quoteVersionSchema = z.object({
  id: z.uuid(),
  version: z.number().int().positive(),
  scope: quoteScopeSchema,
  currency: z.string().length(3),
  timezone: z.string().max(100),
  state: z.enum(["Draft", "Shared", "Accepted", "Change requested"]),
  created: z.iso.datetime({ offset: true }),
  sharedAt: z.iso.datetime({ offset: true }).optional(),
  expiresAt: z.iso.datetime({ offset: true }).optional(),
  token: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  respondedAt: z.iso.datetime({ offset: true }).optional(),
  responseNote: z.string().max(2000).optional(),
});
export const quoteStateSchema = z.object({
  versions: z.array(quoteVersionSchema).max(100),
  payments: z
    .array(
      z.object({
        id: z.uuid(),
        amount: amount.refine((value) => value > 0),
        paidOn: z.iso.date(),
        note: z.string().max(500),
        recordedAt: z.iso.datetime({ offset: true }),
      }),
    )
    .max(1000),
  operations: z.array(z.uuid()).max(3000),
});
export type QuoteScope = z.infer<typeof quoteScopeSchema>;
export type QuoteVersion = z.infer<typeof quoteVersionSchema>;
export type QuoteState = z.infer<typeof quoteStateSchema>;
export function quoteTotal(scope: {
  lines: { quantity: number; rate: number }[];
}) {
  return scope.lines.reduce((sum, line) => sum + line.quantity * line.rate, 0);
}
export function paymentSummary(state: QuoteState) {
  const quote = state.versions.at(-1);
  const total = quote ? quoteTotal(quote.scope) : 0;
  const paid = state.payments.reduce((sum, payment) => sum + payment.amount, 0);
  return {
    total,
    paid,
    balance: total - paid,
    depositRemaining: quote?.scope.depositRequired
      ? Math.max(0, quote.scope.deposit - paid)
      : 0,
  };
}
export function quotedAppointment(
  item: Appointment,
  quote: QuoteVersion,
): Appointment {
  if (quote.state !== "Accepted")
    throw new DomainError(
      "The current quote needs the bride’s acceptance before confirmation.",
    );
  const scope = quote.scope;
  const lines = scope.lines
    .filter((line) => line.kind === "Service")
    .map((line) => ({
      serviceId: line.serviceId!,
      name: line.name,
      quantity: line.quantity,
      minutes: line.minutes,
      price: line.rate,
      pricing: "Fixed" as const,
      prep: line.prep,
    }));
  const result = {
    ...item,
    day: scope.day,
    location: scope.location,
    address: scope.address,
    readyBy: scope.readyBy,
    start: scope.start ?? (item.day === scope.day ? item.start : undefined),
    lines,
    duration: undefined,
    agreedPrice: quoteTotal(scope),
    travelFee: 0,
  };
  if (scope.readyBy)
    result.start = new Date(
      Date.parse(scope.readyBy) - minutesOf(result) * 60_000,
    ).toISOString();
  return result;
}
export const quoteLinkLifetime = 30 * 24 * 60 * 60_000;

export function quoteLinkExpired(
  quote: Pick<QuoteVersion, "expiresAt">,
  now = Date.now(),
) {
  return Boolean(quote.expiresAt && Date.parse(quote.expiresAt) <= now);
}

export function publicQuote(
  item: Appointment,
  token: string,
  settings: Pick<Settings, "name" | "locale">,
) {
  const quote = item.quote?.versions.find((version) => version.token === token);
  if (item.status === "Cancelled" || !quote || !quote.sharedAt || quoteLinkExpired(quote))
    throw new DomainError("This quote link is unavailable.");
  const safe = { ...quote };
  delete safe.token;
  return {
    quote: safe,
    business: settings.name,
    locale: settings.locale,
    reference: item.reference,
    superseded: item.quote!.versions.at(-1)?.id !== quote.id,
    confirmed: item.status === "Accepted",
    closed: ["Accepted", "Declined"].includes(item.status),
  };
}
