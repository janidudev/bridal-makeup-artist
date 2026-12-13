import { expect, test } from "@playwright/test";
import { addDays, dayOf } from "../../src/lib/time";
const date = addDays(dayOf(Date.now(), "Australia/Sydney"), 50);

test("publishes studio copy and makes service edits available on the public site", async ({
  page,
  context,
}) => {
  const publicPage = await context.newPage();
  await publicPage.goto("/");
  await expect(
    publicPage.getByRole("heading", {
      name: "Feel like yourself, beautifully.",
    }),
  ).toBeVisible();
  await page.goto("/admin/website");
  await page
    .getByLabel("Homepage headline")
    .fill("Bridal beauty, beautifully personal.");
  await page.getByRole("button", { name: "Publish changes" }).click();
  await expect(
    publicPage.getByRole("heading", {
      name: "Bridal beauty, beautifully personal.",
    }),
  ).toBeVisible();
  await page.goto("/admin/services/event");
  await page.getByLabel("Service name").fill("Evening event makeup");
  await page.getByRole("spinbutton", { name: /^Price \(AUD\)/ }).fill("195");
  await page.getByRole("button", { name: "Save service" }).click();
  await publicPage.getByRole("button", {name:/Evening event makeup/}).click();
  await expect(
    publicPage.getByRole("heading", { name: "Evening event makeup" }),
  ).toBeVisible();
  await expect(
    publicPage.getByText("$195.00", { exact: true }).first(),
  ).toBeVisible();
});

test("blocked dates offer manual review and phone navigation works by keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/availability");
  const menu = page.getByRole("button", { name: "Open navigation" });
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("navigation", { name: "Administration" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("button", { name: "Block time", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Start date").fill(date);
  await dialog.getByLabel("End date").fill(date);
  await dialog.getByLabel("All day").check();
  await dialog.getByRole("button", { name: "Save blocked time" }).click();
  await expect(dialog).toBeHidden();
  await page.goto("/book");
  await page.getByRole("radio", { name: "Special occasion" }).check();
  await page.getByText("Enter a date directly", { exact: true }).click();
  await page.getByLabel("Event date", { exact: true }).fill(date);
  await page.getByRole("button", { name: "Continue" }).click();
  await page
    .getByRole("button", { name: "Add Event makeup", exact: true })
    .click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/couldn’t find a time/)).toBeVisible();
  await page.getByLabel("Send a special request for manual review").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Let’s make it personal" }),
  ).toBeVisible();
});

test("updates working hours and travel and publishes a portfolio image across sections", async ({
  page,
}) => {
  await page.goto("/admin/availability");
  await page.getByLabel("Start", { exact: true }).first().fill("06:30");
  await page
    .getByRole("button", { name: "Travel preferences", exact: true })
    .click();
  await page.getByLabel("Usual travel time (minutes)").fill("45");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved", { exact: true })).toBeVisible();
  await page.goto("/admin/travel");
  await expect(page).toHaveURL(/availability\?tab=travel/);
  await expect(page.getByLabel("Usual travel time (minutes)")).toHaveValue(
    "45",
  );
  await page
    .getByRole("button", { name: "Working hours", exact: true })
    .click();
  await expect(page.getByLabel("Start", { exact: true }).first()).toHaveValue(
    "06:30",
  );

  await page.goto("/admin/website");
  await page
    .getByLabel("Homepage headline")
    .fill("A quieter kind of bridal beauty");
  await page.getByRole("button", { name: "Portfolio", exact: true }).click();
  await page
    .getByLabel("Add portfolio images")
    .setInputFiles("public/bridal-editorial.webp");
  await expect(
    page.getByRole("img", { name: "bridal editorial", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Alternative text")
    .last()
    .fill("New editorial portfolio photograph");
  await page.getByRole("button", { name: "Publish changes" }).click();
  await expect(
    page.getByText("Website changes published", { exact: true }),
  ).toBeVisible();
  await page.goto("/portfolio");
  await expect(
    page.getByRole("img", { name: "New editorial portfolio photograph" }),
  ).toBeVisible();
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "A quieter kind of bridal beauty" }),
  ).toBeVisible();
});

test("the time picker highlights exact options before committing a time", async ({
  page,
}) => {
  await page.goto("/admin/availability");
  const hours = page.getByRole("region", { name: "Weekly working hours" });
  const input = hours.getByLabel("Start", { exact: true }).first();
  await input.fill("15:45");
  await hours.getByRole("button", { name: "Choose time" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Choose time" });
  const current = dialog.getByRole("button", { name: "15:45", exact: true });
  const next = dialog.getByRole("button", { name: "15:50", exact: true });
  await expect(current).toBeFocused();
  await expect(current).toHaveAttribute("aria-pressed", "true");
  await next.hover();
  await expect(next).toHaveCSS("background-color", "rgb(234, 245, 238)");
  await expect(input).toHaveValue("15:45");

  await page.keyboard.press("ArrowDown");
  await expect(next).toBeFocused();
  await expect(input).toHaveValue("15:45");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(input).toHaveValue("15:50");
});
