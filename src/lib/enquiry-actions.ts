import { log, notify } from "./commands";
import { DomainError } from "./domain-error";
import type { Appointment, Workspace } from "./model";

export type EnquiryDecision = "approve" | "decline" | "cancelEnquiry";

export const enquiryDecisions = {
  approve: { status: "Approved", label: "Enquiry approved" },
  decline: { status: "Declined", label: "Enquiry declined" },
  cancelEnquiry: { status: "Cancelled", label: "Enquiry cancelled" },
} as const;

export function availableEnquiryActions(item: Appointment) {
  const open = !["Accepted", "Declined", "Cancelled", "Confirmed", "Completed"].includes(item.status);
  const shared = item.quote?.versions.some((version) => Boolean(version.sharedAt));
  const approved = item.status === "Approved" || item.activity.some(({ label }) => label === "Enquiry approved");
  return {
    open,
    approve: open && !shared && !approved,
    decline: open && !shared && !approved,
    cancelEnquiry: open && Boolean(shared || approved || item.holdUntil),
  };
}

export function decideEnquiry(workspace: Workspace, row: Appointment, action: EnquiryDecision, note?: string) {
  const decision = enquiryDecisions[action];
  if (row.status === decision.status) return row;
  if (!availableEnquiryActions(row)[action])
    throw new DomainError("This action is unavailable for the current enquiry.");
  if (action !== "approve" && row.quote?.payments.length)
    throw new DomainError("A payment is recorded. Resolve the payment before closing this enquiry.");
  row.status = decision.status;
  if (action !== "approve") row.holdUntil = undefined;
  log(row, decision.label, note?.trim() || undefined);
  notify(workspace, decision.label, row.reference, "/admin/enquiries/" + row.id);
  return row;
}
