import { redirect } from "next/navigation";
import { Suspense } from "react";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { WorkspaceView } from "@/features/admin/workspace";
import { Loading } from "@/components/shared";
import { neonMode } from "@/lib/backend/config";
import { ProductionNotifications } from "@/features/admin/production-notifications";
import { AppointmentList } from "@/features/admin/appointments";
import {
  appointmentListQuery,
  initialAppointmentParams,
} from "@/features/admin/appointment-query";
import { readAppointmentList } from "@/lib/studio/appointments";
import { requestArtist } from "@/lib/backend/server";
import { requestQueryClient } from "@/lib/studio/request-query-client";
import { Customers, Services } from "@/features/admin/directories";
import {
  directoryDefaults,
  directoryQuery,
} from "@/features/admin/directory-query";
import { readDirectory } from "@/lib/studio/directory";
import { ProductionConfiguration } from "@/features/admin/production-configuration";
import { configurationQuery } from "@/features/admin/configuration-query";
import { readConfiguration } from "@/lib/studio/configuration";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { path = [] } = await params;
  if (neonMode && path.length === 1 && path[0] === "notifications")
    return <ProductionNotifications />;
  if (
    neonMode &&
    path.length === 1 &&
    (path[0] === "settings" ||
      path[0] === "availability" ||
      path[0] === "website")
  ) {
    const page = path[0];
    const owner = await requestArtist();
    if (!owner) redirect("/login");
    const client = requestQueryClient();
    const query = configurationQuery(owner.id, page);
    await client.prefetchQuery({
      ...query,
      queryFn: () => readConfiguration(page),
    });
    return (
      <HydrationBoundary
        state={dehydrate(client, {
          shouldDehydrateQuery: (entry) =>
            entry.state.status === "success" && entry.queryKey[3] === page,
        })}
      >
        <Suspense fallback={<Loading />}>
          <ProductionConfiguration page={page} />
        </Suspense>
      </HydrationBoundary>
    );
  }
  if (
    neonMode &&
    path.length === 1 &&
    (path[0] === "customers" || path[0] === "services")
  ) {
    const kind = path[0];
    const owner = await requestArtist();
    if (!owner) redirect("/login");
    const client = requestQueryClient();
    await client.prefetchQuery({
      ...directoryQuery(owner.id, kind, directoryDefaults),
      queryFn: () => readDirectory(kind, directoryDefaults),
    });
    return (
      <HydrationBoundary
        state={dehydrate(client, {
          shouldDehydrateQuery: (query) =>
            query.state.status === "success" && query.queryKey[2] === kind,
        })}
      >
        {kind === "customers" ? <Customers /> : <Services />}
      </HydrationBoundary>
    );
  }
  if (path[0] === "travel") redirect("/admin/availability?tab=travel");
  const legacy = path[1];
  if (path[0] === "enquiries" && (legacy === "all" || legacy === "new"))
    redirect("/admin/enquiries" + (legacy === "new" ? "?status=New" : ""));
  if (
    path[0] === "bookings" &&
    (legacy === "upcoming" || legacy === "completed")
  )
    redirect(
      "/admin/bookings" +
        (legacy === "upcoming" ? "?scope=upcoming" : "?status=Completed"),
    );
  if (
    neonMode &&
    path.length === 1 &&
    (path[0] === "bookings" || path[0] === "enquiries")
  ) {
    const kind = path[0];
    const owner = await requestArtist();
    if (!owner) redirect("/login");
    const entries = await searchParams;
    const filters = initialAppointmentParams({
      get: (key) => {
        const value = entries[key];
        return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
      },
    });
    const client = requestQueryClient();
    await client.prefetchQuery({
      ...appointmentListQuery(owner.id, kind, filters),
      queryFn: () => readAppointmentList(kind, filters),
    });
    return (
      <HydrationBoundary
        state={dehydrate(client, {
          shouldDehydrateQuery: (query) =>
            query.state.status === "success" && query.queryKey[2] === kind,
        })}
      >
        <Suspense fallback={<Loading />}>
          <AppointmentList key={kind + JSON.stringify(filters)} kind={kind} />
        </Suspense>
      </HydrationBoundary>
    );
  }
  return (
    <Suspense fallback={<Loading />}>
      <WorkspaceView section={path[0]} id={path[1]} />
    </Suspense>
  );
}
