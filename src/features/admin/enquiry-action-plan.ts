import { availableEnquiryActions } from "@/lib/enquiry-actions";
import type { Appointment } from "@/lib/model";
import { paymentSummary } from "@/lib/quote-state";

export type EnquiryAction =
  | "approve" | "createQuote" | "editQuote" | "sendQuote" | "confirm"
  | "request" | "hold" | "release" | "alternative" | "reply" | "note"
  | "decline" | "cancelEnquiry";

export type EnquiryActionPlan = {
  primary?: EnquiryAction;
  supporting: EnquiryAction[];
  negative: EnquiryAction[];
  more: EnquiryAction[];
  next?: string;
};

export function enquiryActionPlan(
  item: Appointment,
  context: {
    hasBooking: boolean;
    holdActive: boolean;
    scheduleReady: boolean;
    confirmationReady: boolean;
  },
): EnquiryActionPlan {
  const eligible = availableEnquiryActions(item);
  const plan: EnquiryActionPlan = { supporting: [], negative: [], more: ["note"] };
  if (!eligible.open || context.hasBooking) return plan;

  const quote = item.quote?.versions.at(-1);
  const depositDue = item.quote ? paymentSummary(item.quote).depositRemaining > 0 : false;
  const canConfirm = context.confirmationReady && (!quote || quote.state === "Accepted") && !depositDue;
  switch (quote?.state) {
    case "Draft":
      plan.primary = "sendQuote";
      plan.supporting.push("editQuote");
      if (eligible.approve) plan.supporting.push("approve");
      break;
    case "Accepted":
      if (canConfirm) plan.primary = "confirm";
      else plan.next = depositDue
        ? "Record the outstanding deposit in the quotation before confirming."
        : "Review the agreed date and check availability before confirming.";
      break;
    case "Shared":
      plan.next = "Waiting for the customer to respond to the quotation.";
      plan.more.unshift("editQuote");
      break;
    case "Change requested":
      plan.primary = "editQuote";
      plan.next = "The customer asked for changes to their quotation.";
      break;
    default:
      if (item.status === "Awaiting response") {
        plan.primary = "reply";
        plan.next = "Waiting for the customer to reply.";
        if (eligible.approve) plan.supporting.push("approve");
        plan.supporting.push("createQuote");
      } else {
        plan.primary = eligible.approve ? "approve" : "createQuote";
        if (eligible.approve) plan.supporting.push("createQuote");
      }
      if (canConfirm) plan.supporting.push("confirm");
  }

  plan.supporting.push("request");
  if (eligible.decline && !item.quote?.payments.length) plan.negative.push("decline");
  if (eligible.cancelEnquiry && !item.quote?.payments.length) plan.negative.push("cancelEnquiry");
  if (context.holdActive) plan.more.unshift("release");
  else if (context.scheduleReady) plan.more.unshift("hold");
  plan.more.push("alternative");
  if (plan.primary !== "reply" && (item.status === "Awaiting response" || item.activity.some(({ label }) => label === "Request information" || label === "Propose alternative")))
    plan.more.push("reply");
  return plan;
}
