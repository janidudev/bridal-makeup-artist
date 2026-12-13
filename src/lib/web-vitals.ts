import { z } from "zod";
import { isVitalRoute, vitalNames } from "./web-vitals-route";

// Server half of the Web Vitals contract: validates what /api/vitals accepts. Browser code
// must import from ./web-vitals-route instead, so this file's dependencies stay off the client.
// No cookies, user or session identifiers, IP address, user agent or full URL are accepted.

export const vitalsPayload = z
  .object({
    v: z.literal(1),
    device: z.enum(["mobile", "desktop"]),
    net: z.enum(["4g", "3g", "2g", "slow-2g", "unknown"]),
    metrics: z
      .array(
        z
          .object({
            name: z.enum(vitalNames),
            value: z.number().min(0).max(600_000),
            rating: z.enum(["good", "needs-improvement", "poor"]),
            route: z.string().max(60).refine(isVitalRoute),
            nav: z.enum([
              "navigate",
              "reload",
              "back-forward",
              "back-forward-cache",
              "prerender",
              "restore",
              "soft-navigation",
            ]),
          })
          .strict(),
      )
      .min(1)
      .max(20),
  })
  .strict();
export type VitalsPayload = z.infer<typeof vitalsPayload>;

/** One structured log record per metric, ready for log search and export. */
export function vitalRecords(
  input: unknown,
  country: string | null,
  deployment?: string,
) {
  const payload = vitalsPayload.parse(input);
  const region = country && /^[A-Z]{2}$/.test(country) ? country : "XX";
  return payload.metrics.map((metric) => ({
    type: "web-vital",
    ...metric,
    device: payload.device,
    net: payload.net,
    country: region,
    ...(deployment ? { deployment } : {}),
  }));
}
