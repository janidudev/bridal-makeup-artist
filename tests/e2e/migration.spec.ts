import { expect, test } from "@playwright/test";

test("overview charts, scoped metric links and workspace search use existing records", async ({
  page,
}) => {
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Booked value/ })).toContainText(
    "$",
  );
  const ranges = page.getByRole("group", { name: "Dashboard date range" });
  await ranges.getByRole("button", { name: "Today", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your week at a glance" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Total bookings/ }),
  ).toHaveAttribute("href", /from=.+&to=/);
  await expect(
    page.locator(".studio-dashboard-grid").getByRole("heading", { level: 2 }),
  ).toHaveText([
    "Booking overview",
    "Booking status",
    "Today’s schedule",
    "Your week at a glance",
    "Enquiries needing attention",
  ]);
  const chart = page.getByRole("region", { name: "Booking overview" });
  await expect(chart.locator(".recharts-surface")).toBeVisible();
  await chart.getByRole("button", { name: "6 months", exact: true }).click();
  await expect(
    chart.getByRole("button", { name: "6 months", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: /Booked value/ }).click();
  await expect(
    page.getByRole("heading", { name: "Bookings", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/scope=value/);
  await page
    .getByRole("navigation", { name: "Administration" })
    .getByRole("link", { name: /^Enquiries/ })
    .click();
  const newTab = page
    .getByRole("navigation", { name: "Enquiry status" })
    .getByRole("link", { name: "New", exact: true });
  await newTab.click();
  await expect(newTab).toHaveAttribute("aria-current", "page");
  await page
    .getByRole("button", { name: "Search workspace", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Search workspace" });
  await dialog.getByRole("textbox").fill("Charlotte Nguyen");
  await dialog
    .getByRole("link", { name: /Charlotte Nguyen.*charlotte@example.com/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "Charlotte Nguyen", exact: true }),
  ).toBeVisible();
});

test("today schedule opens a bounded booking editor and retains cancellation confirmation", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-11T20:30:00Z"));
  await page.goto("/admin");
  const schedule = page.getByRole("region", { name: /Today.s schedule/ });
  await expect(schedule.getByText(/2 appointments/)).toBeVisible();
  await expect(schedule.getByText("Packing and buffer").first()).toBeVisible();
  const actions = schedule.getByRole("button", {
    name: /Actions for Mia Thompson/,
  });
  await actions.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Cancel booking" }).click();
  await expect(
    page.getByRole("dialog", { name: "Cancel booking" }),
  ).toBeVisible();

  await page.goto("/admin");
  const slot = schedule.getByRole("link", {
    name: /Book open time, 7:00 am to 9:00 am/,
  });
  await slot.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Event date")).toHaveValue("2026-12-12");
  const start = page.getByLabel("Start time", { exact: true });
  await expect(start).toHaveValue("07:30");
  await page
    .getByRole("combobox", { name: "Customer", exact: true })
    .selectOption("customer-0");
  await page.getByLabel("Add service").selectOption("event");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const create = page.getByRole("button", {
    name: "Create booking",
    exact: true,
  });
  await start.fill("08:15");
  await expect(
    page.getByText(/must fit inside the selected window/),
  ).toBeVisible();
  await expect(create).toBeDisabled();
  await start.fill("07:30");
  await expect(create).toBeEnabled();
  await create.click();
  await expect(page).toHaveURL(/admin\/bookings\/(?!new)[^/]+$/);
  await page.goto("/admin");
  await expect(schedule.getByText(/3 appointments/)).toBeVisible();
});

test("week at a glance browses real bookings and opens the selected calendar day", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-11T22:00:00Z"));
  await page.goto("/admin");
  const panel = page.getByRole("region", { name: "Your week at a glance" });
  const days = () => panel.getByRole("listitem");
  await expect(days()).toHaveCount(7);
  await expect(
    panel.getByRole("link", { name: /Saturday 12 December 2026, 2 bookings/ }),
  ).toHaveAttribute("aria-current", "date");
  await panel.getByRole("button", { name: "Next week" }).click();
  await expect(
    panel.getByRole("link", { name: /Monday 14 December 2026, 1 booking/ }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Previous week" }).click();
  await expect(
    panel.getByRole("link", { name: /Saturday 12 December 2026, 2 bookings/ }),
  ).toBeVisible();

  await panel.getByRole("button", { name: "Month", exact: true }).click();
  await expect(days()).toHaveCount(31);
  await panel.getByRole("button", { name: "Next month" }).click();
  await expect(
    panel.getByRole("button", { name: "Choose date, January 2027" }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Previous month" }).click();
  await panel
    .getByRole("button", { name: "Choose date, December 2026" })
    .click();
  await page
    .getByRole("dialog", { name: "Choose a date" })
    .getByRole("button", { name: /15.*December/ })
    .click();
  await expect(
    panel.getByRole("link", { name: /15 December 2026, 0 bookings, selected/ }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Week", exact: true }).click();
  await expect(days()).toHaveCount(7);
  await panel
    .getByRole("link", { name: /15 December 2026, 0 bookings, selected/ })
    .click();
  await expect(page).toHaveURL(/admin\/calendar\?day=2026-12-15$/);
  await expect(
    page
      .getByRole("group", { name: "Calendar view" })
      .getByRole("button", { name: "Day", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByText("Tue, 15 Dec 2026", { exact: true }),
  ).toBeVisible();
});
