import { expect, it } from "vitest";
import { submitEnquiry, acceptEnquiry } from "@/lib/commands";
import { applyQuoteCommand } from "@/lib/quote-commands";
import {
  paymentSummary,
  publicQuote,
  type QuoteScope,
} from "@/lib/quote-state";
import { blankAddress, uid } from "@/lib/model";
import { seed } from "@/lib/seed";
import { addDays, dayOf, instant } from "@/lib/time";
import { timetable } from "@/lib/schedule";

function wedding() {
  const workspace = seed();
  workspace.bookings = [];
  workspace.enquiries = [];
  const day = addDays(dayOf(Date.now(), workspace.settings.timezone), 45);
  const enquiry = submitEnquiry(workspace, {
    requestId: uid(),
    quantities: { bridal: 1, maids: 2 },
    location: "Salon",
    address: blankAddress,
    day,
    readyBy: instant(day, "13:00", workspace.settings.timezone),
    details: {
      name: "Quote Bride",
      email: "bride@example.com",
      phone: "0412 778 888",
    },
    eventType: "Wedding",
    requirements: "",
    notes: "",
    photos: [],
    policy: true,
    manual: true,
  });
  const scope: QuoteScope = {
    day,
    location: "Salon",
    address: { ...blankAddress, venue: "Wedding studio" },
    readyBy: enquiry.readyBy,
    lines: enquiry.lines.map((line) => ({
      id: uid(),
      kind: "Service",
      name: line.name,
      quantity: line.quantity,
      rate: line.price,
      serviceId: line.serviceId,
      minutes: line.minutes,
      prep: line.prep,
    })),
    depositRequired: true,
    deposit: 20000,
    balanceDue: day,
    terms: "Bank transfer by the due date.",
  };
  scope.lines.push({
    id: uid(),
    kind: "Charge",
    name: "Second makeup artist",
    quantity: 1,
    rate: 25000,
    minutes: 0,
    prep: 0,
  });
  return { workspace, enquiry, scope };
}
it("one bridal group enquiry quotes, accepts, takes a deposit and confirms once", () => {
  const { workspace, enquiry, scope } = wedding();
  applyQuoteCommand(workspace, enquiry.id, {
    action: "save",
    requestId: uid(),
    scope,
  });
  const quote = enquiry.quote!.versions[0];
  applyQuoteCommand(workspace, enquiry.id, {
    action: "share",
    requestId: uid(),
    versionId: quote.id,
  });
  expect(workspace.bookings).toHaveLength(0);
  applyQuoteCommand(
    workspace,
    enquiry.id,
    {
      action: "respond",
      requestId: uid(),
      versionId: quote.id,
      response: "Accepted",
      note: "Thank you",
    },
    quote.token,
  );
  expect(workspace.bookings).toHaveLength(0);
  expect(() => acceptEnquiry(workspace, enquiry)).toThrow("deposit");
  const payment = {
    action: "payment" as const,
    requestId: uid(),
    amount: 20000,
    paidOn: scope.day,
    note: "Bank transfer",
  };
  applyQuoteCommand(workspace, enquiry.id, payment);
  applyQuoteCommand(workspace, enquiry.id, payment);
  const command = { action: "confirm" as const, requestId: uid() };
  applyQuoteCommand(workspace, enquiry.id, command);
  applyQuoteCommand(workspace, enquiry.id, command);
  applyQuoteCommand(workspace, enquiry.id, { ...command, requestId: uid() });
  expect(workspace.bookings).toHaveLength(1);
  expect(workspace.bookings[0].enquiryId).toBe(enquiry.id);
  expect(workspace.bookings[0].lines.map((line) => line.quantity)).toEqual([
    1, 2,
  ]);
  expect(paymentSummary(enquiry.quote!)).toMatchObject({
    total: 102000,
    paid: 20000,
    balance: 82000,
    depositRemaining: 0,
  });
  expect(workspace.bookings[0].agreedPrice).toBe(102000);
  expect(
    timetable(workspace).segments.filter(
      (segment) => segment.kind === "service",
    ),
  ).toHaveLength(1);
});
it("changed scope creates a fresh version and superseded links cannot accept", () => {
  const { workspace, enquiry, scope } = wedding();
  applyQuoteCommand(workspace, enquiry.id, {
    action: "save",
    requestId: uid(),
    scope,
  });
  const first = enquiry.quote!.versions[0];
  applyQuoteCommand(workspace, enquiry.id, {
    action: "share",
    requestId: uid(),
    versionId: first.id,
  });
  applyQuoteCommand(
    workspace,
    enquiry.id,
    {
      action: "respond",
      requestId: uid(),
      versionId: first.id,
      response: "Accepted",
      note: "",
    },
    first.token,
  );
  const preserved = structuredClone(first);
  applyQuoteCommand(workspace, enquiry.id, {
    action: "save",
    requestId: uid(),
    base: first.id,
    scope: { ...scope, terms: "Updated inclusions" },
  });
  expect(enquiry.quote!.versions).toHaveLength(2);
  expect(enquiry.quote!.versions[0]).toEqual(preserved);
  expect(
    publicQuote(enquiry, first.token!, workspace.settings).superseded,
  ).toBe(true);
  expect(() =>
    applyQuoteCommand(
      workspace,
      enquiry.id,
      {
        action: "respond",
        requestId: uid(),
        versionId: first.id,
        response: "Accepted",
        note: "",
      },
      first.token,
    ),
  ).toThrow("superseded");
  expect(() => acceptEnquiry(workspace, enquiry)).toThrow();
});
it("records a change request without booking and permits no-deposit confirmation after acceptance", () => {
  const { workspace, enquiry, scope } = wedding();
  applyQuoteCommand(workspace, enquiry.id, {
    action: "save",
    requestId: uid(),
    scope: { ...scope, depositRequired: false, deposit: 0 },
  });
  const first = enquiry.quote!.versions[0];
  applyQuoteCommand(workspace, enquiry.id, {
    action: "share",
    requestId: uid(),
    versionId: first.id,
  });
  applyQuoteCommand(
    workspace,
    enquiry.id,
    {
      action: "respond",
      requestId: uid(),
      versionId: first.id,
      response: "Change requested",
      note: "Please add my mother",
    },
    first.token,
  );
  expect(first.responseNote).toBe("Please add my mother");
  expect(first.respondedAt).toBeTruthy();
  expect(workspace.bookings).toHaveLength(0);
  applyQuoteCommand(workspace, enquiry.id, {
    action: "save",
    requestId: uid(),
    base: first.id,
    scope: { ...scope, depositRequired: false, deposit: 0 },
  });
  const second = enquiry.quote!.versions[1];
  applyQuoteCommand(workspace, enquiry.id, {
    action: "share",
    requestId: uid(),
    versionId: second.id,
  });
  applyQuoteCommand(
    workspace,
    enquiry.id,
    {
      action: "respond",
      requestId: uid(),
      versionId: second.id,
      response: "Accepted",
      note: "",
    },
    second.token,
  );
  applyQuoteCommand(workspace, enquiry.id, {
    action: "confirm",
    requestId: uid(),
  });
  expect(workspace.bookings).toHaveLength(1);
  const view = publicQuote(enquiry, second.token!, workspace.settings);
  expect(view).not.toHaveProperty("departure");
  expect(view.quote.token).toBeUndefined();
});
