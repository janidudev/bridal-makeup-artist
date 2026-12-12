import { productionMode } from "@/lib/backend/config";
import { readPublicStudio } from "@/lib/studio/reads";
import { json, respondError } from "@/lib/backend/http";
export async function GET() {
  if (!productionMode) return json({ error: "Unavailable in demo mode." }, 404);
  try {
    return json(await readPublicStudio());
  } catch (error) {
    return respondError(error);
  }
}
