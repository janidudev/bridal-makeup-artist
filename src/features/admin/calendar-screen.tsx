"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import { Loading } from "@/components/shared";
import { dayOf } from "@/lib/time";
import { useWorkspace } from "@/lib/repository";
import { calendarQuery } from "./schedule-query";
import { useAdminShell, useOwnerScope } from "./server-state";
const Calendar = dynamic(
  () => import("./calendar").then((module) => module.CalendarSurface),
  {
    ssr: false,
    loading: () => <Loading />,
  },
);

const isoDate = z.iso.date();

function CalendarSchedule({ linkedDate }: { linkedDate?: string }) {
  const owner = useOwnerScope();
  const client = useQueryClient();
  const demo = useWorkspace("admin", !owner);
  const { data: shell } = useAdminShell();
  const [openedAt] = useState(Date.now);
  const [selection, setSelection] = useState<string>();
  const selectedDay =
    selection ??
    linkedDate ??
    dayOf(openedAt, shell?.profile.timezone ?? "Australia/Sydney");
  const month = selectedDay.slice(0, 7);
  const { data, error, isPlaceholderData } = useQuery({
    ...calendarQuery(owner, month),
    enabled: Boolean(owner),
    placeholderData: keepPreviousData,
  });
  return (
    <Calendar
      workspace={owner ? data : demo.workspace}
      onSelectedDay={owner ? setSelection : undefined}
      onPeriodIntent={
        owner
          ? (day) => {
              const target = day.slice(0, 7);
              if (target !== month)
                void client.prefetchQuery(calendarQuery(owner, target));
            }
          : undefined
      }
      loadingRange={isPlaceholderData}
      rangeError={owner ? error?.message : demo.error}
    />
  );
}

export function CalendarScreen() {
  const search = useSearchParams();
  const date = isoDate.safeParse(search.get("day"));
  const linkedDate = date.success ? date.data : undefined;
  return (
    <CalendarSchedule key={linkedDate ?? "today"} linkedDate={linkedDate} />
  );
}
