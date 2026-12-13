"use client";

import { RenderingProfile } from "@/lib/rendering-profile";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Loading } from "@/components/shared";
import { addDays, dayOf } from "@/lib/time";
import { useWorkspace } from "@/lib/repository";
import { schedulePrefetch } from "./prefetch";
import { calendarQuery } from "./schedule-query";
import { shellQuery, type ShellSummary } from "./queries";
import { useOwnerScope } from "./server-state";
const Calendar = dynamic(
  () => import("./calendar").then((module) => module.CalendarSurface),
  {
    ssr: false,
    loading: () => <Loading />,
  },
);

const isoDate = z.iso.date();
const studioTimeZone = (shell: ShellSummary) => shell.profile.timezone;

function CalendarSchedule({ linkedDate }: { linkedDate?: string }) {
  const owner = useOwnerScope();
  const client = useQueryClient();
  const demo = useWorkspace("admin", !owner);
  const { data: zone } = useQuery({
    ...shellQuery(owner),
    enabled: Boolean(owner),
    select: studioTimeZone,
  });
  const [openedAt] = useState(Date.now);
  const [selection, setSelection] = useState<string>();
  const selectedDay =
    selection ?? linkedDate ?? dayOf(openedAt, zone ?? "Australia/Sydney");
  const month = selectedDay.slice(0, 7);
  const { data, error, isPlaceholderData, isSuccess } = useQuery({
    ...calendarQuery(owner, month),
    enabled: Boolean(owner),
    placeholderData: keepPreviousData,
  });
  useEffect(() => {
    if (
      !owner ||
      !isSuccess ||
      isPlaceholderData ||
      !window.matchMedia("(hover: hover)").matches
    )
      return;
    const next = addDays(month + "-01", 32).slice(0, 7);
    const timer = setTimeout(
      () => schedulePrefetch(client, calendarQuery(owner, next), 3),
      900,
    );
    return () => clearTimeout(timer);
  }, [client, isSuccess, isPlaceholderData, month, owner]);
  return (
    <Calendar
      workspace={owner ? data : demo.workspace}
      onSelectedDay={owner ? setSelection : undefined}
      onPeriodIntent={
        owner
          ? (day) => {
              const target = day.slice(0, 7);
              if (target !== month)
                schedulePrefetch(client, calendarQuery(owner, target));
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
    <RenderingProfile id="Calendar">
      <CalendarSchedule key={linkedDate ?? "today"} linkedDate={linkedDate} />
    </RenderingProfile>
  );
}
