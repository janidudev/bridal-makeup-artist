import { expect, test, type Page } from "@playwright/test";
import { seed } from "../../src/lib/seed";
import type { Workspace } from "../../src/lib/model";

test.use({ timezoneId: "Asia/Colombo" });

const fixed = Date.parse("2030-07-15T20:30:00Z");
async function freezeDate(page: Page, time = fixed) {
  // Preserve newTarget so date-fns TZDate keeps its native Date subclass.
  await page.addInitScript((now) => {
    window.Date = new Proxy(window.Date, {
      get(target, key, receiver) {
        return key === "now" ? () => now : Reflect.get(target, key, receiver);
      },
      construct(target, argumentsList, newTarget) {
        return Reflect.construct(
          target,
          argumentsList.length ? argumentsList : [now],
          newTarget,
        );
      },
    });
  }, time);
}
const date = "2030-07-16";
const views = '[data-slot="event-calendar-content"]';

test("ReUI switches views, opens appointment information and persists display settings", async ({
  page,
}) => {
  await freezeDate(page);
  await page.goto("/admin/calendar");
  await expect(page.locator(views)).toHaveAttribute("data-view", "week");
  const title = page.locator(".calendar-period");
  const current = await title.innerText();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(title).not.toHaveText(current);
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(title).toHaveText(current);
  await page.getByRole("button", { name: "Go to date" }).click();
  await expect(page.getByRole("grid", { name: "July 2030" })).toBeVisible();
  await page.getByRole("button", { name: /Tuesday, 16 July 2030/ }).click();
  await page.getByRole("button", { name: "Month", exact: true }).click();
  await expect(page.locator(views)).toHaveAttribute("data-view", "month");
  await page.getByRole("button", { name: "Agenda", exact: true }).click();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByLabel("Packing and buffers", { exact: true }).check();
  await page.keyboard.press("Escape");
  await expect(page.locator(views)).toHaveAttribute("data-view", "agenda");
  const firstDay = page
    .locator('[data-slot="event-calendar-agenda-day"]')
    .first();
  await expect(firstDay).toHaveAccessibleName(/16 Jul(?:y)? 2030/);
  await expect(
    firstDay.locator(".agenda-row .studio-event-time").nth(1),
  ).toContainText("1:00 pm");
  const operations = firstDay.locator(".agenda-operations").first();
  await operations.locator("summary").click();
  await expect(operations.locator(".studio-event-time").first()).toContainText(
    "10:30 am",
  );
  await page
    .locator('[data-kind="appointment"] .agenda-row')
    .filter({ hasText: "Mia Thompson" })
    .click();
  const details = page.getByRole("dialog", { name: "Mia Thompson" });
  await expect(details.getByRole("link", { name: /@/ })).toBeVisible();
  await expect(details.getByText("Bridal trial × 1")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Calendar settings" }).click();
  await page.getByLabel("Default view").selectOption("agenda");
  await page.getByLabel("Time format").selectOption("24h");
  await page.getByLabel("Show pending enquiries").uncheck();
  await page.getByRole("button", { name: "Save calendar settings" }).click();
  await expect(
    page.getByRole("dialog", { name: "Calendar settings" }),
  ).toBeHidden();
  await page.reload();
  await expect(page.locator(views)).toHaveAttribute("data-view", "agenda");
  await expect(
    page
      .locator(".studio-event-time")
      .filter({ hasText: "09:00 to 10:30" })
      .first(),
  ).toBeVisible();
  await expect(page.locator('.agenda-entry[data-kind="enquiry"]')).toHaveCount(
    0,
  );
});

test("drag selects a range and hands it to the booking editor, which uses selected services", async ({
  page,
}) => {
  await freezeDate(page);
  await page.goto("/admin/calendar");
  await page.getByRole("button", { name: "Day", exact: true }).click();
  const grid = page.locator('[data-slot="event-calendar-time-grid"]');
  const column = grid.locator('[data-slot="event-calendar-day-column"]');
  await expect(column).toBeVisible();
  const viewport = grid.locator('[data-slot="scroll-area-viewport"]');
  await viewport.evaluate((node) => {
    node.scrollTop = 9 * 88;
  });
  const box = await column.boundingBox();
  const height = await grid.evaluate((element) =>
    parseFloat(getComputedStyle(element).getPropertyValue("--ec-hour-height")),
  );
  const axisStart = Number(await column.getAttribute("data-ec-bounds-start"));
  const point = (minutes: number) =>
    box!.y + ((minutes - axisStart) * height) / 60;
  await page.mouse.move(box!.x + 30, point(14 * 60 + 34));
  await page.mouse.down();
  await page.mouse.move(box!.x + 30, point(15 * 60 + 30), { steps: 14 });
  await page.mouse.up();
  const drawer = page.getByRole("dialog", { name: "New booking" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByLabel("Event date")).toHaveValue(date);
  await expect(drawer.getByLabel("Start time", { exact: true })).toHaveValue(
    "14:30",
  );
  const scrolled = await viewport.evaluate((node) => node.scrollTop);
  await drawer.getByText("Adjust booking details", { exact: true }).click();
  await expect(
    page.getByLabel("Adjust appointment duration (minutes)"),
  ).toHaveValue("60");
  await page
    .getByRole("combobox", { name: "Customer", exact: true })
    .selectOption("customer-0");
  await page.getByLabel("Add service").selectOption("event");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(
    page.getByLabel("Adjust appointment duration (minutes)"),
  ).toHaveValue("");
  await page
    .getByRole("button", { name: "Create booking", exact: true })
    .click();
  await expect(drawer.getByRole("alert")).toContainText(
    "insufficient time between appointments for preparation and travel",
  );
  await page.getByLabel("Start time", { exact: true }).fill("16:00");
  await page
    .getByRole("button", { name: "Create booking", exact: true })
    .click();
  await expect(drawer).toBeHidden();
  await expect(page.locator(views)).toHaveAttribute("data-view", "day");
  expect(await viewport.evaluate((node) => node.scrollTop)).toBe(scrolled);
  await expect(
    page
      .locator('[data-kind="appointment"]')
      .filter({ hasText: "Charlotte Nguyen" }),
  ).toBeVisible();
});

test("mobile tap range rejects hidden travel and saves available blocked time", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await freezeDate(page);
  await page.goto("/admin/calendar");
  await expect(page.locator(views)).toHaveAttribute("data-view", "day");
  await expect(
    page.getByRole("button", { name: "Week", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByLabel("Travel and traffic", { exact: true }).uncheck();
  await page.keyboard.press("Escape");
  await expect(
    page.locator('.studio-event-chip[data-kind="travel"]'),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Select time" }).click();
  const slot = page.getByRole("dialog", { name: "Calendar time slot" });
  await slot.getByLabel("Start", { exact: true }).fill(date + "T12:00");
  await slot.getByLabel("End", { exact: true }).fill(date + "T12:15");
  await expect(slot.getByRole("alert")).toContainText("reserved travel");
  await expect(
    slot.getByRole("button", { name: "Block this time" }),
  ).toBeDisabled();
  await slot.getByLabel("Start", { exact: true }).fill(date + "T07:00");
  await slot.getByLabel("End", { exact: true }).fill(date + "T07:30");
  await slot.getByRole("button", { name: "Block this time" }).click();
  const block = page.getByRole("dialog", { name: "Block availability" });
  await expect(block.getByLabel("Start time")).toHaveValue("07:00");
  await expect(block.getByLabel("End time")).toHaveValue("07:30");
  await block.getByLabel("Label", { exact: true }).fill("Studio tidy");
  await block.getByRole("button", { name: "Save blocked time" }).click();
  await expect(
    page.locator('[data-kind="blocked"]').filter({ hasText: "Studio tidy" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("booking details route reschedules and cancels, updating the calendar", async ({
  page,
}) => {
  await freezeDate(page);
  await page.goto("/admin/calendar");
  await page
    .locator('.studio-event-chip[data-kind="appointment"]')
    .filter({ hasText: "Mia Thompson" })
    .click();
  const sheet = page.getByRole("dialog", { name: "Mia Thompson" });
  await sheet.getByRole("link", { name: "Edit or reschedule" }).click();
  await page.getByLabel("Start time", { exact: true }).fill("10:00");
  await page.getByRole("button", { name: "Save booking", exact: true }).click();
  await expect(
    page.getByText("Booking rescheduled", { exact: true }).first(),
  ).toBeVisible();
  await page.goto("/admin/calendar");
  const event = page
    .locator('.studio-event-chip[data-kind="appointment"]')
    .filter({ hasText: "Mia Thompson" });
  await expect(event).toContainText("10:00 am");
  await event.click();
  await page
    .getByRole("dialog", { name: "Mia Thompson" })
    .getByRole("link", { name: "Cancel booking" })
    .click();
  await page
    .getByRole("dialog", { name: "Cancel booking" })
    .getByRole("button", { name: "Cancel booking" })
    .click();
  await expect(
    page.getByText("Cancelled", { exact: true }).first(),
  ).toBeVisible();
  await page.goto("/admin/calendar");
  await expect(event).toHaveCount(0);
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByLabel("Cancelled bookings").check();
  await expect(
    page
      .locator('.studio-event-chip[data-kind="cancelled"]')
      .filter({ hasText: "Mia Thompson" }),
  ).toHaveCount(1);
});

async function timelinePoint(
  page: Page,
  minuteOfDay: number,
  columnIndex = 0,
  xOffset = 24,
) {
  const grid = page.locator('[data-slot="event-calendar-time-grid"]');
  const column = grid
    .locator('[data-slot="event-calendar-day-column"]')
    .nth(columnIndex);
  const box = await column.boundingBox();
  if (!box) throw new Error("Calendar day column was unavailable.");
  const px = await grid.evaluate((element) =>
    parseFloat(getComputedStyle(element).getPropertyValue("--ec-hour-height")),
  );
  const start = Number(await column.getAttribute("data-ec-bounds-start"));
  return { x: box.x + xOffset, y: box.y + ((minuteOfDay - start) * px) / 60 };
}

test("clicks snap to fifteen minutes, upward dragging previews ninety minutes, and Escape cancels", async ({
  page,
}) => {
  await freezeDate(page);
  await page.goto("/admin/calendar");
  await expect(page.locator(views)).toHaveAttribute("data-view", "week");
  const wednesday = await timelinePoint(page, 10 * 60 + 16, 2);
  await page.mouse.click(wednesday.x, wednesday.y);
  const drawer = page.getByRole("dialog", { name: "New booking" });
  await expect(drawer.getByLabel("Event date")).toHaveValue("2030-07-17");
  await expect(drawer.getByLabel("Start time", { exact: true })).toHaveValue(
    "10:15",
  );
  await expect(
    drawer.getByLabel("Adjust appointment duration (minutes)"),
  ).toHaveValue("60");
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(
    page.locator('[data-slot="event-calendar-slot-draft"]'),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Day", exact: true }).click();
  const click = await timelinePoint(page, 8 * 60 + 16);
  await page.mouse.click(click.x, click.y);
  await expect(drawer.getByLabel("Start time", { exact: true })).toHaveValue(
    "08:15",
  );
  await page.keyboard.press("Escape");
  const from = await timelinePoint(page, 9 * 60, 0, 24);
  const end = await timelinePoint(page, 7 * 60 + 30, 0, 24);
  // Start on the open space just before the confirmed 9 am service.
  await page.mouse.move(from.x, from.y - 4);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 12 });
  await expect(
    page.locator('[data-slot="event-calendar-slot-draft"]'),
  ).toContainText("90 min");
  await page.mouse.up();
  await expect(
    drawer.getByLabel("Adjust appointment duration (minutes)"),
  ).toHaveValue("90");
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
});

test("drags across week columns, resizes after confirmation, and keeps logistics attached", async ({
  page,
}) => {
  await freezeDate(page);
  await page.goto("/admin/calendar");
  const chip = page
    .locator('.studio-event-chip[data-kind="appointment"]')
    .filter({ hasText: "Isla Bennett" });
  await expect(chip).toBeVisible();
  const viewport = page.locator(
    '[data-slot="event-calendar-time-grid"] [data-slot="scroll-area-viewport"]',
  );
  await viewport.evaluate((node) => {
    node.scrollTop = 7 * 88;
  });
  const source = await timelinePoint(page, 13 * 60 + 15, 1);
  const destination = await timelinePoint(page, 13 * 60 + 45, 2);
  await page.mouse.move(source.x, source.y);
  await page.mouse.down();
  await page.mouse.move(destination.x, destination.y, { steps: 16 });
  await expect(
    page.locator('[data-slot="event-calendar-drag-ghost"]'),
  ).toBeVisible();
  await page.mouse.up();
  const confirm = page.getByRole("dialog", { name: "Reschedule booking" });
  await expect(confirm).toContainText(/17 Jul(?:y)? 2030/);
  await confirm.getByRole("button", { name: "Confirm change" }).click();
  await expect(confirm).toBeHidden();
  await expect(chip).toContainText("1:30 pm");
  await chip.click();
  const sheet = page.getByRole("dialog", { name: "Isla Bennett" });
  await expect(sheet.getByText("12:20 pm to 1:00 pm")).toBeVisible();
  await page.keyboard.press("Escape");

  await viewport.evaluate((node) => {
    node.scrollTop = 9 * 88;
  });
  const button = chip.locator("..");
  const handle = button.locator(
    '[data-slot="event-calendar-resize-handle"][data-edge="end"]',
  );
  const rect = await handle.boundingBox();
  if (!rect) throw new Error("The resize handle was unavailable.");
  const px = rect.x + rect.width / 2;
  const py = rect.y + rect.height / 2;
  await page.mouse.move(px, py);
  await page.mouse.down();
  await page.mouse.move(px, py - 44, { steps: 8 });
  await expect(
    page.locator('[data-slot="event-calendar-drop-hint"]'),
  ).toContainText("at least 60 minutes");
  await page.mouse.up();
  await expect(
    page.getByRole("dialog", { name: "Change booking duration" }),
  ).toBeHidden();
  await page.mouse.move(px, py);
  await page.mouse.down();
  await page.mouse.move(px, py + 44, { steps: 8 });
  await page.mouse.up();
  const resize = page.getByRole("dialog", { name: "Change booking duration" });
  await expect(resize).toContainText("90 min");
  await resize.getByRole("button", { name: "Confirm change" }).click();
  await expect(resize).toBeHidden();
  await expect(chip).toContainText("3:00 pm");
});

test("month date navigation is separate from booking creation and date dragging", async ({
  page,
}) => {
  await freezeDate(page);
  await page.goto("/admin/calendar");
  await page.getByRole("button", { name: "Month", exact: true }).click();
  const cell = page.getByRole("gridcell", { name: /17 July/ });
  await cell.click({ position: { x: 15, y: 50 } });
  const drawer = page.getByRole("dialog", { name: "New booking" });
  await expect(drawer.getByLabel("Event date")).toHaveValue("2030-07-17");
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();

  const event = page
    .locator('.studio-event-chip[data-kind="appointment"]')
    .filter({ hasText: "Mia Thompson" });
  const box = await event.boundingBox();
  const target = await cell.boundingBox();
  if (!box || !target)
    throw new Error("The month move targets were unavailable.");
  await page.mouse.move(box.x + 8, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + 20, target.y + 55, { steps: 12 });
  await page.mouse.up();
  const confirm = page.getByRole("dialog", { name: "Reschedule booking" });
  await expect(confirm).toContainText(/17 Jul(?:y)? 2030 · 9:00 am/);
  await confirm.getByRole("button", { name: "Confirm change" }).click();
  await expect(cell.getByText("Mia Thompson")).toBeVisible();
  await cell.getByRole("button", { name: "Open day 17 July 2030" }).click();
  await expect(page.locator(views)).toHaveAttribute("data-view", "day");
  await expect(page.locator(".calendar-period")).toHaveText(
    /Wed, 17 Jul(?:y)? 2030/,
  );
});

test("touch opens an available slot and refuses a blocked slot", async ({
  browser,
}) => {
  const page = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 360, height: 800 },
    timezoneId: "Asia/Colombo",
  });
  try {
    await freezeDate(page);
    await page.goto("/admin/calendar");
    await expect(page.locator(views)).toHaveAttribute("data-view", "day");
    const time = await timelinePoint(page, 8 * 60 + 15);
    await page.touchscreen.tap(time.x, time.y);
    const drawer = page.getByRole("dialog", { name: "New booking" });
    await expect(drawer.getByLabel("Start time", { exact: true })).toHaveValue(
      "08:15",
    );
    await drawer.getByRole("button", { name: "Close new booking" }).tap();
    await expect(drawer).toBeHidden();
    await page.getByRole("button", { name: "Select time" }).tap();
    const slot = page.getByRole("dialog", { name: "Calendar time slot" });
    await slot.getByLabel("Start", { exact: true }).fill(date + "T08:00");
    await slot.getByLabel("End", { exact: true }).fill(date + "T08:30");
    await slot.getByRole("button", { name: "Block this time" }).tap();
    const block = page.getByRole("dialog", { name: "Block availability" });
    await block.getByLabel("Label", { exact: true }).fill("Studio meeting");
    await block.getByRole("button", { name: "Save blocked time" }).tap();
    await expect(
      page.locator('.studio-event-chip[data-kind="blocked"]'),
    ).toBeVisible();
    await page.touchscreen.tap(time.x, time.y);
    await expect(drawer).toBeHidden();
  } finally {
    await page.close();
  }
});

test("a failed reschedule request leaves the original booking visible and can be retried", async ({
  page,
}) => {
  await freezeDate(page);
  let workspace = seed(fixed);
  let uploads = 0;
  await page.route("**/admin/calendar", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      'data-booking-mode="demo"',
      'data-booking-mode="neon"',
    );
    await route.fulfill({ response, body });
  });
  await page.route("**/api/workspace", async (route) => {
    if (route.request().method() === "PUT") {
      uploads++;
      if (uploads === 1) {
        await route.fulfill({
          status: 503,
          json: { error: "The booking service is temporarily unavailable." },
        });
        return;
      }
      workspace = (route.request().postDataJSON() as { workspace: Workspace })
        .workspace;
    }
    await route.fulfill({ json: { workspace, revision: uploads > 1 ? 2 : 1 } });
  });
  await page.goto("/admin/calendar");
  await expect(page.locator(views)).toHaveAttribute("data-view", "week");
  const chip = page
    .locator('.studio-event-chip[data-kind="appointment"]')
    .filter({ hasText: "Mia Thompson" });
  await expect(chip).toContainText("9:00 am");
  const source = await timelinePoint(page, 9 * 60 + 15, 1);
  const destination = await timelinePoint(page, 9 * 60 + 45, 1);
  await page.mouse.move(source.x, source.y);
  await page.mouse.down();
  await page.mouse.move(destination.x, destination.y, { steps: 10 });
  await page.mouse.up();
  const confirm = page.getByRole("dialog", { name: "Reschedule booking" });
  await expect(confirm).toBeVisible();
  await expect(chip).toContainText("9:00 am");
  await confirm.getByRole("button", { name: "Confirm change" }).click();
  await expect(confirm.getByRole("alert")).toContainText(
    "temporarily unavailable",
  );
  await expect(chip).toContainText("9:00 am");
  await confirm.getByRole("button", { name: "Confirm change" }).click();
  await expect(confirm).toBeHidden();
  await expect(chip).toContainText("9:30 am");
  expect(uploads).toBe(2);
});

test("opens the full Sydney clock-change day and navigates across a year boundary", async ({
  page,
}) => {
  await freezeDate(page, Date.parse("2030-10-05T15:30:00Z"));
  await page.goto("/admin/calendar");
  await page.getByRole("button", { name: "Calendar settings" }).click();
  const preferences = page.getByRole("dialog", { name: "Calendar settings" });
  await preferences.getByLabel("Visible start").selectOption("0");
  await preferences.getByLabel("Visible end").selectOption("24");
  await preferences
    .getByRole("button", { name: "Save calendar settings" })
    .click();
  await expect(preferences).toBeHidden();
  await page
    .locator(".calendar-day-link")
    .filter({ hasText: "Clock change" })
    .click();
  await expect(page.locator(views)).toHaveAttribute("data-view", "day");
  const column = page.locator('[data-slot="event-calendar-day-column"]');
  await expect(column).toHaveAttribute("data-ec-bounds-end", "1380");
  const gutter = page.locator('[data-slot="event-calendar-time-gutter"]');
  await expect(gutter.getByText("2:00 am", { exact: true })).toHaveCount(0);
  await expect(gutter.getByText("3:00 am", { exact: true })).toBeAttached();

  await page.getByRole("button", { name: "Month", exact: true }).click();
  for (let step = 0; step < 3; step++)
    await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.locator(".calendar-period")).toHaveText("January 2031");
});

test("duplicates into a draft and discards it without creating a booking", async ({
  page,
}) => {
  await freezeDate(page);
  await page.goto("/admin/calendar");
  const chip = page
    .locator('.studio-event-chip[data-kind="appointment"]')
    .filter({ hasText: "Mia Thompson" });
  await chip.click();
  await page
    .getByRole("dialog", { name: "Mia Thompson" })
    .getByRole("button", { name: "Duplicate booking" })
    .click();
  const drawer = page.getByRole("dialog", { name: "New booking" });
  await expect(
    drawer.getByRole("combobox", { name: "Customer", exact: true }),
  ).toHaveValue("customer-5");
  await expect(
    drawer.getByRole("button", { name: "Remove Bridal trial", exact: true }),
  ).toBeVisible();
  await page.locator(".dialog-overlay").click({ position: { x: 16, y: 16 } });
  await expect(drawer).toBeHidden();
  await expect(chip).toHaveCount(1);
});

test("concurrent calendar saves reserve a conflicting slot only once", async ({
  page,
  context,
}) => {
  const second = await context.newPage();
  try {
    const drawers = await Promise.all(
      [page, second].map(async (tab) => {
        await freezeDate(tab);
        await tab.goto("/admin/calendar");
        await tab
          .getByRole("button", { name: "New booking", exact: true })
          .click();
        const drawer = tab.getByRole("dialog", { name: "New booking" });
        await drawer
          .getByRole("combobox", { name: "Customer", exact: true })
          .selectOption("customer-0");
        await drawer.getByLabel("Start time", { exact: true }).fill("16:00");
        await drawer.getByLabel("Add service").selectOption("event");
        await drawer.getByRole("button", { name: "Add", exact: true }).click();
        return drawer;
      }),
    );
    await Promise.all(
      drawers.map((drawer) =>
        drawer.getByRole("button", { name: "Create booking" }).click(),
      ),
    );
    await expect
      .poll(
        async () =>
          (
            await Promise.all(drawers.map((drawer) => drawer.isVisible()))
          ).filter(Boolean).length,
      )
      .toBe(1);
    const checks = await Promise.all(
      drawers.map(async (drawer) => {
        if (!(await drawer.isVisible())) return false;
        await expect(drawer.getByRole("alert")).toContainText(
          "insufficient time between appointments",
        );
        return true;
      }),
    );
    expect(checks.filter(Boolean)).toHaveLength(1);
    await page.goto("/admin/calendar");
    await expect(
      page
        .locator('.studio-event-chip[data-kind="appointment"]')
        .filter({ hasText: "Charlotte Nguyen" }),
    ).toHaveCount(1);
  } finally {
    await second.close();
  }
});

test("paints nonstandard travel minutes on the same axis as the slot hint", async ({
  page,
}) => {
  await freezeDate(page);
  await page.goto("/admin/calendar");
  await page.getByRole("button", { name: "Day", exact: true }).click();
  const travel = page
    .locator('.studio-event-chip[data-kind="travel"]')
    .filter({ hasText: "11:50 am" });
  await travel.scrollIntoViewIfNeeded();
  const box = (await travel.boundingBox())!;
  const start = await timelinePoint(page, 11 * 60 + 50);
  const end = await timelinePoint(page, 12 * 60 + 30);
  expect(Math.abs(box.y - start.y)).toBeLessThan(2);
  expect(Math.abs(box.height - (end.y - start.y))).toBeLessThan(2);
  const open = await timelinePoint(page, 11 * 60, 0, 24);
  await page.mouse.move(open.x, open.y);
  await expect(
    page.locator('[data-slot="event-calendar-slot-hint"]:visible'),
  ).toContainText("11:00 am");
  await page.mouse.move(box.x + 20, box.y + 4);
  await expect(
    page.locator('[data-slot="event-calendar-slot-hint"]:visible'),
  ).toHaveCount(0);
});

test("Calendar releases a visible hold at its expiry without navigating", async ({
  page,
}) => {
  await page.addInitScript((base) => {
    const virtualNow = () => base + Math.floor(performance.now());
    window.Date = new Proxy(window.Date, {
      get(target, key, receiver) {
        return key === "now" ? virtualNow : Reflect.get(target, key, receiver);
      },
      construct(target, args, newTarget) {
        return Reflect.construct(
          target,
          args.length ? args : [virtualNow()],
          newTarget,
        );
      },
    });
  }, fixed);
  await page.goto("/login");
  const workspace = seed(fixed);
  Object.assign(workspace.enquiries[0], {
    day: date,
    start: "2030-07-16T05:30:00.000Z",
    location: "Salon",
    holdUntil: new Date(fixed + 6500).toISOString(),
  });
  await page.evaluate(
    (value) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("lumiere-booking-demo-v1", 1);
        request.onupgradeneeded = () =>
          request.result.createObjectStore("workspace");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const transaction = request.result.transaction(
            "workspace",
            "readwrite",
          );
          transaction.objectStore("workspace").put(value, "main");
          transaction.oncomplete = () => {
            request.result.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      }),
    workspace,
  );
  await page.goto("/admin/calendar?day=" + date);
  const hold = page.locator('.studio-event-chip[data-kind="hold"]');
  await expect(hold).toHaveCount(1);
  await expect(hold).toHaveCount(0, { timeout: 9500 });
  await expect(page.locator(views)).toHaveAttribute("data-view", "day");
});
