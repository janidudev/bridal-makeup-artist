"use client";
import { useEffect } from "react";
import { schedulePrefetch } from "./prefetch";
import {
  directoryQuery,
  directoryDefaults,
  type DirectoryKind,
} from "./directory-query";
import {
  useMutation,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { privateSessionVersion } from "@/lib/private-session";
import { api } from "@/lib/http-client";
import { publishStudioChanges } from "@/lib/query-provider";
import type { RecordInput } from "@/lib/studio/directory-records";
import type { Service, Customer } from "@/lib/model";
import { useOwnerScope } from "./server-state";
import type { DirectoryParams } from "./directory-query";

type Row = (Service | Customer) & { pendingRequest?: string };
type List = { rows: Row[]; total: number };

export function usePendingRecords(kind: DirectoryKind) {
  const owner = useOwnerScope();
  return useMutationState({
    filters: {
      mutationKey: ["admin", owner, "record-write"],
      status: "pending",
    },
    select: (entry) => entry.state.variables as RecordInput | undefined,
  }).filter((input): input is RecordInput =>
    Boolean(input && input.kind === kind),
  );
}

/** Keep in-flight edits visible even when another tab triggers a background read. */
export function overlayPendingRows<T extends { id: string }>(
  rows: T[],
  pending: RecordInput[],
  includeNew: boolean,
): T[] {
  let visible = rows;
  for (const input of pending) {
    if (input.remove) {
      visible = visible.filter((row) => row.id !== input.record.id);
      continue;
    }
    const optimistic = { ...input.record, pendingRequest: input.requestId };
    if (visible.some((row) => row.id === input.record.id))
      visible = visible.map((row) =>
        row.id === input.record.id ? { ...row, ...optimistic } : row,
      );
    else if (!input.previous && includeNew)
      visible = [{ total: 0, ...optimistic } as unknown as T, ...visible];
  }
  return visible;
}

export function useRecordMutation(kind: DirectoryKind) {
  const owner = useOwnerScope();
  const client = useQueryClient();
  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    schedulePrefetch(
      client,
      directoryQuery(owner, kind, directoryDefaults),
      2,
      controller.signal,
    );
    return () => controller.abort();
  }, [owner, kind, client]);
  const mutation = useMutation({
    mutationKey: ["admin", owner, "record-write"],
    // No automatic retry for conflicts or authorization failures. Explicit retries reuse the request ID.
    retry: false,
    gcTime: Infinity,
    mutationFn: (input: RecordInput) =>
      api<{ record: Service | Customer | null }>(
        `/api/admin/records/${input.kind}/${input.record.id}`,
        {
          method: "PUT",
          body: JSON.stringify(input),
          signal: AbortSignal.timeout(30_000),
        },
      ),
    onMutate: async (input) => {
      const session = privateSessionVersion();
      await client.cancelQueries({ queryKey: ["admin", owner, input.kind] });
      if (session !== privateSessionVersion())
        throw new Error("Your session changed. Sign in again.");
      client.setQueryDefaults(["admin", owner, input.kind, "draft"], {
        gcTime: Infinity,
        staleTime: Infinity,
      });
      client.setQueryDefaults(["admin", owner, input.kind, "recent-draft"], {
        gcTime: Infinity,
        staleTime: Infinity,
      });
      client.setQueryData(
        ["admin", owner, input.kind, "draft", input.record.id],
        input,
      );
      client.setQueryData(
        ["admin", owner, input.kind, "recent-draft"],
        input.record.id,
      );
      toast.loading(
        "Saving " + (input.kind === "services" ? "service..." : "customer..."),
        { id: input.requestId },
      );
      const changes: { key: readonly unknown[]; old?: Row; delta: number }[] =
        [];
      for (const [key, data] of client.getQueriesData<List>({
        queryKey: ["admin", owner, input.kind, "list"],
      })) {
        if (!data) continue;
        const params = key[4] as DirectoryParams;
        const old = data.rows.find((row) => row.id === input.record.id);
        const matches =
          (
            input.record.name +
            " " +
            ("category" in input.record
              ? input.record.category
              : input.record.email + " " + input.record.phone)
          )
            .toLowerCase()
            .includes(params.search.toLowerCase()) &&
          (!params.filter ||
            ("active" in input.record &&
              input.record.active === (params.filter === "Active")));
        // Preserve ordering/pagination on filtered pages. Refresh their totals after confirmation.
        const insert =
          !old &&
          !input.previous &&
          !input.remove &&
          matches &&
          params.page === 1 &&
          !params.sort;
        const delta = input.remove && old ? -1 : insert ? 1 : 0;
        changes.push({ key, old, delta });
        client.setQueryData(key, {
          ...data,
          total: data.total + delta,
          rows: input.remove
            ? data.rows.filter((row) => row.id !== input.record.id)
            : insert
              ? [
                  { ...input.record, pendingRequest: input.requestId },
                  ...data.rows,
                ]
              : data.rows.map((row) =>
                  row.id === input.record.id
                    ? {
                        ...row,
                        ...input.record,
                        pendingRequest: input.requestId,
                      }
                    : row,
                ),
        });
      }
      return { changes, session };
    },
    onSuccess: (saved, input, context) => {
      if (context?.session !== privateSessionVersion()) {
        toast.dismiss(input.requestId);
        return;
      }
      toast.dismiss(input.requestId);
      client.setQueriesData<List>(
        { queryKey: ["admin", owner, input.kind, "list"] },
        (data) =>
          data && {
            ...data,
            rows: data.rows.map((row) =>
              row.pendingRequest === input.requestId && saved.record
                ? { ...row, ...saved.record, pendingRequest: undefined }
                : row,
            ),
          },
      );
      const draftKey = [
        "admin",
        owner,
        input.kind,
        "draft",
        input.record.id,
      ] as const;
      if (
        client.getQueryData<RecordInput>(draftKey)?.requestId ===
        input.requestId
      )
        client.removeQueries({ queryKey: draftKey, exact: true });
      client.invalidateQueries({
        queryKey: ["admin", owner, input.kind, "record", input.record.id],
      });
      toast.success(
        input.remove
          ? "Customer removed"
          : input.kind === "services"
            ? "Service saved"
            : "Customer saved",
      );
    },
    onError: (error, input, context) => {
      if (context?.session !== privateSessionVersion()) {
        toast.dismiss(input.requestId);
        return;
      }
      toast.dismiss(input.requestId);
      for (const change of context?.changes ?? [])
        client.setQueryData<List>(change.key, (data) => {
          if (!data) return data;
          const pending = data.rows.find((row) => row.id === input.record.id);
          if (pending && pending.pendingRequest !== input.requestId)
            return data;
          const rows = data.rows.filter(
            (row) => row.pendingRequest !== input.requestId,
          );
          if (change.old && !rows.some((row) => row.id === change.old!.id))
            rows.push(change.old);
          return { ...data, rows, total: data.total - change.delta };
        });
      toast.error(
        error.message + " Your draft is kept until you close this tab.",
        {
          duration: 15_000,
          action: { label: "Retry", onClick: () => mutation.mutate(input) },
        },
      );
    },
    onSettled: (_data, _error, input, context) => {
      if (context?.session !== privateSessionVersion()) return;
      if (
        client.isMutating({
          mutationKey: ["admin", owner, "record-write"],
          predicate: (entry) =>
            (entry.state.variables as RecordInput | undefined)?.kind ===
            input.kind,
        }) <= 1
      )
        publishStudioChanges([input.kind]);
    },
  });
  return mutation;
}
