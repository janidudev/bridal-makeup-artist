import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/http-client";
import type { Service, Customer, Settings, Appointment } from "@/lib/model";
export type RecordKind = "services" | "customers";
export type RecordData = {
  record: Service | Customer | null;
  settings: Settings;
  history: {
    total: number;
    rows: { kind: "bookings" | "enquiries"; data: Appointment }[];
  };
};
export const recordQuery = (
  owner: string,
  kind: RecordKind,
  id: string,
  page = 1,
) =>
  queryOptions({
    queryKey: ["admin", owner, kind, "record", id, page] as const,
    queryFn: ({ signal }) =>
      api<RecordData>(`/api/admin/records/${kind}/${id}?page=${page}`, {
        signal,
      }),
    staleTime: 60_000,
    gcTime: 15 * 60_000,
  });
