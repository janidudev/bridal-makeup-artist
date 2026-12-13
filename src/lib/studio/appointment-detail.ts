import "server-only";
import type {
  AppointmentDetail,
  AppointmentKind,
  CustomerOption,
} from "@/features/admin/appointment-query";
import { initialWorkspace } from "@/lib/backend/repository";
import { sql } from "@/lib/backend/server";
import { readScheduleWindow } from "./schedule-reads";
import type { Appointment } from "@/lib/model";

const emailEventByActivity: Record<string, string> = {
  "Enquiry received": "Enquiry received",
  "Enquiry approved": "Enquiry approved",
  "Enquiry declined": "Enquiry declined",
  "Declined": "Enquiry declined",
  "Enquiry cancelled": "Enquiry cancelled",
  "Request information": "Additional information requested",
  "Propose alternative": "Alternative proposed",
  "Booking confirmed": "Booking confirmed",
  "Booking created": "Booking confirmed",
  "Booking rescheduled": "Booking rescheduled",
  "Cancelled": "Booking cancelled",
};

async function readEmailActivity(item: Appointment | null) {
  if (!item) return {};
  const keys = new Map<string, string>();
  const versions = item.quote?.versions ?? [];
  for (const entry of item.activity.slice(-100)) {
    if (entry.label === "Quote shared") {
      const version = versions.find(({ version }) => entry.note === "Version " + version);
      if (version) keys.set("quote:" + version.id, entry.id);
    } else {
      const event = emailEventByActivity[entry.label];
      if (event) keys.set([item.id, entry.id, event, "customer"].join(":"), entry.id);
    }
  }
  if (!keys.size) return {};
  const rows = await sql()<{ key: string; status: string; delivery: string | null; delivered: boolean }[]>`
    select job.event_key as key, job.status, job.delivery_status as delivery,
      coalesce(job.delivery_status in ('email.opened', 'email.clicked'), false) and exists (
        select 1 from studio.email_webhook_events event
        where event.provider_id=job.provider_id and event.event_type='email.delivered'
      ) as delivered
    from studio.email_outbox job where job.event_key=any(${[...keys.keys()]}::text[])`;
  return Object.fromEntries(rows.map(({ key, status, delivery, delivered }) => [
    keys.get(key)!,
    delivery === "email.delivered" || delivered ? "Delivered"
      : delivery === "email.delivery_delayed" ? "Delivery delayed"
        : status === "failed" || ["email.failed", "email.bounced", "email.complained"].includes(delivery ?? "") ? "Delivery failed"
          : status === "review" ? "Needs review"
            : status === "sent" ? "Sent" : "Queued",
  ]));
}

export async function readAppointmentDetail(
  kind: AppointmentKind,
  id: string,
  day?: string,
  customer?: string,
): Promise<AppointmentDetail | null> {
  const db = sql();
  const [record] = await db<
    {
      item: AppointmentDetail["item"];
      linked: AppointmentDetail["item"];
      services: AppointmentDetail["workspace"]["services"];
      customer: AppointmentDetail["workspace"]["customers"][number] | null;
    }[]
  >`
    with target as (
      select data,customer_id from studio.appointments where kind=${kind} and id=${id}
    ), linked as (
      select data - 'photos' - 'quote' - 'activity' - 'notes' - 'requirements' as data
      from studio.appointments where kind='bookings' and enquiry_id=${id} and ${kind === "enquiries"}
    )
    select (select data from target) as item, (select data from linked) as linked,
      (select data-'notes'-'preferences'-'requirements' from studio.customers
        where id=coalesce((select customer_id from target),${customer ?? null})) as customer,
      coalesce((select jsonb_agg(data-'image' order by position) from studio.services),'[]') as services`;
  if (!record.item && !(kind === "bookings" && id === "new")) return null;
  const month = (record.item?.day || day)?.slice(0, 7);
  const [{ workspace, from, to }, emailActivity] = await Promise.all([
    readScheduleWindow(month, true),
    readEmailActivity(record.item),
  ]);
  // Only the selected customer's contact information belongs in the editor.
  return {
    item: record.item,
    emailActivity,
    from,
    to,
    workspace: {
      ...initialWorkspace(),
      settings: workspace.settings,
      blocks: workspace.blocks,
      bookings: [
        ...workspace.bookings.filter(({ id }) => id !== record.linked?.id),
        ...(record.linked ? [record.linked] : []),
      ],
      enquiries: workspace.enquiries,
      services: record.services,
      customers: record.customer ? [record.customer] : [],
    },
  };
}

export async function readBookingCustomers(
  term: string,
): Promise<CustomerOption[]> {
  const pattern = "%" + term.replace(/[\\%_]/g, "\\$&") + "%";
  return sql()<CustomerOption[]>`
    select id,data->>'name' as name,data->>'email' as email,data->>'phone' as phone from studio.customers
    where concat_ws(' ',data->>'name',data->>'email',data->>'phone') ilike ${pattern}
    order by created_at desc,id limit 25`;
}
