import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/http-client";
import type { Workspace } from "@/lib/model";

export function publicStudioQuery() {
  return queryOptions({
    queryKey: ["public", "studio"] as const,
    queryFn: ({ signal }) =>
      api<{ workspace: Workspace }>("/api/studio", { signal }),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });
}
