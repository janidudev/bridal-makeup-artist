import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/http-client";
import type { Settings } from "@/lib/model";

export type ShellSummary = {
  profile: Pick<
    Settings,
    | "name"
    | "artist"
    | "logo"
    | "timezone"
    | "locale"
    | "timeFormat"
    | "dateFormat"
  >;
  newEnquiries: number;
};
export type NotificationSummary = {
  unreadCount: number;
  revisions: Record<string, number>;
};
export function shellQuery(id: string) {
  return queryOptions({
    queryKey: ["admin", id, "shell"] as const,
    queryFn: ({ signal }) => api<ShellSummary>("/api/admin/shell", { signal }),
    staleTime: 30_000,
  });
}

export function notificationSummaryQuery(id: string) {
  return queryOptions({
    queryKey: ["admin", id, "notification-summary"] as const,
    queryFn: ({ signal }) =>
      api<NotificationSummary>("/api/admin/notifications?summary=1", {
        signal,
      }),
    staleTime: 20_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
