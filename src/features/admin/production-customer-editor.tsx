"use client";
import { useState } from "react";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Loading, Empty } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { CustomerEditor } from "./directories";
import { recordQuery } from "./record-query";
import { useOwnerScope } from "./server-state";
import type { Customer, Workspace } from "@/lib/model";
import type { RecordInput } from "@/lib/studio/directory-records";

export function ProductionCustomerEditor({ id }: { id: string }) {
  const owner = useOwnerScope();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const query = useQuery({
    ...recordQuery(owner, "customers", id, page),
    placeholderData: keepPreviousData,
  });
  if (!query.data) return <Loading error={query.error?.message} />;
  if (id !== "new" && !query.data.record)
    return <Empty title="Customer not found" />;
  const draftId =
    id === "new"
      ? client.getQueryData<string>([
          "admin",
          owner,
          "customers",
          "recent-draft",
        ])
      : id;
  const draft = draftId
    ? client.getQueryData<RecordInput>([
        "admin",
        owner,
        "customers",
        "draft",
        draftId,
      ])
    : undefined;
  const history = query.data.history;
  const workspace: Workspace = {
    settings: query.data.settings,
    customers: query.data.record ? [query.data.record as Customer] : [],
    services: [],
    blocks: [],
    notices: [],
    bookings: history.rows
      .filter((row) => row.kind === "bookings")
      .map((row) => row.data),
    enquiries: history.rows
      .filter((row) => row.kind === "enquiries")
      .map((row) => row.data),
    website: {
      headline: "",
      intro: "",
      about: "",
      instagram: "",
      whatsapp: "",
      testimonials: [],
      portfolio: [],
    },
  };
  return (
    <div className="mx-auto w-full max-w-7xl">
      <CustomerEditor
        workspace={workspace}
        item={(query.data.record as Customer | null) ?? undefined}
        draft={draft?.kind === "customers" ? draft.record : undefined}
      />
      {history.total > 25 && (
        <div
          className="flex justify-end items-center gap-3 mt-4"
          aria-label="Customer history pages"
        >
          <Button
            variant="outline"
            disabled={page === 1 || query.isFetching}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <span className="muted small">
            Page {page} of {Math.ceil(history.total / 25)}
          </span>
          <Button
            variant="outline"
            disabled={page * 25 >= history.total || query.isFetching}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
