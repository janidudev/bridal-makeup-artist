"use client";
import { useEffect, useEffectEvent, useImperativeHandle, useRef, useState, type Ref } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, ErrorText } from "@/components/shared";
import { api } from "@/lib/http-client";
import {
  commit,
  markLegacyWorkspaceStale,
  useWorkspace,
} from "@/lib/repository";
import { publishStudioChanges, useStudioMode } from "@/lib/query-provider";
import {
  applyQuoteCommand,
  quoteCommandSchema,
  type QuoteCommand,
} from "@/lib/quote-commands";
import {
  paymentSummary,
  quoteScopeSchema,
  quoteTotal,
  type QuoteScope,
} from "@/lib/quote-state";
import {
  money,
  travelCharge,
  uid,
  type Appointment,
  type Settings,
} from "@/lib/model";
import { clockOf, dayOf, instant, dateLabel } from "@/lib/time";
import { useOwnerScope } from "./server-state";
import type { AppointmentDetail } from "./appointment-query";
import { ownerQuoteQuery, type OwnerQuote } from "./queries";
import { privateSessionVersion } from "@/lib/private-session";

type QuoteDraftLine = Omit<QuoteScope["lines"][number], "quantity" | "rate"> & {
  quantity: number | "";
  rate: number | "";
};
type QuoteDraft = Omit<QuoteScope, "lines" | "deposit"> & {
  lines: QuoteDraftLine[];
  deposit: number | "";
};

function draftNumber(input: HTMLInputElement, multiplier = 1) {
  const value = input.valueAsNumber * multiplier;
  if (!Number.isFinite(value)) return "";
  return multiplier === 1 ? value : Math.round(value);
}

function draftLineTotal({ quantity, rate }: QuoteDraftLine) {
  return quantity === "" || rate === "" ? null : quantity * rate;
}

function initialScope(item: Appointment, settings: Settings): QuoteScope {
  const lines: QuoteScope["lines"] = item.lines.map((line) => ({
    id: uid(),
    kind: "Service",
    name: line.name,
    quantity: line.quantity,
    rate: line.price,
    serviceId: line.serviceId,
    minutes: line.minutes,
    prep: line.prep,
  }));
  const travel = travelCharge(item, settings);
  if (travel)
    lines.push({
      id: uid(),
      kind: "Charge",
      name: "Travel",
      quantity: 1,
      rate: travel,
      minutes: 0,
      prep: 0,
    });
  return {
    day: item.day,
    location: item.location,
    address: { ...item.address },
    start: item.start,
    readyBy: item.readyBy,
    lines,
    depositRequired: false,
    deposit: 0,
    balanceDue: item.day,
    terms: "",
  };
}
export function QuotePanel({
  enquiryId,
  appointment,
  settings,
  initialQuote,
  initialQuoteUpdatedAt,
  manageRef,
  recipient,
  blocked,
  startEditing,
  requestedAction,
  onRequestedAction,
  beginMutation,
  endMutation,
}: {
  enquiryId?: string;
  appointment: Appointment;
  settings: Settings;
  initialQuote?: OwnerQuote;
  initialQuoteUpdatedAt?: number;
  manageRef?: Ref<(action: "edit" | "send" | "confirm") => void>;
  recipient?: string;
  blocked?: boolean;
  startEditing?: boolean;
  requestedAction?: "edit" | "send" | "confirm";
  onRequestedAction?: () => void;
  beginMutation?: () => boolean;
  endMutation?: () => void;
}) {
  const mode = useStudioMode();
  const owner = useOwnerScope();
  const client = useQueryClient();
  const demo = useWorkspace("admin", mode === "demo");
  const options = ownerQuoteQuery(owner, enquiryId);
  const key = options.queryKey;
  const query = useQuery({
    ...options,
    initialData: initialQuote,
    initialDataUpdatedAt: initialQuoteUpdatedAt,
    enabled: mode === "neon" && Boolean(enquiryId),
  });
  const inFlight = useRef(false);
  const lastRequest = useRef<{ signature: string; id: string } | undefined>(
    undefined,
  );
  const [editing, setEditing] = useState<QuoteDraft | undefined>(() =>
    startEditing ? initialScope(appointment, settings) : undefined,
  );
  const [base, setBase] = useState<string>();
  const actionRevision = useRef<string | null>(appointment.activity.at(-1)?.id ?? null);
  const [error, setError] = useState("");
  const [sendOpen, setSendOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (startEditing) section.current?.focus();
  }, [startEditing]);
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(() =>
    dayOf(Date.now(), settings.timezone),
  );
  const [paymentNote, setPaymentNote] = useState("");
  const mutation = useMutation({
    mutationFn: async (command: QuoteCommand): Promise<OwnerQuote> => {
      const parsed = quoteCommandSchema.parse(command);
      if (mode === "neon")
        return api<OwnerQuote>("/api/admin/quotes/" + enquiryId, {
          method: "POST",
          body: JSON.stringify(parsed),
        });
      return commit((workspace) => {
        applyQuoteCommand(workspace, enquiryId!, parsed);
        return {
          source: workspace.enquiries.find((row) => row.id === enquiryId)!,
          bookingId: workspace.bookings.find(
            (row) => row.enquiryId === enquiryId,
          )?.id,
        };
      });
    },
    onMutate: () => privateSessionVersion(),
    onSuccess: (saved, command, session) => {
      if (session !== privateSessionVersion()) return;
      client.setQueryData(key, saved);
      if (command.action === "confirm") {
        if (mode === "neon") markLegacyWorkspaceStale();
        publishStudioChanges(["enquiries", "bookings", "notifications"]);
        if (mode === "neon") void client.invalidateQueries({
          queryKey: ["admin", owner, "customers", "record", saved.source.customerId],
        });
      } else if (mode === "neon") {
        markLegacyWorkspaceStale();
        const detailKey = ["admin", owner, "enquiries", "detail", enquiryId];
        client.setQueriesData<AppointmentDetail>({ queryKey: detailKey }, (data) => {
          if (!data?.item || !data.item.activity.every(({ id }, index) => saved.source.activity[index]?.id === id)) return data;
          return { ...data, item: saved.source };
        });
        void client.invalidateQueries({ queryKey: detailKey });
        publishStudioChanges(["quotes"], { otherTabsOnly: true });
      }
    },
  });
  const source =
    mode === "neon"
      ? query.data?.source
      : demo.workspace?.enquiries.find((row) => row.id === enquiryId);
  const bookingId =
    mode === "neon"
      ? query.data?.bookingId
      : demo.workspace?.bookings.find((row) => row.enquiryId === enquiryId)?.id;
  const state = source?.quote;
  const current = state?.versions.at(-1);
  const closed = source?.status === "Declined" || source?.status === "Cancelled";
  const summary = state ? paymentSummary(state) : undefined;
  const draftTotal = editing?.lines.reduce<number | null>((total, line) => {
    const lineTotal = draftLineTotal(line);
    return total === null || lineTotal === null ? null : total + lineTotal;
  }, 0);
  async function run(command: QuoteCommand) {
    if (inFlight.current || blocked || (beginMutation && !beginMutation())) return;
    inFlight.current = true;
    if (command.action === "save" || command.action === "share" || command.action === "confirm")
      command = { ...command, expectedActivity: actionRevision.current };
    const signature = JSON.stringify({ ...command, requestId: undefined });
    if (lastRequest.current?.signature !== signature)
      lastRequest.current = { signature, id: command.requestId };
    command = { ...command, requestId: lastRequest.current.id };
    setError("");
    try {
      await mutation.mutateAsync(command);
      lastRequest.current = undefined;
      setEditing(undefined);
      setSendOpen(false);
      setConfirmOpen(false);
      setAmount("");
      setPaymentNote("");
      toast.success(
        command.action === "save"
          ? "Quote draft saved"
          : command.action === "share"
            ? mode === "neon" ? "Quotation shared" : "Private quotation link ready"
            : command.action === "payment"
              ? "Payment recorded"
              : "Wedding confirmed",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The quote could not be updated. Retry to use the same request.",
      );
    } finally {
      inFlight.current = false;
      endMutation?.();
    }
  }
  const change = (patch: Partial<QuoteDraft>) => {
    setError("");
    setEditing((value) => value && { ...value, ...patch });
  };
  function openQuote(action: "edit" | "send" | "confirm") {
    if (!source || closed || bookingId || blocked || inFlight.current) return;
    setError("");
    if (editing && action !== "edit") {
      setError("Save or discard your quotation changes first.");
      section.current?.focus();
      return;
    }
    if (editing) { section.current?.focus(); return; }
    actionRevision.current = source.activity.at(-1)?.id ?? null;
    if (action === "send" && current?.state === "Draft") {
      setSendOpen(true);
      return;
    }
    if (action === "confirm") {
      if (current?.state === "Accepted" && summary?.depositRemaining === 0)
        setConfirmOpen(true);
      return;
    }
    setBase(current?.id);
    setEditing(current ? structuredClone(current.scope) : initialScope(appointment, settings));
    section.current?.scrollIntoView({ block: "start" });
    section.current?.focus({ preventScroll: true });
  }
  useImperativeHandle(manageRef, () => openQuote);
  const handleRequestedAction = useEffectEvent((action: "edit" | "send" | "confirm") => {
    openQuote(action);
    onRequestedAction?.();
  });
  useEffect(() => {
    if (!requestedAction || !source || blocked) return;
    const frame = requestAnimationFrame(() => handleRequestedAction(requestedAction));
    return () => cancelAnimationFrame(frame);
  }, [requestedAction, source, blocked]);
  if (!enquiryId) return null;
  return (
    <section className="surface mt-4 scroll-mt-24" aria-label="Quotation" ref={section} tabIndex={-1}>
      <div className="panel-heading flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2>Quotation</h2>
          <p className="muted small">
            One quote for the wedding and everyone receiving services.
          </p>
        </div>
        {!editing && !bookingId && source && !closed && !manageRef && (
          <Button
            variant={current ? "commercial" : "default"}
            disabled={mutation.isPending || blocked}
            onClick={() => openQuote("edit")}
          >
            {!current
              ? "Create quotation"
              : current.state === "Draft"
                ? "Edit quotation"
                : "Create new version"}
          </Button>
        )}
      </div>
      <div className="form-section stack">
        <ErrorText>{error || query.error?.message}</ErrorText>
        {editing ? (
          <>
            <div className="form-grid">
              <Field label="Wedding date">
                <Input
                  type="date"
                  value={editing.day}
                  onChange={(e) => change({ day: e.target.value })}
                />
              </Field>
              <Field label="Ready by">
                <Input
                  type="time"
                  value={
                    editing.readyBy
                      ? clockOf(editing.readyBy, settings.timezone)
                      : ""
                  }
                  onChange={(e) => {
                    const value = e.target.value
                      ? instant(editing.day, e.target.value, settings.timezone)
                      : undefined;
                    if (e.target.value && !value) {
                      setError("Choose a valid local ready-by time.");
                      return;
                    }
                    change({ readyBy: value });
                  }}
                />
              </Field>
              <Field label="Venue">
                <Input
                  value={editing.address.venue}
                  onChange={(e) =>
                    change({
                      address: { ...editing.address, venue: e.target.value },
                    })
                  }
                />
              </Field>
              <Field label="Venue address">
                <Input
                  value={editing.address.street}
                  onChange={(e) =>
                    change({
                      address: { ...editing.address, street: e.target.value },
                    })
                  }
                />
              </Field>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="text-left p-2">Included</th>
                    <th className="text-left p-2">Quantity</th>
                    <th className="text-left p-2">Rate</th>
                    <th className="text-right p-2">Total</th>
                    <th>
                      <span className="sr-only">Remove</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {editing.lines.map((line, index) => (
                    <tr key={line.id}>
                      <td className="p-2 min-w-48">
                        <Input
                          aria-label={"Line " + (index + 1) + " description"}
                          value={line.name}
                          onChange={(e) =>
                            change({
                              lines: editing.lines.map((row) =>
                                row.id === line.id
                                  ? { ...row, name: e.target.value }
                                  : row,
                              ),
                            })
                          }
                        />
                      </td>
                      <td className="p-2 min-w-24">
                        <Input
                          type="number"
                          min={1}
                          max={100}
                          aria-label={"Line " + (index + 1) + " quantity"}
                          value={line.quantity}
                          onChange={(e) =>
                            change({
                              lines: editing.lines.map((row) =>
                                row.id === line.id
                                  ? { ...row, quantity: draftNumber(e.target) }
                                  : row,
                              ),
                            })
                          }
                        />
                      </td>
                      <td className="p-2 min-w-32">
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          aria-label={"Line " + (index + 1) + " rate"}
                          value={line.rate === "" ? "" : line.rate / 100}
                          onChange={(e) =>
                            change({
                              lines: editing.lines.map((row) =>
                                row.id === line.id
                                  ? {
                                      ...row,
                                      rate: draftNumber(e.target, 100),
                                    }
                                  : row,
                              ),
                            })
                          }
                        />
                      </td>
                      <td className="p-2 text-right whitespace-nowrap">
                        {line.quantity === "" || line.rate === ""
                          ? "—"
                          : money(line.quantity * line.rate, settings)}
                      </td>
                      <td>
                        <Button
                          variant="ghost"
                          aria-label={"Remove quote line " + (index + 1)}
                          onClick={() =>
                            change({
                              lines: editing.lines.filter(
                                (row) => row.id !== line.id,
                              ),
                            })
                          }
                        >
                          Remove
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button
              variant="outline"
              className="self-start"
              onClick={() =>
                change({
                  lines: [
                    ...editing.lines,
                    {
                      id: uid(),
                      kind: "Charge",
                      name: "Custom charge",
                      quantity: 1,
                      rate: 0,
                      minutes: 0,
                      prep: 0,
                    },
                  ],
                })
              }
            >
              Add custom charge
            </Button>
            <strong className="text-right">
              Quote total{" "}
              {draftTotal == null ? "—" : money(draftTotal, settings)}
            </strong>
            <label className="check">
              <input
                type="checkbox"
                checked={editing.depositRequired}
                onChange={(e) =>
                  change({
                    depositRequired: e.target.checked,
                    deposit: e.target.checked ? editing.deposit : 0,
                  })
                }
              />
              Deposit required
            </label>
            <div className="form-grid">
              {editing.depositRequired && (
                <Field label="Deposit amount">
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={editing.deposit === "" ? "" : editing.deposit / 100}
                    onChange={(e) =>
                      change({
                        deposit: draftNumber(e.target, 100),
                      })
                    }
                  />
                </Field>
              )}
              <Field label="Balance due date">
                <Input
                  type="date"
                  value={editing.balanceDue}
                  onChange={(e) => change({ balanceDue: e.target.value })}
                />
              </Field>
              <Field label="Inclusions and payment instructions">
                <textarea
                  value={editing.terms}
                  onChange={(e) => change({ terms: e.target.value })}
                />
              </Field>
            </div>
            <div className="flex gap-2">
              <Button
                disabled={mutation.isPending}
                onClick={() => {
                  const incomplete = editing.lines.findIndex(
                    (line) => line.quantity === "" || line.rate === "",
                  );
                  if (incomplete >= 0) {
                    const field =
                      editing.lines[incomplete].quantity === ""
                        ? "quantity"
                        : "rate";
                    setError(
                      "Enter a " +
                        field +
                        " for line " +
                        (incomplete + 1) +
                        ".",
                    );
                    return;
                  }
                  if (editing.depositRequired && editing.deposit === "") {
                    setError("Enter a deposit amount.");
                    return;
                  }
                  const parsed = quoteScopeSchema.safeParse(editing);
                  if (!parsed.success) {
                    setError(parsed.error.issues[0].message);
                    return;
                  }
                  void run({
                    action: "save",
                    requestId: uid(),
                    base,
                    scope: parsed.data,
                  });
                }}
              >
                {mutation.isPending ? "Saving..." : "Save quote draft"}
              </Button>
              <Button variant="outline" onClick={() => setEditing(undefined)}>
                Cancel
              </Button>
            </div>
          </>
        ) : current ? (
          <>
            <div className="flex flex-wrap gap-3 items-center">
              <strong>Version {current.version}</strong>
              <span>{current.state}</span>
              {current.state === "Accepted" && !bookingId && (
                <span>
                  {summary!.depositRemaining > 0
                    ? "Awaiting deposit"
                    : "Ready for availability check"}
                </span>
              )}
              {bookingId && !manageRef && appointment.id !== bookingId && (
                <Link
                  className="text-green-800 underline"
                  href={"/admin/bookings/" + bookingId}
                >
                  Open wedding booking
                </Link>
              )}
            </div>
            <p className="muted">
              {dateLabel(current.scope.day, settings)} ·{" "}
              {current.scope.address.venue ||
                (current.scope.location === "Salon"
                  ? "Studio"
                  : "Venue to be confirmed")}
            </p>
            <ul className="divide-y divide-border">
              {current.scope.lines.map((line) => (
                <li className="flex justify-between gap-3 py-2" key={line.id}>
                  <span>
                    {line.name} × {line.quantity} ·{" "}
                    {money(line.rate, {
                      ...settings,
                      currency: current.currency,
                    })}
                  </span>
                  <strong>
                    {money(line.quantity * line.rate, {
                      ...settings,
                      currency: current.currency,
                    })}
                  </strong>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-6">
              <span>
                Total{" "}
                <strong>
                  {money(summary!.total, {
                    ...settings,
                    currency: current.currency,
                  })}
                </strong>
              </span>
              <span>
                Paid{" "}
                <strong>
                  {money(summary!.paid, {
                    ...settings,
                    currency: current.currency,
                  })}
                </strong>
              </span>
              <span>
                Remaining balance{" "}
                <strong>
                  {money(summary!.balance, {
                    ...settings,
                    currency: current.currency,
                  })}
                </strong>
              </span>
            </div>
            <p className="muted small">
              {current.scope.depositRequired
                ? "Deposit required · " +
                  money(current.scope.deposit, {
                    ...settings,
                    currency: current.currency,
                  })
                : "No deposit required"}{" "}
              · Balance due {dateLabel(current.scope.balanceDue, settings)}
            </p>
            {current.respondedAt && (
              <p role="status">
                Bride’s response recorded{" "}
                {new Intl.DateTimeFormat(settings.locale, {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: current.timezone,
                }).format(new Date(current.respondedAt))}
                {current.responseNote ? " · " + current.responseNote : ""}
              </p>
            )}
            {current.state === "Draft" && !bookingId && !closed && !manageRef && (
              <Button
                className="self-start"
                disabled={mutation.isPending}
                onClick={() => openQuote("send")}
              >
                Send quotation
              </Button>
            )}
            {current.token && !closed && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" asChild>
                  <Link
                    href={"/quote/" + current.token}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Review private link
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        new URL(
                          "/quote/" + current.token,
                          window.location.origin,
                        ).href,
                      );
                      toast.success("Private link copied");
                    } catch {
                      setError(
                        "Open the private link and copy its address to share it.",
                      );
                    }
                  }}
                >
                  Copy private link
                </Button>
              </div>
            )}
            {current.state === "Accepted" && !closed && (
              <>
                <details className="studio-disclosure">
                  <summary>Record a manual payment</summary>
                  <div className="form-grid mt-3">
                    <Field label="Payment amount">
                      <Input
                        type="number"
                        min={0.01}
                        step="0.01"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                    </Field>
                    <Field label="Payment date">
                      <Input
                        type="date"
                        value={paidOn}
                        onChange={(e) => setPaidOn(e.target.value)}
                      />
                    </Field>
                    <Field label="Payment note">
                      <Input
                        value={paymentNote}
                        onChange={(e) => setPaymentNote(e.target.value)}
                      />
                    </Field>
                  </div>
                  <Button
                    disabled={mutation.isPending || !amount}
                    onClick={() =>
                      run({
                        action: "payment",
                        requestId: uid(),
                        amount: Math.round(Number(amount) * 100),
                        paidOn,
                        note: paymentNote,
                      })
                    }
                  >
                    Record payment
                  </Button>
                </details>
                {!bookingId && !manageRef && summary!.depositRemaining === 0 && (
                  <Button
                    className="self-start"
                    disabled={
                      mutation.isPending || blocked || summary!.depositRemaining > 0
                    }
                    onClick={() =>
                      run({
                        action: "confirm",
                        requestId: uid(),
                        start: appointment.start,
                      })
                    }
                  >
                    {mutation.isPending
                      ? "Checking availability..."
                      : "Check availability and confirm wedding"}
                  </Button>
                )}
              </>
            )}
            {!!state?.payments.length && (
              <details className="studio-disclosure">
                <summary>Payment history</summary>
                <ul>
                  {state.payments.map((payment) => (
                    <li className="py-2" key={payment.id}>
                      {dateLabel(payment.paidOn, settings)} ·{" "}
                      {money(payment.amount, {
                        ...settings,
                        currency: current.currency,
                      })}
                      {payment.note ? " · " + payment.note : ""}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {state!.versions.length > 1 && (
              <details className="studio-disclosure">
                <summary>Quote version history</summary>
                <ul>
                  {state!.versions.map((version) => (
                    <li className="py-2" key={version.id}>
                      Version {version.version} · {version.state} ·{" "}
                      {money(quoteTotal(version.scope), {
                        ...settings,
                        currency: version.currency,
                      })}
                      {version.id !== current.id ? " · Superseded" : ""}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        ) : (
          <p className="muted">
            Create a quote to agree the wedding’s services, price and payment
            terms before confirmation.
          </p>
        )}
      </div>
      {sendOpen && current?.state === "Draft" && !closed && (
        <Dialog open onChange={(open) => !open && !mutation.isPending && setSendOpen(false)}
          title="Send quotation" description="The customer can review and respond using a private link. Sharing a quotation leaves the booking unconfirmed.">
          <dl className="mt-4 grid gap-2 text-sm">
            <div><dt className="inline font-medium">Recipient </dt><dd className="inline break-all">{recipient || "No customer email"}</dd></div>
            <div><dt className="inline font-medium">Total </dt><dd className="inline">{money(quoteTotal(current.scope), settings)}</dd></div>
            <div><dt className="inline font-medium">Deposit </dt><dd className="inline">{current.scope.depositRequired ? money(current.scope.deposit, settings) : "None required"}</dd></div>
            <div><dt className="inline font-medium">Balance due </dt><dd className="inline">{dateLabel(current.scope.balanceDue, settings)}</dd></div>
          </dl>
          {current.scope.terms && <p className="mt-3 whitespace-pre-wrap text-sm">{current.scope.terms}</p>}
          <ErrorText>{error}</ErrorText>
          <Button className="mt-4" variant="positive" disabled={mutation.isPending || blocked || (mode === "neon" && !recipient)}
            onClick={() => run({ action: "share", requestId: uid(), versionId: current.id })}>
            {mutation.isPending ? "Sharing…" : mode === "demo" ? "Create private link" : "Send quotation"}
          </Button>
        </Dialog>
      )}
      {confirmOpen && !closed && !bookingId && (
        <Dialog open onChange={(open) => !open && !mutation.isPending && setConfirmOpen(false)}
          title="Confirm booking" description="The studio will check the latest availability before reserving the date and confirming the booking.">
          <ErrorText>{error}</ErrorText>
          <Button className="mt-4" variant="positive" disabled={mutation.isPending || blocked || summary?.depositRemaining !== 0}
            onClick={() => run({ action: "confirm", requestId: uid(), start: appointment.start })}>
            {mutation.isPending ? "Checking availability…" : "Check availability and confirm wedding"}
          </Button>
        </Dialog>
      )}
    </section>
  );
}
