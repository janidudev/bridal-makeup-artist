import { after } from "next/server";
import { neonMode, productionMode } from "@/lib/backend/config";
import { dispatchDueEmails } from "@/lib/studio/delivery";
import { persistEnquiry, readQuote, receipt } from "@/lib/backend/repository";
import {
  json,
  rateLimit,
  readJson,
  respondError,
  sameOrigin,
} from "@/lib/backend/http";
import {
  enquirySchema,
  availabilityQuerySchema,
} from "@/lib/backend/validation";
export async function POST(request: Request) {
  if (!productionMode) return json({ error: "Unavailable in demo mode." }, 404);
  try {
    sameOrigin(request);
    await rateLimit(request, "enquiry");
    const input = enquirySchema.parse(
      await readJson(request, 22 * 1024 * 1024),
    );
    const saved = await persistEnquiry(input);
    if (neonMode)
      after(async () => {
        try {
          await dispatchDueEmails();
        } catch {
          console.warn("Email dispatch deferred to outbox recovery.");
        }
      });
    return json(receipt(saved), 201);
  } catch (error) {
    return respondError(error);
  }
}
export async function PUT(request: Request) {
  if (!productionMode) return json({ error: "Unavailable in demo mode." }, 404);
  try {
    sameOrigin(request);
    await rateLimit(request, "quote");
    const input = availabilityQuerySchema.parse(
      await readJson(request, 16_384),
    );
    return json(await readQuote(input, Date.now()));
  } catch (error) {
    return respondError(error);
  }
}
