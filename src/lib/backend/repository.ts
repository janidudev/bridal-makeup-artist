import { paymentSummary, quotedAppointment } from "@/lib/quote-state";
import "server-only";
import { DomainError } from "@/lib/domain-error";
import type { TransactionSql } from "postgres";
import { isDeepStrictEqual } from "node:util";
import {
  compatible,
  blankAddress,
  snapshot,
  minutesOf,
  type Appointment,
  type Workspace,
} from "@/lib/model";
import {
  checkSchedule,
  newAppointment,
  emailKey,
  phoneKey,
  type EnquiryInput,
  submitEnquiry,
} from "@/lib/commands";
import { candidateStarts, monthAvailability, preliminaryLines, timetable } from "@/lib/schedule";
import { addDays, dayOf } from "@/lib/time";
import { seed } from "@/lib/seed";
import { sql } from "./server";
import { persistImage, rollbackUploads, type Upload } from "./media";

import {
  enqueueAppointmentEmails,
  recordResourceChanges,
} from "@/lib/studio/record-changes";

export class RevisionConflict extends Error {}
type Timing = Pick<
  EnquiryInput,
  "quantities" | "location" | "address" | "day" | "readyBy"
>;
const db = (tx?: TransactionSql) => tx ?? sql();
export function initialWorkspace(): Workspace {
  const defaults = seed();
  return {
    settings: {
      ...defaults.settings,
      name: "Bridal Studio",
      artist: "Studio owner",
      email: "",
      phone: "",
      address: "",
      departure: "",
      areas: "",
      travel: 0,
      travelFee: 0,
    },
    website: {
      headline: "Bridal hair and makeup",
      intro: "Enquire about your wedding date.",
      about: "",
      instagram: "",
      whatsapp: "",
      testimonials: [],
      portfolio: [],
    },
    customers: [],
    services: [],
    enquiries: [],
    bookings: [],
    blocks: [],
    notices: [],
  };
}
async function initialise(tx?: TransactionSql) {
  const client = db(tx);
  const initial = initialWorkspace();
  await client`insert into studio.business (id,settings,website) values (1,${client.json(initial.settings as never)},${client.json(initial.website as never)}) on conflict (id) do nothing`;
}
export async function getWorkspace(tx?: TransactionSql) {
  const client = db(tx);
  const take = async () => {
    const [row] = await client<{ revision: number; workspace: Workspace }[]>`
      select revision::integer, jsonb_build_object(
        'settings',b.settings,'website',b.website,
        'customers',coalesce((select jsonb_agg(c.data order by c.created_at desc,c.id) from studio.customers c),'[]'),
        'services',coalesce((select jsonb_agg(s.data order by s.position) from studio.services s),'[]'),
        'enquiries',coalesce((select jsonb_agg(a.data order by a.position) from studio.appointments a where a.kind='enquiries'),'[]'),
        'bookings',coalesce((select jsonb_agg(a.data order by a.position) from studio.appointments a where a.kind='bookings'),'[]'),
        'blocks',coalesce((select jsonb_agg(p.data order by lower(p.during)) from studio.blocks p),'[]'),
        'notices',coalesce((select jsonb_agg(n.data order by n.position) from studio.notifications n),'[]')
      ) as workspace from studio.business b where b.id=1`;
    return row;
  };
  const existing = await take();
  if (existing) return existing;
  await initialise(tx);
  return (await take())!;
}
export function publicWorkspace(workspace: Workspace): Workspace {
  const settings = workspace.settings;
  return {
    website: workspace.website,
    settings: {
      ...settings,
      calendar: undefined,
      artist: "",
      departure: "",
      areas: "",
      travel: 0,
      traffic: 0,
      setup: 0,
      packing: 0,
      maxDistance: 0,
      perKm: 0,
      bufferBefore: 0,
      bufferAfter: 0,
      weeks: [[], [], [], [], [], [], []],
      exceptions: {},
      earlyBridal: "",
      notify: false,
      holdMinutes: 120,
      address: settings.mode === "Mobile" ? "" : settings.address,
    },
    services: workspace.services.filter((service) => service.active),
    customers: [],
    enquiries: [],
    bookings: [],
    notices: [],
    blocks: [],
  };
}
export function availability(
  workspace: Workspace,
  timing: Timing,
  now: number,
) {
  const item = timingAppointment(workspace, timing, now);
  return candidateStarts(workspace, item, now);
}
export function availabilityMonth(
  workspace: Workspace,
  timing: Timing,
  now: number,
  readyTime?: string,
) {
  const item = timingAppointment(workspace, timing, now, true);
  return monthAvailability(
    workspace,
    item,
    timing.day,
    now,
    requiresDeadline(workspace, item),
    readyTime,
  );
}
export async function readQuote(
  input: Timing & { month?: true; readyTime?: string; preliminary?: true },
  now: number,
) {
  return sql().begin(
    "isolation level repeatable read read only",
    async (tx) => {
      const { workspace, item, first } = await quoteContext(tx, input, now);
      return input.month
        ? {
            days: monthAvailability(
              workspace,
              item,
              first,
              now,
              requiresDeadline(workspace, item),
              input.readyTime,
            ),
          }
        : { starts: candidateStarts(workspace, item, now) };
    },
  );
}
async function quoteContext(
  tx: TransactionSql,
  input: Timing & { month?: true; preliminary?: true },
  now: number,
) {
  const [studio] = await tx<
    {
      settings: Workspace["settings"];
      definitions: Workspace["services"];
    }[]
  >`
      select settings, coalesce((
        select jsonb_agg(data order by position,id) from studio.services
        where id=any(${Object.keys(input.quantities)}::text[]) and data->>'active'='true'
      ),'[]') as definitions
      from studio.business where id=1`;
  if (!studio)
    throw new DomainError(
      "The studio has not published its booking settings yet.",
    );
  const workspace = {
    ...initialWorkspace(),
    settings: studio.settings,
    services: studio.definitions,
  };
  const item: Appointment = input.preliminary
    ? { ...newAppointment(), day: input.day, location: "Salon", address: { ...blankAddress }, lines: preliminaryLines }
    : timingAppointment(workspace, input, now, input.month);
  const zone = workspace.settings.timezone;
  const first = input.month ? input.day.slice(0, 7) + "-01" : input.day;
  // Include overnight service time and enough padding for preparation and travel.
  // Persisted overlapping reservations also bring in unusually long adjacent bookings.
  const padding = Math.ceil(minutesOf(item) / 1440) + 2;
  const from = addDays(first, -padding);
  const to = addDays(first, (input.month ? 31 : 1) + padding);
  const nowIso = new Date(now).toISOString();
  const [rows, blocks] = await Promise.all([
    tx<{ kind: "enquiries" | "bookings"; data: Appointment }[]>`
        with bounds as (
          select ${from}::date::timestamp at time zone ${zone} as start_at,
                 ${to}::date::timestamp at time zone ${zone} as end_at
        ), active as not materialized (
          select id,starts_at from studio.appointments
          where starts_at is not null
            and (status in ('Confirmed','Completed') or hold_until>${nowIso})
        ), ids as (
          select id from active,bounds where starts_at>=start_at and starts_at<end_at
          union select id from (
            select id from active,bounds where starts_at<start_at order by starts_at desc,id limit 2
          ) prior
          union select id from (
            select id from active,bounds where starts_at>=end_at order by starts_at,id limit 2
          ) following
          union select appointment_id from studio.reservations,bounds
            where during && tstzrange(start_at,end_at,'[)')
            and (expires_at is null or expires_at>${nowIso})
        )
        select a.kind, a.data-'notes'-'requirements'-'activity'-'photos' as data
        from ids join studio.appointments a using(id)`,
    tx<{ data: Workspace["blocks"][number] }[]>`
        select data from studio.blocks where during && tstzrange(
          ${from}::date::timestamp at time zone ${zone},
          ${to}::date::timestamp at time zone ${zone}, '[)')`,
  ]);
  for (const { kind, data } of rows) workspace[kind].push(data);
  workspace.blocks = blocks.map(({ data }) => data);
  return { workspace, item, first };
}
function requiresDeadline(
  workspace: Workspace,
  item: Pick<Appointment, "lines">,
) {
  return item.lines.some(
    (line) =>
      workspace.services.find((service) => service.id === line.serviceId)
        ?.bridal,
  );
}
function timingAppointment(
  workspace: Workspace,
  timing: Timing,
  now: number,
  month = false,
) {
  const zone = workspace.settings.timezone;
  const today = dayOf(now, zone);
  if (
    !month &&
    (timing.day < today ||
      timing.day > addDays(today, workspace.settings.horizonDays))
  )
    throw new DomainError("Choose a date within the booking window.");
  const lines = Object.entries(timing.quantities)
    .filter(([, quantity]) => quantity > 0)
    .map(([id, quantity]) => {
      const service = workspace.services.find(
        (row) =>
          row.id === id &&
          row.active &&
          compatible(row, timing.location, workspace.settings.mode),
      );
      if (!service || quantity > service.max)
        throw new DomainError("Review the selected services and quantities.");
      return snapshot(service, quantity);
    });
  if (!lines.length) throw new DomainError("Choose at least one service.");
  const bridal = requiresDeadline(workspace, { lines });
  if (
    !month &&
    (bridal || timing.readyBy) &&
    (!timing.readyBy || dayOf(timing.readyBy, zone) !== timing.day)
  )
    throw new DomainError("Enter a ready-by time on the event date.");
  return {
    ...newAppointment(),
    ...timing,
    readyBy: timing.readyBy,
    lines,
  };
}

const changed = (a: unknown, b: unknown) => !isDeepStrictEqual(a, b);
function scheduleShape(row: Appointment) {
  const {
    start,
    readyBy,
    duration,
    location,
    locationStatus,
    address,
    inbound,
    outbound,
    setupMinutes,
    packingMinutes,
    distance,
    lines,
  } = row;
  return {
    start,
    readyBy,
    duration,
    location,
    locationStatus,
    address,
    inbound,
    outbound,
    setupMinutes,
    packingMinutes,
    distance,
    lines: lines.map(({ serviceId, quantity, minutes, prep }) => ({
      serviceId,
      quantity,
      minutes,
      prep,
    })),
  };
}
export function validateScheduleChange(
  before: Workspace,
  next: Workspace,
  now: number,
) {
  const identifiers = new Set<string>();
  const customerIds = new Set(next.customers.map(({ id }) => id));
  const nextBookings = new Map(next.bookings.map((row) => [row.id, row]));
  const nextEnquiries = new Map(next.enquiries.map((row) => [row.id, row]));
  const previousBookings = new Map(before.bookings.map((row) => [row.id, row]));
  const previousEnquiries = new Map(
    before.enquiries.map((row) => [row.id, row]),
  );
  for (const row of [...next.enquiries, ...next.bookings]) {
    if (identifiers.has(row.id))
      throw new DomainError("Duplicate appointment identifier.");
    identifiers.add(row.id);
    if (!customerIds.has(row.customerId))
      throw new DomainError("Every appointment needs a valid customer.");
  }
  if (
    next.enquiries.some(
      (row) =>
        ![
          "New",
          "Under review",
          "Awaiting response",
          "Approved",
          "Accepted",
          "Declined",
          "Cancelled",
        ].includes(row.status),
    ) ||
    next.bookings.some(
      (row) => !["Confirmed", "Completed", "Cancelled"].includes(row.status),
    )
  )
    throw new DomainError("Invalid appointment status.");
  for (const old of before.bookings) {
    const entry = nextBookings.get(old.id);
    if (!entry)
      throw new DomainError(
        "Cancel bookings instead of deleting their history.",
      );
    if (
      old.status !== "Confirmed" &&
      changed(scheduleShape(old), scheduleShape(entry))
    )
      throw new DomainError(
        "Completed and cancelled schedules are historical.",
      );
    if (
      ["Completed", "Cancelled"].includes(old.status) &&
      old.status !== entry.status
    )
      throw new DomainError("This booking is closed.");
  }
  for (const row of next.bookings) {
    const enquiry = row.enquiryId
      ? nextEnquiries.get(row.enquiryId)
      : undefined;
    if (
      row.enquiryId &&
      (enquiry?.status !== "Accepted" || enquiry.customerId !== row.customerId)
    )
      throw new DomainError(
        "A converted booking requires its accepted enquiry.",
      );
    const previous = previousBookings.get(row.id);
    if (!previous && enquiry?.quote?.versions.length) {
      if (paymentSummary(enquiry.quote).depositRemaining > 0)
        throw new DomainError(
          "The required quote deposit has not been recorded.",
        );
      const accepted = quotedAppointment(row, enquiry.quote.versions.at(-1)!);
      if (
        !isDeepStrictEqual(accepted.lines, row.lines) ||
        accepted.day !== row.day ||
        accepted.readyBy !== row.readyBy ||
        accepted.agreedPrice !== row.agreedPrice ||
        row.travelFee !== 0 ||
        !isDeepStrictEqual(accepted.address, row.address)
      )
        throw new DomainError("The booking must match the accepted quote.");
    }
    if (
      row.status === "Confirmed" &&
      (!previous || changed(scheduleShape(previous), scheduleShape(row)))
    )
      checkSchedule(next, row, row.id);
  }
  for (const row of next.enquiries) {
    const old = previousEnquiries.get(row.id);
    const active = row.holdUntil && Date.parse(row.holdUntil) > now;
    if (
      active &&
      (!old ||
        old.holdUntil !== row.holdUntil ||
        changed(scheduleShape(old), scheduleShape(row)))
    ) {
      if (["Accepted", "Declined", "Cancelled"].includes(row.status))
        throw new DomainError("A closed enquiry cannot hold a slot.");
      if (
        Date.parse(row.holdUntil!) >
        now + (next.settings.holdMinutes + 1) * 60_000
      )
        throw new DomainError("Invalid hold duration.");
      checkSchedule(next, row, row.id);
    }
  }
  const schedule = timetable(next, now);
  const reservations = schedule.segments;
  const existingBlocks = new Map(before.blocks.map((row) => [row.id, row]));
  for (const block of next.blocks) {
    if (
      changed(existingBlocks.get(block.id), block) &&
      reservations.some(
        (row) =>
          row.start < Date.parse(block.end) &&
          row.end > Date.parse(block.start),
      )
    )
      throw new DomainError(
        "Blocked time overlaps an appointment, travel or an active hold.",
      );
  }
  if (
    reservations.some(
      (row) => !Number.isFinite(row.start) || !Number.isFinite(row.end),
    )
  )
    throw new DomainError("Invalid appointment schedule.");
  return schedule;
}
async function apply(
  tx: TransactionSql,
  before: Workspace,
  next: Workspace,
  schedule: ReturnType<typeof timetable>,
) {
  await tx`update studio.business set settings=${tx.json(next.settings as never)},website=${tx.json(next.website as never)},revision=revision+1,updated_at=now() where id=1`;
  const remove = async (
    table:
      "customers" | "services" | "appointments" | "blocks" | "notifications",
    rows: { id: string }[],
    previous: { id: string }[],
  ) => {
    const retained = new Set(rows.map(({ id }) => id));
    const removed = previous
      .filter((row) => !retained.has(row.id))
      .map((row) => row.id);
    if (removed.length)
      await tx`delete from studio.${tx(table)} where id=any(${removed}::text[])`;
  };
  const sync = async <T extends { id: string }>(
    rows: T[],
    old: T[],
    update: (row: T, position: number) => Promise<unknown>,
  ) => {
    const map = new Map(old.map((row, index) => [row.id, { row, index }]));
    for (const [index, row] of rows.entries()) {
      const previous = map.get(row.id);
      if (!previous || previous.index !== index || changed(previous.row, row))
        await update(row, index);
    }
  };
  await sync(
    next.customers,
    before.customers,
    (row) =>
      tx`insert into studio.customers (id,data) values (${row.id},${tx.json(row as never)}) on conflict (id) do update set data=excluded.data`,
  );
  await sync(
    next.services,
    before.services,
    (row, position) =>
      tx`insert into studio.services (id,data,position) values (${row.id},${tx.json(row as never)},${position}) on conflict (id) do update set data=excluded.data,position=excluded.position`,
  );
  for (const kind of ["enquiries", "bookings"] as const) {
    const original = before[kind];
    const records = next[kind];
    const previous = new Map(original.map((row) => [row.id, row]));
    const edited = records.flatMap((data, position) =>
      changed(previous.get(data.id), data)
        ? [{ id: data.id, position, data }]
        : [],
    );
    if (edited.length) {
      const rows = tx.json(edited);
      const ids = edited.map(({ id }) => id);
      await tx`insert into studio.appointments
        (id,kind,position,customer_id,enquiry_id,request_id,starts_at,hold_until,status,data,created_at)
        select id,${kind},position,data->>'customerId',data->>'enquiryId',(data->>'requestId')::uuid,
          (data->>'start')::timestamptz,(data->>'holdUntil')::timestamptz,data->>'status',data,(data->>'created')::timestamptz
        from jsonb_to_recordset(${rows}::jsonb) as r(id text,position integer,data jsonb)
        on conflict(id) do update set position=excluded.position,customer_id=excluded.customer_id,
          enquiry_id=excluded.enquiry_id,request_id=excluded.request_id,starts_at=excluded.starts_at,
          hold_until=excluded.hold_until,status=excluded.status,data=excluded.data`;
      await tx`delete from studio.appointment_items where appointment_id=any(${ids}::text[])`;
      await tx`insert into studio.appointment_items (appointment_id,position,snapshot)
        select r.id,(line.ordinality-1)::integer,line.value
        from jsonb_to_recordset(${rows}::jsonb) as r(id text,data jsonb)
        cross join lateral jsonb_array_elements(r.data->'lines') with ordinality as line(value,ordinality)`;
      await tx`delete from studio.activity where appointment_id=any(${ids}::text[])`;
      await tx`insert into studio.activity (id,appointment_id,position,occurred_at,data)
        select event.value->>'id',r.id,(event.ordinality-1)::integer,(event.value->>'at')::timestamptz,event.value
        from jsonb_to_recordset(${rows}::jsonb) as r(id text,data jsonb)
        cross join lateral jsonb_array_elements(r.data->'activity') with ordinality as event(value,ordinality)`;
    }
    if (
      records.length !== original.length ||
      records.some((row, index) => row.id !== original[index]?.id)
    )
      await tx`update studio.appointments a set position=(ordering.ordinality-1)::integer
        from unnest(${records.map(({ id }) => id)}::text[]) with ordinality as ordering(id,ordinality)
        where a.id=ordering.id and a.kind=${kind} and a.position<>ordering.ordinality-1`;
    await remove("appointments", next[kind], before[kind]);
  }
  await sync(
    next.blocks,
    before.blocks,
    (row) =>
      tx`insert into studio.blocks (id,during,data) values (${row.id},tstzrange(${row.start}::timestamptz,${row.end}::timestamptz,'[)'),${tx.json(row as never)}) on conflict (id) do update set during=excluded.during,data=excluded.data`,
  );
  await sync(
    next.notices,
    before.notices,
    (row, position) =>
      tx`insert into studio.notifications (id,data,position) values (${row.id},${tx.json(row as never)},${position}) on conflict (id) do update set data=excluded.data,position=excluded.position`,
  );
  await remove("blocks", next.blocks, before.blocks);
  await remove("notifications", next.notices, before.notices);
  await remove("customers", next.customers, before.customers);
  await remove("services", next.services, before.services);
  const { segments, items } = schedule;
  const holds = new Map(items.map((row) => [row.id, row.holdUntil]));
  const reservations = tx.json(
    segments.map((row) => ({
      id: row.id,
      appointment_id: row.itemId,
      kind: row.kind,
      starts_at: new Date(row.start).toISOString(),
      ends_at: new Date(row.end).toISOString(),
      expires_at: holds.get(row.itemId) ?? null,
    })),
  );
  // Remove stale ranges first so valid moves can replace them under the exclusion constraint.
  await tx`delete from studio.reservations existing
    where not exists (
      select 1
      from jsonb_to_recordset(${reservations}::jsonb)
        as desired(id text,appointment_id text,kind text,starts_at timestamptz,ends_at timestamptz,expires_at timestamptz)
      where desired.id=existing.id and desired.appointment_id=existing.appointment_id
        and desired.kind=existing.kind and existing.during=tstzrange(desired.starts_at,desired.ends_at,'[)')
        and existing.expires_at is not distinct from desired.expires_at
    )`;
  if (segments.length)
    await tx`insert into studio.reservations (id,appointment_id,kind,during,expires_at)
      select desired.id,desired.appointment_id,desired.kind,tstzrange(desired.starts_at,desired.ends_at,'[)'),desired.expires_at
      from jsonb_to_recordset(${reservations}::jsonb)
        as desired(id text,appointment_id text,kind text,starts_at timestamptz,ends_at timestamptz,expires_at timestamptz)
      left join studio.reservations existing on existing.id=desired.id where existing.id is null`;
  await recordResourceChanges(tx, before, next);
  await enqueueAppointmentEmails(tx, before, next);
}
export async function saveWorkspace(revision: number, next: Workspace) {
  const uploads: Upload[] = [];
  try {
    next.settings.logo = await persistImage(
      next.settings.logo,
      "studio-portfolio",
      uploads,
    );
    for (const service of next.services)
      if (service.image)
        service.image = await persistImage(
          service.image,
          "studio-portfolio",
          uploads,
        );
    for (const image of next.website.portfolio)
      image.src = await persistImage(image.src, "studio-portfolio", uploads);
    return await sql().begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(724301)`;
      const previous = await getWorkspace(tx);
      if (previous.revision !== revision)
        throw new RevisionConflict(
          "The workspace changed. Review the latest details and retry.",
        );
      for (const old of previous.workspace.enquiries) {
        const updated = next.enquiries.find((row) => row.id === old.id);
        if (!isDeepStrictEqual(old.quote, updated?.quote))
          throw new DomainError(
            "Use the quote actions to change quote versions or payments.",
          );
      }
      for (const row of next.enquiries)
        if (
          row.quote &&
          !previous.workspace.enquiries.find((old) => old.id === row.id)?.quote
        )
          throw new DomainError("Create quotes through the quote actions.");
      const now = Date.now();
      const schedule = validateScheduleChange(previous.workspace, next, now);
      await apply(tx, previous.workspace, next, schedule);
      return { revision: revision + 1, workspace: next };
    });
  } catch (error) {
    await rollbackUploads(uploads);
    throw error;
  }
}
export async function persistEnquiry(input: EnquiryInput) {
  const client = sql();
  const [existing] = await client<{ data: Appointment }[]>`
    select data from studio.appointments where kind='enquiries' and request_id=${input.requestId}`;
  if (existing) return existing.data;
  const uploads: Upload[] = [];
  let adopted = false;
  try {
    const photos: string[] = [];
    for (const source of input.photos)
      photos.push(await persistImage(source, "studio-inspiration", uploads));
    const result = await client.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(724301)`;
      const [prior] = await tx<{ data: Appointment }[]>`
        select data from studio.appointments where kind='enquiries' and request_id=${input.requestId}`;
      if (prior) return { enquiry: prior.data, adopted: false };
      const now = Date.now();
      const { workspace, item } = await quoteContext(tx, input, now);
      const matches = await tx<{ data: Workspace["customers"][number] }[]>`
        select data from studio.customers
        where lower(trim(data->>'email'))=${emailKey(input.details.email)}
          or studio.normalized_phone(data->>'phone')=${phoneKey(input.details.phone)}
        order by created_at desc,id`;
      workspace.customers = matches.map(({ data }) => data);
      const starts = input.locationStatus ? [] : candidateStarts(workspace, item, now);
      if (!input.locationStatus && !input.manual && (!input.start || !starts.includes(input.start)))
        throw new DomainError(
          "The selected estimate changed. Choose another time or submit a special request.",
        );
      const next = structuredClone(workspace);
      const enquiry = submitEnquiry(
        next,
        {
          ...input,
          photos,
          readyBy: item.readyBy,
          start: starts.includes(input.start ?? "") ? input.start : undefined,
        },
        now,
      );
      const customer = next.customers.find(
        (row) => row.id === enquiry.customerId,
      )!;
      if (!workspace.customers.some((row) => row.id === customer.id))
        await tx`insert into studio.customers(id,data) values (${customer.id},${tx.json(customer as never)})`;
      await tx`insert into studio.appointments(id,kind,position,customer_id,request_id,starts_at,status,data,created_at)
        values (${enquiry.id},'enquiries',(select coalesce(min(position),1)-1 from studio.appointments where kind='enquiries'),
        ${customer.id},${input.requestId},${enquiry.start ?? null},${enquiry.status},${tx.json(enquiry as never)},${enquiry.created})`;
      await tx`insert into studio.appointment_items(appointment_id,position,snapshot)
        select ${enquiry.id},(ordinality-1)::integer,value
        from jsonb_array_elements(${tx.json(enquiry.lines as never)}::jsonb) with ordinality`;
      for (const [position, event] of enquiry.activity.entries())
        await tx`insert into studio.activity(id,appointment_id,occurred_at,position,data)
          values (${event.id},${enquiry.id},${event.at},${position},${tx.json(event as never)})`;
      for (const notice of next.notices)
        await tx`insert into studio.notifications(id,position,data)
          values (${notice.id},(select coalesce(min(position),1)-1 from studio.notifications),${tx.json(notice as never)})`;
      await tx`update studio.business set revision=revision+1,updated_at=now() where id=1`;
      await recordResourceChanges(tx, workspace, next);
      await enqueueAppointmentEmails(tx, workspace, next);
      return { enquiry, adopted: true };
    });
    adopted = result.adopted;
    return result.enquiry;
  } finally {
    if (!adopted && uploads.length) await rollbackUploads(uploads);
  }
}
export function receipt(item: Appointment) {
  return {
    id: item.id,
    reference: item.reference,
    day: item.day,
    start: item.start,
    readyBy: item.readyBy,
    minutes: minutesOf(item),
    lines: item.lines,
  };
}

export async function executeWorkspaceCommand<T>(
  command: (workspace: Workspace) => T,
  afterApply?: (
    tx: TransactionSql,
    workspace: Workspace,
    result: T,
  ) => Promise<void>,
) {
  return sql().begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(724301)`;
    const previous = await getWorkspace(tx);
    const next = structuredClone(previous.workspace);
    const result = command(next);
    const schedule = validateScheduleChange(
      previous.workspace,
      next,
      Date.now(),
    );
    await apply(tx, previous.workspace, next, schedule);
    if (afterApply) await afterApply(tx, next, result);
    return result;
  });
}
