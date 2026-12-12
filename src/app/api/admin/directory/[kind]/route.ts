import { z } from "zod";
import { directoryParams } from "@/features/admin/directory-query";
import { readDirectory } from "@/lib/studio/directory";
import { neonMode } from "@/lib/backend/config";
import { artist } from "@/lib/backend/server";
import { json, readJson, respondError, sameOrigin } from "@/lib/backend/http";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ kind: string }> },
) {
  if (!neonMode) return json({ error: "Unavailable." }, 404);
  try {
    sameOrigin(request);
    if (!(await artist()))
      return json({ error: "Sign in as the studio owner." }, 401);
    const kind = z.enum(["customers", "services"]).parse((await params).kind);
    const input = directoryParams.parse(await readJson(request, 4096));
    return json(await readDirectory(kind, input));
  } catch (error) {
    return respondError(error);
  }
}
