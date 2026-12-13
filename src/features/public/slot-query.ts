"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/http-client";
import { useStudioMode } from "@/lib/query-provider";
import type { EnquiryInput } from "@/lib/commands";

type Timing = Pick<
  EnquiryInput,
  "quantities" | "location" | "address" | "day" | "readyBy"
>;
type AvailabilityInput = Timing & {
  month?: true;
  readyTime?: string;
  preliminary?: true;
};
const noStarts: string[] = [];

export function useSlotQuery(input: Timing, enabled: boolean) {
  const response = useAvailabilityQuery<{ starts: string[] }>(input, enabled);
  return { ...response, starts: response.data?.starts ?? noStarts };
}

export function useAvailabilityQuery<T>(
  input: AvailabilityInput,
  enabled: boolean,
) {
  const online = useStudioMode() !== "demo";
  const body =
    enabled && online
      ? JSON.stringify({
          day: input.day,
          readyBy: input.readyBy,
          readyTime: input.readyTime,
          month: input.month,
          preliminary: input.preliminary,
          location: input.location,
          address: { ...input.address, instructions: "" },
          quantities: Object.fromEntries(
            Object.entries(input.quantities).sort(([a], [b]) =>
              a.localeCompare(b),
            ),
          ),
        })
      : "";
  const [request, setRequest] = useState<{
    body: string;
    fingerprint: string;
  }>();
  useEffect(() => {
    if (!body) return;
    let active = true;
    const timer = setTimeout(async () => {
      const hash = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(body),
      );
      if (active)
        setRequest({
          body,
          fingerprint: Array.from(new Uint8Array(hash), (byte) =>
            byte.toString(16).padStart(2, "0"),
          ).join(""),
        });
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [body]);

  const current = request?.body === body ? request : undefined;
  const query = useQuery({
    queryKey: ["public", "availability", current?.fingerprint] as const,
    queryFn: ({ signal }) =>
      api<T>("/api/enquiry", { method: "PUT", body: current?.body, signal }),
    enabled: Boolean(current),
    staleTime: 3_000,
    gcTime: 60_000,
  });
  return {
    online,
    pending: Boolean(body && (!current || query.isPending)),
    data: current ? query.data : undefined,
    error: current ? query.error?.message : undefined,
  };
}
