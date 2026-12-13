"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Empty, Loading } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/lib/repository";
import { AppointmentEditor } from "./appointments";
import { AppointmentList } from "./appointment-list";
import {
  CustomerEditor,
  Customers,
  ServiceEditor,
  Services,
} from "./directories";
import { Notifications, SettingsPage, WebsiteEditor } from "./settings";

export function WorkspaceView({
  section = "",
  id,
}: {
  section?: string;
  id?: string;
}) {
  const { workspace, error } = useWorkspace();
  const params = useSearchParams();
  if (!workspace) return <Loading error={error} />;
  if (section === "enquiries" || section === "bookings") {
    if (!id)
      return (
        <AppointmentList
          key={section + params.toString()}
          workspace={workspace}
          kind={section}
        />
      );
    const item = workspace[section].find((row) => row.id === id);
    if (item || (section === "bookings" && id === "new"))
      return (
        <div className="mx-auto w-full max-w-7xl">
          <AppointmentEditor
            key={id}
            workspace={workspace}
            kind={section}
            item={item}
          />
        </div>
      );
  }
  if (section === "customers") {
    if (!id) return <Customers workspace={workspace} />;
    const item = workspace.customers.find((row) => row.id === id);
    if (item || id === "new")
      return (
        <div className={"mx-auto w-full " + (item ? "max-w-7xl" : "max-w-4xl")}>
          <CustomerEditor key={id} workspace={workspace} item={item} />
        </div>
      );
  }
  if (section === "services") {
    if (!id) return <Services workspace={workspace} />;
    const item = workspace.services.find((row) => row.id === id);
    if (item || id === "new")
      return (
        <div className="mx-auto w-full max-w-3xl">
          <ServiceEditor key={id} workspace={workspace} item={item} />
        </div>
      );
  }
  if (!id) {
    if (section === "website")
      return (
        <div className="mx-auto w-full max-w-4xl">
          <WebsiteEditor workspace={workspace} />
        </div>
      );
    if (section === "settings" || section === "availability")
      return (
        <div className="mx-auto w-full max-w-4xl">
          <SettingsPage
            key={section + params.toString()}
            page={section}
            workspace={workspace}
          />
        </div>
      );
    if (section === "notifications")
      return <Notifications workspace={workspace} />;
  }
  return (
    <div>
      <Empty
        title="Record not found"
        detail="The link may refer to a different workspace or a record that was removed."
      />
      <Button asChild>
        <Link href="/admin">Back to overview</Link>
      </Button>
    </div>
  );
}
