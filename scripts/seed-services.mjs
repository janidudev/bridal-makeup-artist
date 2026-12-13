import { randomUUID } from "node:crypto";
import postgres from "postgres";

// Seeds a realistic Sri Lankan bridal hair & makeup catalogue.
// Prices are LKR in minor units (cents), matching how the app stores money.
//   --dry-run       preview only
//   --reprice       also update price/pricing of existing services with matching names
//   --set-currency  switch the studio currency to LKR (prices are not converted)
// Services whose name already exists are never duplicated.
const connection =
  process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connection) {
  console.error("Set DATABASE_URL to your Neon connection string in .env.");
  process.exit(1);
}
const dryRun = process.argv.includes("--dry-run");
const reprice = process.argv.includes("--reprice");
const setCurrency = process.argv.includes("--set-currency");
const CURRENCY = "LKR";
const rupees = (cents) =>
  "Rs " + (cents / 100).toLocaleString("en-LK", { maximumFractionDigits: 0 });

const service = (name, category, description, price, minutes, options = {}) => ({
  name,
  category,
  description,
  price,
  minutes,
  pricing: "Fixed",
  locations: "Hybrid",
  max: 1,
  prep: 0,
  active: true,
  bridal: false,
  ...options,
});

const catalogue = [
  service(
    "Bridal Hair & Makeup Package",
    "Bridal",
    "Complete wedding-morning look: skin prep, long-wear makeup, lashes and a hairstyle of your choice, finished with a take-home touch-up kit.",
    8500000,
    180,
    { bridal: true, pricing: "Starting from", prep: 15 },
  ),
  service(
    "Bridal Hair Styling",
    "Bridal",
    "Updo, half-up or soft Hollywood waves, including veil and hair accessory placement.",
    2500000,
    90,
    { bridal: true, prep: 10 },
  ),
  service(
    "Cultural Bridal Look",
    "Bridal",
    "Traditional bridal makeup and hair for South Asian, Middle Eastern and other cultural ceremonies, including jewellery and dupatta setting.",
    7500000,
    210,
    { bridal: true, pricing: "Starting from", prep: 15 },
  ),
  service(
    "Kandyan Bridal Dressing",
    "Bridal",
    "Traditional Kandyan bridal makeup, osariya draping, hair set with jewellery placement and a touch-up kit.",
    9500000,
    240,
    { bridal: true, pricing: "Starting from", prep: 20 },
  ),
  service(
    "Homecoming Bridal Look",
    "Bridal",
    "Glamorous makeup and hairstyle for the homecoming (going-away) celebration, including saree or gown dressing.",
    5500000,
    150,
    { bridal: true, pricing: "Starting from", prep: 15 },
  ),
  service(
    "Elopement & Civil Ceremony Makeup",
    "Bridal",
    "A refined, photo-ready look for registration ceremonies and intimate elopements, with lashes included.",
    3500000,
    75,
    { bridal: true },
  ),
  service(
    "Bridal Makeup Trial",
    "Trials",
    "A studio session to design your wedding makeup, test products against your skin and lock in your look.",
    1500000,
    90,
    { locations: "Salon" },
  ),
  service(
    "Bridal Hair & Makeup Trial",
    "Trials",
    "A full rehearsal of your wedding hair and makeup so you can test the look with your veil and accessories.",
    2500000,
    150,
    { locations: "Salon" },
  ),
  service(
    "Bridesmaid Makeup",
    "Bridal party",
    "A soft glam look coordinated with the bride, lashes included.",
    1200000,
    60,
    { bridal: true, max: 8 },
  ),
  service(
    "Bridesmaid Hair Styling",
    "Bridal party",
    "Curls, a sleek ponytail or a simple updo styled to complement the bridal look.",
    750000,
    50,
    { bridal: true, max: 8 },
  ),
  service(
    "Mother of the Bride/Groom Makeup",
    "Bridal party",
    "A comfortable, long-wearing look tailored to mature skin and designed to photograph beautifully.",
    1200000,
    60,
    { bridal: true, max: 4 },
  ),
  service(
    "Flower Girl Hair & Makeup (under 12)",
    "Bridal party",
    "Light, age-appropriate touch of colour with a simple braid or curls.",
    500000,
    30,
    { bridal: true, max: 4 },
  ),
  service(
    "Groom & Groomsmen Grooming",
    "Bridal party",
    "Shine control, light concealing and brow grooming for a fresh, natural finish on camera.",
    600000,
    20,
    { bridal: true, max: 6 },
  ),
  service(
    "Engagement & Pre-wedding Shoot Makeup",
    "Events",
    "Camera-ready makeup for engagement or pre-wedding photoshoots, with a hair refresh.",
    3000000,
    75,
  ),
  service(
    "Event & Formal Makeup",
    "Events",
    "Makeup for engagement parties, formals, galas and special occasions.",
    1500000,
    60,
    { max: 3 },
  ),
  service(
    "On-site Touch-up Service",
    "Add-ons",
    "Artist stays through the ceremony and photos for touch-ups and hair adjustments. Charged per hour.",
    800000,
    60,
    { pricing: "Starting from", locations: "Mobile" },
  ),
  service(
    "Individual Lash Application",
    "Add-ons",
    "Hand-placed individual lashes for a fuller, natural-looking lash line.",
    350000,
    15,
    { max: 8 },
  ),
  service(
    "Airbrush Makeup Upgrade",
    "Add-ons",
    "Airbrush foundation for a lightweight, sweat-resistant finish that lasts through the reception.",
    750000,
    15,
    { max: 8 },
  ),
  service(
    "Hair Extensions Fitting",
    "Add-ons",
    "Clip-in extension placement for added volume and length (client supplies extensions).",
    300000,
    15,
    { max: 6 },
  ),
];

// Existing hand-entered services that only need LKR prices.
const repriceOnly = [
  { name: "Signature Bridal Makeup", price: 4500000, pricing: "Fixed" },
  { name: "Luxury Bridal Makeup", price: 6500000, pricing: "Fixed" },
];

const sql = postgres(connection, { max: 1, prepare: false });
try {
  const report = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(724301)`;
    const existing =
      await tx`select id, data, position from studio.services order by position`;
    const byName = new Map(
      existing.map((row) => [row.data.name.trim().toLowerCase(), row]),
    );
    const [{ next }] =
      await tx`select coalesce(max(position) + 1, 0)::integer as next from studio.services`;
    const fresh = catalogue.filter(
      (row) => !byName.has(row.name.trim().toLowerCase()),
    );
    const repriced = reprice
      ? [...catalogue, ...repriceOnly].flatMap((row) => {
          const match = byName.get(row.name.trim().toLowerCase());
          return match &&
            (match.data.price !== row.price || match.data.pricing !== row.pricing)
            ? [{ ...match, price: row.price, pricing: row.pricing }]
            : [];
        })
      : [];
    const [{ currency }] =
      await tx`select settings->>'currency' as currency from studio.business where id=1`;
    const switchCurrency = setCurrency && currency !== CURRENCY;
    const changed = fresh.length || repriced.length || switchCurrency;
    if (dryRun || !changed) return { fresh, repriced, switchCurrency };
    for (const [index, row] of fresh.entries()) {
      const record = { id: randomUUID(), ...row };
      await tx`insert into studio.services (id,data,position) values (${record.id},${tx.json(record)},${next + index})`;
    }
    for (const row of repriced)
      await tx`update studio.services set data=${tx.json({ ...row.data, price: row.price, pricing: row.pricing })} where id=${row.id}`;
    if (switchCurrency)
      await tx`update studio.business set settings=jsonb_set(settings,'{currency}',${tx.json(CURRENCY)}) where id=1`;
    await tx`update studio.business set revision=revision+1,updated_at=now() where id=1`;
    const topics = [
      ...(fresh.length || repriced.length ? ["services"] : []),
      ...(switchCurrency ? ["settings"] : []),
    ];
    await tx`insert into studio.resource_revisions(topic, version)
      select unnest(${topics}::text[]), 1
      on conflict (topic) do update set version=studio.resource_revisions.version+1`;
    return { fresh, repriced, switchCurrency };
  });
  const prefix = dryRun ? "Would " : "";
  console.log(
    `${prefix}${dryRun ? "add" : "Added"} ${report.fresh.length} of ${catalogue.length} services.`,
  );
  for (const row of report.fresh)
    console.log(`  + ${row.category.padEnd(13)} ${row.name}  ${rupees(row.price)}`);
  if (reprice) {
    console.log(`${prefix}${dryRun ? "reprice" : "Repriced"} ${report.repriced.length} services.`);
    for (const row of report.repriced)
      console.log(`  ~ ${row.data.name}  ${row.data.price} -> ${rupees(row.price)}`);
  }
  if (report.switchCurrency)
    console.log(`${prefix}${dryRun ? "set" : "Set"} studio currency to ${CURRENCY}.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await sql.end();
}
