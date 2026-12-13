"use client";
import { useStudioMode } from "@/lib/query-provider";
import { useWorkspace } from "@/lib/repository";
import { Loading } from "@/components/display";
import { EditorialHome } from "./editorial-home";
import { publicSeed } from "./editorial-demo-data";

export function EditorialHomePreview() {
  const { workspace, error } = useWorkspace("public");
  const demo = useStudioMode() === "demo";
  const data = workspace ?? (demo ? publicSeed : undefined);
  return data ? (
    <EditorialHome workspace={data} demo={demo} />
  ) : (
    <Loading error={error} />
  );
}
