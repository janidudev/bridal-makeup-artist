import "server-only";
import { isDeepStrictEqual } from "node:util";
import type { TransactionSql } from "postgres";
import { bookingEmail } from "@/lib/email";
import type { Appointment, Workspace } from "@/lib/model";
import { dateLabel, dayOf, timeLabel } from "@/lib/time";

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
    const scheduled =
      item.start && event !== "Enquiry received" && event !== "Enquiry declined"
        ? dateLabel(dayOf(item.start, settings.timezone), settings) +
          " at " +
          timeLabel(item.start, settings)
        : undefined;
    const note =
      event === "Additional information requested" ||
      event === "Alternative proposed"
        ? item.activity.at(-1)?.note
        : undefined;
    const details = [scheduled, note].filter(Boolean).join("\n\n");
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
        name: customer?.name,
        send: Boolean(item.enquiryId || old || event !== "Booking confirmed"),
      },
      {
        role: "owner",
        address: settings.email,
        name: settings.artist,
        send: toOwner,
      },
    ];
    for (const recipient of recipients) {
      if (!recipient.send || !recipient.address) continue;
      const template = bookingEmail(
        event,
        recipient.name || "there",
        item.reference,
        settings.name,
        details,
      );
      const text =
        recipient.role === "owner"
          ? [template.subject, customer?.name, details, settings.name]
              .filter(Boolean)
              .join("\n\n")
          : template.text;
      jobs.push({
        id: crypto.randomUUID(),
        event_key: [item.id, activityId, event, recipient.role].join(":"),
        payload: {
          to: recipient.address,
          subject: template.subject,
          text,
          business: settings.name,
          replyTo: recipient.role === "customer" ? settings.email : undefined,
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
): Parameters<typeof bookingEmail>[0] | undefined {
  if (!old) {
    if (item.status === "New") return "Enquiry received";
    if (item.status === "Confirmed") return "Booking confirmed";
    return;
  }
  if (item.status === "Cancelled" && old.status !== item.status)
    return "Booking cancelled";
  if (item.status === "Declined" && old.status !== item.status)
    return "Enquiry declined";
  if (item.status === "Confirmed" && item.start !== old.start)
    return "Booking rescheduled";
  const latest = item.activity.at(-1);
  if (
    !latest ||
    latest.id === old.activity.at(-1)?.id ||
    item.status !== "Awaiting response"
  )
    return;
  if (latest.label === "Propose alternative") return "Alternative proposed";
  if (latest.label === "Request information")
    return "Additional information requested";
}
