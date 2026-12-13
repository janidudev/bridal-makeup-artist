import { after } from "next/server";
import { artist } from "@/lib/backend/server";
import {
  json,
  sameOrigin,
  readJson,
  respondError,
  HttpError,
} from "@/lib/backend/http";
import { quoteCommandSchema } from "@/lib/quote-commands";
import { executeQuote, readOwnerQuote } from "@/lib/studio/quotes";
import { dispatchDueEmails } from "@/lib/studio/delivery";
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, { params }: Context) {
  try {
    if (!(await artist()))
      throw new HttpError(401, "Sign in as the studio owner.");
    return json(await readOwnerQuote((await params).id));
  } catch (error) {
    return respondError(error);
  }
}
export async function POST(request: Request, { params }: Context) {
  try {
    sameOrigin(request);
    if (!(await artist()))
      throw new HttpError(401, "Sign in as the studio owner.");
    const command = quoteCommandSchema.parse(
      await readJson(request, 64 * 1024),
    );
    if (command.action === "respond")
      throw new HttpError(
        422,
        "Use the private quote link to record the bride’s response.",
      );
    const saved = await executeQuote((await params).id, command);
    if (command.action === "share" || command.action === "confirm")
      after(async () => {
        try {
          await dispatchDueEmails();
        } catch {
          console.warn("Quote email remains in the outbox for recovery.");
        }
      });
    return json(saved);
  } catch (error) {
    return respondError(error);
  }
}
