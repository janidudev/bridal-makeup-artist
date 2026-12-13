import {
  json,
  sameOrigin,
  readJson,
  respondError,
  rateLimit,
  HttpError,
} from "@/lib/backend/http";
import { quoteCommandSchema } from "@/lib/quote-commands";
import { after } from "next/server";
import { dispatchDueEmails } from "@/lib/studio/delivery";
import {
  executeQuote,
  readPublicQuote,
  resolveQuoteLink,
} from "@/lib/studio/quotes";
type Context = { params: Promise<{ token: string }> };
export async function GET(_request: Request, { params }: Context) {
  try {
    return json(await readPublicQuote((await params).token));
  } catch {
    return json(
      {
        error:
          "This quote link is unavailable. Please ask the studio for a new link.",
      },
      404,
    );
  }
}
export async function POST(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    await rateLimit(request, "quote");
    const command = quoteCommandSchema.parse(await readJson(request, 4096));
    if (command.action !== "respond")
      throw new HttpError(422, "Choose a quote response.");
    const { token } = await params;
    const id = await resolveQuoteLink(token);
    const result = await executeQuote(id, command, token);
    after(async () => {
      try {
        await dispatchDueEmails();
      } catch {
        console.warn(
          "Quote response email remains in the outbox for recovery.",
        );
      }
    });
    return json(result);
  } catch (error) {
    return respondError(error);
  }
}
