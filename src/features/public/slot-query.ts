"use client";

import { useEffect, useState } from "react";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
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
  const body = enabled && online ? availabilityBody(input) : "";
  const [request, setRequest] = useState<{
    body: string;
    fingerprint: string;
  }>();
  useEffect(() => {
    if (!body) return;
    let active = true;
    const prepare = async () => {
      const key = await fingerprint(body);
      if (active) setRequest({ body, fingerprint: key });
    };
    const timer = setTimeout(prepare, input.month ? 0 : 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [body, input.month]);

  const current = request?.body === body ? request : undefined;
  const query = useQuery({
    ...availabilityOptions<T>(current?.body, current?.fingerprint),
    enabled: Boolean(current),
  });
  return {
    online,
    pending: Boolean(body && (!current || query.isPending)),
    data: current ? query.data : undefined,
    refreshing: Boolean(current && query.data && query.isFetching),
    error: current ? query.error?.message : undefined,
  };
}

function availabilityBody(input: AvailabilityInput) {
  return JSON.stringify({
    day: input.day,
    readyBy: input.readyBy,
    readyTime: input.readyTime,
    month: input.month,
    preliminary: input.preliminary,
    location: input.location,
    address: { ...input.address, instructions: "" },
    quantities: Object.fromEntries(
      Object.entries(input.quantities).sort(([a], [b]) => a.localeCompare(b)),
    ),
  });
}

async function fingerprint(body: string) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(body),
  );
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function availabilityOptions<T>(body?: string, key?: string) {
  return queryOptions({
    queryKey: ["public", "availability", key] as const,
    queryFn: ({ signal }) =>
      api<T>("/api/enquiry", { method: "PUT", body, signal }),
    staleTime: 3_000,
    gcTime: 60_000,
  });
}

export function useMonthPrefetch() {
  const online = useStudioMode() !== "demo";
  const client = useQueryClient();
  return async (input: AvailabilityInput) => {
    const connection = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    if (
      !online ||
      process.env.NEXT_PUBLIC_DISABLE_PREDICTIVE_PREFETCH === "1" ||
      !navigator.onLine ||
      document.hidden ||
      connection?.saveData ||
      ["2g", "slow-2g"].includes(connection?.effectiveType ?? "")
    )
      return;
    const body = availabilityBody(input);
    const key = await fingerprint(body);
    const options = availabilityOptions(body, key);
    if (client.getQueryState(options.queryKey)?.data !== undefined) return;
    await client.prefetchQuery(options);
  };
}
