import "server-only";
import { Client, Receiver } from "@upstash/qstash";
import { Resend } from "resend";
import { z } from "zod";
import { studioEmailHtml } from "./email-template";
import { environment } from "@/lib/backend/config";
import { sql } from "@/lib/backend/server";

const rows = z.array(z.object({ label: z.string(), value: z.string() }));
const emailContent = z.object({
  heading: z.string().optional(),
  preheader: z.string().optional(),
  status: z.string().optional(),
  greeting: z.string().optional(),
  message: z.string().optional(),
  facts: rows.optional(),
  items: z
    .array(
      z.object({
        name: z.string(),
        quantity: z.number(),
        rate: z.string().optional(),
        total: z.string().optional(),
      }),
    )
    .optional(),
  amounts: rows.optional(),
  next: z.string().optional(),
  artist: z.string().optional(),
  phone: z.string().optional(),
  email: z.email().optional().or(z.literal("")),
  locale: z.string().optional(),
  logo: z.string().optional(),
  accent: z.string().optional(),
  website: z.string().optional(),
  role: z.enum(["customer", "owner"]).optional(),
});
const emailPayload = z.object({
  to: z.email(),
  subject: z.string(),
  text: z.string(),
  business: z.string(),
  replyTo: z.email().optional().or(z.literal("")),
  content: emailContent.optional(),
  action: z.object({ href: z.url(), label: z.string() }).optional(),
  quoteVersion: z.uuid().optional(),
  enquiryId: z.string().optional(),
});
type Job = { id: string; attempts: number; payload: unknown };

export async function dispatchDueEmails() {
  const db = sql();
  const jobs = await db<{ id: string }[]>`
    select id from studio.email_outbox
    where (status='pending' and available_at<=now())
       or (status='sending' and lease_until<=now())
    order by available_at limit 25`;
  if (!jobs.length) return 0;
  const queue = new Client({
    token: environment.queueToken,
    baseUrl: process.env.QSTASH_URL || undefined,
  });
  const responses = await Promise.allSettled(
    jobs.map(({ id }) =>
      queue.publishJSON({
        url: new URL("/api/jobs/email", environment.origin).href,
        body: { id },
        deduplicationId: id,
        retries: 3,
      }),
    ),
  );
  const accepted = responses.filter(
    (result) => result.status === "fulfilled",
  ).length;
  if (accepted !== jobs.length)
    throw new Error("Some email jobs could not be dispatched.");
  return accepted;
}

export async function verifyJobRequest(request: Request, body: string) {
  const signature = request.headers.get("upstash-signature");
  if (!signature) return false;
  const receiver = new Receiver({
    currentSigningKey: environment.queueCurrentKey,
    nextSigningKey: environment.queueNextKey,
  });
  try {
    return await receiver.verify({
      signature,
      body,
      url: new URL(new URL(request.url).pathname, environment.origin).href,
    });
  } catch {
    return false;
  }
}

export async function deliverEmail(id: string) {
  const db = sql();
  const [job] = await db<Job[]>`update studio.email_outbox
    set status='sending', first_attempt_at=coalesce(first_attempt_at,now()),
      attempts=attempts+1, lease_until=now()+interval '2 minutes'
    where id=${id}::uuid
      and ((status='pending' and available_at<=now()) or (status='sending' and lease_until<=now()))
      and (first_attempt_at is null or first_attempt_at>now()-interval '23 hours')
    returning id,attempts,payload`;
  if (!job) {
    await db`update studio.email_outbox set status='review',lease_until=null,
      last_error='Provider outcome requires reconciliation'
      where id=${id}::uuid and status in ('pending','sending')
      and first_attempt_at<=now()-interval '23 hours'
      and (lease_until is null or lease_until<=now())`;
    return;
  }
  try {
    const payload = emailPayload.parse(job.payload);
    if (payload.quoteVersion && payload.enquiryId) {
      const [current] = await db<
        { version: string; state: string; status: string; expires: string | null }[]
      >`
        select status, data #>> '{quote,versions,-1,id}' as version,
               data #>> '{quote,versions,-1,state}' as state,
               data #>> '{quote,versions,-1,expiresAt}' as expires
        from studio.appointments where kind='enquiries' and id=${payload.enquiryId}`;
      if (
        current?.version !== payload.quoteVersion ||
        current?.state !== "Shared" ||
        current.status === "Cancelled" ||
        (current.expires && Date.parse(current.expires) <= Date.now())
      ) {
        await db`update studio.email_outbox set status='review',lease_until=null,
          last_error='Quote has changed since this email was queued'
          where id=${id}::uuid and attempts=${job.attempts}`;
        return;
      }
    }
    const resend = new Resend(environment.emailKey);
    const result = await resend.emails.send(
      {
        from: environment.emailFrom,
        to: payload.to,
        replyTo: payload.replyTo || undefined,
        subject: payload.subject,
        text: payload.text,
        html: await studioEmailHtml(
          payload.business,
          payload.text,
          payload.action,
          payload.content,
        ),
      },
      { idempotencyKey: job.id },
    );
    if (result.error) {
      if ([400, 401, 403, 422].includes(result.error.statusCode ?? 0)) {
        await db`update studio.email_outbox set status='failed',lease_until=null,last_error=${result.error.name}
          where id=${id}::uuid and attempts=${job.attempts}`;
        return;
      }
      throw new Error("Email provider did not accept the delivery request.");
    }
    const provider = result.data.id;
    await db`update studio.email_outbox set status='sent',provider_id=${provider},lease_until=null,last_error=null,
      delivery_status=(select event_type from studio.email_webhook_events where provider_id=${provider} order by occurred_at desc,id desc limit 1),
      delivery_at=(select max(occurred_at) from studio.email_webhook_events where provider_id=${provider})
      where id=${id}::uuid and attempts=${job.attempts}`;
  } catch (error) {
    const status =
      error instanceof z.ZodError
        ? "failed"
        : job.attempts >= 8
          ? "review"
          : "pending";
    const delay = Math.min(3600, 60 * 2 ** (job.attempts - 1));
    await db`update studio.email_outbox
      set status=${status}, lease_until=null, available_at=now()+${delay}*interval '1 second',last_error='Delivery did not complete'
      where id=${id}::uuid and attempts=${job.attempts}`;
    if (status === "pending") throw error;
  }
}

export async function recordDeliveryWebhook(request: Request, body: string) {
  const id = request.headers.get("svix-id");
  const timestamp = request.headers.get("svix-timestamp");
  const signature = request.headers.get("svix-signature");
  if (!id || !timestamp || !signature) return false;
  const resend = new Resend(environment.emailKey);
  const webhookSecret = environment.emailWebhookSecret;
  let event: unknown;
  try {
    event = resend.webhooks.verify({
      payload: body,
      headers: { id, timestamp, signature },
      webhookSecret,
    });
  } catch {
    return false;
  }
  const delivery = z
    .object({
      type: z.string(),
      created_at: z.iso.datetime({ offset: true }),
      data: z.object({ email_id: z.string() }),
    })
    .safeParse(event);
  if (!delivery.success) return true;
  const { type, created_at, data } = delivery.data;
  await sql().begin(async (tx) => {
    await tx`insert into studio.email_webhook_events(id,occurred_at,provider_id,event_type)
      values (${id},${created_at},${data.email_id},${type}) on conflict (id) do nothing`;
    await tx`update studio.email_outbox set delivery_status=${type},delivery_at=${created_at}
      where provider_id=${data.email_id} and (delivery_at is null or delivery_at<${created_at}::timestamptz)`;
  });
  return true;
}
