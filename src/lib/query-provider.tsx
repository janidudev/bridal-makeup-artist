"use client";

import {
  QueryClient,
  QueryClientProvider,
  useIsMutating,
} from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { leaveOwnerSession } from "./sign-out";
import { watchQueryConsumption } from "./query-profile";
import { ApiError } from "./http-client";

export const STUDIO_CHANGES = "studio-query-changes";
const topics = [
  "bookings",
  "enquiries",
  "quotes",
  "customers",
  "notifications",
  "settings",
  "services",
  "website",
  "blocks",
  "appointment-activity",
] as const;
export type StudioTopic = (typeof topics)[number];
export function publishStudioChanges(
  changed: StudioTopic[],
  { otherTabsOnly = false } = {},
) {
  if (!changed.length) return;
  if (!otherTabsOnly)
    window.dispatchEvent(
      new CustomEvent("studio-resources-changed", { detail: changed }),
    );
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(STUDIO_CHANGES);
    channel.postMessage(changed);
    channel.close();
  }
}
const StudioMode = createContext<"demo" | "neon">("demo");
export const useStudioMode = () => useContext(StudioMode);

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failures, error) =>
          failures < 1 && (!(error instanceof ApiError) || error.status >= 500),
      },
    },
  });
}

function PendingWriteGuard() {
  const pending = useIsMutating();
  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);
  return null;
}

export function StudioQueryProvider({
  children,
  mode,
}: {
  children: ReactNode;
  mode: "demo" | "neon";
}) {
  const [client] = useState(makeQueryClient);
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_STUDIO_RENDER_PROFILE === "1")
      return watchQueryConsumption(client);
  }, [client]);
  useEffect(() => {
    const channel =
      typeof BroadcastChannel === "undefined"
        ? undefined
        : new BroadcastChannel(STUDIO_CHANGES);
    const invalidate = (message: unknown) => {
      if (!Array.isArray(message)) return;
      const changed = topics.filter((topic) => message.includes(topic));
      const admin = new Set<string>(changed);
      if (
        changed.some((topic) => topic === "enquiries" || topic === "bookings")
      )
        admin.add("quotes");
      if (
        changed.some((topic) =>
          [
            "bookings",
            "enquiries",
            "blocks",
            "services",
            "settings",
            "customers",
          ].includes(topic),
        )
      ) {
        admin.add("calendar");
        admin.add("dashboard");
      }
      if (
        changed.some((topic) =>
          ["bookings", "enquiries", "blocks", "services", "settings"].includes(
            topic,
          ),
        )
      )
        void client.invalidateQueries({ queryKey: ["public", "availability"] });
      if (
        changed.some((topic) =>
          ["website", "services", "settings"].includes(topic),
        )
      )
        void client.invalidateQueries({ queryKey: ["public", "studio"] });
      if (changed.some((topic) => ["settings", "enquiries"].includes(topic)))
        admin.add("shell");
      if (
        changed.some((topic) =>
          ["enquiries", "bookings", "notifications"].includes(topic),
        )
      )
        admin.add("notification-summary");
      if (
        changed.some((topic) =>
          ["customers", "bookings", "enquiries"].includes(topic),
        )
      )
        admin.add("search");
      void client.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === "admin" &&
          (admin.has(String(query.queryKey[2])) ||
            (changed.includes("appointment-activity") &&
              query.queryKey[3] === "detail")),
      });
    };
    const onResourceChange = (event: Event) => {
      if (event instanceof CustomEvent) invalidate(event.detail);
    };
    const clearPrivate = () => {
      void client.cancelQueries({ queryKey: ["admin"] });
      client.removeQueries({ queryKey: ["admin"] });
      client.getMutationCache().clear();
      // Leaving the protected layout also disposes legacy editor state.
      if (window.location.pathname.startsWith("/admin")) leaveOwnerSession();
    };
    if (channel)
      channel.onmessage = ({ data }) => {
        if (data === "session-ended") clearPrivate();
        invalidate(data);
      };
    const unsubscribe = client.getQueryCache().subscribe((event) => {
      if (
        event.query.queryKey[0] === "admin" &&
        event.type === "updated" &&
        event.action.type === "error" &&
        event.action.error instanceof ApiError &&
        event.action.error.status === 401
      )
        clearPrivate();
    });
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted && window.location.pathname.startsWith("/admin"))
        window.location.reload();
    };
    window.addEventListener("pageshow", restore);
    window.addEventListener("studio-resources-changed", onResourceChange);
    return () => {
      window.removeEventListener("pageshow", restore);
      unsubscribe();
      channel?.close();
      window.removeEventListener("studio-resources-changed", onResourceChange);
    };
  }, [client]);
  return (
    <QueryClientProvider client={client}>
      <PendingWriteGuard />
      <StudioMode.Provider value={mode}>{children}</StudioMode.Provider>
      {process.env.NODE_ENV === "development" &&
        !process.env.NEXT_PUBLIC_DISABLE_QUERY_DEVTOOLS && (
          <ReactQueryDevtools initialIsOpen={false} />
        )}
    </QueryClientProvider>
  );
}
