import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { WorkspaceView } from "@/features/admin/workspace";
import { Loading } from "@/components/shared";
import { neonMode } from "@/lib/backend/config";
import { ProductionCustomerEditor } from "@/features/admin/production-customer-editor";
import { ProductionServiceEditor } from "@/features/admin/production-service-editor";
import { ProductionNotifications } from "@/features/admin/production-notifications";
import { ProductionAppointment } from "@/features/admin/production-appointment";
import { AppointmentList } from "@/features/admin/appointment-list";
import { Customers, Services } from "@/features/admin/directories";
import { ProductionConfiguration } from "@/features/admin/production-configuration";
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const { path = [] } = await params;
  if (neonMode && path.length === 2 && path[0] === "customers")
    return <ProductionCustomerEditor key={path[1]} id={path[1]} />;
  if (neonMode && path.length === 2 && path[0] === "services")
    return <ProductionServiceEditor id={path[1]} />;
  if (neonMode && path.length === 1 && path[0] === "notifications")
    return <ProductionNotifications />;
  if (
    neonMode &&
    path.length === 1 &&
    (path[0] === "settings" ||
      path[0] === "availability" ||
      path[0] === "website")
  ) {
    return (
      <Suspense fallback={<Loading />}>
        <ProductionConfiguration page={path[0]} />
      </Suspense>
    );
  }
  if (
    neonMode &&
    path.length === 1 &&
    (path[0] === "customers" || path[0] === "services")
  ) {
    return path[0] === "customers" ? <Customers /> : <Services />;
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
    return (
      <Suspense fallback={<Loading />}>
        <AppointmentList kind={path[0]} />
      </Suspense>
    );
  }
  if (
    neonMode &&
    path.length === 2 &&
    (path[0] === "bookings" || path[0] === "enquiries")
  ) {
    return (
      <Suspense fallback={<Loading />}>
        <ProductionAppointment
          key={path.join("/")}
          kind={path[0]}
          id={path[1]}
        />
      </Suspense>
    );
  }
  if (neonMode) notFound();
  return (
    <Suspense fallback={<Loading />}>
      <WorkspaceView section={path[0]} id={path[1]} />
    </Suspense>
  );
}
