import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import postgres from "postgres";
import { beforeAll, afterAll, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { acceptEnquiry, newAppointment, saveBooking } from "@/lib/commands";
import { blankAddress, minutesOf, snapshot } from "@/lib/model";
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
import {
  readBookingCounts,
  readDashboard,
  readNextCalendarOpening,
  readScheduleWindow,
} from "@/lib/studio/schedule-reads";

import {
  readAppointmentDetail,
  readBookingCustomers,
} from "@/lib/studio/appointment-detail";
import {
  appointmentWriteSchema,
  writeAppointment,
} from "@/lib/studio/appointment-writes";
import { appendPrivateAppointmentNote } from "@/lib/studio/appointment-notes";

let database: PGlite;
let socket: PGLiteSocketServer;
beforeAll(async () => {
  database = await PGlite.create();
  await database.exec("create role anon");
  for (const migration of [
    "001_studio.sql",
    "002_resources_and_delivery.sql",
    "003_owner_auth_and_media.sql",
    "004_directory_mutations.sql",
    "007_enquiry_approval.sql",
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
  const reservationVersions = () =>
    client`select id,xmin::text as version from studio.reservations
      where appointment_id=${booking.id} order by id`;
  const versions = await reservationVersions();
  current.workspace.bookings[0].notes = "Updated contact instructions";
  await saveWorkspace(current.revision, current.workspace);
  expect([...(await reservationVersions())]).toEqual([...versions]);

  const noteId = crypto.randomUUID();
  const secondId = crypto.randomUUID();
  await Promise.all([
    appendPrivateAppointmentNote(
      "bookings",
      booking.id,
      "Private note",
      noteId,
    ),
    appendPrivateAppointmentNote(
      "bookings",
      booking.id,
      "Another note",
      secondId,
    ),
  ]);
  await appendPrivateAppointmentNote(
    "bookings",
    booking.id,
    "Private note",
    noteId,
  );
  expect([...(await reservationVersions())]).toEqual([...versions]);
  expect(await readAppointmentDetail("bookings", "missing")).toBeNull();
  const details = await readAppointmentDetail("bookings", booking.id);
  expect(
    details?.item?.activity.filter(
      ({ id }) => id === noteId || id === secondId,
    ),
  ).toHaveLength(2);
  expect(details?.workspace.customers).toHaveLength(1);
  expect(details?.workspace.customers[0]).not.toHaveProperty("notes");
  expect(
    (
      await readAppointmentDetail("enquiries", enquiry.id)
    )?.workspace.bookings.some(({ id }) => id === booking.id),
  ).toBe(true);
  expect(await readBookingCustomers("Taylor")).toMatchObject([
    { id: enquiry.customerId },
  ]);

  const window = await readScheduleWindow(day.slice(0, 7));
  expect(window.workspace.bookings.map((row) => row.id)).toContain(booking.id);
  expect(window.workspace.customers[0]).not.toHaveProperty("notes");
  expect(window.workspace.bookings[0]).not.toHaveProperty("photos");
  expect(await readBookingCounts(day, day)).toEqual({ [day]: 1 });
  const dashboard = await readDashboard();
  expect(dashboard).toMatchObject({
    newEnquiries: 0,
    upcoming: 1,
    completed: 0,
  });
  const distant = await readScheduleWindow(addDays(day, 365).slice(0, 7));
  expect(
    distant.workspace.bookings.filter(
      (row) => row.day >= distant.from && row.day <= distant.to,
    ),
  ).toHaveLength(0);

  const nextDay = addDays(day, 1);
  const nextStart = instant(
    nextDay,
    "11:00",
    ready.workspace.settings.timezone,
  );
  const next = await persistEnquiry({
    ...input,
    requestId: crypto.randomUUID(),
    day: nextDay,
    start: nextStart,
  });
  expect(next.status).toBe("New");
  expect(next.start).toBe(nextStart);
  const expectedActivity = next.activity.at(-1)?.id;
  const approve = appointmentWriteSchema.parse({
    action: "approve",
    expectedActivity,
    note: "We can prepare a quotation.",
  });
  const declined = appointmentWriteSchema.parse({ action: "decline", expectedActivity });
  const approved = await writeAppointment("enquiries", next.id, approve);
  expect(approved.status).toBe("Approved");
  const approvalActivity = approved.activity.at(-1)!.id;
  expect((await writeAppointment("enquiries", next.id, approve)).activity.at(-1)?.id).toBe(approvalActivity);
  await expect(writeAppointment("enquiries", next.id, declined)).rejects.toBeInstanceOf(RevisionConflict);
  const approvedDetail = await readAppointmentDetail("enquiries", next.id);
  expect(approvedDetail?.workspace.bookings.some(({ enquiryId }) => enquiryId === next.id)).toBe(false);
  expect(approvedDetail?.emailActivity?.[approvalActivity]).toBe("Queued");
  const queued = await handles.database!<{ payload: { text: string } }[]>`
    select payload from studio.email_outbox where event_key=${next.id + ":" + approvalActivity + ":Enquiry approved:customer"}`;
  expect(queued).toHaveLength(1);
  expect(queued[0].payload.text).toContain("We can prepare a quotation.");
  const accept = appointmentWriteSchema.parse({
    action: "accept",
    draft: approved,
    expectedActivity: approvalActivity,
  });
  const accepted = await writeAppointment("enquiries", next.id, accept);
  expect((await writeAppointment("enquiries", next.id, accept)).id).toBe(
    accepted.id,
  );
  const conflicting = appointmentWriteSchema.parse({
    action: "save",
    draft: { ...accepted, id: crypto.randomUUID() },
  });
  await expect(
    writeAppointment("bookings", "new", conflicting),
  ).rejects.toThrow();
  const cancel = appointmentWriteSchema.parse({
    action: "cancel",
    expectedActivity: accepted.activity.at(-1)?.id,
  });
  expect((await writeAppointment("bookings", accepted.id, cancel)).status).toBe(
    "Cancelled",
  );
  expect(
    (await writeAppointment("bookings", accepted.id, cancel)).activity,
  ).toHaveLength(2);
  const contenders = [crypto.randomUUID(), crypto.randomUUID()].map((id) =>
    appointmentWriteSchema.parse({
      action: "save",
      draft: { ...accepted, id },
    }),
  );
  const competingWrites = await Promise.allSettled(
    contenders.map((payload) => writeAppointment("bookings", "new", payload)),
  );
  expect(
    competingWrites.filter(({ status }) => status === "fulfilled"),
  ).toHaveLength(1);
  const [winner] = competingWrites.flatMap((result) =>
    result.status === "fulfilled" ? [result.value] : [],
  );
  const bookingCount =
    await client`select count(*)::integer as count from studio.appointments
    where kind='bookings' and id=${winner.id} and status='Confirmed'`;
  expect(bookingCount[0].count).toBe(1);
  const draft = contenders.find(
    (candidate) => "draft" in candidate && candidate.draft.id === winner.id,
  )!;
  expect((await writeAppointment("bookings", "new", draft)).id).toBe(winner.id);
  const opening = await readNextCalendarOpening(Date.now(), 60, 15);
  expect(opening && opening.end - opening.start).toBe(60 * 60 * 1000);
  const move = appointmentWriteSchema.parse({
    action: "move",
    originalStart: winner.start,
    originalReadyBy: winner.readyBy,
    originalMinutes: minutesOf(winner),
    start: instant(nextDay, "15:00", ready.workspace.settings.timezone),
    end: instant(nextDay, "16:00", ready.workspace.settings.timezone),
    resize: false,
  });
  const moved = await writeAppointment("bookings", winner.id, move);
  expect(moved.start).toBe("start" in move ? move.start : null);
  await expect(writeAppointment("bookings", winner.id, move)).rejects.toThrow(
    "booking changed",
  );
}, 45_000);

it("scoped services are idempotent, detect conflicting edits and preserve unrelated records", async () => {
  const { saveDirectoryRecord } =
    await import("@/lib/studio/directory-records");
  const original = {
    ...seed().services[0],
    id: "scoped-service",
    image: undefined,
  };
  const input = {
    kind: "services" as const,
    requestId: crypto.randomUUID(),
    record: original,
    previous: null,
    remove: false as const,
  };
  const saved = await saveDirectoryRecord("fixture-owner", input);
  expect(await saveDirectoryRecord("fixture-owner", input)).toEqual(saved);
  await expect(saveDirectoryRecord("another-owner", input)).rejects.toThrow();
  const changed = { ...original, name: "Updated service" };
  await saveDirectoryRecord("fixture-owner", {
    ...input,
    requestId: crypto.randomUUID(),
    record: changed,
    previous: saved.record as typeof original,
  });
  await expect(
    saveDirectoryRecord("fixture-owner", {
      ...input,
      requestId: crypto.randomUUID(),
      previous: saved.record as typeof original,
    }),
  ).rejects.toThrow("record changed");
  const data = await getWorkspace();
  expect(
    data.workspace.services.filter((row) => row.id === original.id),
  ).toHaveLength(1);
  expect(
    data.workspace.services.find((row) => row.id === original.id)?.name,
  ).toBe("Updated service");
  expect(data.workspace.services.length).toBeGreaterThan(1);
});

it("scoped customer writes normalize duplicate checks and block removing appointment history", async () => {
  const { saveDirectoryRecord } =
    await import("@/lib/studio/directory-records");
  const record = {
    id: "scoped-customer",
    name: "Scoped customer",
    email: "scoped@example.com",
    phone: "0412 555 891",
    preferences: "",
    requirements: "",
    notes: "",
  };
  const input = {
    kind: "customers" as const,
    requestId: crypto.randomUUID(),
    record,
    previous: null,
    remove: false,
  };
  await saveDirectoryRecord("fixture-owner", input);
  await expect(
    saveDirectoryRecord("fixture-owner", {
      ...input,
      requestId: crypto.randomUUID(),
      record: { ...record, id: "duplicate-customer" },
    }),
  ).rejects.toThrow("email");
  const snapshot = await getWorkspace();
  const linked = snapshot.workspace.customers.find((customer) =>
    snapshot.workspace.bookings.some(
      (booking) => booking.customerId === customer.id,
    ),
  )!;
  await expect(
    saveDirectoryRecord("fixture-owner", {
      kind: "customers",
      requestId: crypto.randomUUID(),
      record: linked,
      previous: linked,
      remove: true,
    }),
  ).rejects.toThrow("history");
  const removal = {
    ...input,
    requestId: crypto.randomUUID(),
    previous: record,
    remove: true,
  };
  await saveDirectoryRecord("fixture-owner", removal);
  expect(
    (await saveDirectoryRecord("fixture-owner", removal)).record,
  ).toBeNull();
});

it("bounded website and profile writes preserve reservations and reject stale revisions", async () => {
  const { readConfiguration, saveConfiguration, configurationInput } =
    await import("@/lib/studio/configuration");
  const before = await getWorkspace();
  const basis = await readConfiguration("website");
  const input = configurationInput.parse({
    page: "website",
    revision: basis.revision,
    website: { ...basis.website, headline: "Updated studio website" },
    settings: { name: basis.settings.name, email: basis.settings.email },
  });
  const saved = await saveConfiguration(input);
  expect(saved.website.headline).toBe("Updated studio website");
  expect((await getWorkspace()).workspace.bookings).toEqual(
    before.workspace.bookings,
  );
  await expect(saveConfiguration(input)).rejects.toThrow("another tab");
  const profile = await readConfiguration("settings");
  const updated = await saveConfiguration(
    configurationInput.parse({
      page: "settings",
      revision: profile.revision,
      settings: { artist: "Updated artist" },
    }),
  );
  expect(updated.settings.artist).toBe("Updated artist");
});

it("queues information, decline and cancellation only for persisted transitions", async () => {
  const { workspace } = await getWorkspace();
  const day = addDays(dayOf(Date.now(), workspace.settings.timezone), 48);
  const input = {
    quantities: { event: 1 },
    location: "Salon" as const,
    address: blankAddress,
    day,
    details: { name: "Test Studio Guest", email: "test-studio-guest@example.com", phone: "0412 773 614" },
    eventType: "Special occasion",
    requirements: "",
    notes: "",
    photos: [],
    policy: true,
    manual: true,
  };
  const create = () => persistEnquiry({ ...input, requestId: crypto.randomUUID() });
  const first = await create();
  const withNote = await appendPrivateAppointmentNote("enquiries", first.id, "Internal fixture marker", crypto.randomUUID());
  const request = appointmentWriteSchema.parse({
    action: "information", note: "Please share your ready-by time.", expectedActivity: withNote.activity.at(-1)?.id,
  });
  const requested = await writeAppointment("enquiries", first.id, request);
  expect(requested.status).toBe("Awaiting response");
  await expect(writeAppointment("enquiries", first.id, request)).rejects.toBeInstanceOf(RevisionConflict);
  const declined = await writeAppointment("enquiries", first.id, appointmentWriteSchema.parse({
    action: "decline", note: "Unavailable on this date.", expectedActivity: requested.activity.at(-1)?.id,
  }));
  expect(declined.status).toBe("Declined");

  const second = await create();
  const approved = await writeAppointment("enquiries", second.id, appointmentWriteSchema.parse({
    action: "approve", expectedActivity: second.activity.at(-1)?.id,
  }));
  const cancellation = appointmentWriteSchema.parse({
    action: "cancelEnquiry", note: "The event plans changed.", expectedActivity: approved.activity.at(-1)?.id,
  });
  const cancelled = await writeAppointment("enquiries", second.id, cancellation);
  expect((await writeAppointment("enquiries", second.id, cancellation)).activity).toEqual(cancelled.activity);
  for (const [record, event, message] of [
    [requested, "Additional information requested", "Please share your ready-by time."],
    [declined, "Enquiry declined", "Unavailable on this date."],
    [cancelled, "Enquiry cancelled", "The event plans changed."],
  ] as const) {
    const key = [record.id, record.activity.at(-1)?.id, event, "customer"].join(":");
    const jobs = await handles.database!<{ payload: { text: string } }[]>`
      select payload from studio.email_outbox where event_key=${key}`;
    expect(jobs).toHaveLength(1);
    expect(jobs[0].payload.text).toContain(message);
    expect(jobs[0].payload.text).not.toContain("Internal fixture marker");
  }
  const activityId = cancelled.activity.at(-1)!.id;
  const eventKey = [cancelled.id, activityId, "Enquiry cancelled", "customer"].join(":");
  const provider = crypto.randomUUID();
  const client = handles.database!;
  await client`update studio.email_outbox set status='sent', provider_id=${provider},
    delivery_status='email.opened' where event_key=${eventKey}`;
  expect((await readAppointmentDetail("enquiries", cancelled.id))?.emailActivity?.[activityId]).toBe("Sent");
  await client`insert into studio.email_webhook_events(id,occurred_at,provider_id,event_type)
    values (${crypto.randomUUID()},now(),${provider},'email.delivered')`;
  expect((await readAppointmentDetail("enquiries", cancelled.id))?.emailActivity?.[activityId]).toBe("Delivered");
});
