"use client";

import { RenderingProfile } from "@/lib/rendering-profile";
import { useQuery } from "@tanstack/react-query";
import { useWorkspace } from "@/lib/repository";
import { Overview } from "./overview";
import { dashboardQuery } from "./schedule-query";
import { useOwnerScope } from "./server-state";
import { TodayScheduleFallback } from "./today-schedule";

export function DashboardScreen() {
  const owner = useOwnerScope();
  const demo = useWorkspace("admin", !owner);
  const report = useQuery({
    ...dashboardQuery(owner),
    enabled: Boolean(owner),
  });
  const workspace = owner ? report.data?.workspace : demo.workspace;
  if (!workspace)
    return (
      <TodayScheduleFallback
        error={owner ? report.error?.message : demo.error}
      />
    );
  return (
    <RenderingProfile id="Overview">
      <Overview workspace={workspace} dashboard={report.data} />
    </RenderingProfile>
  );
}
