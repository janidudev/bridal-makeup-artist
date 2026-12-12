import { z } from "zod";
import { artist } from "@/lib/backend/server";
import { neonMode } from "@/lib/backend/config";
import {
  HttpError,
  json,
  readJson,
  respondError,
  sameOrigin,
} from "@/lib/backend/http";
import {
  markNotificationsRead,
  readNotificationPage,
  readNotificationSummary,
} from "@/lib/studio/reads";

async function requireOwner() {
  if (!neonMode) throw new HttpError(404, "Unavailable.");
  if (!(await artist()))
    throw new HttpError(401, "Sign in as the studio owner.");
}

export async function GET(request: Request) {
  try {
    await requireOwner();
    const query = new URL(request.url).searchParams;
    if (query.get("summary") === "1")
      return json(await readNotificationSummary());
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(1000)
      .parse(query.get("page") ?? 1);
    return json(await readNotificationPage(query.get("unread") === "1", page));
  } catch (error) {
    return respondError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireOwner();
    sameOrigin(request);
    const body = z
      .union([
        z.strictObject({ id: z.string().min(1).max(128) }),
        z.strictObject({ all: z.literal(true) }),
      ])
      .parse(await readJson(request, 2048));
    return json(
      await markNotificationsRead("id" in body ? body.id : undefined),
    );
  } catch (error) {
    return respondError(error);
  }
}
