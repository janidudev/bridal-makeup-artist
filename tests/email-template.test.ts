import { expect, it } from "vitest";
import { appointmentEmail, appointmentEmailEvents } from "@/lib/email";
import { quoteLinkExpired } from "@/lib/quote-state";
import { seed } from "@/lib/seed";
import { studioEmailHtml } from "@/lib/studio/email-template";

it.each(appointmentEmailEvents)("renders %s in HTML and plain text", async (event) => {
  const { bookings, settings } = seed();
  const booking = {
    ...bookings[0],
    reference: "TEST-1234",
    notes: "Internal note must stay private",
  };
  const mail = appointmentEmail(event, booking, settings, "Mia Thompson");
  const html = await studioEmailHtml(mail.business, mail.text, mail.action, mail.content);
  for (const body of [html, mail.text]) {
    expect(body).toContain("TEST-1234");
    expect(body).toContain("Hi Mia");
    expect(body).not.toContain(booking.notes);
  }
});

it("renders approved links and escapes message content", async () => {
  const action = { href: "https://studio.example/quote/test", label: "Review quote" };
  const content = { message: "<script>unsafe()</script>" };
  const html = await studioEmailHtml("Studio", "", action, content);
  expect(html).toContain(action.href);
  expect(html).toContain("&lt;script&gt;");
  const unsafe = await studioEmailHtml("Studio", "", { ...action, href: "javascript:alert(1)" });
  expect(unsafe).not.toContain("javascript:");
  expect(unsafe).not.toContain(action.label);
});

it("expires new quote links at the specified instant and supports existing links", () => {
  const expiry = "2027-04-20T01:00:00.000Z";
  const instant = Date.parse(expiry);
  expect(quoteLinkExpired({ expiresAt: expiry }, instant - 1)).toBe(false);
  expect(quoteLinkExpired({ expiresAt: expiry }, instant)).toBe(true);
  expect(quoteLinkExpired({}, instant)).toBe(false);
});
