import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/http-client";
import type { Block, Settings, Website } from "@/lib/model";

export type ConfigurationPage = "availability" | "settings" | "website";
export type Configuration = {
  settings: Settings;
  website: Website;
  blocks: Block[];
  revision: number;
};
export type ConfigurationPatch =
  | {
      page: "website";
      revision: number;
      website: Website;
      settings: Pick<
        Settings,
        | "name"
        | "accent"
        | "email"
        | "phone"
        | "logo"
        | "policy"
        | "cancellation"
      >;
    }
  | {
      page: "settings" | "availability";
      revision: number;
      settings: Partial<Settings>;
    }
  | { page: "availability"; revision: number; block: Block }
  | { page: "availability"; revision: number; removeBlock: string };

export const configurationQuery = (owner: string, page: ConfigurationPage) =>
  queryOptions({
    queryKey: [
      "admin",
      owner,
      page === "website" ? "website" : "settings",
      page,
    ] as const,
    queryFn: ({ signal }) =>
      api<Configuration>("/api/admin/configuration/" + page, { signal }),
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
  });
