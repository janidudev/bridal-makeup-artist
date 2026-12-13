"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loading, Empty } from "@/components/shared";
import { ServiceEditor } from "./directories";
import { recordQuery } from "./record-query";
import { useOwnerScope } from "./server-state";
import type { Service } from "@/lib/model";
import type { RecordInput } from "@/lib/studio/directory-records";

export function ProductionServiceEditor({ id }: { id: string }) {
  const owner = useOwnerScope();
  const client = useQueryClient();
  const query = useQuery(recordQuery(owner, "services", id));
  if (!query.data) return <Loading error={query.error?.message} />;
  if (id !== "new" && !query.data.record)
    return <Empty title="Service not found" />;
  const draftId =
    id === "new"
      ? client.getQueryData<string>([
          "admin",
          owner,
          "services",
          "recent-draft",
        ])
      : id;
  const draft = draftId
    ? client.getQueryData<RecordInput>([
        "admin",
        owner,
        "services",
        "draft",
        draftId,
      ])
    : undefined;
  return (
    <div className="mx-auto w-full max-w-3xl">
      <ServiceEditor
        workspace={{ settings: query.data.settings }}
        item={(query.data.record as Service | undefined) ?? undefined}
        draft={draft?.kind === "services" ? draft.record : undefined}
      />
    </div>
  );
}
