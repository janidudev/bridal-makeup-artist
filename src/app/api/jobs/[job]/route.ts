import { z } from "zod";
import { neonMode } from "@/lib/backend/config";
import { json, respondError } from "@/lib/backend/http";
import { cleanAbandonedUploads } from "@/lib/backend/media";
import {
  deliverEmail,
  dispatchDueEmails,
  recordDeliveryWebhook,
  verifyJobRequest,
} from "@/lib/studio/delivery";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ job: string }> },
) {
  if (!neonMode) return json({ error: "Unavailable." }, 404);
  const { job } = await params;
  try {
    if (!["delivery", "email", "recover"].includes(job))
      return json({ error: "Unknown job." }, 404);
    const body = await request.text();
    if (body.length > 128_000)
      return json({ error: "Payload is too large." }, 413);
    if (job === "delivery") {
      return (await recordDeliveryWebhook(request, body))
        ? json({ received: true })
        : json({ error: "Signature verification failed." }, 401);
    }
    if (!(await verifyJobRequest(request, body)))
      return json({ error: "Signature verification failed." }, 401);
    if (job === "recover") {
      const [dispatched] = await Promise.all([
        dispatchDueEmails(),
        cleanAbandonedUploads(),
      ]);
      return json({ dispatched });
    }
    const { id } = z.object({ id: z.uuid() }).parse(JSON.parse(body));
    await deliverEmail(id);
    return json({ handled: true });
  } catch (error) {
    return respondError(error);
  }
}
