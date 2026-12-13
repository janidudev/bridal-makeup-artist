import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { api } from "@/lib/http-client";
import type { Customer, Service, Settings } from "@/lib/model";

export const directoryParams = z.object({
  search: z.string().max(100),
  filter: z.enum(["", "upcoming", "none", "Active", "Inactive"]),
  page: z.number().int().min(1).max(10000),
  sort: z.enum([
    "",
    "name",
    "total",
    "last",
    "next",
    "minutes",
    "price",
    "active",
  ]),
  direction: z.enum(["asc", "desc"]),
});
export type DirectoryParams = z.infer<typeof directoryParams>;
export type DirectoryKind = "customers" | "services";
export type CustomerListRow = Pick<
  Customer,
  "id" | "name" | "email" | "phone"
> & { total: number; last?: string; next?: string };
export type ServiceListRow = { pendingRequest?: string } & Pick<
  Service,
  "id" | "name" | "category" | "minutes" | "price" | "pricing" | "active"
>;
export type DirectoryData<T extends DirectoryKind> = {
  rows: T extends "customers" ? CustomerListRow[] : ServiceListRow[];
  total: number;
  settings: Pick<Settings, "locale" | "dateFormat" | "currency">;
};
export const directoryDefaults: DirectoryParams = {
  search: "",
  filter: "",
  page: 1,
  sort: "",
  direction: "asc",
};

export function directoryQuery<T extends DirectoryKind>(
  owner: string,
  kind: T,
  params: DirectoryParams,
) {
  return queryOptions({
    queryKey: ["admin", owner, kind, "list", params] as const,
    queryFn: ({ signal }) =>
      api<DirectoryData<T>>("/api/admin/directory/" + kind, {
        method: "POST",
        signal,
        body: JSON.stringify(params),
      }),
    staleTime: kind === "customers" ? 60_000 : 5 * 60_000,
    gcTime: kind === "customers" ? 15 * 60_000 : 30 * 60_000,
    placeholderData: keepPreviousData,
  });
}
