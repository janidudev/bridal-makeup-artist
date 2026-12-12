import "server-only";

import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { requestQueryClient } from "@/lib/studio/request-query-client";
import { productionMode } from "@/lib/backend/config";
import { readPublicStudio } from "@/lib/studio/reads";
import { publicStudioQuery } from "./queries";

export async function PublicStudioHydration({
  children,
}: {
  children: ReactNode;
}) {
  if (!productionMode) return children;
  const client = requestQueryClient();
  const options = publicStudioQuery();
  await client.prefetchQuery({
    ...options,
    queryFn: readPublicStudio,
  });
  if (client.getQueryState(options.queryKey)?.status === "error")
    console.warn("The server could not prefetch the public studio profile.");
  return (
    <HydrationBoundary state={dehydrate(client)}>{children}</HydrationBoundary>
  );
}
