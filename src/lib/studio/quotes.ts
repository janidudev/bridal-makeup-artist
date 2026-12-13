import "server-only";
import { createHash } from "node:crypto";
import { sql } from "@/lib/backend/server";
import {
  executeWorkspaceCommand,
  initialWorkspace,
} from "@/lib/backend/repository";
import { applyQuoteCommand, type QuoteCommand } from "@/lib/quote-commands";
import { publicQuote } from "@/lib/quote-state";
import { DomainError } from "@/lib/domain-error";
import type { Appointment } from "@/lib/model";
import { environment } from "@/lib/backend/config";

const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export async function readOwnerQuote(id: string) {
  const [row] =
    await sql()`select a.data as source,(select id from studio.appointments where kind='bookings' and enquiry_id=a.id) as booking_id
    from studio.appointments a where a.kind='enquiries' and a.id=${id}`;
  if (!row) throw new DomainError("This enquiry is unavailable.");
  return {
    source: row.source as Appointment,
    bookingId: row.booking_id as string | undefined,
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
  const id = await resolveQuoteLink(token);
  const [row] =
    await sql()`select a.data,b.settings->>'name' as name,b.settings->>'locale' as locale from studio.appointments a cross join studio.business b where a.id=${id} and a.kind='enquiries' and b.id=1`;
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
  return executeWorkspaceCommand(
    (workspace) => {
      applyQuoteCommand(workspace, id, command, token);
      const source = workspace.enquiries.find((row) => row.id === id)!;
      const result = {
        source,
        bookingId: workspace.bookings.find((row) => row.enquiryId === id)?.id,
      };
      return token ? publicQuote(source, token, workspace.settings) : result;
    },
    async (tx, workspace) => {
      const source = workspace.enquiries.find((row) => row.id === id)!;
      const latest = source.quote?.versions.at(-1);
      if (command.action === "share" && latest?.token) {
        await tx`insert into studio.quote_links(token_hash,enquiry_id,version_id) values (${hash(latest.token)},${id},${latest.id}) on conflict(token_hash) do nothing`;
        const customer = workspace.customers.find(
          (row) => row.id === source.customerId,
        );
        if (customer?.email) {
          const url = new URL("/quote/" + latest.token, environment.origin)
            .href;
          const payload = {
            to: customer.email,
            subject: "Your wedding quote from " + workspace.settings.name,
            business: workspace.settings.name,
            replyTo: workspace.settings.email,
            text:
              "Your wedding quote is ready to review.\n\n" +
              url +
              "\n\nPlease review the services, total and payment terms. Accepting the quote does not confirm your date. The artist will confirm separately after checking availability and any required deposit.",
          };
          await tx`insert into studio.email_outbox(id,event_key,payload) values (${crypto.randomUUID()},${"quote:" + latest.id},${tx.json(payload)}) on conflict(event_key) do nothing`;
        }
      }
    },
  );
}
