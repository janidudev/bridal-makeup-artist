import { z } from "zod";
import { artist } from "@/lib/backend/server";
import {
  json,
  sameOrigin,
  readJson,
  respondError,
  HttpError,
} from "@/lib/backend/http";
import { productionMode } from "@/lib/backend/config";
import {
  readDirectoryRecord,
  recordInput,
  saveDirectoryRecord,
} from "@/lib/studio/directory-records";

type Context = { params: Promise<{ kind: string; id: string }> };
const paramsSchema = z.object({
  kind: z.enum(["services", "customers"]),
  id: z.string().regex(/^[a-z0-9-]{1,100}$/i),
});
export async function GET(_request: Request, context: Context) {
  try {
    if (!productionMode || !(await artist()))
      throw new HttpError(401, "Sign in as the studio owner.");
    const { kind, id } = paramsSchema.parse(await context.params);
    return json(
      await readDirectoryRecord(
        kind,
        id,
        z.coerce
          .number()
          .int()
          .min(1)
          .max(10000)
          .parse(new URL(_request.url).searchParams.get("page") ?? 1),
      ),
    );
  } catch (error) {
    return respondError(error);
  }
}
export async function PUT(request: Request, context: Context) {
  const started = performance.now();
  try {
    sameOrigin(request);
    const owner = productionMode ? await artist() : undefined;
    if (!owner) throw new HttpError(401, "Sign in as the studio owner.");
    const authorized = performance.now();
    const { kind, id } = paramsSchema.parse(await context.params);
    const input = recordInput.parse(await readJson(request, 8 * 1024 * 1024));
    if (input.kind !== kind || input.record.id !== id)
      throw new HttpError(422, "The record does not match this request.");
    const saved = await saveDirectoryRecord(owner.id, input);
    const response = json(saved);
    response.headers.set(
      "Server-Timing",
      `authorization;dur=${(authorized - started).toFixed(1)},write;dur=${(performance.now() - authorized).toFixed(1)}`,
    );
    return response;
  } catch (error) {
    return respondError(error);
  }
}
