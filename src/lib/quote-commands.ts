import { z } from "zod";
import { acceptEnquiry, log, notify } from "./commands";
import { DomainError } from "./domain-error";
import {
  paymentSummary,
  quoteLinkExpired,
  quoteLinkLifetime,
  quoteScopeSchema,
  quoteTotal,
} from "./quote-state";
import { uid, type Workspace } from "./model";

const request = { requestId: z.uuid() };
const expectedActivity = z.string().max(100).nullable().optional();
export const quoteCommandSchema = z.discriminatedUnion("action", [
  z.object({
    ...request,
    action: z.literal("save"),
    expectedActivity,
    base: z.uuid().optional(),
    scope: quoteScopeSchema,
  }),
  z.object({ ...request, action: z.literal("share"), versionId: z.uuid(), expectedActivity }),
  z.object({
    ...request,
    action: z.literal("respond"),
    versionId: z.uuid(),
    response: z.enum(["Accepted", "Change requested"]),
    note: z.string().trim().max(2000),
  }),
  z.object({
    ...request,
    action: z.literal("payment"),
    amount: z.number().int().positive().max(100_000_000),
    paidOn: z.iso.date(),
    note: z.string().trim().max(500),
  }),
  z.object({
    ...request,
    action: z.literal("confirm"),
    expectedActivity,
    start: z.iso.datetime({ offset: true }).optional(),
  }),
]);
export type QuoteCommand = z.infer<typeof quoteCommandSchema>;

export function applyQuoteCommand(
  workspace: Workspace,
  enquiryId: string,
  command: QuoteCommand,
  publicToken?: string,
) {
  const item = workspace.enquiries.find((row) => row.id === enquiryId);
  if (!item) throw new DomainError("This enquiry is unavailable.");
  const state = item.quote ?? { versions: [], payments: [], operations: [] };
  const current = state.versions.at(-1);
  if (
    publicToken &&
    (command.action !== "respond" ||
      !current?.sharedAt ||
      current.token !== publicToken ||
      current.id !== command.versionId)
  )
    throw new DomainError(
      "This quote has been superseded. Ask the artist for the latest link.",
    );
  if (publicToken && current && quoteLinkExpired(current))
    throw new DomainError(
      "This quote link has expired. Ask the artist for the latest link.",
    );
  if (state.operations.includes(command.requestId)) return;
  if ("expectedActivity" in command && command.expectedActivity !== undefined &&
      command.expectedActivity !== (item.activity.at(-1)?.id ?? null)) {
    throw new DomainError("The enquiry changed. Close this action and review the latest details before retrying.");
  }
  if (state.operations.length >= 3000)
    throw new DomainError("This quote has reached its activity limit.");
  const booking = workspace.bookings.find((row) => row.enquiryId === enquiryId);
  if (item.status === "Cancelled")
    throw new DomainError("This enquiry has been cancelled.");
  if (command.action === "save") {
    if (booking || ["Accepted", "Declined"].includes(item.status))
      throw new DomainError("This enquiry is closed for quote changes.");
    if (current?.id !== command.base)
      throw new DomainError("The quote changed. Reload it before saving.");
    if (quoteTotal(command.scope) < paymentSummary(state).paid)
      throw new DomainError(
        "The quote total cannot be less than payments already recorded.",
      );
    const version = {
      id: current?.state === "Draft" ? current.id : uid(),
      version:
        current?.state === "Draft"
          ? current.version
          : (current?.version ?? 0) + 1,
      scope: structuredClone(command.scope),
      currency: workspace.settings.currency,
      timezone: workspace.settings.timezone,
      state: "Draft" as const,
      created: new Date().toISOString(),
    };
    if (current?.state === "Draft")
      state.versions[state.versions.length - 1] = version;
    else state.versions.push(version);
    log(item, "Quote draft saved", "Version " + version.version);
  } else if (command.action === "share") {
    if (
      booking ||
      ["Accepted", "Declined"].includes(item.status) ||
      !current ||
      current.id !== command.versionId ||
      current.state !== "Draft"
    )
      throw new DomainError("Save the latest quote draft before sharing.");
    current.state = "Shared";
    const now = Date.now();
    current.sharedAt = new Date(now).toISOString();
    current.expiresAt = new Date(now + quoteLinkLifetime).toISOString();
    current.token = (uid() + uid()).replaceAll("-", "");
    log(item, "Quote shared", "Version " + current.version);
  } else if (command.action === "respond") {
    if (
      !current ||
      current.id !== command.versionId ||
      !current.sharedAt ||
      booking ||
      item.status === "Declined"
    )
      throw new DomainError(
        "This quote is no longer available for a response.",
      );
    if (current.state === command.response) return;
    if (current.state !== "Shared")
      throw new DomainError(
        "A response has already been recorded. Ask the artist for a new version.",
      );
    if (command.response === "Change requested" && !command.note.trim())
      throw new DomainError("Describe the change you would like.");
    current.state = command.response;
    current.respondedAt = new Date().toISOString();
    current.responseNote = command.note;
    log(
      item,
      command.response === "Accepted"
        ? "Quote accepted"
        : "Quote change requested",
      command.note || "Version " + current.version,
    );
    notify(
      workspace,
      "Quote response",
      item.reference + " · " + command.response,
      "/admin/enquiries/" + item.id,
    );
  } else if (command.action === "payment") {
    if (!current || current.state !== "Accepted")
      throw new DomainError(
        "The current quote must be accepted before recording payment.",
      );
    if (command.amount > paymentSummary(state).balance)
      throw new DomainError("The payment exceeds the remaining balance.");
    state.payments.push({
      id: command.requestId,
      amount: command.amount,
      paidOn: command.paidOn,
      note: command.note,
      recordedAt: new Date().toISOString(),
    });
    log(item, "Payment recorded", command.note || "Manual payment");
  } else {
    if (!current) throw new DomainError("Create a quote before confirming.");
    if (!booking)
      acceptEnquiry(workspace, {
        ...item,
        start: command.start ?? item.start,
        quote: state,
      });
  }
  state.operations.push(command.requestId);
  item.quote = state;
}
