import { expect, test } from "@playwright/test";

const week = '[data-slot="event-calendar-time-grid"][data-view="week"]';

test("mobile record lists, hours, overview and navigation fit at 320 and 390 pixels", async ({
  page,
}) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of ["enquiries", "bookings", "customers", "services"]) {
      await page.goto("/admin/" + name);
      const list = page.locator(".mobile-record-list");
      await expect(list.getByLabel("Sort by")).toBeVisible();
      await expect(
        list.getByRole("link", { name: /^(Manage enquiry|View booking|Open|Edit) / }).first(),
      ).toBeVisible();
      expect(await list.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
        0,
      );
    }
    await page.goto("/admin/availability");
    const hours = page.getByRole("region", { name: "Weekly working hours" });
    await hours
      .getByRole("button", { name: "Add working hours" })
      .first()
      .click();
    await expect(
      hours.getByRole("button", { name: "Remove period 2" }),
    ).toBeVisible();
    expect(await hours.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
      0,
    );
    await hours.getByRole("button", { name: "Remove period 2" }).click();
    await page.goto("/admin");
    const completed = page
      .getByRole("link", { name: /Completed appointments/ })
      .first();
    await expect(completed).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBe(0);

    await page.goto("/");
    const trigger = page.getByRole("button", { name: "Open website menu" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("dialog", { name: "Studio menu" });
    await expect(menu.getByRole("link", { name: "Home" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await trigger.click();
    await menu.getByRole("link", { name: "Portfolio" }).click();
    await expect(page).toHaveURL(/\/#portfolio$/);
    await expect(menu).toBeHidden();
  }
});

test("mobile week scrolls the dates and events together and preserves the view through resizing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/admin/calendar");
  await page.getByRole("button", { name: "Week", exact: true }).click();
  const viewport = page.locator(week + ' [data-slot="scroll-area-viewport"]');
  await expect(viewport).toBeVisible();
  await viewport.evaluate((el) => {
    el.scrollLeft = 180;
  });
  const grid = page.locator(week);
  await expect
    .poll(() =>
      grid.evaluate((el) => {
        const day = el.querySelector(
          '[data-slot="event-calendar-day-column"]',
        )!;
        const header = el.querySelector(
          '[data-slot="event-calendar-day-header"]',
        )!;
        return Math.abs(
          day.getBoundingClientRect().left -
            header.getBoundingClientRect().left,
        );
      }),
    )
    .toBeLessThan(2);
  expect(
    await grid
      .locator('[data-slot="event-calendar-day-column"]')
      .first()
      .evaluate((el) => el.clientWidth),
  ).toBeGreaterThan(100);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBe(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(grid).toBeVisible();
});

test("after-hours calendar offers the next opening and named popovers restore focus", async ({
  page,
}) => {
  await page.addInitScript((now) => {
    window.Date = new Proxy(window.Date, {
      get: (target, key, receiver) =>
        key === "now" ? () => now : Reflect.get(target, key, receiver),
      construct: (target, args, newTarget) =>
        Reflect.construct(target, args.length ? args : [now], newTarget),
    });
  }, Date.parse("2026-12-12T09:00:00Z"));
  await page.goto("/admin/calendar");
  for (const [button, name] of [
    ["Go to date", "Go to date"],
    ["Filters", "Visible events"],
  ]) {
    const trigger = page.getByRole("button", { name: button, exact: true });
    await trigger.click();
    await expect(page.getByRole("dialog", { name })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  }
  await page.getByRole("button", { name: "Select time", exact: true }).click();
  const slot = page.getByRole("dialog", { name: "Calendar time slot" });
  await expect(
    slot.getByRole("button", { name: "New booking" }),
  ).toBeDisabled();
  await slot.getByRole("button", { name: "Next available time" }).click();
  await expect(slot.getByLabel("Start", { exact: true })).toHaveValue(
    /^2026-12-13T/,
  );
  await expect(slot.getByRole("button", { name: "New booking" })).toBeEnabled();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Schedule segments", exact: true })
    .click();
  const segments = page.getByRole("dialog", { name: "Schedule segments" });
  const traffic = segments
    .getByRole("button", { name: /Traffic buffer/ })
    .first();
  expect((await traffic.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await traffic.click();
  await expect(
    page.getByRole("dialog", { name: "Isla Bennett" }),
  ).toBeVisible();
});
