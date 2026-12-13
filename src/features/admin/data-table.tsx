"use client";
import { flexRender } from "@tanstack/react-table";
import {
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useLegacyTable,
  type LegacyColumnDef,
} from "@tanstack/react-table/legacy";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/shared";
export type Column<T extends object> = LegacyColumnDef<T>;
export function DataTable<T extends { id: string }>({
  data,
  columns,
  controls,
  empty = "No matching records",
  pageSize = 10,
  mobileColumns,
  refreshing,
  remote,
}: {
  data: T[];
  columns: Column<T>[];
  controls?: ReactNode;
  empty?: string;
  pageSize?: number;
  mobileColumns?: string[];
  refreshing?: boolean;
  remote?: {
    page: number;
    total: number;
    sorting: { id: string; desc: boolean }[];
    setPage: (page: number) => void;
    setSorting: (sorting: { id: string; desc: boolean }[]) => void;
  };
}) {
  // TanStack intentionally retains its own table state.

  const table = useLegacyTable({
    data,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    initialState: { pagination: { pageIndex: 0, pageSize } },
    ...(remote && {
      state: {
        pagination: { pageIndex: remote.page - 1, pageSize },
        sorting: remote.sorting,
      },
      manualPagination: true,
      manualSorting: true,
      rowCount: remote.total,
      onPaginationChange: (updater) => {
        const current = { pageIndex: remote.page - 1, pageSize };
        remote.setPage(
          (typeof updater === "function" ? updater(current) : updater)
            .pageIndex + 1,
        );
      },
      onSortingChange: (updater) => {
        remote.setSorting(
          typeof updater === "function" ? updater(remote.sorting) : updater,
        );
      },
    }),
  });
  return (
    <div className="data-box" aria-busy={refreshing || undefined}>
      {refreshing && (
        <span className="sr-only" role="status">
          Updating results
        </span>
      )}
      {controls && <div className="table-tools">{controls}</div>}
      {data.length ? (
        <>
          <div
            className={
              mobileColumns
                ? "table-scroll record-table-desktop"
                : "table-scroll"
            }
          >
            <table className="data-table">
              <thead>
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id}>
                    {group.headers.map((header) => {
                      const sorted = header.column.getIsSorted();
                      return (
                        <th
                          key={header.id}
                          scope="col"
                          aria-sort={
                            sorted === "asc"
                              ? "ascending"
                              : sorted === "desc"
                                ? "descending"
                                : undefined
                          }
                        >
                          {header.isPlaceholder ? null : header.column.getCanSort() ? (
                            <button
                              onClick={header.column.getToggleSortingHandler()}
                            >
                              {flexRender(
                                header.column.columnDef.header,
                                header.getContext(),
                              )}
                              {sorted === "asc" ? (
                                <ArrowUp size={12} />
                              ) : sorted === "desc" ? (
                                <ArrowDown size={12} />
                              ) : (
                                <ArrowUpDown size={11} />
                              )}
                            </button>
                          ) : (
                            flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((row) => (
                  <tr key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id}>
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {mobileColumns && (
            <div className="mobile-record-list">
              <label className="mobile-record-sort">
                <span>Sort by</span>
                <select
                  value={(() => {
                    const sort = table.getState().sorting[0];
                    return sort
                      ? sort.id + ":" + (sort.desc ? "desc" : "asc")
                      : "";
                  })()}
                  onChange={(event) => {
                    const [id, direction] = event.target.value.split(":");
                    table.setSorting(
                      id ? [{ id, desc: direction === "desc" }] : [],
                    );
                  }}
                >
                  <option value="">Default order</option>
                  {table
                    .getAllLeafColumns()
                    .filter(
                      (col) =>
                        col.getCanSort() &&
                        typeof col.columnDef.header === "string",
                    )
                    .flatMap((col) => [
                      <option key={col.id + ":asc"} value={col.id + ":asc"}>
                        {col.columnDef.header as string} (ascending)
                      </option>,
                      <option key={col.id + ":desc"} value={col.id + ":desc"}>
                        {col.columnDef.header as string} (descending)
                      </option>,
                    ])}
                </select>
              </label>
              <ul>
                {table.getRowModel().rows.map((row) => (
                  <li key={row.id} className="mobile-record">
                    {mobileColumns.map((id, index) => {
                      const cell = row
                        .getVisibleCells()
                        .find((entry) => entry.column.id === id);
                      if (!cell) return null;
                      return (
                        <div
                          key={id}
                          className={
                            index === 0
                              ? "mobile-record-identity"
                              : id === "open"
                                ? "mobile-record-action"
                                : "mobile-record-value"
                          }
                        >
                          {index > 0 && id !== "open" && (
                            <span className="mobile-record-label">
                              {typeof cell.column.columnDef.header === "string"
                                ? cell.column.columnDef.header
                                : id}
                            </span>
                          )}
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </div>
                      );
                    })}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        <Empty title={empty} />
      )}
      {((remote?.total ?? data.length) > pageSize ||
        (remote?.page ?? 1) > 1) && (
        <div className="pagination">
          <span>
            Page {table.getState().pagination.pageIndex + 1} of{" "}
            {Math.max(1, table.getPageCount())} · {remote?.total ?? data.length}{" "}
            records
          </span>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous page"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next page"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
