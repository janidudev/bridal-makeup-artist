// Idempotent synthetic test data (clearly marked: ids start with "syn-", e-mails end in
// @example.invalid so nothing can be delivered). Safe to re-run; remove with:
//   delete from studio.appointments where id like 'syn-%'; delete from studio.customers where id like 'syn-%';
import { registerHooks } from "node:module";
import postgres from "postgres";
const lib = new URL("../src/lib/", import.meta.url).href;
const hooks = registerHooks({ resolve(s, c, next) { return c.parentURL?.startsWith(lib) && /^\.\/[a-z-]+$/.test(s) ? next(s + ".ts", c) : next(s, c); } });
const { seed } = await import(lib + "seed.ts");
hooks.deregister();
const w = seed();
const sql = postgres(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL, { max: 1, prepare: false });
const syn = (id) => "syn-" + id;
const customers = w.customers.map((c) => ({ ...c, id: syn(c.id), email: syn(c.id) + "@example.invalid" }));
let added = 0;
for (const c of customers) added += (await sql`insert into studio.customers(id,data) values (${c.id},${sql.json(c)}) on conflict (id) do nothing returning id`).length;
for (const kind of ["enquiries", "bookings"])
  for (const [i, item0] of w[kind].entries()) {
    const item = { ...item0, id: syn(item0.id), customerId: syn(item0.customerId), enquiryId: item0.enquiryId ? syn(item0.enquiryId) : undefined };
    added += (await sql`insert into studio.appointments(id,kind,position,customer_id,starts_at,status,data,created_at)
      values (${item.id},${kind},${1000 + i},${item.customerId},${item.start ?? null},${item.status},${sql.json(item)},${item.created})
      on conflict (id) do nothing returning id`).length;
  }
console.log(`Synthetic rows added: ${added} (customers ${customers.length}, enquiries ${w.enquiries.length}, bookings ${w.bookings.length} available)`);
await sql.end();
