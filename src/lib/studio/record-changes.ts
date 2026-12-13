import "server-only";
import { isDeepStrictEqual } from "node:util";
import type { TransactionSql } from "postgres";
import { appointmentEmail, type AppointmentEmailEvent } from "@/lib/email";
import type { Appointment, Workspace } from "@/lib/model";
import { environment } from "@/lib/backend/config";

export async function recordResourceChanges(
  tx: TransactionSql,
  before: Workspace,
  next: Workspace,
) {
  const topics = (
    [
      "settings",
      "website",
      "services",
      "customers",
      "enquiries",
      "bookings",
      "blocks",
      "notices",
    ] as const
  )
    .filter((topic) => !isDeepStrictEqual(before[topic], next[topic]))
    .map((topic) => (topic === "notices" ? "notifications" : topic));
  if (!topics.length) return;
  await tx`insert into studio.resource_revisions(topic, version)
    select unnest(${topics}::text[]), 1
    on conflict (topic) do update set version=studio.resource_revisions.version+1`;
}

export async function enqueueAppointmentEmails(
  tx: TransactionSql,
  before: Workspace,
  next: Workspace,
) {
  const settings = next.settings;
  const previous = new Map(
    [...before.enquiries, ...before.bookings].map((item) => [item.id, item]),
  );
  const customers = new Map(
    next.customers.map((customer) => [customer.id, customer]),
  );
  const jobs = [];
  for (const item of [...next.enquiries, ...next.bookings]) {
    const old = previous.get(item.id);
    const event = emailEvent(item, old);
    if (!event) continue;
    const customer = customers.get(item.customerId);
    const note =
      event === "Additional information requested" ||
      event === "Alternative proposed" ||
      (item.activity.at(-1)?.label === event &&
        ["Enquiry approved", "Enquiry declined", "Enquiry cancelled"].includes(event))
        ? item.activity.at(-1)?.note
        : undefined;
    const activityId = item.activity.at(-1)?.id ?? item.id;
    const toOwner = [
      "Enquiry received",
      "Booking confirmed",
      "Booking rescheduled",
      "Booking cancelled",
    ].includes(event);
    const recipients = [
      {
        role: "customer",
        address: customer?.email,
        send: true,
      },
      {
        role: "owner",
        address: settings.email,
        send: toOwner,
      },
    ];
    for (const recipient of recipients) {
      if (!recipient.send || !recipient.address) continue;
      const template = appointmentEmail(
        event,
        item,
        settings,
        customer?.name ?? "",
        {
          previous: old,
          origin: process.env.APP_ORIGIN ? environment.origin : undefined,
          message: note,
          owner: recipient.role === "owner",
        },
      );
      jobs.push({
        id: crypto.randomUUID(),
        event_key: [item.id, activityId, event, recipient.role].join(":"),
        payload: {
          ...template,
          to: recipient.address,
          replyTo:
            recipient.role === "customer" ? template.replyTo : customer?.email,
        },
      });
    }
  }
  if (jobs.length)
    await tx`insert into studio.email_outbox(id,event_key,payload)
      select id,event_key,payload from jsonb_to_recordset(${tx.json(jobs)}::jsonb)
        as job(id uuid,event_key text,payload jsonb)
      on conflict (event_key) do nothing`;
}

function emailEvent(
  item: Appointment,
  old?: Appointment,
): AppointmentEmailEvent | undefined {
  if (!old) {
    if (item.status === "New") return "Enquiry received";
    if (item.status === "Confirmed") return "Booking confirmed";
    return;
  }
  if (item.status === "Cancelled" && old.status !== item.status)
    return item.enquiryId || old.status === "Confirmed" ? "Booking cancelled" : "Enquiry cancelled";
  if (item.status === "Approved" && old.status !== item.status)
    return "Enquiry approved";
  if (item.status === "Declined" && old.status !== item.status)
    return "Enquiry declined";
  if (item.status === "Confirmed" && item.start !== old.start)
    return "Booking rescheduled";
  if (item.status !== "Awaiting response") return;
  const latest = item.activity?.at(-1);
  if (!latest || latest.id === old.activity?.at(-1)?.id) return;
  if (latest.label === "Propose alternative") return "Alternative proposed";
  if (latest.label === "Request information")
    return "Additional information requested";
}
