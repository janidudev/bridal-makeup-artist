import { chromium } from "@playwright/test";
const [base, route] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage();
const files = [];
page.on("response", async (r) => { const u = r.url(); if (u.split("?")[0].endsWith(".js")) { try { const b = await r.body(); files.push({ f: u.split("/").pop().split("?")[0], size: b.length, text: b.toString("utf8") }); } catch {} } });
await page.goto(base + "/" + route, { waitUntil: "networkidle" });
const probes = { dayPicker: /rdp-root|rdp-day/, sonner: /data-sonner-toaster/, demoStore: /lumiere-booking-demo-v1/, seedNames: /Charlotte Nguyen/, rhf: /useFieldArray|FormProvider/, zod: /ZodError/, recharts: /recharts-wrapper|recharts-surface/, motion: /AnimatePresence|MotionConfig/, radixPopover: /data-radix-popper-content-wrapper/, query: /QueryClientProvider|studio-query-changes/ };
let total = 0;
for (const x of files.sort((a, b) => b.size - a.size)) { total += x.size; console.log(x.f.padEnd(22), String(x.size).padStart(7), Object.entries(probes).filter(([, re]) => re.test(x.text)).map(([k]) => k).join(",")); }
console.log("TOTAL raw", total, "files", files.length);
await browser.close();
