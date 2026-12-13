import { chromium } from "@playwright/test";
const base = process.argv[2];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch();
async function visit(label, paths, init) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
  if (init) await ctx.addInitScript(init);
  const posts = [];
  ctx.on("request", (r) => { if (r.url().endsWith("/api/vitals")) posts.push({ method: r.method(), body: r.postData() }); });
  for (const p of paths) {
    const page = await ctx.newPage();
    await page.goto(base + p, { waitUntil: "load" });
    await wait(1500);
    await page.mouse.click(20, 400).catch(() => {});
    await wait(11000); // past the 10 s settle flush
    await page.close(); // pagehide flush
  }
  await wait(1500);
  const sent = posts.flatMap((p) => { try { return JSON.parse(p.body).metrics; } catch { return []; } });
  console.log(label.padEnd(18), "beacons:", posts.length, "| metrics:", sent.length, "| routes:", [...new Set(sent.map((m) => m.route))].join(", ") || "-", "| names:", [...new Set(sent.map((m) => m.name))].join(",") || "-");
  await ctx.close();
}
const paths = ["/", "/about", "/book", "/quote/SECRETTOKEN123abc", "/login", "/admin/enquiries/abc123def"];
await visit("normal", paths);
await visit("doNotTrack=1", ["/about"], () => Object.defineProperty(navigator, "doNotTrack", { get: () => "1" }));
await visit("globalPrivacyCtl", ["/about"], () => Object.defineProperty(navigator, "globalPrivacyControl", { get: () => true }));
await browser.close();
