import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/http-client";
import type { Workspace } from "@/lib/model";
import { addDays } from "@/lib/time";

export type DashboardData = {
  workspace: Workspace;
  from: string;
  to: string;
  newEnquiries: number;
  completed: number;
  upcoming: number;
  cancelled: number;
  activity: Record<string, number>;
};

export function calendarWindow(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const next = new Date(Date.UTC(year, monthNumber, 1))
    .toISOString()
    .slice(0, 10);
  return { from: addDays(month + "-01", -7), to: addDays(next, 31) };
}

export const dashboardQuery = (owner: string) =>
  queryOptions({
    queryKey: ["admin", owner, "dashboard"] as const,
    queryFn: ({ signal }) =>
      api<DashboardData>("/api/admin/schedule/dashboard", { signal }),
    staleTime: 30_000,
    gcTime: 15 * 60_000,
  });

export const calendarQuery = (owner: string, month: string) =>
  queryOptions({
    queryKey: ["admin", owner, "calendar", month] as const,
    queryFn: ({ signal }) =>
      api<Workspace>("/api/admin/schedule/calendar?month=" + month, { signal }),
    staleTime: 25_000,
    gcTime: 15 * 60_000,
  });

export const bookingCountsQuery = (owner: string, from: string, to: string) =>
  queryOptions({
    queryKey: ["admin", owner, "dashboard", "days", from, to] as const,
    queryFn: ({ signal }) =>
      api<Record<string, number>>(
        "/api/admin/schedule/counts?" + new URLSearchParams({ from, to }),
        { signal },
      ),
    staleTime: 30_000,
    gcTime: 15 * 60_000,
  });
