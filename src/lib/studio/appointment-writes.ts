import "server-only";
import {
  acceptEnquiry,
  holdEnquiry,
  contactSchema,
  newAppointment,
  log,
  notify,
  saveBooking,
  upsertCustomer,
} from "@/lib/commands";
import { DomainError } from "@/lib/domain-error";
import {
  executeWorkspaceCommand,
  RevisionConflict,
} from "@/lib/backend/repository";
import { appointmentDraftSchema } from "@/lib/backend/validation";
import { evaluate, timetable } from "@/lib/schedule";
import type { AppointmentKind } from "@/features/admin/appointment-query";
import { planBookingMove } from "@/features/admin/calendar-booking";
import { z } from "zod";
import { decideEnquiry, enquiryDecisions } from "@/lib/enquiry-actions";

const expectedActivity = z.string().max(100).optional();
export const appointmentWriteSchema = z.union([
  z.object({
    action: z.literal("move"),
    start: z.iso.datetime(),
    end: z.iso.datetime(),
    originalStart: z.iso.datetime().optional(),
    originalReadyBy: z.iso.datetime().optional(),
    originalMinutes: z.number().int().min(1).max(1440),
    resize: z.boolean(),
  }),
  z.object({
    action: z.enum(["save", "accept", "edit", "hold", "review", "alternative"]),
    draft: appointmentDraftSchema,
    expectedActivity,
    contact: contactSchema.optional(),
    note: z.string().trim().min(1).max(2000).optional(),
    window: z
      .object({ from: z.number().int(), to: z.number().int() })
      .optional(),
  }),
  z.object({
    action: z.enum([
      "approve",
      "decline",
      "cancelEnquiry",
      "cancel",
      "complete",
      "releaseHold",
      "information",
      "reply",
    ]),
    note: z.string().trim().min(1).max(2000).optional(),
    expectedActivity,
  }),
]);

export function writeAppointment(
  kind: AppointmentKind,
  id: string,
  input: z.infer<typeof appointmentWriteSchema>,
) {
  return executeWorkspaceCommand((workspace) => {
    if (input.action === "move") {
      if (kind !== "bookings")
        throw new DomainError("Choose a confirmed booking.");
      return saveBooking(workspace, planBookingMove(workspace, id, input));
    }
    if (!("draft" in input)) {
      const row = workspace[kind].find((record) => record.id === id);
      if (
        !row ||
        (kind === "bookings") !== ["cancel", "complete"].includes(input.action)
      )
        throw new DomainError("This appointment action is unavailable.");
      if (input.action === "approve" || input.action === "decline" || input.action === "cancelEnquiry") {
        if (row.status === enquiryDecisions[input.action].status) return row;
        if (row.activity.at(-1)?.id !== input.expectedActivity)
          throw new RevisionConflict("This enquiry changed. Review the latest details and retry.");
        return decideEnquiry(workspace, row, input.action, input.note);
      }
      const status =
        input.action === "releaseHold"
          ? row.status
          : input.action === "information"
            ? "Awaiting response"
            : input.action === "reply"
              ? "Under review"
              : input.action === "cancel"
                ? "Cancelled"
                : "Completed";
      if (
        (input.action === "cancel" || input.action === "complete") &&
        row.status === status
      )
        return row;
      if (
        kind === "bookings"
          ? row.status !== "Confirmed"
          : ["Accepted", "Declined", "Cancelled"].includes(row.status)
      )
        throw new DomainError("This record is closed.");
      if (row.activity.at(-1)?.id !== input.expectedActivity)
        throw new RevisionConflict(
          "This appointment changed. Review the latest details and retry.",
        );
      const message =
        input.action === "information" || input.action === "reply";
      if (input.action === "releaseHold" && !row.holdUntil)
        return row;
      if (message && !input.note)
        throw new DomainError("Enter a message or call summary.");
      row.status = status;
      if (!message) row.holdUntil = undefined;
      const label =
        input.action === "releaseHold"
          ? "Hold released"
          : input.action === "information"
            ? "Request information"
            : input.action === "reply"
              ? "Record customer reply"
              : status;
      log(row, label, input.note);
      if (input.action !== "releaseHold")
        notify(
          workspace,
          label,
          row.reference,
          "/admin/" + kind + "/" + row.id,
        );
      return row;
    }
    const creating = kind === "bookings" && id === "new";
    if (
      (input.action === "save") !== (kind === "bookings") ||
      (!creating && input.draft.id !== id) ||
      (!creating && input.contact)
    )
      throw new DomainError("This appointment action is unavailable.");
    const current = workspace[kind].find(
      (row) => row.id === (creating ? input.draft.id : id),
    );
    if (creating && current) return current;
    if (!creating && !current)
      throw new DomainError("This record is unavailable.");
    if (input.action === "accept" && current?.status === "Accepted") {
      const existing = workspace.bookings.find((row) => row.enquiryId === id);
      if (existing) return existing;
    }
    if (current && current.activity.at(-1)?.id !== input.expectedActivity)
      throw new RevisionConflict(
        "This appointment changed. Review the latest details and retry.",
      );
    if (input.action === "accept" && current?.quote?.versions.length)
      throw new DomainError("Confirm this wedding through the accepted quote.");

    const basis = current ?? {
      ...newAppointment(),
      reference: "LB-" + input.draft.id.slice(0, 6).toUpperCase(),
    };
    const material = { ...basis, ...input.draft };
    if (input.contact) {
      const { customer, identityReview } = upsertCustomer(
        workspace,
        input.contact,
      );
      if (identityReview)
        throw new DomainError(
          "The email and phone match different customer details. Check the contact information.",
        );
      material.customerId = customer.id;
    }
    if (!workspace.customers.some(({ id }) => id === material.customerId))
      throw new DomainError("Select a customer.");
    if (input.window) {
      const { from, to } = input.window;
      const segments = timetable(
        workspace,
        Date.now(),
        material,
        material.id,
      ).segments.filter((segment) => segment.itemId === material.id);
      if (
        !segments.length ||
        !segments.every(({ start, end }) => start >= from && end <= to)
      )
        throw new DomainError(
          "The service, travel, preparation and packing must fit inside the selected window.",
        );
    }
    if (current && input.action !== "accept" && input.action !== "save") {
      if (["Accepted", "Declined", "Cancelled"].includes(current.status))
        throw new DomainError("This enquiry is closed.");
      if (input.action === "hold") {
        holdEnquiry(workspace, material);
        return current;
      }
      if (
        input.action === "alternative" ||
        (input.action === "edit" &&
          current.holdUntil &&
          Date.parse(current.holdUntil) > Date.now())
      ) {
        const checked = evaluate(workspace, material, { exclude: current.id });
        if (!checked.ok) throw new DomainError(checked.reason);
      }
      if (input.action === "alternative" && !input.note)
        throw new DomainError("Enter a message or call summary.");
      Object.assign(current, material);
      if (input.action === "alternative") {
        current.status = "Awaiting response";
        current.holdUntil = undefined;
        log(current, "Propose alternative", input.note);
        notify(
          workspace,
          "Propose alternative",
          current.reference,
          "/admin/enquiries/" + current.id,
        );
      } else {
        if (input.action === "review") current.status = "Under review";
        log(
          current,
          input.action === "review" ? "Review started" : "Enquiry edited",
        );
      }
      return current;
    }
    return input.action === "accept"
      ? acceptEnquiry(workspace, material)
      : saveBooking(workspace, material);
  });
}
