"use client";

import { AdminPrefetchLink } from "./prefetch";
import { useState } from "react";
import { Empty, ErrorText, Loading, PageHeader } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { dateLabel, dayOf, timeLabel } from "@/lib/time";
import {
  useAdminShell,
  useNotificationList,
  useNotificationSummary,
} from "./server-state";

export function ProductionNotifications() {
  const [unread, setUnread] = useState(false);
  const [page, setPage] = useState(1);
  const { data: shell } = useAdminShell();
  const { data: summary } = useNotificationSummary();
  const { query, mutation } = useNotificationList(page, unread);
  // Optimism is an overlay. A failed write cannot restore an older fetched page.
  const rows = (query.data?.rows ?? []).map((row) =>
    mutation.isPending && (!mutation.variables || mutation.variables === row.id)
      ? { ...row, read: true }
      : row,
  );
  const pageCount = Math.max(1, Math.ceil((query.data?.total ?? 0) / 25));
  const previousPage = Math.min(page - 1, pageCount);
  const canMarkAll =
    (summary?.unreadCount ?? rows.filter((row) => !row.read).length) > 0;
  const mark = (id?: string) => {
    if (!mutation.isPending) mutation.mutate(id);
  };
  return (
    <>
      <PageHeader
        title="Notifications"
        description="Review recent activity in your studio workspace."
      >
        <Button
          variant="outline"
          disabled={!canMarkAll || mutation.isPending}
          onClick={() => mark()}
        >
          Mark all as read
        </Button>
      </PageHeader>
      <ErrorText>{mutation.error?.message}</ErrorText>
      <div className="surface">
        <div className="panel-heading">
          <label className="check">
            <input
              type="checkbox"
              checked={unread}
              onChange={(event) => {
                setUnread(event.target.checked);
                setPage(1);
              }}
            />
            Unread only
          </label>
        </div>
        {query.isPending ? (
          <Loading />
        ) : query.isError ? (
          <div className="p-4">
            <ErrorText>{query.error.message}</ErrorText>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        ) : rows.length ? (
          rows.map((row) => (
            <div
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-border last:border-0 p-4"
            >
              <div>
                <AdminPrefetchLink
                  href={row.href}
                  onClick={() => !row.read && mark(row.id)}
                  className="strong hover:underline"
                >
                  {row.title}
                </AdminPrefetchLink>
                <p>{row.message}</p>
                {shell && (
                  <p className="muted small">
                    {dateLabel(
                      dayOf(row.at, shell.profile.timezone),
                      shell.profile,
                    )}{" "}
                    · {timeLabel(row.at, shell.profile)}
                  </p>
                )}
              </div>
              {!row.read && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={mutation.isPending}
                  onClick={() => mark(row.id)}
                >
                  Mark as read
                </Button>
              )}
            </div>
          ))
        ) : (
          <Empty title="No notifications" />
        )}
        {(pageCount > 1 || page > 1) && (
          <div className="pagination">
            <span>
              Page {Math.min(page, pageCount)} of {pageCount}
            </span>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1 || query.isFetching}
                onClick={() => setPage(previousPage)}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= pageCount || query.isFetching}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
