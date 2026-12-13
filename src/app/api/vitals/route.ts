import { after } from "next/server";
import { productionMode } from "@/lib/backend/config";
import { json, readJson, respondError, sameOrigin } from "@/lib/backend/http";
import { storeVitals } from "@/lib/backend/vitals-store";
import { vitalRecords } from "@/lib/web-vitals";

// Best-effort telemetry. The response is sent before anything is written, storage runs
// afterwards and never throws, so a database problem cannot slow or break a page.
//
// Rate limiting: a per-instance cap on beacons per minute. A per-visitor limit would require
// reading the client's IP address, which this endpoint deliberately never does. Abuse is also
// bounded by strict validation (at most 20 metrics, 4 KB per beacon) and by the table's 30-day
// retention and row cap in vitals-store.ts.
const LIMIT_PER_MINUTE = 120;
let windowStart = 0;
let seen = 0;
function allowed(now: number) {
  if (now - windowStart >= 60_000) {
    windowStart = now;
    seen = 0;
  }
  return ++seen <= LIMIT_PER_MINUTE;
}

export async function POST(request: Request) {
  if (!productionMode) return json({ error: "Unavailable in demo mode." }, 404);
  try {
    sameOrigin(request);
    if (!allowed(Date.now())) return new Response(null, { status: 204 });
    const records = vitalRecords(
      await readJson(request, 4096),
      // Country code only, from the platform's edge header. The IP address is never read.
      request.headers.get("x-vercel-ip-country"),
    );
    after(() => storeVitals(records));
    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return respondError(error);
  }
}
