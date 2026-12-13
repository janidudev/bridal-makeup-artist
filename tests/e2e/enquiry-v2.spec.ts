import { expect, test } from "@playwright/test";
import { addDays, dayOf } from "../../src/lib/time";

const date = addDays(dayOf(Date.now(), "Australia/Sydney"), 44);
test.use({ video: "on" });

for (const width of [1440, 390]) {
  test.describe("enquiry recording at " + width, () => {
    test.use({ viewport: { width, height: 900 } });

    test("keeps editable details and submits an undecided location", async ({ page }, info) => {
      const timings: number[] = [];
      await page.goto("/");
      await page.getByRole("link", { name: "Check availability", exact: true }).click();
      const wizard = page.getByRole("region", { name: "Booking enquiry" });
      await expect(wizard.getByRole("button", { name: "2. Services" })).toBeDisabled();
      await expect(wizard.locator(".public-availability-grid button[data-state]").first()).toBeVisible();
      await wizard.getByLabel("Event date", { exact: true }).fill(date);
      await wizard.getByLabel("What time do you need to be ready?").fill("14:00");

      async function capture(name: string) {
        await expect(wizard.getByRole("heading", { name, exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await wizard.screenshot({
          path: info.outputPath(name.replace(/\W+/g, "-") + ".png"),
          style: ".public-header { visibility: hidden !important; }",
        });
      }
      async function advance(button: string, heading: string) {
        const elapsed = page.evaluate(({ button, heading }) => new Promise<number>((resolve, reject) => {
          const target = [...document.querySelectorAll(".consultation-actions button")].find((el) => el.textContent?.trim() === button);
          const timeout = window.setTimeout(() => reject(new Error("No step transition")), 5000);
          if (!target) { clearTimeout(timeout); reject(new Error("No action to measure")); return; }
          target.addEventListener("click", () => {
            const start = performance.now();
            const frame = () => {
              if (document.querySelector(".consultation-step h2")?.textContent === heading) {
                clearTimeout(timeout);
                resolve(performance.now() - start);
              } else requestAnimationFrame(frame);
            };
            requestAnimationFrame(frame);
          }, { once: true });
        }), { button, heading });
        await wizard.getByRole("button", { name: button, exact: true }).click();
        timings.push(await elapsed);
      }
      await capture("Tell us about your special day");
      await advance("Continue", "Create your beauty experience");
      await wizard.getByRole("button", { name: "Add Bridal hair & makeup" }).click();
      await wizard.getByRole("button", { name: "Add Bridesmaid makeup" }).click();
      await wizard.getByRole("button", { name: "Add one Bridesmaid makeup" }).click();
      await expect(wizard.locator(".consultation-estimate")).toContainText("$770.00");
      await capture("Create your beauty experience");
      await advance("Continue", "Where shall we get you ready?");
      await wizard.getByRole("radio", { name: /Come to my location/ }).check();
      await wizard.getByLabel("Venue name (optional)").fill("A garden venue");
      await expect(wizard.getByText(/discuss the location/)).toBeVisible();
      await wizard.getByRole("radio", { name: /I’m not sure yet/ }).check();
      await wizard.getByRole("radio", { name: /Come to my location/ }).check();
      await expect(wizard.getByLabel("Venue name (optional)")).toHaveValue("A garden venue");
      await wizard.getByRole("radio", { name: /I’m not sure yet/ }).check();
      await capture("Where shall we get you ready?");
      await advance("Continue", "Let’s make it personal");
      await wizard.getByRole("button", { name: "Review enquiry" }).click();
      await expect(wizard.getByLabel("Full name")).toBeFocused();
      await wizard.getByLabel("Full name").fill("Design Review");
      await wizard.getByLabel("Email address").fill("design-review@example.com");
      await wizard.getByLabel("Phone number").fill("0412 567 000");
      await wizard.getByLabel(/I’ve read and accept/).check();
      await capture("Let’s make it personal");
      await advance("Review enquiry", "Review your enquiry");
      await wizard.getByRole("button", { name: "Edit your details" }).click();
      await expect(wizard.getByLabel("Email address")).toHaveValue("design-review@example.com");
      await wizard.getByRole("button", { name: "Review enquiry" }).click();
      await expect(wizard.getByText("To be confirmed", { exact: true })).toBeVisible();
      await capture("Review your enquiry");
      await wizard.getByRole("button", { name: "Submit my enquiry" }).click();
      await capture("Enquiry received");
      await expect(wizard.getByText(/LB-/)).toBeVisible();
      await info.attach("step-feedback-ms", { body: JSON.stringify(timings), contentType: "application/json" });
    });
  });
}

test("event screen fits seven widths and honours reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/book");
  const wizard = page.getByRole("region", { name: "Booking enquiry" });
  await expect(wizard).toBeVisible();
  await wizard.getByRole("radio", { name: "Wedding" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(wizard.getByRole("radio", { name: "Engagement" })).toBeChecked();
  for (const width of [1920, 1440, 1280, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await expect(page.locator(".consultation-progress li").first()).toHaveCSS("animation-name", "none");
});
