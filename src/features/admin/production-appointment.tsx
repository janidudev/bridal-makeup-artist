"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Empty, ErrorText, Loading } from "@/components/shared";
import {
  appointmentDetailQuery,
  type AppointmentKind,
} from "./appointment-query";
import { AppointmentEditor } from "./appointments";
import { ApiError } from "@/lib/http-client";
import { useOwnerScope } from "./server-state";

export function ProductionAppointment({
  kind,
  id,
}: {
  kind: AppointmentKind;
  id: string;
}) {
  const owner = useOwnerScope();
  const params = useSearchParams();
  const day = z.iso.date().safeParse(params.get("day"));
  const query = useQuery({
    ...appointmentDetailQuery(
      owner,
      kind,
      id,
      id === "new" && day.success ? day.data : "",
      id === "new" ? (params.get("customer") ?? "").slice(0, 100) : "",
    ),
    enabled: Boolean(owner),
  });
  if (!query.data) {
    if (query.error instanceof ApiError && query.error.status === 404)
      return (
        <Empty
          title="Record not found"
          detail="The appointment may have been removed."
        />
      );
    if (query.error)
      return (
        <div className="stack">
          <ErrorText>{query.error.message}</ErrorText>
          <Button
            variant="outline"
            className="w-fit"
            onClick={() => void query.refetch()}
          >
            Try again
          </Button>
        </div>
      );
    return <Loading />;
  }
  return (
    <div className="mx-auto w-full max-w-7xl">
      <AppointmentEditor
        key={id}
        workspace={query.data.workspace}
        item={query.data.item ?? undefined}
        kind={kind}
        detailUpdatedAt={query.dataUpdatedAt}
        emailActivity={query.data.emailActivity}
        scheduleRange={query.data}
      />
    </div>
  );
}
