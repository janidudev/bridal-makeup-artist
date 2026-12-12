import { after } from "next/server";
import { artist } from "@/lib/backend/server";
import { neonMode, productionMode } from "@/lib/backend/config";
import { dispatchDueEmails } from "@/lib/studio/delivery";
import { getWorkspace, saveWorkspace } from "@/lib/backend/repository";
import {
  HttpError,
  json,
  readJson,
  respondError,
  sameOrigin,
} from "@/lib/backend/http";
import { patchSchema } from "@/lib/backend/validation";

export async function GET() {
  if (!productionMode) return json({ error: "Unavailable in demo mode." }, 404);
  try {
    if (!(await artist()))
      throw new HttpError(401, "Sign in as the studio owner.");
    return json(await getWorkspace());
  } catch (error) {
    return respondError(error);
  }
}
export async function PUT(request: Request) {
  if (!productionMode) return json({ error: "Unavailable in demo mode." }, 404);
  try {
    sameOrigin(request);
    if (!(await artist()))
      throw new HttpError(401, "Sign in as the studio owner.");
    const body = patchSchema.parse(await readJson(request, 35 * 1024 * 1024));
    const saved = await saveWorkspace(body.revision, body.workspace);
    if (neonMode)
      after(async () => {
        try {
          await dispatchDueEmails();
        } catch {
          console.warn("Email dispatch deferred to outbox recovery.");
        }
      });
    return json(saved);
  } catch (error) {
    return respondError(error);
  }
}
