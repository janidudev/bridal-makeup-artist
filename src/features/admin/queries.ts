import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/http-client";
import type { Appointment, Notice, Settings } from "@/lib/model";

export type OwnerQuote = {
  source: Appointment;
  bookingId?: string;
  revision?: number;
  quoteRevision?: number;
};
export function ownerQuoteQuery(owner: string, enquiryId?: string) {
  return queryOptions({
    queryKey: ["admin", owner, "quotes", enquiryId] as const,
    queryFn: ({ signal }) =>
      api<OwnerQuote>("/api/admin/quotes/" + enquiryId, { signal }),
    staleTime: 15_000,
  });
}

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

export function notificationListQuery(owner: string, page = 1, unread = false) {
  return queryOptions({
    queryKey: ["admin", owner, "notifications", { page, unread }] as const,
    queryFn: ({ signal }) =>
      api<{ rows: Notice[]; total: number }>(
        `/api/admin/notifications?page=${page}&unread=${unread ? 1 : 0}`,
        { signal },
      ),
    staleTime: 20_000,
    placeholderData: keepPreviousData,
  });
}
