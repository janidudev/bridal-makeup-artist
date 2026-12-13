"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  hashKey,
  type QueryFunction,
  useQueryClient,
  type FetchQueryOptions,
  type QueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef, type ComponentProps } from "react";
import { PrefetchScheduler } from "@/lib/prefetch-scheduler";
import { recordSpeculation } from "@/lib/query-profile";
import { privateSessionVersion } from "@/lib/private-session";
import { dayOf } from "@/lib/time";
import {
  appointmentDetailQuery,
  appointmentListQuery,
  initialAppointmentParams,
} from "./appointment-query";
import { configurationQuery } from "./configuration-query";
import { directoryDefaults, directoryQuery } from "./directory-query";
import { notificationListQuery, type ShellSummary } from "./queries";
import { recordQuery } from "./record-query";
import { calendarQuery, dashboardQuery } from "./schedule-query";
import { useOwnerScope } from "./server-state";

const schedulers = new WeakMap<QueryClient, PrefetchScheduler>();
const routeTimes = new WeakMap<QueryClient, Map<string, number>>();

function canPrefetch() {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  return (
    process.env.NEXT_PUBLIC_DISABLE_PREDICTIVE_PREFETCH !== "1" &&
    navigator.onLine &&
    document.visibilityState === "visible" &&
    !connection?.saveData &&
    !["slow-2g", "2g"].includes(connection?.effectiveType ?? "")
  );
}

export function schedulePrefetch<T, K extends readonly unknown[]>(
  client: QueryClient,
  options: FetchQueryOptions<T, Error, T, K>,
  priority = 1,
  intent?: AbortSignal,
) {
  if (!canPrefetch()) return;
  const version = privateSessionVersion();
  let scheduler = schedulers.get(client);
  if (!scheduler) {
    scheduler = new PrefetchScheduler();
    schedulers.set(client, scheduler);
  }
  scheduler.enqueue(
    version + ":" + hashKey(options.queryKey),
    priority,
    async () => {
      if (
        intent?.aborted ||
        !canPrefetch() ||
        version !== privateSessionVersion()
      )
        return;
      if (
        priority > 1 &&
        (client.isMutating() || client.isFetching({ type: "active" }))
      )
        return;
      const query = options.queryFn;
      if (
        process.env.NEXT_PUBLIC_STUDIO_RENDER_PROFILE === "1" &&
        typeof query === "function"
      ) {
        const queryFn: QueryFunction<T, K> = (context) => {
          recordSpeculation(client, options.queryKey, context.signal);
          return query(context);
        };
        await client.prefetchQuery({ ...options, queryFn });
      } else {
        await client.prefetchQuery(options);
      }
    },
    intent,
  );
}

export function AdminPrefetchLink({
  href,
  onFocus,
  onBlur,
  onPointerEnter,
  onPointerLeave,
  onPointerDown,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & {
  href: string;
  timezone?: string;
}) {
  const { timezone, ...linkProps } = props;
  const owner = useOwnerScope();
  const router = useRouter();
  const client = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const intent = useRef<AbortController | undefined>(undefined);
  const cancel = () => {
    clearTimeout(timer.current);
    intent.current?.abort();
  };
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      intent.current?.abort();
    },
    [href],
  );
  function warm() {
    clearTimeout(timer.current);
    if (!intent.current || intent.current.signal.aborted)
      intent.current = new AbortController();
    const signal = intent.current.signal;
    const data = <T, K extends readonly unknown[]>(
      options: FetchQueryOptions<T, Error, T, K>,
    ) => schedulePrefetch(client, options, 1, signal);
    if (!canPrefetch() || !href.startsWith("/admin")) return;
    const target = new URL(href, location.origin);
    if (target.pathname !== location.pathname || target.search) {
      const now = Date.now();
      const times = routeTimes.get(client) ?? new Map<string, number>();
      routeTimes.set(client, times);
      if ((times.get(href) ?? 0) + 30_000 < now) {
        if (times.size >= 100) times.delete(times.keys().next().value!);
        times.set(href, now);
        router.prefetch(href, {
          kind: "full",
          onInvalidate: () => {
            if (times.get(href) === now) times.delete(href);
          },
        });
      }
    }
    if (!owner) return;
    const [, , section, id] = target.pathname.split("/");
    switch (section) {
      case undefined:
        data(dashboardQuery(owner));
        break;
      case "calendar": {
        void import("./calendar").catch(() => {
          // The destination can retry its calendar chunk when it opens.
        });
        const day = target.searchParams.get("day");
        const zone =
          timezone ??
          client.getQueryData<ShellSummary>(["admin", owner, "shell"])?.profile
            .timezone ??
          "Australia/Sydney";
        data(
          calendarQuery(
            owner,
            day?.slice(0, 7) ?? dayOf(Date.now(), zone).slice(0, 7),
          ),
        );
        break;
      }
      case "enquiries":
      case "bookings":
        if (id && id !== "new")
          data(appointmentDetailQuery(owner, section, id));
        if (section === "bookings" && id === "new") {
          const day = target.searchParams.get("day") ?? "";
          const customer = target.searchParams.get("customer") ?? "";
          if (
            (day === "" || /^\d{4}-\d{2}-\d{2}$/.test(day)) &&
            customer.length <= 100
          )
            data(appointmentDetailQuery(owner, section, id, day, customer));
        }
        if (!id)
          data(
            appointmentListQuery(
              owner,
              section,
              initialAppointmentParams(target.searchParams),
            ),
          );
        break;
      case "customers":
      case "services":
        if (id && id !== "new") data(recordQuery(owner, section, id));
        if (!id) data(directoryQuery(owner, section, directoryDefaults));
        break;
      case "notifications":
        data(notificationListQuery(owner));
        break;
      case "availability":
      case "settings":
      case "website":
        data(configurationQuery(owner, section));
        break;
    }
  }
  return (
    <Link
      {...linkProps}
      href={href}
      prefetch={href.startsWith("/admin") ? false : linkProps.prefetch}
      onPointerEnter={(event) => {
        onPointerEnter?.(event);
        if (event.pointerType === "mouse") {
          cancel();
          timer.current = setTimeout(warm, 65);
        }
      }}
      onPointerLeave={(event) => {
        cancel();
        onPointerLeave?.(event);
      }}
      onFocus={(event) => {
        warm();
        onFocus?.(event);
      }}
      onBlur={(event) => {
        cancel();
        onBlur?.(event);
      }}
      onPointerDown={(event) => {
        warm();
        onPointerDown?.(event);
      }}
    />
  );
}
