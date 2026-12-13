import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { blankAddress } from "@/lib/model";
import { checkSchedule } from "@/lib/commands";
import { seed } from "@/lib/seed";
import { appointmentDefaults } from "@/features/admin/appointment-query";
import { readAppointmentList } from "@/lib/studio/appointments";
import { directoryDefaults } from "@/features/admin/directory-query";
import { readDirectory } from "@/lib/studio/directory";
import {
  configurationInput,
  readConfiguration,
  saveConfiguration,
} from "@/lib/studio/configuration";
import { addDays, dayOf, instant } from "@/lib/time";

const handles = vi.hoisted(() => ({
  database: undefined as ReturnType<typeof postgres> | undefined,
  queryDatabase: undefined as ReturnType<typeof drizzle> | undefined,
  sendEmail: vi.fn(),
  publishJob: vi.fn(),
  verifyWebhook: vi.fn(),
}));
vi.mock("@/lib/backend/config", () => ({
  neonMode: true,
  environment: {
    origin: "https://studio.example",
    queueToken: "test-token",
    emailKey: "test-email-key",
    emailFrom: "studio@example.com",
    emailWebhookSecret: "test-webhook-secret",
  },
}));
vi.mock("@upstash/qstash", () => ({
  Client: class {
    publishJSON = handles.publishJob;
  },
  Receiver: class {},
}));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: handles.sendEmail };
    webhooks = { verify: handles.verifyWebhook };
  },
}));
vi.mock("@/lib/backend/server", () => ({
  sql: () => handles.database,
  studioQueryDb: () => handles.queryDatabase,
}));
import {
  getWorkspace,
  readQuote,
  persistEnquiry,
  saveWorkspace,
} from "@/lib/backend/repository";
import {
  markNotificationsRead,
  readMediaScope,
  readNotificationPage,
  readNotificationSummary,
  readPublicStudio,
  searchAdmin,
} from "@/lib/studio/reads";
import {
  deliverEmail,
  dispatchDueEmails,
  recordDeliveryWebhook,
} from "@/lib/studio/delivery";

let db: PGlite;
let socket: PGLiteSocketServer;
let queryClient: ReturnType<typeof postgres>;
beforeAll(async () => {
  db = await PGlite.create();
  for (const migration of [
    "001_studio.sql",
    "002_resources_and_delivery.sql",
  ]) {
    await db.exec(
      await readFile(
        new URL("../database/migrations/" + migration, import.meta.url),
        "utf8",
      ),
    );
  }
  socket = new PGLiteSocketServer({
    db,
    port: 0,
    host: "127.0.0.1",
    maxConnections: 2,
  });
  await socket.start();
  handles.database = postgres(
    "postgres://postgres:postgres@" + socket.getServerConn() + "/postgres",
    {
      max: 1,
      prepare: false,
      connect_timeout: 5,
    },
  );
  queryClient = postgres(
    "postgres://postgres:postgres@" + socket.getServerConn() + "/postgres",
    {
      max: 1,
      prepare: false,
      connect_timeout: 5,
    },
  );
  handles.queryDatabase = drizzle(queryClient);
}, 45_000);
afterAll(async () => {
  await handles.database?.end({ timeout: 1 });
  await queryClient?.end({ timeout: 1 });
  await socket?.stop();
  await db?.close();
});

it("loads scoped Neon resources and enqueues an idempotent enquiry email inside the persisted workflow", async () => {
  const basis = await getWorkspace();
  const fixture = seed();
  const settings = {
    ...fixture.settings,
    email: "owner@example.com",
    departure: "private departure",
  };
  await saveWorkspace(basis.revision, {
    ...basis.workspace,
    settings,
    services: fixture.services,
  });
  const published = await readPublicStudio();
  expect(published.workspace.services.length).toBeGreaterThan(0);
  expect(published.workspace.settings.departure).toBe("");
  expect(published.workspace.customers).toEqual([]);
  expect(await readMediaScope("/api/media/unlisted")).toEqual({
    public: false,
    portfolio: false,
    inspiration: false,
  });

  const now = Date.now();
  const day = addDays(dayOf(now, settings.timezone), 21);
  const timing = {
    quantities: { event: 1 },
    location: "Salon" as const,
    address: blankAddress,
    day,
  };
  const requested = instant(day, "10:00", settings.timezone);
  const quote = await readQuote(timing, now);
  expect(quote).toHaveProperty("starts");
  if (!("starts" in quote) || !quote.starts)
    throw new Error("Expected a slot response");
  const input = {
    ...timing,
    start: quote.starts[0] ?? requested,
    requestId: crypto.randomUUID(),
    details: {
      name: "Taylor QA",
      email: "taylor@example.com",
      phone: "0412 345 000",
    },
    photos: [],
    eventType: "Special occasion",
    requirements: "",
    notes: "",
    policy: true,
    manual: !quote.starts.length,
  };
  const enquiry = await persistEnquiry(input);
  expect((await persistEnquiry(input)).id).toBe(enquiry.id);
  const { rows } = await db.query<{ to: string }>(
    `select payload->>'to' as "to" from studio.email_outbox order by "to"`,
  );
  expect(rows).toEqual([
    { to: "owner@example.com" },
    { to: "taylor@example.com" },
  ]);
  expect(await searchAdmin("Taylor")).toHaveLength(2);
  const customers = await readDirectory("customers", {
    ...directoryDefaults,
    search: "Taylor",
    filter: "none",
  });
  expect(customers.rows[0]).toMatchObject({ name: "Taylor QA", total: 0 });
  expect(customers.rows[0]).not.toHaveProperty("notes");
  const services = await readDirectory("services", {
    ...directoryDefaults,
    filter: "Active",
    sort: "price",
  });
  expect(services.total).toBeGreaterThan(0);
  expect(services.rows.every((row) => row.active)).toBe(true);
  const appointmentList = await readAppointmentList("enquiries", {
    ...appointmentDefaults,
    search: "Taylor",
    sort: "estimate",
  });
  expect(
    appointmentList.rows.map(({ id, customerName }) => ({ id, customerName })),
  ).toEqual([{ id: enquiry.id, customerName: "Taylor QA" }]);
  expect(appointmentList.rows[0]).not.toHaveProperty("photos");
  expect(
    await readAppointmentList("enquiries", { ...appointmentDefaults, page: 2 }),
  ).toMatchObject({ rows: [], total: 1 });
  const initial = await readNotificationSummary();
  expect(initial.unreadCount).toBe(1);
  expect((await readNotificationPage(true, 1)).rows).toHaveLength(1);
  expect(await markNotificationsRead()).toEqual({ changed: 1 });
  expect(
    (await readNotificationSummary()).revisions.notifications,
  ).toBeGreaterThan(initial.revisions.notifications);
  expect((await readNotificationPage(true, 1)).rows).toEqual([]);
  const options = await readConfiguration("availability");
  const patch = configurationInput.parse({
    page: "availability",
    revision: options.revision,
    settings: { interval: 30, name: "Outside the permitted field set" },
  });
  const saved = await saveConfiguration(patch);
  expect(saved.settings.interval).toBe(30);
  expect(saved.settings.name).toBe(options.settings.name);
  await expect(saveConfiguration(patch)).rejects.toThrow("another tab");
  handles.publishJob
    .mockRejectedValueOnce(new Error("Queue offline"))
    .mockResolvedValue({ messageId: "receipt" });
  await expect(dispatchDueEmails()).rejects.toThrow("could not be dispatched");
  expect(await dispatchDueEmails()).toBe(2);
  const [{ id }] = (
    await db.query<{ id: string }>(
      "select id from studio.email_outbox order by id limit 1",
    )
  ).rows;
  handles.sendEmail.mockResolvedValue({
    data: { id: "provider-it-1" },
    error: null,
  });
  await deliverEmail(id);
  await deliverEmail(id);
  expect(handles.sendEmail).toHaveBeenCalledTimes(1);
  expect(handles.sendEmail.mock.calls[0]?.[1]).toEqual({ idempotencyKey: id });
  const webhook = new Request("https://studio.example/api/jobs/delivery", {
    method: "POST",
    headers: {
      "svix-id": "event-it-1",
      "svix-timestamp": "0",
      "svix-signature": "test",
    },
  });
  handles.verifyWebhook.mockReturnValue({
    created_at: new Date().toISOString(),
    type: "email.delivered",
    data: { email_id: "provider-it-1" },
  });
  expect(await recordDeliveryWebhook(webhook, "{}")).toBe(true);
  expect(await recordDeliveryWebhook(webhook, "{}")).toBe(true);
  expect(
    (await db.query("select event_type from studio.email_webhook_events")).rows,
  ).toEqual([{ event_type: "email.delivered" }]);
  expect(
    (
      await db.query(
        "select delivery_status from studio.email_outbox where provider_id='provider-it-1'",
      )
    ).rows,
  ).toEqual([{ delivery_status: "email.delivered" }]);
    const restored = await PGlite.create({
      loadDataDir: await db.dumpDataDir("gzip"),
    });
    try {
      const { rows: restoredRecords } = await restored.query(
        "select id, customer_id from studio.appointments where kind='enquiries'",
      );
      expect(restoredRecords).toEqual([
        { id: enquiry.id, customer_id: enquiry.customerId },
      ]);
      expect(
        (await restored.query("select count(*)::int as total from studio.email_outbox")).rows,
      ).toEqual([{ total: 2 }]);
    } finally {
      await restored.close();
    }
}, 20_000);

it("returns preliminary date indicators and saves an unresolved location without a reservation", async () => {
  const { workspace } = await getWorkspace();
  const now = Date.now();
  const day = addDays(dayOf(now, workspace.settings.timezone), 24);
  const input = {
    day,
    quantities: { event: 1 },
    location: "Venue" as const,
    address: { ...blankAddress, suburb: "Sydney" },
    locationStatus: "approximate" as const,
    start: instant(day, "13:00", workspace.settings.timezone),
    requestId: crypto.randomUUID(),
    details: { name: "Location Review", email: "location-review@example.com", phone: "0412 345 002" },
    photos: [],
    eventType: "Special occasion",
    requirements: "",
    notes: "",
    policy: true,
    manual: false,
  };
  const preliminary = await readQuote({
    day: day.slice(0, 7) + "-01",
    quantities: {},
    location: "Salon",
    address: blankAddress,
    month: true,
    preliminary: true,
  }, now);
  expect(preliminary).toHaveProperty("days." + day);
  expect(preliminary).not.toHaveProperty("starts");
  const enquiry = await persistEnquiry(input);
  expect(enquiry).toMatchObject({ locationStatus: "approximate", manualReview: true, status: "New" });
  expect(enquiry.start).toBeUndefined();
  expect((await persistEnquiry(input)).id).toBe(enquiry.id);
  const current = (await getWorkspace()).workspace;
  expect(() => checkSchedule(current, { ...enquiry, start: input.start })).toThrow("Confirm the appointment location");
  expect((await db.query("select appointment_id from studio.reservations where appointment_id=$1", [enquiry.id])).rows).toEqual([]);
  expect((await db.query("select event_key from studio.email_outbox where split_part(event_key, ':', 1)=$1", [enquiry.id])).rows).toHaveLength(2);
}, 20_000);
