import { EditorialHomePreview } from "@/features/public/editorial-preview";
import { EditorialHome } from "@/features/public/editorial-home";
import { productionMode } from "@/lib/backend/config";
import { readPublicStudio } from "@/lib/studio/reads";
import { requestQueryClient } from "@/lib/studio/request-query-client";
import { publicStudioQuery } from "@/features/public/queries";
export default async function Page() {
  if (!productionMode) return <EditorialHomePreview />;
  const data = await requestQueryClient()
    .fetchQuery({ ...publicStudioQuery(), queryFn: readPublicStudio })
    .catch(() => undefined);
  return data ? (
    <EditorialHome workspace={data.workspace} />
  ) : (
    <EditorialHomePreview />
  );
}
