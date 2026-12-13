"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AdminPrefetchLink as Link } from "./prefetch";
import { useRouter } from "next/navigation";
import { ArrowRight, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Confirm,
  Duration,
  Empty,
  ErrorText,
  Field,
  Input,
  Initials,
  Media,
  Loading,
  PageHeader,
  SearchInput,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { contactSchema, readPhoto } from "@/lib/commands";
import {
  money,
  servicePrice,
  uid,
  type Customer,
  type Service,
  type Workspace,
} from "@/lib/model";
import { commit } from "@/lib/repository";
import { dateLabel, dayOf } from "@/lib/time";
import { DataTable, type Column } from "./data-table";
import {
  directoryQuery,
  type CustomerListRow,
  type ServiceListRow,
  type DirectoryKind,
  type DirectoryParams,
} from "./directory-query";
import {
  usePendingRecords,
  overlayPendingRows,
  useRecordMutation,
} from "./record-mutation";
import { useOwnerScope } from "./server-state";

function useRemoteDirectory<T extends DirectoryKind>(
  kind: T,
  search: string,
  filter: DirectoryParams["filter"],
) {
  const owner = useOwnerScope();
  const [debounced, setDebounced] = useState("");
  const [sorting, setSorting] = useState<{ id: string; desc: boolean }[]>([]);
  const [pagination, setPagination] = useState({ key: "", page: 1 });
  useEffect(() => {
    if (!owner) return;
    const timer = setTimeout(
      () => setDebounced(search.trim().slice(0, 100)),
      250,
    );
    return () => clearTimeout(timer);
  }, [owner, search]);
  const sort = (sorting[0]?.id ?? "") as DirectoryParams["sort"];
  const direction = sorting[0]?.desc ? "desc" : "asc";
  const key = JSON.stringify([debounced, filter, sort, direction]);
  const page = pagination.key === key ? pagination.page : 1;
  const query = useQuery({
    ...directoryQuery(owner, kind, {
      search: debounced,
      filter,
      page,
      sort,
      direction,
    }),
    enabled: Boolean(owner),
  });
  return {
    query,
    remote: owner
      ? {
          page,
          total: query.data?.total ?? 0,
          sorting,
          setSorting,
          setPage: (next: number) => setPagination({ key, page: next }),
        }
      : undefined,
  };
}

export function Customers({ workspace }: { workspace?: Workspace }) {
  const pending = usePendingRecords("customers");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"" | "upcoming" | "none">("");
  const { query, remote } = useRemoteDirectory("customers", search, filter);
  const [today] = useState(() =>
    dayOf(Date.now(), workspace?.settings.timezone ?? "Australia/Sydney"),
  );
  const history = (id: string) =>
    workspace?.bookings.filter((item) => item.customerId === id) ?? [];
  const next = (id: string) =>
    history(id)
      .filter((item) => item.status === "Confirmed" && item.day >= today)
      .sort((a, b) => a.day.localeCompare(b.day))[0];
  const last = (id: string) =>
    history(id)
      .filter((item) => item.status === "Completed")
      .sort((a, b) => b.day.localeCompare(a.day))[0];
  const local = (workspace?.customers ?? []).filter(
    (customer) =>
      [customer.name, customer.email, customer.phone].some((value) =>
        value.toLowerCase().includes(search.trim().toLowerCase()),
      ) &&
      (!filter || Boolean(next(customer.id)) === (filter === "upcoming")),
  );
  const settings = query.data?.settings ?? workspace?.settings;
  if (!settings) return <Loading error={query.error?.message} />;
  const rows = remote
    ? overlayPendingRows<CustomerListRow>(
        query.data?.rows ?? [],
        pending,
        !search && !filter && remote.page === 1,
      )
    : local.map((customer) => ({
        ...customer,
        total: history(customer.id).length,
        last: last(customer.id)?.day,
        next: next(customer.id)?.day,
      }));
  const columns: Column<CustomerListRow>[] = [
    {
      accessorKey: "name",
      header: "Customer",
      cell: ({ row }) => (
        <Link
          className="table-identity strong hover:underline"
          href={"/admin/customers/" + row.original.id}
        >
          <Initials name={row.original.name} />
          {row.original.name}
        </Link>
      ),
    },
    {
      id: "contact",
      header: "Contact",
      cell: ({ row }) => row.original.email || row.original.phone,
    },
    {
      id: "total",
      header: "Bookings",
      accessorKey: "total",
    },
    {
      id: "last",
      header: "Last appointment",
      accessorKey: "last",
      cell: ({ getValue }) =>
        getValue() ? dateLabel(String(getValue()), settings) : "None",
    },
    {
      id: "next",
      header: "Upcoming appointment",
      accessorKey: "next",
      cell: ({ getValue }) =>
        getValue() ? dateLabel(String(getValue()), settings) : "None",
    },
    {
      id: "open",
      header: "Open",
      cell: ({ row }) => (
        <Button variant="ghost" size="icon" asChild>
          <Link
            href={"/admin/customers/" + row.original.id}
            aria-label={"Open " + row.original.name}
          >
            <ArrowRight />
          </Link>
        </Button>
      ),
    },
  ];
  return (
    <>
      <PageHeader
        title="Customers"
        description="Contact details, preferences and appointment history."
      >
        <Button asChild>
          <Link href="/admin/customers/new">
            <Plus /> Add customer
          </Link>
        </Button>
      </PageHeader>
      {query.isError && <ErrorText>{query.error.message}</ErrorText>}
      <DataTable
        refreshing={query.isFetching}
        mobileColumns={["name", "contact", "total", "next", "open"]}
        data={rows}
        columns={columns}
        remote={remote}
        pageSize={remote ? 25 : undefined}
        controls={
          <>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search customers"
            />
            <select
              aria-label="Filter customers"
              className="input"
              value={filter}
              onChange={(e) => setFilter(e.target.value as typeof filter)}
            >
              <option value="">All customers</option>
              <option value="upcoming">Upcoming appointment</option>
              <option value="none">No upcoming appointment</option>
            </select>
          </>
        }
      />
    </>
  );
}
export function CustomerEditor({
  workspace,
  item,
  draft,
}: {
  workspace: Workspace;
  item?: Customer;
  draft?: Customer;
}) {
  const router = useRouter();
  const owner = useOwnerScope();
  const mutation = useRecordMutation("customers");
  const saving = useRef(false);
  const [values, setValues] = useState(
    () =>
      draft ??
      item ?? {
        id: uid(),
        name: "",
        email: "",
        phone: "",
        preferences: "",
        requirements: "",
        notes: "",
      },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [remove, setRemove] = useState(false);
  const bookings = workspace.bookings.filter(
    (row) => row.customerId === values.id,
  );
  const enquiries = workspace.enquiries.filter(
    (row) => row.customerId === values.id,
  );
  async function save(erase = false) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    let queued = false;
    try {
      if (owner) {
        const record = erase
          ? values
          : {
              ...values,
              ...contactSchema.parse({ ...values, email: values.email.trim() }),
            };
        queued = true;
        mutation.mutate({
          kind: "customers",
          requestId: crypto.randomUUID(),
          record,
          previous: item ?? null,
          remove: erase,
        });
        router.push("/admin/customers");
        return;
      }
      if (erase)
        await commit((latest) => {
          if (
            [...latest.enquiries, ...latest.bookings].some(
              (row) => row.customerId === values.id,
            )
          )
            throw new Error(
              "This customer has booking history and cannot be removed here.",
            );
          latest.customers = latest.customers.filter(
            (row) => row.id !== values.id,
          );
        });
      else {
        const parsed = contactSchema.safeParse({
          ...values,
          email: values.email.trim(),
        });
        if (!parsed.success) throw new Error(parsed.error.issues[0].message);
        await commit((latest) => {
          if (
            latest.customers.some(
              (row) =>
                row.id !== values.id &&
                row.email.toLowerCase() === parsed.data.email.toLowerCase(),
            )
          )
            throw new Error("Another customer uses that email address.");
          const record = { ...values, ...parsed.data };
          const row = latest.customers.find((row) => row.id === values.id);
          if (row) Object.assign(row, record);
          else latest.customers.unshift(record);
        });
      }
      toast.success(erase ? "Customer removed" : "Customer saved");
      router.push(erase ? "/admin/customers" : "/admin/customers/" + values.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "The customer could not be saved.",
      );
    } finally {
      if (!queued) {
        saving.current = false;
        setBusy(false);
      }
    }
  }
  return (
    <>
      <PageHeader
        title={item?.name ?? "Add customer"}
        description={
          item
            ? "Manage this customer’s contact information and appointment history."
            : "Create a customer record for a future appointment."
        }
      >
        {item && (
          <Button variant="outline" asChild>
            <Link href={"/admin/bookings/new?customer=" + item.id}>
              <Plus /> New booking
            </Link>
          </Button>
        )}
        <Button variant="positive" disabled={busy} onClick={() => save()}>
          Save customer
        </Button>
      </PageHeader>
      <ErrorText>{error}</ErrorText>
      <div className={item ? "detail-grid mt-3" : "mt-3"}>
        <div className="surface">
          <section className="form-section">
            <h2>Contact information</h2>
            <div className="form-grid">
              {(
                [
                  { key: "name", label: "Full name" },
                  { key: "email", label: "Email" },
                  { key: "phone", label: "Phone" },
                ] as const
              ).map(({ key, label }) => (
                <Field label={label} key={key}>
                  <Input
                    value={values[key]}
                    onChange={(e) =>
                      setValues((current) => ({
                        ...current,
                        [key]: e.target.value,
                      }))
                    }
                  />
                </Field>
              ))}
            </div>
          </section>
          <section className="form-section">
            <h2>Preferences and private notes</h2>
            <div className="stack">
              {(["preferences", "requirements", "notes"] as const).map(
                (key, i) => (
                  <Field
                    key={key}
                    label={
                      ["Preferences", "Special requirements", "Private notes"][
                        i
                      ]
                    }
                  >
                    <textarea
                      value={values[key]}
                      onChange={(e) =>
                        setValues((current) => ({
                          ...current,
                          [key]: e.target.value,
                        }))
                      }
                    />
                  </Field>
                ),
              )}
            </div>
          </section>
          {item && !bookings.length && !enquiries.length && (
            <section className="form-section">
              <Button variant="outline" onClick={() => setRemove(true)}>
                Remove customer
              </Button>
            </section>
          )}
        </div>
        {item && (
          <section className="surface">
            <div className="panel-heading">
              <h2>Appointment history</h2>
            </div>
            {[...bookings, ...enquiries].length ? (
              [...bookings, ...enquiries]
                .sort((a, b) => b.day.localeCompare(a.day))
                .map((record) => (
                  <Link
                    key={record.id}
                    href={
                      "/admin/" +
                      (bookings.some((x) => x.id === record.id)
                        ? "bookings/"
                        : "enquiries/") +
                      record.id
                    }
                    className="flex items-center justify-between gap-2 border-b border-border last:border-0 p-3 hover:bg-neutral-50"
                  >
                    <div>
                      <strong>
                        {record.lines.map((line) => line.name).join(", ")}
                      </strong>
                      <p className="muted small">
                        {dateLabel(record.day, workspace.settings)}
                      </p>
                    </div>
                    <Badge status={record.status} />
                  </Link>
                ))
            ) : (
              <Empty title="No appointments yet" />
            )}
          </section>
        )}
      </div>
      {remove && (
        <Confirm
          title="Remove customer"
          busy={busy}
          onClose={() => setRemove(false)}
          onConfirm={() => save(true)}
        >
          Remove this contact from the customer directory.
          <ErrorText>{error}</ErrorText>
        </Confirm>
      )}
    </>
  );
}
export function Services({ workspace }: { workspace?: Workspace }) {
  const pending = usePendingRecords("services");
  const [search, setSearch] = useState("");
  const [active, setActive] = useState<"" | "Active" | "Inactive">("");
  const { query, remote } = useRemoteDirectory("services", search, active);
  const settings = query.data?.settings ?? workspace?.settings;
  if (!settings) return <Loading error={query.error?.message} />;
  const local = (workspace?.services ?? []).filter(
    (row) =>
      (row.name + " " + row.category)
        .toLowerCase()
        .includes(search.toLowerCase().trim()) &&
      (!active || row.active === (active === "Active")),
  );
  const rows = remote
    ? overlayPendingRows<ServiceListRow>(
        query.data?.rows ?? [],
        pending,
        !search && !active && remote.page === 1,
      )
    : local;
  const columns: Column<ServiceListRow>[] = [
    {
      accessorKey: "name",
      header: "Service",
      cell: ({ row }) => (
        <Link
          className="strong hover:underline"
          href={"/admin/services/" + row.original.id}
        >
          {row.original.name}
          {row.original.pendingRequest && (
            <span className="muted small ml-2" role="status">
              Saving...
            </span>
          )}
        </Link>
      ),
    },
    {
      accessorKey: "minutes",
      header: "Duration",
      cell: ({ row }) => <Duration value={row.original.minutes} />,
    },
    {
      accessorKey: "price",
      header: "Price",
      cell: ({ row }) => servicePrice(row.original, settings),
    },
    {
      accessorKey: "active",
      header: "Status",
      cell: ({ row }) => (
        <Badge status={row.original.active ? "Active" : "Inactive"} />
      ),
    },
    {
      id: "open",
      header: "Open",
      cell: ({ row }) => (
        <Button size="icon" variant="ghost" asChild>
          <Link
            aria-label={"Edit " + row.original.name}
            href={"/admin/services/" + row.original.id}
          >
            <ArrowRight />
          </Link>
        </Button>
      ),
    },
  ];
  return (
    <>
      <PageHeader
        title="Services"
        description="Manage the services shown on your website and enquiry form."
      >
        <Button asChild>
          <Link href="/admin/services/new">
            <Plus /> Add service
          </Link>
        </Button>
      </PageHeader>
      {query.isError && <ErrorText>{query.error.message}</ErrorText>}
      <DataTable<ServiceListRow>
        refreshing={query.isFetching}
        mobileColumns={["name", "price", "minutes", "active", "open"]}
        data={rows}
        columns={columns}
        remote={remote}
        pageSize={remote ? 25 : undefined}
        controls={
          <>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search services"
            />
            <select
              className="input"
              aria-label="Service status"
              value={active}
              onChange={(e) => setActive(e.target.value as typeof active)}
            >
              <option value="">All statuses</option>
              <option>Active</option>
              <option>Inactive</option>
            </select>
          </>
        }
      />
    </>
  );
}
export function ServiceEditor({
  workspace,
  item,
  draft,
}: {
  workspace: Pick<Workspace, "settings">;
  item?: Service;
  draft?: Service;
}) {
  const router = useRouter();
  const owner = useOwnerScope();
  const mutation = useRecordMutation("services");
  const saving = useRef(false);
  const [values, setValues] = useState<Service>(
    () =>
      draft ??
      item ?? {
        id: uid(),
        name: "",
        description: "",
        category: "Makeup",
        minutes: 60,
        price: 0,
        pricing: "Fixed",
        locations: "Hybrid",
        max: 1,
        prep: 0,
        active: true,
        bridal: false,
      },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = (part: Partial<Service>) =>
    setValues((current) => ({ ...current, ...part }));
  async function save() {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    let queued = false;
    try {
      if (
        !values.name.trim() ||
        !values.category.trim() ||
        !Number.isInteger(values.minutes) ||
        values.minutes < 5 ||
        values.minutes > 1440 ||
        !Number.isInteger(values.max) ||
        values.max < 1 ||
        values.max > 30 ||
        values.prep < 0 ||
        values.price < 0
      )
        throw new Error(
          "Enter a name, category, valid duration, quantity and price.",
        );
      if (owner) {
        queued = true;
        mutation.mutate({
          kind: "services",
          requestId: crypto.randomUUID(),
          record: values,
          previous: item ?? null,
          remove: false,
        });
        router.push("/admin/services");
        return;
      }
      await commit((latest) => {
        const old = latest.services.find((row) => row.id === values.id);
        const record = {
          ...values,
          name: values.name.trim(),
          category: values.category.trim(),
        };
        if (old) Object.assign(old, record);
        else latest.services.push(record);
      });
      toast.success("Service saved");
      router.push("/admin/services");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "The service could not be saved.",
      );
    } finally {
      if (!queued) {
        saving.current = false;
        setBusy(false);
      }
    }
  }
  return (
    <>
      <PageHeader
        title={item?.name ?? "Add service"}
        description="Set the appointment details and how pricing appears publicly."
      >
        <Button variant="positive" disabled={busy} onClick={save}>
          Save service
        </Button>
      </PageHeader>
      <ErrorText>{error}</ErrorText>
      <div className="surface mt-3">
        <section className="form-section">
          <h2>Service details</h2>
          <div className="form-grid">
            <Field label="Service name">
              <Input
                value={values.name}
                onChange={(e) => change({ name: e.target.value })}
              />
            </Field>
            <div className="wide">
              <Field label="Description">
                <textarea
                  value={values.description}
                  onChange={(e) => change({ description: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Price type">
              <select
                value={values.pricing}
                onChange={(e) =>
                  change({ pricing: e.target.value as Service["pricing"] })
                }
              >
                <option>Fixed</option>
                <option>Starting from</option>
                <option>Custom quote</option>
              </select>
            </Field>
            <Field
              label={"Price (" + workspace.settings.currency + ")"}
              hint={money(values.price, workspace.settings)}
            >
              <Input
                type="number"
                min={0}
                step="0.01"
                value={values.price / 100}
                onChange={(e) =>
                  change({ price: Math.round(Number(e.target.value) * 100) })
                }
              />
            </Field>
            <Field label="Service duration (minutes)">
              <Input
                type="number"
                min={5}
                max={1440}
                value={values.minutes}
                onChange={(event) =>
                  change({ minutes: event.target.valueAsNumber })
                }
              />
            </Field>
            <Field label="Supported locations">
              <select
                value={values.locations}
                onChange={(e) =>
                  change({ locations: e.target.value as Service["locations"] })
                }
              >
                <option value="Hybrid">Salon and mobile</option>
                <option>Salon</option>
                <option>Mobile</option>
              </select>
            </Field>
            <label className="check">
              <input
                type="checkbox"
                checked={values.active}
                onChange={(e) => change({ active: e.target.checked })}
              />
              Active on the website
            </label>
          </div>
          <details className="studio-disclosure mt-4">
            <summary>Additional settings</summary>
            <div className="form-grid">
              <Field label="Category">
                <Input
                  value={values.category}
                  onChange={(e) => change({ category: e.target.value })}
                />
              </Field>
              <Field label="Extra preparation (minutes)">
                <Input
                  type="number"
                  min={0}
                  value={values.prep}
                  onChange={(event) =>
                    change({ prep: Number(event.target.value) })
                  }
                />
              </Field>
              <Field label="Maximum quantity">
                <Input
                  type="number"
                  min={1}
                  max={30}
                  value={values.max}
                  onChange={(event) =>
                    change({ max: Number(event.target.value) })
                  }
                />
              </Field>
              <label className="check">
                <input
                  type="checkbox"
                  checked={values.bridal}
                  onChange={(e) => change({ bridal: e.target.checked })}
                />
                Ask for a ready-by time
              </label>
            </div>
          </details>
        </section>
        <section className="form-section">
          <h2>Service image</h2>
          <Field label="Upload an optional image">
            <Input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file)
                  try {
                    change({ image: await readPhoto(file) });
                  } catch (err) {
                    setError(String(err));
                  }
              }}
            />
          </Field>
          {values.image && (
            <div className="flex items-center gap-2 mt-3">
              <Media
                src={values.image}
                alt=""
                className="size-20 rounded-lg object-cover"
              />
              <Button
                variant="outline"
                onClick={() => change({ image: undefined })}
              >
                Remove image
              </Button>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
