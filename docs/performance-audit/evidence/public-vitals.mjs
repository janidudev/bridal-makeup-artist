import { chromium } from "@playwright/test";
const base = process.argv[2];
const routes = (process.env.VITALS_ROUTES ?? "/,/services,/portfolio,/about,/contact,/book").split(",");
const profiles = {
  desktop: { viewport: { width: 1440, height: 900 } },
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, throttle: { cpu: 4, latency: 150, down: (1.6 * 1024 * 1024) / 8, up: (750 * 1024) / 8 } },
};
const runs = Number(process.env.VITALS_RUNS ?? 3);
const browser = await chromium.launch();
const out = [];
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]; };
for (const [pname, prof] of Object.entries(profiles)) {
  for (const route of routes) {
    const samples = [];
    for (let i = 0; i < runs; i++) {
      const ctx = await browser.newContext({ viewport: prof.viewport, isMobile: prof.isMobile, hasTouch: prof.hasTouch });
      const page = await ctx.newPage();
      if (prof.throttle) {
        const cdp = await ctx.newCDPSession(page);
        await cdp.send("Network.enable");
        await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: prof.throttle.latency, downloadThroughput: prof.throttle.down, uploadThroughput: prof.throttle.up });
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: prof.throttle.cpu });
      }
      await page.addInitScript(() => {
        window.__v = { lcp: 0, cls: 0, tbt: 0, long: 0 };
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__v.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__v.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__v.long++; window.__v.tbt += Math.max(0, e.duration - 50); } }).observe({ type: "longtask", buffered: true });
      });
      await page.goto(base + route, { waitUntil: "load", timeout: 90000 });
      await page.waitForTimeout(2500);
      const m = await page.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0];
        const res = performance.getEntriesByType("resource");
        const sum = (f) => res.filter(f).reduce((a, r) => a + r.encodedBodySize, 0);
        const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
        return {
          ttfb: Math.round(nav.responseStart), fcp: Math.round(fcp), lcp: Math.round(window.__v.lcp), cls: +window.__v.cls.toFixed(3), tbt: Math.round(window.__v.tbt), longTasks: window.__v.long,
          docBytes: nav.encodedBodySize, jsBytes: sum((r) => r.name.split("?")[0].endsWith(".js")), cssBytes: sum((r) => r.name.split("?")[0].endsWith(".css")),
          imgBytes: sum((r) => r.initiatorType === "img" || r.name.includes("/_next/image")), fontBytes: sum((r) => /\.(woff2?|ttf)(\?|$)/.test(r.name)),
          requests: res.length, api: res.filter((r) => r.name.includes("/api/")).map((r) => new URL(r.name).pathname + " " + Math.round(r.duration) + "ms"),
        };
      });
      samples.push(m);
      await ctx.close();
    }
    const agg = {};
    for (const k of ["ttfb", "fcp", "lcp", "tbt"]) {
      agg[k + "_p50"] = pct(samples.map((s) => s[k]), 50);
      agg[k + "_max"] = Math.max(...samples.map((s) => s[k]));
    }
    agg.cls_max = Math.max(...samples.map((s) => s.cls));
    for (const k of ["docBytes", "jsBytes", "cssBytes", "imgBytes", "fontBytes", "requests", "longTasks"]) agg[k] = pct(samples.map((s) => s[k]), 50);
    agg.api = samples.at(-1).api.join(", ");
    out.push({ profile: pname, route, ...agg });
    console.error(pname, route, JSON.stringify(agg));
  }
}
console.log(JSON.stringify(out, null, 2));
await browser.close();
