"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Plus } from "lucide-react";
import {
  Badge,
  ErrorText,
  Initials,
  Input,
  Loading,
  PageHeader,
  SearchInput,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { RenderingProfile } from "@/lib/rendering-profile";
import { dateLabel, timeLabel } from "@/lib/time";
import {
  estimateLabel,
  money,
  priceOf,
  travelCharge,
  type Settings,
  type Workspace,
} from "@/lib/model";
import { useNow } from "@/lib/use-now";
import {
  appointmentListQuery,
  initialAppointmentParams,
  type AppointmentListRow,
  type AppointmentParams,
} from "./appointment-query";
import { DataTable, type Column } from "./data-table";
import { AdminPrefetchLink as Link } from "./prefetch";
import { useOwnerScope } from "./server-state";

function HoldBadge({ expiry }: { expiry: string }) {
  const now = useNow();
  return Date.parse(expiry) > now ? <Badge status="Held" /> : null;
}

type ListSettings = Pick<
  Settings,
  | "locale"
  | "currency"
  | "timezone"
  | "travelFee"
  | "timeFormat"
  | "dateFormat"
  | "perKm"
>;

// Built once per kind and settings, not on every render: TanStack Table rebuilds its column
// model whenever it receives a new columns array.
function appointmentColumns(
  kind: "enquiries" | "bookings",
  settings: ListSettings,
): Column<AppointmentListRow>[] {
  const isEnquiry = kind === "enquiries";
  return [
    {
      id: "customer",
      header: "Customer",
      accessorFn: (item) => item.customerName,
      cell: ({ row, getValue }) => (
        <div className="table-identity">
          <Initials name={String(getValue() ?? "Unknown customer")} />
          <div>
            <Link
              className="strong hover:underline"
              href={"/admin/" + kind + "/" + row.original.id}
            >
              {String(getValue() ?? "Unknown customer")}
            </Link>
            <small>{row.original.reference}</small>
          </div>
        </div>
      ),
    },
    {
      id: "services",
      header: "Services",
      accessorFn: (item) =>
        item.lines
          .map(
            (line) =>
              line.name + (line.quantity > 1 ? " × " + line.quantity : ""),
          )
          .join(", "),
      cell: ({ getValue }) => (
        <span className="block max-w-48 truncate" title={String(getValue())}>
          {String(getValue())}
        </span>
      ),
    },
    {
      accessorKey: "day",
      header: "Event date",
      cell: ({ row }) => (
        <>
          {dateLabel(row.original.day, settings)}
          {row.original.start && (
            <small>{timeLabel(row.original.start, settings)}</small>
          )}
        </>
      ),
    },
    {
      id: "estimate",
      header: isEnquiry ? "Estimate" : "Price",
      accessorFn: (item) => priceOf(item) + travelCharge(item, settings),
      cell: ({ row }) =>
        row.original.agreedPrice === undefined
          ? estimateLabel(
              row.original.lines,
              settings,
              travelCharge(row.original, settings),
            )
          : money(
              priceOf(row.original) + travelCharge(row.original, settings),
              settings,
            ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <Badge
            status={
              row.original.status === "Awaiting response"
                ? "Awaiting reply"
                : row.original.status
            }
          />
          {row.original.holdUntil && (
            <HoldBadge expiry={row.original.holdUntil} />
          )}
          {row.original.manualReview && <Badge status="Manual review" />}
        </div>
      ),
    },
    {
      id: "open",
      header: "Next step",
      cell: ({ row }) => (
        <Button asChild variant={isEnquiry && row.original.status === "New" ? "positive" : "neutral"} size="sm">
          <Link
            aria-label={(isEnquiry ? "Manage enquiry " : "View booking ") + row.original.reference}
            href={"/admin/" + kind + "/" + row.original.id}
          >
            {isEnquiry ? "Manage enquiry" : "View booking"} <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      ),
    },
  ];
}

export function AppointmentList(props: {
  workspace?: Workspace;
  kind: "enquiries" | "bookings";
}) {
  const params = useSearchParams();
  const initial = initialAppointmentParams(params);
  return (
    <RenderingProfile id={props.kind}>
      <AppointmentTable
        key={props.kind + JSON.stringify(initial)}
        {...props}
        initial={initial}
      />
    </RenderingProfile>
  );
}

function AppointmentTable({
  workspace,
  kind,
  initial,
}: {
  workspace?: Workspace;
  kind: "enquiries" | "bookings";
  initial: AppointmentParams;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(initial.status);
  const [fromDate, setFromDate] = useState(initial.from);
  const [month, setMonth] = useState(initial.month);
  const [scope, setScope] = useState(initial.scope);
  const [toDate, setToDate] = useState(initial.to);
  const [debounced, setDebounced] = useState("");
  const [sorting, setSorting] = useState<{ id: string; desc: boolean }[]>([]);
  const [pagination, setPagination] = useState({ page: 1, filter: "" });
  const owner = useOwnerScope();
  useEffect(() => {
    if (!owner) return;
    const timer = setTimeout(
      () => setDebounced(search.trim().slice(0, 100)),
      250,
    );
    return () => clearTimeout(timer);
  }, [owner, search]);
  const sort = (sorting[0]?.id ?? "") as AppointmentParams["sort"];
  const direction = sorting[0]?.desc ? "desc" : "asc";
  const filter = JSON.stringify([
    debounced,
    status,
    fromDate,
    toDate,
    month,
    scope,
    sort,
    direction,
  ]);
  const page = pagination.filter === filter ? pagination.page : 1;
  const remote = useQuery({
    ...appointmentListQuery(owner, kind, {
      search: debounced,
      status,
      from: fromDate,
      to: toDate,
      month,
      scope,
      sort,
      direction,
      page,
    }),
    enabled: Boolean(owner),
  });
  const now = useNow(!owner && scope === "upcoming");
  const isEnquiry = kind === "enquiries";
  const rows = useMemo(
    () =>
      (workspace?.[kind] ?? []).flatMap((item): AppointmentListRow[] => {
        const customer = workspace?.customers.find(
          (row) => row.id === item.customerId,
        );
        const matches =
          (!status ||
            (status === "Closed"
              ? ["Accepted", "Declined", "Cancelled"].includes(item.status)
              : item.status === status)) &&
          (!month || item.day.startsWith(month)) &&
          (scope !== "upcoming" ||
            (item.status === "Confirmed" &&
              item.start &&
              Date.parse(item.start) >= now)) &&
          (!["value", "scheduled"].includes(scope) ||
            item.status === "Confirmed" ||
            item.status === "Completed") &&
          (!fromDate || item.day >= fromDate) &&
          (!toDate || item.day <= toDate) &&
          [
            customer?.name,
            customer?.email,
            item.reference,
            ...item.lines.map((line) => line.name),
          ]
            .join(" ")
            .toLowerCase()
            .includes(search.toLowerCase().trim());
        return matches
          ? [{ ...item, customerName: customer?.name ?? "Unknown customer" }]
          : [];
      }),
    [workspace, status, fromDate, toDate, search, kind, month, scope, now],
  );
  const list = owner ? (remote.data?.rows ?? []) : rows;
  const settings = remote.data?.settings ?? workspace?.settings;
  const columns = useMemo(
    () => (settings ? appointmentColumns(kind, settings) : []),
    [kind, settings],
  );
  if (!settings) return <Loading error={remote.error?.message} />;
  return (
    <>
      <PageHeader
        title={isEnquiry ? "Enquiries" : "Bookings"}
        description={
          isEnquiry
            ? "Review booking requests and confirm appointments."
            : "Manage confirmed appointments and booking history."
        }
      >
        {isEnquiry ? (
          <Button variant="outline" asChild>
            <Link href="/book">
              Open enquiry form <ArrowRight />
            </Link>
          </Button>
        ) : (
          <Button asChild>
            <Link href="/admin/bookings/new">
              <Plus /> New booking
            </Link>
          </Button>
        )}
      </PageHeader>
      <nav
        aria-label={isEnquiry ? "Enquiry status" : "Booking status"}
        className="studio-page-tabs"
      >
        {(isEnquiry
          ? [
              ["All enquiries", ""],
              ["New", "?status=New"],
              ["Under review", "?status=Under+review"],
              ["Awaiting reply", "?status=Awaiting+response"],
              ["Approved", "?status=Approved"],
              ["Closed", "?status=Closed"],
            ]
          : [
              ["All bookings", ""],
              ["Upcoming", "?scope=upcoming"],
              ["Completed", "?status=Completed"],
              ["Cancelled", "?status=Cancelled"],
            ]
        ).map(([label, query]) => (
          <Link
            key={label}
            href={"/admin/" + kind + query}
            aria-current={
              (query ? params.toString() === query.slice(1) : !params.size)
                ? "page"
                : undefined
            }
          >
            {label}
          </Link>
        ))}
        <span className="muted small">
          {remote.data?.total ?? rows.length}{" "}
          {isEnquiry ? "enquiries" : "bookings"}
        </span>
      </nav>
      {owner && remote.isError && <ErrorText>{remote.error.message}</ErrorText>}
      <DataTable
        refreshing={remote.isFetching}
        mobileColumns={["customer", "services", "day", "status", "open"]}
        data={list}
        pageSize={owner ? 25 : undefined}
        remote={
          owner
            ? {
                page,
                total: remote.data?.total ?? 0,
                sorting,
                setSorting,
                setPage: (next) => setPagination({ page: next, filter }),
              }
            : undefined
        }
        columns={columns}
        empty={
          isEnquiry
            ? "No enquiries match these filters"
            : "No bookings match these filters"
        }
        controls={
          <>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={isEnquiry ? "Search enquiries" : "Search bookings"}
            />
            <label className="flex items-center gap-1 text-xs muted">
              From{" "}
              <Input
                type="date"
                aria-label="Event date from"
                value={fromDate}
                max={toDate || undefined}
                className="!w-auto"
                onChange={(e) => setFromDate(e.target.value)}
              />
            </label>
            <label className="flex items-center gap-1 text-xs muted">
              To{" "}
              <Input
                type="date"
                aria-label="Event date to"
                value={toDate}
                min={fromDate || undefined}
                className="!w-auto"
                onChange={(e) => setToDate(e.target.value)}
              />
            </label>
            {!isEnquiry && (
              <>
                {month && (
                  <span className="badge green">
                    {dateLabel(month + "-01", settings, {
                      month: "long",
                      year: "numeric",
                    })}
                  </span>
                )}
              </>
            )}
            {(search || scope || month || status || fromDate || toDate) && (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch("");
                  setStatus("");
                  setFromDate("");
                  setToDate("");
                  setMonth("");
                  setScope("");
                  if (params.size) router.replace("/admin/" + kind);
                }}
              >
                Clear filters
              </Button>
            )}
          </>
        }
      />
    </>
  );
}
