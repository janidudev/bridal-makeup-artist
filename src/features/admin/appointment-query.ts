import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { api } from "@/lib/http-client";
import type { Appointment, Settings } from "@/lib/model";

export const appointmentParams = z.object({
  search: z.string().max(100),
  status: z.enum([
    "",
    "New",
    "Under review",
    "Awaiting response",
    "Accepted",
    "Declined",
    "Closed",
    "Confirmed",
    "Completed",
    "Cancelled",
  ]),
  from: z.union([z.literal(""), z.iso.date()]),
  to: z.union([z.literal(""), z.iso.date()]),
  month: z.string().regex(/^(?:[0-9]{4}-(?:0[1-9]|1[0-2]))?$/),
  scope: z.enum(["", "upcoming", "value", "scheduled"]),
  sort: z.enum(["", "customer", "services", "day", "status", "estimate"]),
  direction: z.enum(["asc", "desc"]),
  page: z.number().int().min(1).max(10000),
});
export type AppointmentParams = z.infer<typeof appointmentParams>;
export type AppointmentKind = "enquiries" | "bookings";
export type AppointmentListRow = Pick<
  Appointment,
  | "id"
  | "reference"
  | "day"
  | "lines"
  | "start"
  | "status"
  | "agreedPrice"
  | "location"
  | "distance"
  | "travelFee"
  | "holdUntil"
  | "manualReview"
> & { customerName: string };
export type AppointmentListData = {
  rows: AppointmentListRow[];
  total: number;
  settings: Pick<
    Settings,
    | "locale"
    | "timezone"
    | "dateFormat"
    | "timeFormat"
    | "travelFee"
    | "perKm"
    | "currency"
  >;
};
export const appointmentDefaults: AppointmentParams = {
  search: "",
  status: "",
  from: "",
  to: "",
  month: "",
  scope: "",
  sort: "",
  direction: "asc",
  page: 1,
};
export function initialAppointmentParams(
  params: Pick<URLSearchParams, "get">,
): AppointmentParams {
  const fields = { ...appointmentDefaults };
  for (const key of ["status", "from", "to", "month", "scope"] as const) {
    const parsed = appointmentParams.shape[key].safeParse(
      params.get(key) ?? "",
    );
    if (parsed.success) Object.assign(fields, { [key]: parsed.data });
  }
  return fields;
}
export function appointmentListQuery(
  owner: string,
  kind: AppointmentKind,
  params: AppointmentParams,
) {
  return queryOptions({
    queryKey: ["admin", owner, kind, "list", params] as const,
    queryFn: ({ signal }) =>
      api<AppointmentListData>("/api/admin/appointments/" + kind, {
        method: "POST",
        body: JSON.stringify(params),
        signal,
      }),
    staleTime: 30_000,
    gcTime: 15 * 60_000,
    placeholderData: keepPreviousData,
  });
}
