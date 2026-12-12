import { productionMode } from "@/lib/backend/config";
import { artist } from "@/lib/backend/server";
import { json, respondError } from "@/lib/backend/http";
import { readAdminShell } from "@/lib/studio/reads";

export async function GET() {
  if (!productionMode) return json({ error: "Unavailable in demo mode." }, 404);
  try {
    if (!(await artist()))
      return json({ error: "Sign in as the studio owner." }, 401);
    return json(await readAdminShell());
  } catch (error) {
    return respondError(error);
  }
}
