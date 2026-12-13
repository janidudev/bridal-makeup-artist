import { registerHooks } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve as pathResolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { Resend } from "resend";

const source = new URL("../src/lib/", import.meta.url);
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (
      context.parentURL?.startsWith(source.href) &&
      /^\.\/[a-z-]+$/.test(specifier)
    ) {
      return next(specifier + ".ts", context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.startsWith(source.href) || !url.endsWith(".tsx"))
      return next(url, context);
    return {
      format: "module",
      source: ts.transpileModule(ts.sys.readFile(fileURLToPath(url)), {
        compilerOptions: {
          jsx: ts.JsxEmit.ReactJSX,
          module: ts.ModuleKind.ESNext,
        },
      }).outputText,
      shortCircuit: true,
    };
  },
});
const { appointmentEmail, appointmentEmailEvents, bridalQuoteEmail } =
  await import("../src/lib/email.ts");
const { studioEmailHtml } =
  await import("../src/lib/studio/email-template.tsx");
const { seed } = await import("../src/lib/seed.ts");
hooks.deregister();

const [recipient, flag] = process.argv.slice(2);
if (flag && flag !== "--send")
  throw new Error("Use a preview or the --send option.");
if (flag === "--send" && !/^[^@\s,]+@[^@\s,]+\.[^@\s,]+$/.test(recipient ?? ""))
  throw new Error("Supply exactly one test recipient.");
const origin = "https://studio.example";
const fixture = seed(Date.parse("2027-03-20T01:00:00Z"));
const studio = {
  ...fixture.settings,
  name: "Lumière Bridal | Email preview",
  email: "hello@studio.example",
  accent: "#80364b",
};
const usStudio = {
  ...studio,
  name: "Juniper Bridal | Email preview",
  artist: "Amelia Reed",
  timezone: "America/New_York",
  locale: "en-US",
  currency: "USD",
  accent: "#5d3144",
};
const booking = {
  ...fixture.bookings[1],
  reference: "TEST-1001",
  day: "2027-03-20",
  readyBy: "2027-03-20T05:00:00.000Z",
  start: "2027-03-20T01:00:00.000Z",
  eventType: "Wedding",
  address: {
    venue: "The Garden Pavilion",
    street: "12 Rose Lane",
    suburb: "Sydney",
    postcode: "2000",
    instructions: "",
  },
};
const customer = "Charlotte Montgomery-Rutherford";
const version = {
  version: 1,
  currency: "AUD",
  timezone: studio.timezone,
  scope: {
    day: booking.day,
    location: booking.location,
    address: booking.address,
    readyBy: booking.readyBy,
    lines: [
      { name: "Bridal hair and makeup", quantity: 1, rate: 48000 },
      { name: "Bridesmaid makeup", quantity: 4, rate: 14500 },
      { name: "Travel", quantity: 1, rate: 6500 },
    ],
    depositRequired: true,
    deposit: 25000,
    balanceDue: "2027-03-13",
    terms:
      "Please reply with any questions about the proposal or payment terms.",
  },
};
const samples = appointmentEmailEvents.map((event) => ({
  name: event,
  ...appointmentEmail(event, booking, studio, customer, {
    origin,
    previous: { ...booking, start: "2027-03-20T00:00:00.000Z" },
    message:
      event === "Additional information requested"
        ? "Could you share the number of people who will need hairstyling?"
        : undefined,
  }),
}));
for (const versionNumber of [1, 2]) {
  const brand = versionNumber === 1 ? studio : usStudio;
  samples.push({
    name: versionNumber === 1 ? "Personalised quotation" : "Revised quotation",
    ...bridalQuoteEmail(
      booking,
      {
        ...version,
        version: versionNumber,
        currency: brand.currency,
        timezone: brand.timezone,
      },
      brand,
      customer,
      origin,
      origin + "/quote/test-only",
    ),
  });
}

const output = pathResolve("performance-results/email-previews");
await mkdir(output, { recursive: true });
const rendered = [];
for (const sample of samples) {
  const filename = sample.name.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-");
  const html = await studioEmailHtml(
    sample.business,
    sample.text,
    sample.action,
    sample.content,
  );
  await writeFile(pathResolve(output, filename + ".html"), html);
  await writeFile(pathResolve(output, filename + ".txt"), sample.text);
  rendered.push({ sample, filename });
}
console.log("Rendered " + rendered.length + " templates.");
if (flag === "--send") {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM)
    throw new Error("RESEND_API_KEY and EMAIL_FROM are required to send.");
  const resend = new Resend(process.env.RESEND_API_KEY);
  const batch = [];
  for (const { sample } of rendered) {
    const disclaimer =
      "Template test with fictional details. No enquiry, booking or payment was made.";
    const content = {
      ...sample.content,
      status: "Template test · " + sample.content.status,
      website: undefined,
      email: undefined,
      phone: undefined,
      next: [sample.content.next, disclaimer].filter(Boolean).join("\n\n"),
    };
    const text =
      disclaimer +
      "\n\n" +
      sample.text
        .split("\n")
        .filter(
          (line) =>
            !line.includes("studio.example") &&
            !line.includes(fixture.settings.phone),
        )
        .join("\n");
    batch.push({
      from: process.env.EMAIL_FROM,
      to: [recipient],
      subject: "[TEST] Bridal studio · " + sample.name,
      html: await studioEmailHtml(sample.business, text, undefined, content),
      text,
    });
  }
  const receipt = await resend.batch.send(batch, {
    idempotencyKey: "studio-preview-v1:" + recipient.toLowerCase(),
  });
  if (receipt.error) {
    console.error(
      "Resend rejected the batch:",
      receipt.error.name,
      receipt.error.statusCode ?? "",
    );
    process.exitCode = 1;
  } else {
    const providerIds = receipt.data.data.map(({ id }) => id);
    await writeFile(
      pathResolve(output, "provider-receipt.json"),
      JSON.stringify(
        { accepted: providerIds.length, ids: providerIds },
        null,
        2,
      ),
    );
    console.log("Resend accepted " + providerIds.length + " preview emails.");
  }
}
