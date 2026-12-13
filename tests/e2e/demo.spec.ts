import { expect, test, type Page } from "@playwright/test";
import { addDays, dayOf } from "../../src/lib/time";
const eventDay = addDays(dayOf(Date.now(), "Australia/Sydney"), 45);
function inputDate(page: Page) {
  return page.getByLabel("Event date", { exact: true });
}
async function continueStep(page: Page) {
  await page.getByRole("button", { name: "Continue" }).click();
}
async function submit(
  page: Page,
  person: string,
  mode: "salon" | "mobile" | "group",
) {
  await page.goto("/book");
  if (mode !== "group") await page.getByRole("radio", { name: "Special occasion" }).check();
  await page.getByText("Enter a date directly", { exact: true }).click();
  await inputDate(page).fill(eventDay);
  if (mode === "group")
    await page.getByLabel("What time do you need to be ready?").selectOption("13:00");
  await continueStep(page);
  if (mode === "group") {
    await page
      .getByRole("button", { name: "Add Bridal hair & makeup", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Add Bridesmaid makeup", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Add one Bridesmaid makeup", exact: true })
      .click();
  } else
    await page
      .getByRole("button", { name: "Add Event makeup", exact: true })
      .click();
  await continueStep(page);
  if (mode === "mobile") {
    await page.getByRole("radio", { name: /Come to my location/ }).check();
    await page.getByLabel("Venue name (optional)").fill("Banksia Hall");
    await page.getByLabel("Street address").fill("15 Banksia Street");
    await page.getByLabel("Suburb", { exact: true }).fill("Sydney");
    await page.getByLabel("Postcode").fill("2000");
  }
  if (mode !== "group") await page.locator(".slot-grid button").first().click();
  await continueStep(page);
  await page.getByLabel("Full name").fill(person);
  await page
    .getByLabel("Email address", { exact: true })
    .fill(person.toLowerCase().replaceAll(" ", ".") + "@example.com");
  await page.getByLabel("Phone number").fill("0412 555 399");
  await page.getByLabel(/I’ve read and accept/).check();
  await page.getByRole("button", { name: "Review enquiry" }).click();
  await page.getByRole("button", { name: "Submit my enquiry" }).click();
  await expect(
    page.getByRole("heading", { name: "Enquiry received" }),
  ).toBeVisible();
}
test("salon enquiry updates a second tab, confirms, appears in history and releases on cancellation", async ({
  page,
  context,
}) => {
  const artist = await context.newPage();
  await artist.goto("/admin/enquiries");
  await expect(
    artist.getByRole("heading", { name: "Enquiries", exact: true }),
  ).toBeVisible();
  await submit(page, "Ari Carter", "salon");
  await artist.getByRole("link", { name: "Ari Carter", exact: true }).click();
  await artist.getByText("More actions", { exact: true }).click();
  await artist.getByRole("button", { name: "Reserve time temporarily", exact: true }).click();
  await expect(
    artist.getByText("Time reserved temporarily", { exact: true }).first(),
  ).toBeVisible();
  const management = artist.getByRole("region", { name: "Manage enquiry" });
  await management.getByRole("button", { name: "Release temporary reservation" }).click();
  await expect(management.getByRole("button", { name: "Reserve time temporarily" })).toBeVisible();
  await management.getByRole("button", { name: "Reserve time temporarily" }).click();
  await artist
    .getByRole("button", { name: "Confirm booking", exact: true })
    .click();
  await artist.getByRole("dialog", { name: "Confirm booking" }).getByRole("button", { name: "Confirm booking", exact: true }).click();
  await expect(artist).toHaveURL(/admin\/bookings\//, { timeout: 15_000 });
  await expect(
    artist.getByText("Confirmed", { exact: true }).first(),
  ).toBeVisible();
  await artist.getByRole("link", { name: "ari.carter@example.com" }).click();
  await expect(
    artist.getByRole("heading", { name: "Appointment history" }),
  ).toBeVisible();
  await artist.getByRole("link", { name: /Event makeup.*Confirmed/ }).click();
  await artist
    .getByRole("button", { name: "Cancel booking", exact: true })
    .click();
  await artist
    .getByRole("dialog")
    .getByRole("button", { name: "Cancel booking", exact: true })
    .click();
  await expect(
    artist.getByText("Cancelled", { exact: true }).first(),
  ).toBeVisible();
  await artist.reload();
  await expect(
    artist.getByText("Cancelled", { exact: true }).first(),
  ).toBeVisible();
});
test("mobile enquiry can propose an alternative and record a reply", async ({
  page,
}) => {
  await submit(page, "Jo Ellis", "mobile");
  await page.goto("/admin/enquiries");
  await page.getByRole("link", { name: "Jo Ellis", exact: true }).click();
  await page.getByText("More actions", { exact: true }).click();
  await page
    .getByRole("button", { name: "Suggest another date or time", exact: true })
    .click();
  await page
    .getByLabel("Message to customer")
    .fill("Confirm the agreed travel and venue details.");
  await page.getByRole("button", { name: "Send suggestion" }).click();
  await expect(
    page.getByText("Awaiting reply", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add customer reply" }).click();
  await page
    .getByRole("textbox", { name: "Customer reply", exact: true })
    .fill("Client confirmed by phone.");
  await page.getByRole("button", { name: "Save to activity" }).click();
  await expect(
    page.locator("p").getByText("Client confirmed by phone.", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Decline enquiry", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Decline enquiry", exact: true })
    .click();
  await expect(
    page.getByText("Declined", { exact: true }).first(),
  ).toBeVisible();
});
test("approval and cancellation remain separate from booking on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await submit(page, "Robin Hart", "salon");
  await page.goto("/admin/enquiries");
  await page.getByRole("link", { name: "Robin Hart", exact: true }).click();
  const manage = page.getByRole("region", { name: "Manage enquiry" });
  const approval = manage.getByRole("button", { name: "Approve enquiry" });
  await expect(approval).toBeVisible();
  await expect(manage.getByRole("button", { name: "Add internal note" })).toBeHidden();
  await manage.screenshot({ path: test.info().outputPath("new-enquiry-panel-mobile.png") });
  await approval.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Approve enquiry" });
  await expect(dialog).toContainText("date stays unconfirmed");
  await dialog.getByLabel("Message to customer").fill("I can prepare your quotation.");
  await dialog.getByRole("button", { name: "Approve enquiry" }).click();
  await expect(manage.getByText("Approved", { exact: true })).toBeVisible();
  await expect(manage.getByRole("link", { name: "View confirmed booking" })).toHaveCount(0);
  const save = page.getByRole("button", { name: "Save changes" });
  await expect(save).toBeDisabled();
  await page.getByLabel("Customer notes", { exact: true }).fill("Customer will send a reference photo.");
  await expect(save).toBeEnabled();
  await expect(manage.getByRole("button", { name: "Create quotation" })).toBeDisabled();
  await save.click();
  await expect(manage.getByRole("button", { name: "Create quotation" })).toBeEnabled();
  await page.screenshot({ path: test.info().outputPath("approved-enquiry-mobile.png"), fullPage: true });
  await manage.getByRole("button", { name: "Cancel enquiry" }).click();
  await page.getByRole("dialog", { name: "Cancel enquiry" }).getByRole("button", { name: "Cancel enquiry" }).click();
  await expect(manage.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(manage.getByRole("button", { name: "Approve enquiry" })).toHaveCount(0);
});
test("bridal group enquiry works on a phone-sized viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await submit(page, "Kim Booker", "group");
  await expect(page.locator(".consultation-receipt")).toContainText("5h");
  await expect(page.locator(".consultation-receipt")).toContainText("Awaiting studio review");
});
test("artist manually creates then reschedules and completes a booking", async ({
  page,
}) => {
  await page.goto("/admin/bookings/new?customer=customer-0");
  await page.getByLabel("Event date").fill(eventDay);
  await page.getByLabel("Start time", { exact: true }).fill("10:00");
  await page.getByLabel("Add service").selectOption("event");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page
    .getByRole("button", { name: "Create booking", exact: true })
    .click();
  await expect(page).toHaveURL(/admin\/bookings\/[^/]+$/);
  await expect(
    page.getByRole("button", { name: "Save booking", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Start time", { exact: true }).fill("12:00");
  await page.getByRole("button", { name: "Save booking", exact: true }).click();
  await expect(
    page.getByText("Booking rescheduled", { exact: true }).first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Mark completed", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Mark completed", exact: true })
    .click();
  await expect(
    page.getByText("Completed", { exact: true }).first(),
  ).toBeVisible();
});
test("major routes render at desktop, tablet and mobile widths", async ({
  page,
}, info) => {
  const consoleErrors: string[] = [];
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  const pages = [
    ["/admin", "Overview"],
    ["/admin/enquiries", "Enquiries"],
    ["/admin/enquiries/inquiry-1", "Charlotte Nguyen"],
    ["/admin/bookings", "Bookings"],
    ["/admin/bookings/booking-1", "Mia Thompson"],
    ["/admin/bookings/new", "New booking"],
    ["/admin/calendar", "Calendar"],
    ["/admin/customers", "Customers"],
    ["/admin/customers/new", "Add customer"],
    ["/admin/customers/customer-0", "Charlotte Nguyen"],
    ["/admin/services", "Services"],
    ["/admin/services/new", "Add service"],
    ["/admin/services/event", "Event makeup"],
    ["/admin/availability", "Availability"],
    ["/admin/travel", "Availability"],
    ["/admin/website", "Website"],
    ["/admin/settings", "Settings"],
    ["/admin/notifications", "Notifications"],
    ["/", "Feel like yourself, beautifully."],
    ["/about", "About the studio"],
    ["/portfolio", "Bridal portfolio"],
    ["/services", "Services & pricing"],
    ["/contact", "Get in touch"],
    ["/book", "Booking enquiry"],
    ["/login", "Welcome back"],
  ];
  for (const width of [1920, 1440, 1280, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [path, title] of pages) {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { name: title, exact: true }).first(),
      ).toBeVisible();
      if (path === "/admin") {
        await expect(page.locator(".recharts-surface")).toBeVisible();
      }
      if (path.startsWith("/admin/")) {
        const heading = page.locator("#main .page-heading");
        const main = await page.locator("#main").boundingBox();
        const header = await heading.boundingBox();
        if (!main || !header)
          throw new Error("Missing page layout for " + path);
        const midpoint = (box: { x: number; width: number }) =>
          box.x + box.width / 2;
        expect(Math.abs(midpoint(main) - midpoint(header))).toBeLessThanOrEqual(
          1,
        );
        if (path === "/admin/customers/new") {
          const form = await page.locator("#main .surface").boundingBox();
          if (!form) throw new Error("Missing Add customer form");
          expect(Math.abs(form.x - header.x)).toBeLessThanOrEqual(1);
          expect(Math.abs(form.width - header.width)).toBeLessThanOrEqual(1);
        }
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width + 1);
      await page.screenshot({
        path: info.outputPath(
          String(width) +
            "-" +
            (path.slice(1).replaceAll("/", "-") || "home") +
            ".png",
        ),
      });
    }
  }
  expect(consoleErrors).toEqual([]);
});

test("creates a mobile group appointment by ready-by time with a new customer", async ({
  page,
}) => {
  await page.goto("/admin/bookings/new");
  await page.getByRole("button", { name: "Add a customer" }).click();
  await page.getByLabel("Customer name").fill("Morgan Example");
  await page.getByLabel("Customer email").fill("morgan@example.com");
  await page.getByLabel("Customer phone").fill("0412 345 989");
  await page.getByLabel("Event date").fill(eventDay);
  await page.getByLabel("Schedule by").selectOption("ready");
  await page.getByLabel("Ready by", { exact: true }).fill("12:00");
  await page
    .getByRole("combobox", { name: "Location", exact: true })
    .selectOption("Venue");
  await page.getByLabel("Street address").fill("22 Oxford Street");
  await page.getByLabel("Suburb").fill("Paddington");
  await page.getByLabel("Postcode").fill("2021");
  await page.getByLabel("Add service").selectOption("maids");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page
    .getByRole("spinbutton", { name: /Bridesmaid makeup quantity/ })
    .fill("2");
  await page
    .getByRole("button", { name: "Create booking", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Morgan Example" }),
  ).toBeVisible();
  const start = await page
    .getByLabel("Start time", { exact: true })
    .inputValue();
  expect(start).toBe("10:00");
});

test("public month status leads to compatible times and the contact step", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/book");
  await page.getByRole("radio", { name: "Special occasion" }).check();
  const calendar = page.getByRole("region", {
    name: "Appointment availability",
  });
  await calendar.getByRole("button", { name: "Next month" }).click();
  const day = calendar.getByRole("button", { name: /, Available$/ }).first();
  await day.focus();
  await page.keyboard.press("Enter");
  await expect(calendar.getByRole("button", { pressed: true })).toHaveCount(1);
  await continueStep(page);
  await page.getByRole("button", { name: "Add Event makeup", exact: true }).click();
  await continueStep(page);
  const start = page.locator(".slot-grid button").first();
  await expect(start).toBeVisible();
  await start.click();
  await continueStep(page);
  await expect(page.getByLabel("Full name")).toBeVisible();
});
test("one bridal party quote confirms one wedding and keeps the balance due", async ({
  page,
  context,
}) => {
  await submit(page, "Quote Bride", "group");
  const owner = await context.newPage();
  const quoteWarnings: string[] = [];
  owner.on("console", (message) => {
    if (message.type() === "error" && message.text().includes("Received NaN"))
      quoteWarnings.push(message.text());
  });
  await owner.goto("/admin/enquiries");
  await owner
    .getByRole("link", { name: "Quote Bride", exact: true })
    .first()
    .click();
  await owner
    .getByRole("button", { name: "Create quotation", exact: true })
    .click();
  await expect(owner.getByLabel("Line 2 quantity")).toHaveValue("2");
  const quantity = owner.getByLabel("Line 2 quantity");
  await quantity.clear();
  await expect(quantity).toHaveValue("");
  await expect(owner.getByText("Quote total —", { exact: true })).toBeVisible();
  await owner.getByRole("button", { name: "Save quote draft" }).click();
  await expect(owner.getByText("Enter a quantity for line 2.", { exact: true })).toBeVisible();
  await quantity.fill("2");
  await owner.getByRole("button", { name: "Add custom charge" }).click();
  await owner.getByLabel("Line 3 description").fill("Second makeup artist");
  const rate = owner.getByLabel("Line 3 rate");
  await rate.clear();
  await expect(rate).toHaveValue("");
  await expect(owner.getByText("Quote total —", { exact: true })).toBeVisible();
  await owner.getByRole("button", { name: "Save quote draft" }).click();
  await expect(owner.getByText("Enter a rate for line 3.", { exact: true })).toBeVisible();
  await rate.fill("250.50");
  await expect(owner.getByText("Quote total $1,020.50", { exact: true })).toBeVisible();
  await rate.fill("250");
  await owner.getByLabel("Deposit required", { exact: true }).check();
  const deposit = owner.getByLabel("Deposit amount", { exact: true });
  await deposit.fill("200");
  await deposit.clear();
  await expect(deposit).toHaveValue("");
  await owner.getByRole("button", { name: "Save quote draft" }).click();
  await expect(owner.getByText("Enter a deposit amount.", { exact: true })).toBeVisible();
  await deposit.fill("200");
  expect(quoteWarnings).toEqual([]);
  await owner.getByRole("button", { name: "Save quote draft" }).click();
  await owner.getByRole("button", { name: "Send quotation", exact: true }).click();
  await owner.getByRole("dialog").getByRole("button", { name: "Create private link" }).click();
  const href = await owner
    .getByRole("link", { name: "Review private link" })
    .getAttribute("href");
  await page.goto(href!);
  await expect(
    page.getByText("Second makeup artist", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Accept quote", exact: true }).click();
  await expect(
    page.getByText(/Your acceptance has been recorded/),
  ).toBeVisible();
  await expect(
    owner.getByText("Awaiting deposit", { exact: true }),
  ).toBeVisible();
  await owner.getByText("Record a manual payment", { exact: true }).click();
  await owner.getByLabel("Payment amount", { exact: true }).fill("200");
  await owner
    .getByRole("button", { name: "Record payment", exact: true })
    .click();
  await owner.getByRole("button", { name: "Confirm booking", exact: true }).click();
  await owner
    .getByRole("button", {
      name: "Check availability and confirm wedding",
      exact: true,
    })
    .click();
  await expect(
    owner.getByRole("link", { name: "View confirmed booking" }),
  ).toHaveCount(1);
  await expect(owner.getByText("$820.00", { exact: true })).toBeVisible();
  const booking = await owner
    .getByRole("link", { name: "View confirmed booking" })
    .getAttribute("href");
  await owner.goto("/admin/bookings");
  await expect(
    owner.locator("table tbody tr").filter({ hasText: "Quote Bride" }),
  ).toHaveCount(1);
  await owner.goto("/admin/calendar?day=" + eventDay + "&view=day");
  await expect(
    owner.getByText("Quote Bride", { exact: true }).first(),
  ).toBeVisible();
  await owner.goto(booking!);
  await expect(owner.getByText("$820.00", { exact: true })).toBeVisible();
});
test("embedded enquiry walks through event, services, location and details", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("link", { name: "Check availability", exact: true })
    .click();
  await expect(page).toHaveURL(/\/#enquire$/);
  const form = page.locator("#enquire");
  await form
    .getByRole("heading", { name: "Tell us about your special day", exact: true })
    .waitFor();
  await form.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    form.getByText("Choose an event date within the booking window."),
  ).toBeVisible();
  await form.getByText("Enter a date directly", { exact: true }).click();
  await form.getByLabel("Event date", { exact: true }).fill(eventDay);
  await form.getByLabel("What time do you need to be ready?").selectOption("13:00");
  await form.getByRole("button", { name: "Continue", exact: true }).click();
  await form
    .getByRole("button", { name: "Add Bridal hair & makeup", exact: true })
    .click();
  await form
    .getByRole("button", { name: "Add Bridesmaid makeup", exact: true })
    .click();
  await form.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    form.getByRole("heading", { name: "Where shall we get you ready?" }),
  ).toBeVisible();
  await form.getByRole("button", { name: "Continue", exact: true }).click();
  await form.getByLabel("Full name").fill("Embedded Bridal");
  await form.getByLabel("Email address", { exact: true }).fill("embedded@example.com");
  await form.getByLabel("Phone number").fill("0412 555 399");
  await form.getByLabel(/I’ve read and accept/).check();
  await form.getByRole("button", { name: "Review enquiry" }).click();
  await form.getByRole("button", { name: "Submit my enquiry" }).click();
  await expect(
    form.getByRole("heading", { name: "Enquiry received", exact: true }),
  ).toBeVisible();
  await expect(form.getByText(/LB-/)).toBeVisible();
});

test("requesting information records one message and keeps unsaved edits safe", async ({ page }) => {
  await submit(page, "Casey Lane", "salon");
  await page.goto("/admin/enquiries");
  await page.getByRole("link", { name: "Casey Lane", exact: true }).click();
  const manage = page.getByRole("region", { name: "Manage enquiry" });
  await page.getByLabel("Customer notes", { exact: true }).fill("Bring the reference photo.");
  await expect(manage.getByRole("button", { name: "Approve enquiry" })).toBeDisabled();
  await expect(manage.getByRole("button", { name: "Request information" })).toBeDisabled();
  const original = page.url();
  const leave = page.waitForEvent("dialog", { timeout: 10_000 });
  const navigation = page.getByRole("link", { name: /^Enquiries(?: \d+)?$/ }).first().click({ timeout: 10_000 });
  await (await leave).dismiss();
  await navigation;
  await expect(page).toHaveURL(original);
  await page.getByRole("button", { name: "Save changes", exact: true }).click();

  await manage.screenshot({ path: test.info().outputPath("new-enquiry-panel-desktop.png") });
  await manage.getByRole("button", { name: "Request information" }).click();
  const request = page.getByRole("dialog", { name: "Request information" });
  await expect(request.getByRole("button", { name: "Send request" })).toBeDisabled();
  await request.getByLabel("Message to customer").fill("What time will you need to be ready?");
  await request.getByRole("button", { name: "Send request" }).dblclick();
  await expect(manage.getByText("Awaiting reply", { exact: true })).toBeVisible();
  const history = page.getByRole("region", { name: "Activity" });
  await expect(history.getByText("What time will you need to be ready?", { exact: true })).toHaveCount(1);
  await expect(history.getByText("Information requested", { exact: true })).toBeVisible();
  await expect(history.getByText(/Email: Sent|Email: Delivered/)).toHaveCount(0);
});

test("simultaneous approve and decline produce just one customer decision", async ({ page, context }) => {
  await submit(page, "Morgan Chase", "salon");
  await page.goto("/admin/enquiries");
  await page.getByRole("link", { name: "Morgan Chase", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Morgan Chase", exact: true })).toBeVisible();
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByRole("heading", { name: "Morgan Chase", exact: true })).toBeVisible();
  await page.getByRole("region", { name: "Manage enquiry" }).getByRole("button", { name: "Approve enquiry" }).click();
  await other.getByRole("region", { name: "Manage enquiry" }).getByRole("button", { name: "Decline enquiry" }).click();
  await Promise.all([
    page.getByRole("dialog", { name: "Approve enquiry" }).getByRole("button", { name: "Approve enquiry" }).evaluate((button: HTMLButtonElement) => button.click()),
    other.getByRole("dialog", { name: "Decline enquiry" }).getByRole("button", { name: "Decline enquiry" }).evaluate((button: HTMLButtonElement) => button.click()),
  ]);
  const history = page.getByRole("region", { name: "Activity" });
  await expect(history.getByText(/^Enquiry (approved|declined)$/)).toHaveCount(1);
  await expect(other.getByRole("region", { name: "Activity" }).getByText(/^Enquiry (approved|declined)$/)).toHaveCount(1);
  await expect(history.getByText("Booking confirmed", { exact: true })).toHaveCount(0);
});
