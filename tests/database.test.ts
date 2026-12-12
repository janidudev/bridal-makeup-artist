import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import postgres from "postgres";
import { beforeAll, afterAll, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { acceptEnquiry, newAppointment, saveBooking } from "@/lib/commands";
import { blankAddress, snapshot } from "@/lib/model";
import { seed } from "@/lib/seed";
import { addDays, dayOf, instant } from "@/lib/time";
const handles = vi.hoisted(() => ({
  database: undefined as ReturnType<typeof postgres> | undefined,
}));
vi.mock("@/lib/backend/server", () => ({
  sql: () => handles.database,
}));
import {
  availability,
  getWorkspace,
  persistEnquiry,
  publicWorkspace,
  RevisionConflict,
  saveWorkspace,
} from "@/lib/backend/repository";
import { patchSchema } from "@/lib/backend/validation";

let database: PGlite;
let socket: PGLiteSocketServer;
beforeAll(async () => {
  database = await PGlite.create();
  await database.exec("create role anon");
  for (const migration of [
    "001_studio.sql",
    "002_resources_and_delivery.sql",
    "003_owner_auth_and_media.sql",
  ]) {
    await database.exec(
      await readFile(
        new URL("../database/migrations/" + migration, import.meta.url),
        "utf8",
      ),
    );
  }
  socket = new PGLiteSocketServer({ db: database, port: 0, host: "127.0.0.1" });
  await socket.start();
  handles.database = postgres(
    "postgres://postgres:postgres@" + socket.getServerConn() + "/postgres",
    { max: 1, prepare: false, connect_timeout: 5 },
  );
}, 45_000);
afterAll(async () => {
  await handles.database?.end({ timeout: 1 });
  if (socket) await socket.stop();
  if (database) await database.close();
});
it("keeps workspace and authentication tables inaccessible to anonymous roles", async () => {
  const [row] = (
    await database.query<{ allowed: boolean; visible: boolean; rls: boolean }>(`
    select has_schema_privilege('anon','studio','USAGE') allowed,
      has_table_privilege('anon','studio.auth_sessions','SELECT') visible,
      (select relrowsecurity from pg_class where oid='studio.appointments'::regclass) rls`)
  ).rows;
  expect(row).toEqual({ allowed: false, visible: false, rls: true });
});
it("persists a public enquiry, converts it atomically and excludes overlapping reservations", async () => {
  const basis = await getWorkspace();
  const config = seed();
  basis.workspace.services = config.services;
  basis.workspace.settings = {
    ...config.settings,
    departure: "Private departure address",
  };
  const ready = await saveWorkspace(
    basis.revision,
    patchSchema.parse(basis).workspace,
  );
  const today = dayOf(Date.now(), ready.workspace.settings.timezone);
  const day = addDays(today, 40);
  const start = instant(day, "10:00", ready.workspace.settings.timezone)!;
  const input = {
    requestId: crypto.randomUUID(),
    quantities: { event: 1 },
    location: "Salon" as const,
    address: blankAddress,
    day,
    start,
    details: {
      name: "Taylor Smith",
      email: "taylor@example.com",
      phone: "0412 340 909",
    },
    eventType: "Other",
    requirements: "",
    notes: "",
    photos: [],
    policy: true,
    manual: false,
  };
  const enquiry = await persistEnquiry(input);
  expect((await persistEnquiry(input)).id).toBe(enquiry.id);
  const previous = await getWorkspace();
  const redacted = publicWorkspace(previous.workspace);
  expect(redacted.settings.departure).toBe("");
  expect(redacted.enquiries).toEqual([]);
  expect(redacted.customers).toEqual([]);
  const candidate = structuredClone(previous.workspace);
  const alternative = structuredClone(previous.workspace);
  const booking = acceptEnquiry(candidate, candidate.enquiries[0]);
  saveBooking(alternative, {
    ...newAppointment(),
    day,
    start,
    customerId: enquiry.customerId,
    lines: [snapshot(config.services[5], 1)],
  });
  const results = await Promise.allSettled([
    saveWorkspace(previous.revision, candidate),
    saveWorkspace(previous.revision, alternative),
  ]);
  expect(results[0].status).toBe("fulfilled");
  expect(results[1]).toMatchObject({
    status: "rejected",
    reason: expect.any(RevisionConflict),
  });
  const current = await getWorkspace();
  expect(current.workspace.bookings).toHaveLength(1);
  expect(current.workspace.enquiries[0].status).toBe("Accepted");
  expect(current.workspace.bookings[0].lines[0].price).toBe(15500);
  expect(availability(current.workspace, input, Date.now())).not.toContain(
    start,
  );
  const client = handles.database!;
  const [count] = await client<
    { count: number }[]
  >`select count(*)::integer as count from studio.reservations where appointment_id=${booking.id}`;
  expect(count.count).toBeGreaterThan(0);
  await expect(
    client`insert into studio.reservations(id,appointment_id,kind,during) select 'overlap',appointment_id,kind,during from studio.reservations where appointment_id=${booking.id} limit 1`,
  ).rejects.toMatchObject({ code: "23P01" });
}, 45_000);
