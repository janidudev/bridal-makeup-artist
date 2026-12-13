import { chromium } from "@playwright/test";
const [base, route] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage();
const files = [];
page.on("response", async (r) => { const u = r.url(); if (u.endsWith(".js")) { try { const b = await r.body(); files.push({ f: u.split("/").pop(), size: b.length, text: b.toString("utf8") }); } catch {} } });
await page.goto(base + "/" + route, { waitUntil: "networkidle" });
const markers = { "react-dom": /react-dom|__reactFiber/, tanstackQuery: /QueryClient|queryCache/, devtools: /ReactQueryDevtools|tsqd-/, sonner: /data-sonner-toaster|sonner-toast/, motion: /AnimatePresence|useScroll|motionValue/, zod: /ZodError|ZodType/, hookform: /useForm|react-hook-form/, radix: /data-radix|Radix/, lucide: /lucide/, dateFns: /differenceInCalendarDays|startOfWeek/, betterAuth: /better-auth|signInEmail/, studioAdmin: /studio-brand|AdminShell|data-benchmark-persistent/, bookingWizard: /Booking enquiry|consultation-time-select/, schedule: /candidateStarts|bufferBefore/, reactTable: /getCoreRowModel/, dayPicker: /rdp-|DayPicker/ };
for (const x of files.sort((a, b) => b.size - a.size)) {
  const hit = Object.entries(markers).filter(([, re]) => re.test(x.text)).map(([k]) => k);
  console.log(x.f.padEnd(22), String(x.size).padStart(7), hit.join(","));
}
console.log("total raw", files.reduce((a, x) => a + x.size, 0), "files", files.length);
await browser.close();
