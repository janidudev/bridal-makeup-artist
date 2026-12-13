import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DashboardScreen } from "@/features/admin/dashboard-screen";
import { dashboardQuery } from "@/features/admin/schedule-query";
import { neonMode } from "@/lib/backend/config";
import { requestArtist } from "@/lib/backend/server";
import { requestQueryClient } from "@/lib/studio/request-query-client";
import { readDashboard } from "@/lib/studio/schedule-reads";

export default async function DashboardPage() {
  if (!neonMode || !(await headers()).get("accept")?.includes("text/html"))
    return <DashboardScreen />;

  // Hydrate full document loads. Client navigations use their existing query cache.
  const owner = await requestArtist();
  if (!owner) redirect("/login");
  const client = requestQueryClient();
  const query = dashboardQuery(owner.id);
  await client.prefetchQuery({ ...query, queryFn: readDashboard });
  return (
    <HydrationBoundary
      state={dehydrate(client, {
        shouldDehydrateQuery: (entry) =>
          entry.state.status === "success" && entry.queryKey[2] === "dashboard",
      })}
    >
      <DashboardScreen />
    </HydrationBoundary>
  );
}
