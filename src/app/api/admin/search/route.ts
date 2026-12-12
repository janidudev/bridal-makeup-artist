import { z } from "zod";
import { neonMode } from "@/lib/backend/config";
import { artist } from "@/lib/backend/server";
import { json, readJson, respondError, sameOrigin } from "@/lib/backend/http";
import { searchAdmin } from "@/lib/studio/reads";

export async function POST(request: Request) {
  if (!neonMode) return json({ error: "Unavailable." }, 404);
  try {
    sameOrigin(request);
    if (!(await artist()))
      return json({ error: "Sign in as the studio owner." }, 401);
    const { term } = z
      .object({ term: z.string().trim().min(1).max(100) })
      .parse(await readJson(request, 2048));
    return json(await searchAdmin(term));
  } catch (error) {
    return respondError(error);
  }
}
