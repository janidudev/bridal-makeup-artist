"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { api, ApiError } from "@/lib/http-client";
import { publishStudioChanges, STUDIO_CHANGES } from "@/lib/query-provider";

import {
  notificationListQuery,
  notificationSummaryQuery,
  shellQuery,
  type OwnerQuote,
} from "./queries";
import {
  configurationQuery,
  type Configuration,
  type ConfigurationPage,
  type ConfigurationPatch,
} from "./configuration-query";
const OwnerScope = createContext("");
export const useOwnerScope = () => useContext(OwnerScope);

export function AdminScope({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return <OwnerScope.Provider value={id}>{children}</OwnerScope.Provider>;
}

export function useAdminShell() {
  const id = useContext(OwnerScope);
  return useQuery({ ...shellQuery(id), enabled: Boolean(id) });
}

export function useNotificationSummary() {
  const id = useContext(OwnerScope);
  return useQuery({ ...notificationSummaryQuery(id), enabled: Boolean(id) });
}

export function useSaveConfiguration(page: ConfigurationPage) {
  const owner = useOwnerScope();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: ConfigurationPatch) =>
      api<Configuration>("/api/admin/configuration/" + page, {
        method: "PATCH",
        body: JSON.stringify(patch),
      }),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409)
        void client.invalidateQueries({
          queryKey: configurationQuery(owner, page).queryKey,
        });
    },
    onSuccess: (saved, patch) => {
      client.setQueryData(configurationQuery(owner, page).queryKey, saved);
      publishStudioChanges(
        "block" in patch || "removeBlock" in patch
          ? ["blocks", "settings"]
          : page === "website"
            ? ["website", "settings"]
            : ["settings"],
      );
    },
  });
}

export function NotificationRefresh() {
  const id = useContext(OwnerScope);
  const client = useQueryClient();
  const previous = useRef<Record<string, number> | undefined>(undefined);
  const { data, refetch } = useQuery({
    ...notificationSummaryQuery(id),
    enabled: Boolean(id),
    refetchInterval: (query) =>
      query.state.status === "error" ? 120_000 : 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  useEffect(() => {
    const resume = () => {
      if (document.visibilityState === "visible" && navigator.onLine)
        void refetch();
    };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    };
  }, [refetch]);
  useEffect(() => {
    if (!data) return;
    const last = previous.current;
    previous.current = data.revisions;
    if (!last) return;
    const changed = Object.entries(data.revisions)
      .filter(([topic, version]) => (last[topic] ?? 0) !== version)
      .map(([topic]) => topic);
    const targets = new Set(changed);
    if (
      changed.some((topic) =>
        [
          "blocks",
          "bookings",
          "enquiries",
          "services",
          "settings",
          "customers",
        ].includes(topic),
      )
    ) {
      targets.add("dashboard");
      targets.add("calendar");
    }
    if (changed.some((topic) => ["settings", "enquiries"].includes(topic)))
      targets.add("shell");
    if (
      changed.some((topic) =>
        ["bookings", "enquiries", "customers"].includes(topic),
      )
    )
      targets.add("search");
    if (targets.size)
      void client.invalidateQueries({
        predicate: ({ queryKey, state }) =>
          queryKey[0] === "admin" &&
          queryKey[1] === id &&
          targets.has(String(queryKey[2])) &&
          (queryKey[2] !== "quotes" ||
            ((state.data as OwnerQuote | undefined)?.quoteRevision ?? 0) <
              (data.revisions.quotes ?? 0)),
      });
    if (
      changed.some((topic) =>
        ["website", "services", "settings"].includes(topic),
      )
    )
      void client.invalidateQueries({ queryKey: ["public", "studio"] });
    if (
      changed.some((topic) =>
        ["blocks", "bookings", "enquiries", "services", "settings"].includes(
          topic,
        ),
      )
    )
      void client.invalidateQueries({ queryKey: ["public", "availability"] });
  }, [data, client, id]);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(STUDIO_CHANGES);
    channel.onmessage = (event) => {
      if (event.data === "notification-change") {
        void client.invalidateQueries({
          queryKey: ["admin", id, "notifications"],
        });
        void client.invalidateQueries({
          queryKey: ["admin", id, "notification-summary"],
        });
      }
    };
    return () => channel.close();
  }, [client, id]);
  return null;
}

export function useNotificationList(page: number, unread: boolean) {
  const owner = useContext(OwnerScope);
  const client = useQueryClient();
  const prefix = ["admin", owner, "notifications"] as const;
  const query = useQuery(notificationListQuery(owner, page, unread));
  const mutation = useMutation({
    mutationFn: (id?: string) =>
      api("/api/admin/notifications", {
        method: "PATCH",
        body: JSON.stringify(id ? { id } : { all: true }),
      }),
    mutationKey: prefix,
    onSettled: (_data, error) => {
      const refresh = [
        client.invalidateQueries({ queryKey: prefix }),
        client.invalidateQueries({
          queryKey: ["admin", owner, "notification-summary"],
        }),
      ];
      if (!error && typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel(STUDIO_CHANGES);
        channel.postMessage("notification-change");
        channel.close();
      }
      return Promise.all(refresh);
    },
  });
  return { query, mutation };
}
