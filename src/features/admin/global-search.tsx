"use client";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { AdminPrefetchLink } from "./prefetch";
import {
  ArrowUpRight,
  CalendarCheck,
  Inbox,
  Search,
  UserRound,
} from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { SearchInput } from "@/components/shared";
import type { Workspace } from "@/lib/model";
import { api } from "@/lib/http-client";
import { useOwnerScope } from "./server-state";

const sections = ["Customers", "Bookings", "Enquiries"] as const;
export function GlobalSearch({ workspace }: { workspace?: Workspace }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();
  const owner = useOwnerScope();
  const key = query.toLowerCase().trim().slice(0, 100);
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    if (!key || !owner) return;
    const timer = setTimeout(() => setDebounced(key), 250);
    return () => clearTimeout(timer);
  }, [key, owner]);
  const server = useQuery({
    queryKey: ["admin", owner, "search", debounced] as const,
    queryFn: ({ signal }) =>
      api<
        {
          title: string;
          detail: string;
          href: string;
          section: (typeof sections)[number];
        }[]
      >("/api/admin/search", {
        method: "POST",
        body: JSON.stringify({ term: debounced }),
        signal,
      }),
    enabled: Boolean(owner && open && key && key === debounced),
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  });
  const check = (text: string) => text.toLowerCase().includes(key);
  const customers = new Map(
    workspace?.customers.map((customer) => [customer.id, customer]),
  );
  const results = owner
    ? (key === debounced ? (server.data ?? []) : []).map((row) => ({
        ...row,
        icon: {
          Customers: UserRound,
          Bookings: CalendarCheck,
          Enquiries: Inbox,
        }[row.section],
      }))
    : key && workspace
      ? [
          ...workspace.customers
            .filter((row) => check([row.name, row.email, row.phone].join(" ")))
            .slice(0, 5)
            .map((row) => ({
              title: row.name,
              detail: row.email,
              href: "/admin/customers/" + row.id,
              section: "Customers",
              icon: UserRound,
            })),
          ...(["bookings", "enquiries"] as const).flatMap((kind) => {
            const section = kind === "bookings" ? "Bookings" : "Enquiries";
            const Icon = kind === "bookings" ? CalendarCheck : Inbox;
            return workspace[kind]
              .flatMap((row) => {
                const name =
                  customers.get(row.customerId)?.name ?? row.reference;
                const search = [
                  name,
                  row.reference,
                  row.status,
                  ...row.lines.map((line) => line.name),
                ].join(" ");
                return check(search)
                  ? [
                      {
                        title: name,
                        detail:
                          row.reference +
                          " · " +
                          (row.lines[0]?.name ?? row.status),
                        href: "/admin/" + kind + "/" + row.id,
                        section,
                        icon: Icon,
                      },
                    ]
                  : [];
              })
              .slice(0, 5);
          }),
        ]
      : [];
  return (
    <>
      <button
        type="button"
        className="global-search-trigger"
        aria-label="Search workspace"
        onClick={() => setOpen(true)}
      >
        <Search size={16} />
        <span>Search customers, bookings, enquiries…</span>
      </button>
      <Dialog open={open} onChange={setOpen} title="Search workspace">
        <form
          className="global-search-body"
          onSubmit={(event) => {
            event.preventDefault();
            if (results[0]) {
              setOpen(false);
              router.push(results[0].href);
            }
          }}
        >
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search customers, bookings, enquiries"
          />
          <div className="global-search-results" aria-live="polite">
            {!key ? (
              <p className="muted small p-2">
                Search by name, email, service or booking reference.
              </p>
            ) : owner && (key !== debounced || server.isPending) ? (
              <p className="muted small p-2">Searching…</p>
            ) : owner && server.isError ? (
              <p className="muted small p-2">{server.error.message}</p>
            ) : !results.length ? (
              <p className="muted small p-2">No matching records.</p>
            ) : (
              sections.map((section) => {
                const matches = results.filter(
                  (result) => result.section === section,
                );
                if (!matches.length) return null;
                return (
                  <section key={section}>
                    <h3>{section}</h3>
                    {matches.map(({ title, detail, href, icon: Icon }) => (
                      <AdminPrefetchLink
                        key={href}
                        href={href}
                        onClick={() => setOpen(false)}
                      >
                        <Icon size={16} />
                        <span>
                          <strong>{title}</strong>
                          <small>{detail}</small>
                        </span>
                        <ArrowUpRight size={13} />
                      </AdminPrefetchLink>
                    ))}
                  </section>
                );
              })
            )}
          </div>
        </form>
      </Dialog>
    </>
  );
}
