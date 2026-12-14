// Idempotent: creates the single studio.business row (settings, availability, website) with the
// application's own defaults when it does not exist yet. Never overwrites an existing row.
import { registerHooks } from "node:module";
import postgres from "postgres";
const lib = new URL("../src/lib/", import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(lib) && /^\.\/[a-z-]+$/.test(specifier))
      return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
const { seed } = await import(lib + "seed.ts");
hooks.deregister();
const defaults = seed();
const settings = { ...defaults.settings, name: "Bridal Studio", artist: "Studio owner", email: "", phone: "", address: "", departure: "", areas: "", travel: 0, travelFee: 0 };
const website = { headline: "Bridal hair and makeup", intro: "Enquire about your wedding date.", about: "", instagram: "", whatsapp: "", testimonials: [], portfolio: [] };
const sql = postgres(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL, { max: 1, prepare: false });
const r = await sql`insert into studio.business (id,settings,website) values (1,${sql.json(settings)},${sql.json(website)}) on conflict (id) do nothing returning id`;
console.log(r.length ? "Business row created." : "Business row already exists; left unchanged.");
await sql.end();
