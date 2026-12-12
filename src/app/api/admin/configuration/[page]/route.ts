import { z } from "zod";
import {
  readConfiguration,
  configurationInput,
  saveConfiguration,
} from "@/lib/studio/configuration";
import { neonMode } from "@/lib/backend/config";
import { artist } from "@/lib/backend/server";
import { json, readJson, respondError, sameOrigin } from "@/lib/backend/http";

const pageSchema = z.enum(["settings", "availability", "website"]);
type Context = { params: Promise<{ page: string }> };

export async function GET(_request: Request, { params }: Context) {
  if (!neonMode) return json({ error: "Unavailable." }, 404);
  try {
    if (!(await artist()))
      return json({ error: "Sign in as the studio owner." }, 401);
    return json(await readConfiguration(pageSchema.parse((await params).page)));
  } catch (error) {
    return respondError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  if (!neonMode) return json({ error: "Unavailable." }, 404);
  try {
    sameOrigin(request);
    if (!(await artist()))
      return json({ error: "Sign in as the studio owner." }, 401);
    const page = pageSchema.parse((await params).page);
    const input = configurationInput.parse(
      await readJson(request, page === "website" ? 30 * 1024 * 1024 : 128_000),
    );
    if (input.page !== page)
      return json({ error: "The configuration section does not match." }, 400);
    return json(await saveConfiguration(input));
  } catch (error) {
    return respondError(error);
  }
}
