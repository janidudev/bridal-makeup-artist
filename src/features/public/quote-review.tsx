"use client";
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ErrorText, Field, Loading } from "@/components/display";
import { api } from "@/lib/http-client";
import { useStudioMode } from "@/lib/query-provider";
import { commit, useWorkspace } from "@/lib/repository";
import { applyQuoteCommand, type QuoteCommand } from "@/lib/quote-commands";
import { publicQuote, quoteTotal } from "@/lib/quote-state";
import { money, uid } from "@/lib/model";

type PublicQuote = ReturnType<typeof publicQuote>;
export function QuoteReview({ token }: { token: string }) {
  const mode = useStudioMode();
  const demo = useWorkspace("admin", mode === "demo");
  const query = useQuery({
    queryKey: ["public", "quote", token],
    queryFn: ({ signal }) =>
      api<PublicQuote>("/api/quotes/" + token, { signal }),
    enabled: mode === "neon",
    staleTime: 0,
    retry: false,
  });
  const client = useQueryClient();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const mutation = useMutation({
    mutationFn: async (command: QuoteCommand) => {
      if (mode === "neon")
        return api<PublicQuote>("/api/quotes/" + token, {
          method: "POST",
          body: JSON.stringify(command),
        });
      return commit((workspace) => {
        const enquiry = workspace.enquiries.find((item) =>
          item.quote?.versions.some((version) => version.token === token),
        );
        if (!enquiry) throw new Error("This quote link is unavailable.");
        applyQuoteCommand(workspace, enquiry.id, command, token);
        return publicQuote(enquiry, token, workspace.settings);
      });
    },
  });
  let data = query.data;
  if (mode === "demo" && demo.workspace) {
    const enquiry = demo.workspace.enquiries.find((item) =>
      item.quote?.versions.some((version) => version.token === token),
    );
    try {
      data = enquiry
        ? publicQuote(enquiry, token, demo.workspace.settings)
        : undefined;
    } catch {
      data = undefined;
    }
  }
  async function respond(response: "Accepted" | "Change requested") {
    if (inFlight.current || !data) return;
    inFlight.current = true;
    setError("");
    try {
      const savedResponse = await mutation.mutateAsync({
        action: "respond",
        requestId: uid(),
        versionId: data.quote.id,
        response,
        note,
      });
      client.setQueryData(["public", "quote", token], savedResponse);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Your response could not be saved. Please try again.",
      );
      void query.refetch();
    } finally {
      inFlight.current = false;
    }
  }
  if (!data)
    return (
      <main className="mx-auto max-w-3xl px-5 py-12">
        <Loading
          error={
            query.error?.message ||
            (demo.workspace ? "This quote link is unavailable." : demo.error)
          }
        />
      </main>
    );
  const { quote } = data;
  const settings = { currency: quote.currency, locale: data.locale };
  const format = (value: string) =>
    new Intl.DateTimeFormat(data.locale, {
      dateStyle: "long",
      timeZone: quote.timezone,
    }).format(new Date(value.length === 10 ? value + "T12:00:00Z" : value));
  const canRespond =
    !data.superseded && !data.closed && quote.state === "Shared";
  return (
    <main className="mx-auto max-w-3xl px-5 py-10 sm:py-16">
      <header className="mb-8">
        <p className="text-sm font-medium text-green-800">{data.business}</p>
        <h1 className="text-3xl font-semibold mt-3">Your wedding quote</h1>
        <p className="muted mt-2">
          {data.reference} · Version {quote.version}
        </p>
      </header>
      <section
        className="surface p-6 sm:p-8 stack"
        aria-label="Private wedding quote"
      >
        {data.superseded && (
          <p role="alert" className="callout">
            This version has been superseded. Ask your artist for the latest
            quote link.
          </p>
        )}
        <div>
          <h2 className="text-xl font-semibold">{format(quote.scope.day)}</h2>
          <p className="mt-2">
            {[
              quote.scope.address.venue,
              quote.scope.address.street,
              quote.scope.address.suburb,
              quote.scope.address.postcode,
            ]
              .filter(Boolean)
              .join(", ") || "Studio appointment"}
          </p>
          {quote.scope.readyBy && (
            <p className="muted mt-2">
              Ready by{" "}
              {new Intl.DateTimeFormat(data.locale, {
                hour: "numeric",
                minute: "2-digit",
                timeZone: quote.timezone,
              }).format(new Date(quote.scope.readyBy))}
            </p>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <caption className="sr-only">Services and custom charges</caption>
            <thead>
              <tr>
                <th className="text-left py-3">Included</th>
                <th className="text-right p-3">Quantity</th>
                <th className="text-right p-3">Rate</th>
                <th className="text-right py-3">Total</th>
              </tr>
            </thead>
            <tbody>
              {quote.scope.lines.map((line) => (
                <tr className="border-t border-border" key={line.id}>
                  <td className="py-3 min-w-32">{line.name}</td>
                  <td className="text-right p-3">{line.quantity}</td>
                  <td className="text-right p-3 whitespace-nowrap">
                    {money(line.rate, settings)}
                  </td>
                  <td className="text-right py-3 whitespace-nowrap">
                    {money(line.rate * line.quantity, settings)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex justify-between text-xl font-semibold border-t border-border pt-4">
          <span>Full quote total</span>
          <span>{money(quoteTotal(quote.scope), settings)}</span>
        </div>
        <div className="border-t border-border pt-5">
          <h2 className="text-lg font-semibold">Payment terms</h2>
          <p className="mt-3">
            {quote.scope.depositRequired
              ? "A deposit of " +
                money(quote.scope.deposit, settings) +
                " is required before the artist can confirm your date."
              : "No deposit is required."}
          </p>
          <p className="mt-2">
            Remaining balance{" "}
            {money(
              quoteTotal(quote.scope) -
                (quote.scope.depositRequired ? quote.scope.deposit : 0),
              settings,
            )}{" "}
            is due {format(quote.scope.balanceDue)}.
          </p>
          {quote.scope.terms && (
            <p className="whitespace-pre-wrap mt-3">{quote.scope.terms}</p>
          )}
        </div>
        <p className="callout">
          Accepting this quote does not confirm or reserve your date. Your
          artist will check availability and confirm the booking separately
          after any required deposit is received.
        </p>
        <ErrorText>{error}</ErrorText>
        {canRespond ? (
          <>
            <Field label="Note or requested changes (optional when accepting)">
              <textarea
                value={note}
                maxLength={2000}
                onChange={(event) => setNote(event.target.value)}
              />
            </Field>
            <div className="flex flex-wrap gap-3">
              <Button
                disabled={mutation.isPending}
                onClick={() => respond("Accepted")}
              >
                {mutation.isPending ? "Saving response..." : "Accept quote"}
              </Button>
              <Button
                variant="outline"
                disabled={mutation.isPending || !note.trim()}
                onClick={() => respond("Change requested")}
              >
                Request a change
              </Button>
            </div>
          </>
        ) : (
          !data.superseded && (
            <p role="status">
              {quote.state === "Accepted"
                ? "Thank you. Your acceptance has been recorded. Your artist will arrange the next steps."
                : quote.state === "Change requested"
                  ? "Your change request has been sent to the artist."
                  : "Your artist will contact you with the next steps."}
            </p>
          )
        )}
      </section>
    </main>
  );
}
