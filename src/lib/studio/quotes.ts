import "server-only";
import { bridalQuoteEmail, emailBrand, emailMessage } from "@/lib/email";
import { createHash } from "node:crypto";
import { sql } from "@/lib/backend/server";
import {
  executeWorkspaceCommand,
  initialWorkspace,
} from "@/lib/backend/repository";
import { applyQuoteCommand, type QuoteCommand } from "@/lib/quote-commands";
import { publicQuote } from "@/lib/quote-state";
import { DomainError } from "@/lib/domain-error";
import type { Appointment, Settings } from "@/lib/model";
import { environment } from "@/lib/backend/config";

const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export async function readOwnerQuote(id: string) {
  const [row] =
    await sql()`select a.data as source,(select id from studio.appointments where kind='bookings' and enquiry_id=a.id) as booking_id,
    (select version::integer from studio.resource_revisions where topic='quotes') as quote_revision
    from studio.appointments a where a.kind='enquiries' and a.id=${id}`;
  if (!row) throw new DomainError("This enquiry is unavailable.");
  return {
    source: row.source as Appointment,
    bookingId: row.booking_id as string | undefined,
    quoteRevision: (row.quote_revision as number | null) ?? 0,
  };
}
export async function resolveQuoteLink(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token))
    throw new DomainError("This quote link is unavailable.");
  const [row] =
    await sql()`select enquiry_id from studio.quote_links where token_hash=${hash(token)}`;
  if (!row) throw new DomainError("This quote link is unavailable.");
  return String(row.enquiry_id);
}
export async function readPublicQuote(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token))
    throw new DomainError("This quote link is unavailable.");
  const [row] =
    await sql()`select a.data,b.settings->>'name' as name,b.settings->>'locale' as locale
      from studio.quote_links q join studio.appointments a on a.id=q.enquiry_id
      cross join studio.business b
      where q.token_hash=${hash(token)} and a.kind='enquiries' and b.id=1`;
  if (!row) throw new DomainError("This quote link is unavailable.");
  return publicQuote(row.data as Appointment, token, {
    name: row.name || initialWorkspace().settings.name,
    locale: row.locale || "en-AU",
  });
}
export async function executeQuote(
  id: string,
  command: QuoteCommand,
  token?: string,
) {
  if (command.action === "confirm") {
    return executeWorkspaceCommand((workspace) => {
      applyQuoteCommand(workspace, id, command, token);
      return {
        source: workspace.enquiries.find((row) => row.id === id)!,
        bookingId: workspace.bookings.find((row) => row.enquiryId === id)?.id,
      };
    });
  }
  return sql().begin(async (tx) => {
    // Legacy workspace writes still share this lock, so they cannot overwrite a quote.
    await tx`select pg_advisory_xact_lock(724301)`;
    const [row] = await tx<
      {
        source: Appointment;
        booking: Appointment | null;
        settings: Settings;
        quote_revision: number;
        customer_email: string | null;
        customer_name: string | null;
      }[]
    >`
      select a.data as source, booking.data as booking, b.settings,
        c.data->>'email' as customer_email, c.data->>'name' as customer_name,
        coalesce((select version::integer from studio.resource_revisions where topic='quotes'),0) as quote_revision
      from studio.appointments a
      cross join studio.business b
      left join studio.appointments booking on booking.enquiry_id=a.id and booking.kind='bookings'
      left join studio.customers c on c.id=a.customer_id
      where a.kind='enquiries' and a.id=${id} and b.id=1`;
    if (!row) throw new DomainError("This enquiry is unavailable.");
    const source = row.source;
    const previousLength = source.activity.length;
    const workspace = {
      ...initialWorkspace(),
      settings: row.settings,
      enquiries: [source],
      bookings: row.booking ? [row.booking] : [],
    };
    applyQuoteCommand(workspace, id, command, token);
    const activity = source.activity.slice(previousLength);
    let revision: number | undefined;
    let quoteRevision = row.quote_revision;
    if (activity.length) {
      const [committed] = await tx<
        { revision: number; quoteRevision: number }[]
      >`
        with saved as (
          update studio.appointments set data=${tx.json(source as never)}
          where id=${id} and kind='enquiries' returning id
        ), activity as (
          insert into studio.activity(id,appointment_id,position,occurred_at,data)
          select entry->>'id',saved.id,${previousLength}+n-1,(entry->>'at')::timestamptz,entry
          from saved cross join jsonb_array_elements(${tx.json(activity)}::jsonb) with ordinality as e(entry,n)
        ), notices as (
          insert into studio.notifications(id,position,data)
          select entry->>'id',coalesce((select min(position) from studio.notifications),1)-n,entry
          from jsonb_array_elements(${tx.json(workspace.notices)}::jsonb) with ordinality as e(entry,n)
        ), revisions as (
          insert into studio.resource_revisions(topic,version)
          select unnest(${workspace.notices.length ? ["quotes", "notifications"] : ["quotes"]}::text[]),1
          on conflict(topic) do update set version=studio.resource_revisions.version+1
          returning topic,version
        ), business as (
          update studio.business set revision=revision+1,updated_at=now()
          where id=1 returning revision::integer
        )
        select business.revision, revisions.version::integer as "quoteRevision"
        from business cross join revisions where revisions.topic='quotes'`;
      revision = committed.revision;
      quoteRevision = committed.quoteRevision;
      const latest = source.quote?.versions.at(-1);
      if (command.action === "share" && latest?.token) {
        await tx`insert into studio.quote_links(token_hash,enquiry_id,version_id)
          values (${hash(latest.token)},${id},${latest.id}) on conflict(token_hash) do nothing`;
        if (row.customer_email) {
          const url = new URL("/quote/" + latest.token, environment.origin)
            .href;
          const payload = {
            ...bridalQuoteEmail(
              source,
              latest,
              row.settings,
              row.customer_name ?? "",
              environment.origin,
              url,
            ),
            to: row.customer_email,
            quoteVersion: latest.id,
            enquiryId: id,
          };
          await tx`insert into studio.email_outbox(id,event_key,payload)
            values (${crypto.randomUUID()},${"quote:" + latest.id},${tx.json(payload)})
            on conflict(event_key) do nothing`;
        }
      }
      if (command.action === "respond" && latest && row.settings.email) {
        const payload = {
          ...emailMessage(
            row.settings,
            "Quote response · " + source.reference,
            {
              ...emailBrand(
                row.settings,
                process.env.APP_ORIGIN ? environment.origin : undefined,
              ),
              role: "owner",
              heading: "Quote response",
              status: latest.state,
              facts: [
                { label: "Reference", value: source.reference },
                { label: "Customer", value: row.customer_name ?? "Customer" },
              ],
              message: latest.responseNote || undefined,
            },
          ),
          to: row.settings.email,
          replyTo: row.customer_email ?? undefined,
        };
        await tx`insert into studio.email_outbox(id,event_key,payload)
          values (${crypto.randomUUID()},${"quote-response:" + latest.id},${tx.json(payload)})
          on conflict(event_key) do nothing`;
      }
    }
    return token
      ? publicQuote(source, token, row.settings)
      : { source, bookingId: row.booking?.id, revision, quoteRevision };
  });
}
