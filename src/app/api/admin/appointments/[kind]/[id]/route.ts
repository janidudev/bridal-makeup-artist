import { after } from "next/server";
import { z } from "zod";
import { neonMode } from "@/lib/backend/config";
import { artist } from "@/lib/backend/server";
import { json, readJson, respondError, sameOrigin } from "@/lib/backend/http";
import { readAppointmentDetail } from "@/lib/studio/appointment-detail";

import { appendPrivateAppointmentNote } from "@/lib/studio/appointment-notes";

import {
  appointmentWriteSchema,
  writeAppointment,
} from "@/lib/studio/appointment-writes";
import { dispatchDueEmails } from "@/lib/studio/delivery";

const routeParams = z.object({
  kind: z.enum(["enquiries", "bookings"]),
  id: z.string().min(1).max(100),
});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ kind: string; id: string }> },
) {
  if (!neonMode) return json({ error: "Unavailable." }, 404);
  try {
    if (!(await artist()))
      return json({ error: "Sign in as the studio owner." }, 401);
    const { kind, id } = routeParams.parse(await params);
    const query = new URL(request.url).searchParams;
    const day = z.iso
      .date()
      .optional()
      .parse(query.get("day") || undefined);
    const customer = z
      .string()
      .max(100)
      .optional()
      .parse(query.get("customer") || undefined);
    const detail = await readAppointmentDetail(kind, id, day, customer);
    return detail
      ? json(detail)
      : json({ error: "This record is unavailable." }, 404);
  } catch (error) {
    return respondError(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ kind: string; id: string }> },
) {
  if (!neonMode) return json({ error: "Unavailable." }, 404);
  try {
    sameOrigin(request);
    if (!(await artist()))
      return json({ error: "Sign in as the studio owner." }, 401);
    const { kind, id } = routeParams.parse(await params);
    const { note, requestId } = z
      .object({
        note: z.string().trim().min(1).max(2000),
        requestId: z.uuid(),
      })
      .parse(await readJson(request, 20_000));
    return json(await appendPrivateAppointmentNote(kind, id, note, requestId));
  } catch (error) {
    return respondError(error);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ kind: string; id: string }> },
) {
  if (!neonMode) return json({ error: "Unavailable." }, 404);
  try {
    sameOrigin(request);
    if (!(await artist()))
      return json({ error: "Sign in as the studio owner." }, 401);
    const { kind, id } = routeParams.parse(await params);
    const input = appointmentWriteSchema.parse(await readJson(request, 45_000));
    const appointment = await writeAppointment(kind, id, input);
    after(async () => {
      try {
        await dispatchDueEmails();
      } catch {
        console.warn("Email dispatch deferred to outbox recovery.");
      }
    });
    return json(appointment);
  } catch (error) {
    return respondError(error);
  }
}
