import { z } from "zod";
import { neonMode } from "@/lib/backend/config";
import { artist } from "@/lib/backend/server";
import { json, respondError } from "@/lib/backend/http";
import { readBookingCustomers } from "@/lib/studio/appointment-detail";

export async function GET(request: Request) {
  if (!neonMode) return json({ error: "Unavailable." }, 404);
  try {
    if (!(await artist()))
      return json({ error: "Sign in as the studio owner." }, 401);
    const search = z
      .string()
      .max(100)
      .parse(new URL(request.url).searchParams.get("search") ?? "");
    return json(await readBookingCustomers(search));
  } catch (error) {
    return respondError(error);
  }
}
