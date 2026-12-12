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
    await page.getByText("Wedding venue", { exact: true }).click();
    await page.getByLabel("Venue name (optional)").fill("Banksia Hall");
    await page.getByLabel("Street address").fill("15 Banksia Street");
    await page.getByLabel("Suburb").fill("Sydney");
    await page.getByLabel("Postcode").fill("2000");
  }
  await continueStep(page);
  await inputDate(page).fill(eventDay);
  if (mode === "group")
    await page.getByLabel("What time do you need to be ready?").fill("13:00");
  else await page.locator(".slot-grid button").first().click();
  await continueStep(page);
  await page.getByLabel("Full name").fill(person);
  await page
    .getByLabel("Email", { exact: true })
    .fill(person.toLowerCase().replaceAll(" ", ".") + "@example.com");
  await page.getByLabel("Phone or WhatsApp").fill("0412 555 399");
  await continueStep(page);
  await page.getByLabel("I’ve read and accept the booking policy.").check();
  await page.getByRole("button", { name: "Submit booking enquiry" }).click();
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
  await artist.getByText("More enquiry actions", { exact: true }).click();
  await artist.getByRole("button", { name: "Hold slot", exact: true }).click();
  await expect(
    artist.getByText("Temporary hold placed", { exact: true }).first(),
  ).toBeVisible();
  await artist
    .getByRole("button", { name: "Confirm booking", exact: true })
    .click();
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
  await page
    .getByRole("button", { name: "Suggest another time", exact: true })
    .click();
  await page
    .getByLabel("Message or call summary")
    .fill("Confirm the agreed travel and venue details.");
  await page.getByRole("button", { name: "Save activity" }).click();
  await expect(
    page.getByText("Awaiting response", { exact: true }),
  ).toBeVisible();
  await page.getByText("More enquiry actions", { exact: true }).click();
  await page.getByRole("button", { name: "Record customer reply" }).click();
  await page
    .getByLabel("Message or call summary")
    .fill("Client confirmed by phone.");
  await page.getByRole("button", { name: "Save activity" }).click();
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
test("bridal group enquiry works on a phone-sized viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await submit(page, "Kim Booker", "group");
  await expect(page.locator(".book-summary")).toContainText("5h");
  await expect(page.locator(".book-summary")).toContainText("8:00");
  await expect(page.locator(".book-summary")).toContainText("1:00");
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
    ["/login", "Artist sign-in"],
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
  await page
    .getByRole("button", { name: "Add Event makeup", exact: true })
    .click();
  await continueStep(page);
  await continueStep(page);
  const calendar = page.getByRole("region", {
    name: "Appointment availability",
  });
  await calendar.getByRole("button", { name: "Next month" }).click();
  const day = calendar.getByRole("button", { name: /, Available$/ }).first();
  await day.focus();
  await page.keyboard.press("Enter");
  await expect(calendar.getByRole("button", { pressed: true })).toHaveCount(1);
  const start = page.locator(".slot-grid button").first();
  await expect(start).toBeVisible();
  await start.click();
  await continueStep(page);
  await expect(page.getByLabel("Full name")).toBeVisible();
});
