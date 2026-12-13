import { redirect } from "next/navigation";
import { Toaster } from "sonner";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { AdminShell } from "@/features/admin/shell";
import { productionMode } from "@/lib/backend/config";
import { requestArtist } from "@/lib/backend/server";
import { readAdminShell, readNotificationSummary } from "@/lib/studio/reads";
import { AdminScope, NotificationRefresh } from "@/features/admin/server-state";
import { notificationSummaryQuery, shellQuery } from "@/features/admin/queries";
import { requestQueryClient } from "@/lib/studio/request-query-client";
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!productionMode)
    return (
      <>
        <AdminShell production={false}>{children}</AdminShell>
        <Toaster position="bottom-right" closeButton />
      </>
    );
  const owner = await requestArtist();
  if (!owner) redirect("/login");
  const client = requestQueryClient();
  await Promise.all([
    client.prefetchQuery({ ...shellQuery(owner.id), queryFn: readAdminShell }),
    client.prefetchQuery({
      ...notificationSummaryQuery(owner.id),
      queryFn: readNotificationSummary,
    }),
  ]);
  return (
    <AdminScope id={owner.id}>
      <HydrationBoundary
        state={dehydrate(client, {
          shouldDehydrateQuery: (query) =>
            query.state.status === "success" &&
            ["shell", "notification-summary"].includes(
              String(query.queryKey[2]),
            ),
        })}
      >
        <NotificationRefresh />
        <AdminShell production>{children}</AdminShell>
        <Toaster position="bottom-right" closeButton />
      </HydrationBoundary>
    </AdminScope>
  );
}
