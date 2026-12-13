import { expect, test } from "@playwright/test";

test("the homepage catches a continuous scroll at the wizard and releases the next gesture", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const section = page.locator("#enquire");
  await section.evaluate((element) => {
    window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY - 650);
  });
  await expect(section.locator(".consultation-form")).toBeAttached();
  const measure = await page.evaluateHandle(() => {
    const section = document.querySelector("#enquire")!;
    const header = document.querySelector(".public-header")!;
    const positions: number[] = [];
    const track = () => positions.push(section.getBoundingClientRect().top - header.getBoundingClientRect().bottom);
    window.addEventListener("scroll", track, { passive: true });
    return { positions, stop: () => window.removeEventListener("scroll", track) };
  });
  await page.mouse.move(20, 460);
  await page.mouse.wheel(0, 290);
  for (let tick = 0; tick < 7; tick++) {
    await page.mouse.wheel(0, 65);
  }
  await expect.poll(() => section.evaluate((element) => {
    const headerBottom = document.querySelector(".public-header")!.getBoundingClientRect().bottom;
    return Math.abs(element.getBoundingClientRect().top - headerBottom);
  })).toBeLessThan(3);
  const positions = await measure.evaluate(({ positions, stop }) => {
    stop();
    return positions;
  });
  expect(positions.length).toBeGreaterThan(3);
  expect(positions.every((position, index) => position >= -2 && (!index || position <= positions[index - 1] + 2))).toBe(true);
  await expect(section.getByRole("button", { name: "Continue", exact: true })).toBeInViewport();
  await expect(section.locator(".consultation-progress")).toBeInViewport();
  await page.screenshot({ path: test.info().outputPath("wizard-aligned.png") });

  const body = await section.locator(".consultation-body").boundingBox();
  expect(body).not.toBeNull();
  await page.mouse.move(body!.x + body!.width / 2, body!.y + 32);
  await page.mouse.wheel(0, 320);
  await expect.poll(() => section.evaluate((element) => element.getBoundingClientRect().top)).toBeLessThan(-100);
  const top = page.getByRole("link", { name: "Back to top" });
  await top.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(2);
  await expect(page.locator(".public-brand")).toBeFocused();
});

test("the embedded wizard fits a tall phone and allows scrolling below it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const section = page.locator("#enquire");
  await section.evaluate((element) => {
    window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY - 650);
  });
  await expect(section.locator(".consultation-form")).toBeAttached();
  const touch = await page.context().newCDPSession(page);
  await touch.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  async function swipe(distance: number) {
    const start = 730;
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: 8, y: start }],
    });
    for (let step = 1; step <= 12; step++) {
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: 8, y: start - (distance * step) / 12 }],
      });
    }
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  await swipe(360);
  await expect.poll(() => section.evaluate((element) => {
    const header = document.querySelector(".public-header")!;
    const { top, bottom } = element.getBoundingClientRect();
    return Math.max(Math.abs(top - header.getBoundingClientRect().bottom), Math.abs(bottom - innerHeight));
  })).toBeLessThan(3);
  await expect(section.getByRole("button", { name: "Continue", exact: true })).toBeInViewport();
  await page.screenshot({ path: test.info().outputPath("wizard-phone.png") });
  await swipe(350);
  await expect.poll(() => section.evaluate((element) => element.getBoundingClientRect().top)).toBeLessThan(-100);
});

test("the wizard keeps regular page scrolling with reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const hydrationErrors: string[] = [];
  page.on("console", (message) => {
    if (/hydrat/i.test(message.text()) && message.type() === "error")
      hydrationErrors.push(message.text());
  });
  await page.goto("/");
  const section = page.locator("#enquire");
  await section.evaluate((element) => {
    window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY - 650);
  });
  await expect(section.locator(".consultation-form")).toBeAttached();
  await page.mouse.move(20, 460);
  await page.mouse.wheel(0, 290);
  await expect.poll(() => section.evaluate((element) => element.getBoundingClientRect().top)).toBeLessThan(400);
  // Allow the normal alignment delay to pass while observing that the browser stays here.
  await expect.poll(async () => {
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 220)));
    return section.evaluate((element) => element.getBoundingClientRect().top);
  }).toBeGreaterThan(250);
  expect(hydrationErrors).toEqual([]);
});
import { addDays, dayOf } from "../../src/lib/time";
import { seed } from "../../src/lib/seed";

const date = addDays(dayOf(Date.now(), "Australia/Sydney"), 44);
test.use({ video: "on" });

for (const [width, height] of [
  [1920, 1080],
  [1440, 900],
  [1366, 768],
  [1280, 720],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [360, 800],
]) {
  test.describe("enquiry recording at " + width, () => {
    test.use({ viewport: { width, height } });

    test("keeps editable details and submits an undecided location", async ({
      page,
    }, info) => {
      const timings: number[] = [];
      const layouts: unknown[] = [];
      await page.goto("/");
      await page
        .getByRole("link", { name: "Check availability", exact: true })
        .click();
      const wizard = page.getByRole("region", { name: "Booking enquiry" });
      await expect(
        wizard.getByRole("button", { name: "2. Services" }),
      ).toBeDisabled();
      await expect(
        wizard.locator(".public-availability-grid button[data-state]").first(),
      ).toBeVisible();
      await wizard.getByText("Enter a date directly", { exact: true }).click();
      await wizard.getByLabel("Event date", { exact: true }).fill(date);
      await wizard.getByText("Enter a date directly", { exact: true }).click();
      await wizard
        .getByLabel("What time do you need to be ready?")
        .selectOption("14:00");

      async function capture(name: string) {
        await expect(
          wizard.getByRole("heading", { name, exact: true }),
        ).toBeVisible();
        if (width >= 720 && name !== "Enquiry received")
          await expect(wizard.locator(".consultation-actions")).toBeInViewport({
            ratio: 1,
          });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        const layout = await wizard.evaluate((node) => {
          const body = node.querySelector(".consultation-body")!;
          const footer = node.querySelector(".consultation-actions");
          const columns = node.querySelector(".consultation-columns")!;
          const siteHeader = document
            .querySelector(".public-header")!
            .getBoundingClientRect();
          const actions = footer?.getBoundingClientRect();
          return {
            scrollY: window.scrollY,
            footerBottom: actions?.bottom,
            innerHeight,
            contentOverflow: Math.max(0, body.scrollHeight - body.clientHeight),
            footerInView:
              !actions ||
              (actions.top >= siteHeader.bottom - 1 &&
                actions.bottom <= innerHeight + 1),
            columns:
              getComputedStyle(columns).gridTemplateColumns.split(" ").length,
          };
        });
        layouts.push({ name, ...layout });
        if (width >= 720)
          expect(layout.footerInView, JSON.stringify({ name, ...layout })).toBe(
            true,
          );
        if (
          width >= 720 &&
          name !== "Review your enquiry" &&
          name !== "Enquiry received"
        )
          expect(layout.columns).toBe(2);
        await wizard.screenshot({
          path: info.outputPath(name.replace(/\W+/g, "-") + ".png"),
          style: ".public-header { visibility: hidden !important; }",
        });
      }
      async function advance(button: string, heading: string) {
        const elapsed = page.evaluate(
          ({ button, heading }) =>
            new Promise<number>((resolve, reject) => {
              const target = [
                ...document.querySelectorAll(".consultation-actions button"),
              ].find((el) => el.textContent?.trim() === button);
              const timeout = window.setTimeout(
                () => reject(new Error("No step transition")),
                5000,
              );
              if (!target) {
                clearTimeout(timeout);
                reject(new Error("No action to measure"));
                return;
              }
              target.addEventListener(
                "click",
                () => {
                  const start = performance.now();
                  const frame = () => {
                    if (
                      document.querySelector(".consultation-step h2")
                        ?.textContent === heading
                    ) {
                      clearTimeout(timeout);
                      resolve(performance.now() - start);
                    } else requestAnimationFrame(frame);
                  };
                  requestAnimationFrame(frame);
                },
                { once: true },
              );
            }),
          { button, heading },
        );
        await wizard.getByRole("button", { name: button, exact: true }).click();
        timings.push(await elapsed);
      }
      await capture("Tell us about your special day");
      await advance("Continue", "Create your beauty experience");
      await wizard
        .getByRole("button", { name: "Add Bridal hair & makeup" })
        .click();
      await wizard
        .getByRole("button", { name: "Add Bridesmaid makeup" })
        .click();
      await wizard
        .getByRole("button", { name: "Add one Bridesmaid makeup" })
        .click();
      await expect(wizard.locator(".consultation-estimate")).toContainText(
        "$770.00",
      );
      await capture("Create your beauty experience");
      await advance("Continue", "Where shall we get you ready?");
      await wizard.getByRole("radio", { name: /Come to my location/ }).check();
      await wizard.getByLabel("Venue name (optional)").fill("A garden venue");
      await expect(wizard.getByText(/discuss the location/)).toBeVisible();
      await wizard.getByRole("radio", { name: /I’m not sure yet/ }).check();
      await wizard.getByRole("radio", { name: /Come to my location/ }).check();
      await expect(wizard.getByLabel("Venue name (optional)")).toHaveValue(
        "A garden venue",
      );
      await wizard.getByRole("radio", { name: /I’m not sure yet/ }).check();
      await capture("Where shall we get you ready?");
      await advance("Continue", "Let’s make it personal");
      await wizard.getByRole("button", { name: "Review enquiry" }).click();
      await expect(wizard.getByLabel("Full name")).toBeFocused();
      await wizard.getByLabel("Full name").fill("Design Review");
      await wizard
        .getByLabel("Email address")
        .fill("design-review@example.com");
      await wizard.getByLabel("Phone number").fill("0412 567 000");
      await wizard.getByLabel(/I’ve read and accept/).check();
      await capture("Let’s make it personal");
      await advance("Review enquiry", "Review your enquiry");
      await wizard.getByRole("button", { name: "Edit your details" }).click();
      await expect(wizard.getByLabel("Email address")).toHaveValue(
        "design-review@example.com",
      );
      await wizard.getByRole("button", { name: "Review enquiry" }).click();
      await expect(
        wizard.getByText("To be confirmed", { exact: true }),
      ).toBeVisible();
      await capture("Review your enquiry");
      await wizard.getByRole("button", { name: "Submit my enquiry" }).click();
      await capture("Enquiry received");
      await expect(wizard.getByText(/LB-/)).toBeVisible();
      await info.attach("step-layouts", {
        body: JSON.stringify(layouts),
        contentType: "application/json",
      });
      await info.attach("step-feedback-ms", {
        body: JSON.stringify(timings),
        contentType: "application/json",
      });
    });
  });
}

test("event screen fits seven widths and honours reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/book");
  const wizard = page.getByRole("region", { name: "Booking enquiry" });
  await expect(wizard).toBeVisible();
  await wizard.getByRole("radio", { name: "Wedding" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(wizard.getByRole("radio", { name: "Engagement" })).toBeChecked();
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await expect(page.locator(".consultation-progress li").first()).toHaveCSS(
    "animation-name",
    "none",
  );
});

test("a short viewport keeps the wizard usable with keyboard navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/book");
  const wizard = page.getByRole("region", { name: "Booking enquiry" });
  const calendar = wizard.getByRole("region", {
    name: "Appointment availability",
  });
  const nextMonth = calendar.getByRole("button", { name: "Next month" });
  const month = await calendar.getByRole("heading").textContent();
  await nextMonth.focus();
  await page.keyboard.press("Enter");
  await expect(calendar.getByRole("heading")).not.toHaveText(month!);
  const day = calendar.locator("button[data-date]:enabled").first();
  await day.focus();
  await page.keyboard.press("Enter");
  await expect(day).toHaveAttribute("aria-pressed", "true");
  await wizard.getByLabel("What time do you need to be ready?").selectOption("14:00");
  await wizard.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    wizard.getByRole("heading", { name: "Create your beauty experience" }),
  ).toBeFocused();
  await wizard.getByRole("button", { name: "Back", exact: true }).click();
  await expect(
    wizard.getByLabel("What time do you need to be ready?"),
  ).toHaveValue("14:00");
});

test("a long service catalogue scrolls inside the desktop wizard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/login");
  const workspace = seed();
  const service = workspace.services.find((item) => item.id === "event")!;
  workspace.services.push(
    ...Array.from({ length: 20 }, (_, index) => ({
      ...service,
      id: "extra-" + index,
      name: "Additional makeup service " + index,
      image: undefined,
    })),
  );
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
  await page.goto("/book");
  const wizard = page.getByRole("region", { name: "Booking enquiry" });
  await wizard.getByRole("radio", { name: "Special occasion" }).check();
  await wizard.getByText("Enter a date directly", { exact: true }).click();
  await wizard.getByLabel("Event date", { exact: true }).fill(date);
  await wizard.getByRole("button", { name: "Continue", exact: true }).click();
  const actions = wizard.locator(".consultation-actions");
  await expect(actions).toBeInViewport({ ratio: 1 });
  await wizard
    .getByRole("button", {
      name: "Add Additional makeup service 19",
      exact: true,
    })
    .click();
  await expect(
    wizard.getByRole("region", { name: "Selected services" }),
  ).toContainText("Additional makeup service 19");
  await expect(actions).toBeInViewport({ ratio: 1 });
  expect(
    await wizard
      .locator(".consultation-body")
      .evaluate((body) => body.scrollTop),
  ).toBeGreaterThan(0);
});
