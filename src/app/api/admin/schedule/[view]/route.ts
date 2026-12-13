import { z } from "zod";
import { neonMode } from "@/lib/backend/config";
import { json, respondError } from "@/lib/backend/http";
import { artist } from "@/lib/backend/server";
import {
  readBookingCounts,
  readDashboard,
  readNextCalendarOpening,
  readScheduleWindow,
} from "@/lib/studio/schedule-reads";
import { addDays } from "@/lib/time";

const month = z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/);
const day = z.iso.date();

export async function GET(
  request: Request,
  { params }: RouteContext<"/api/admin/schedule/[view]">,
) {
  if (!neonMode) return json({ error: "Unavailable." }, 404);
  try {
    if (!(await artist()))
      return json({ error: "Sign in as the studio owner." }, 401);
    const { view } = await params;
    const search = new URL(request.url).searchParams;
    if (view === "dashboard") return json(await readDashboard());
    if (view === "calendar") {
      const { workspace } = await readScheduleWindow(
        month.parse(search.get("month")),
      );
      return json(workspace);
    }
    if (view === "opening") {
      const { after, duration, snap } = z
        .object({
          after: z.coerce.number().int().min(0).max(8_640_000_000_000_000),
          duration: z.coerce.number().int().min(1).max(1440),
          snap: z.coerce.number().int().min(1).max(120),
        })
        .parse(Object.fromEntries(search));
      if (after > Date.now() + 730 * 86_400_000) return json(null);
      return json(await readNextCalendarOpening(after, duration, snap));
    }
    if (view === "counts") {
      const from = day.parse(search.get("from"));
      const to = day.parse(search.get("to"));
      if (to < from || to > addDays(from, 31))
        return json({ error: "Choose a range of up to 32 days." }, 422);
      return json(await readBookingCounts(from, to));
    }
    return json({ error: "Unknown schedule view." }, 404);
  } catch (error) {
    return respondError(error);
  }
}
