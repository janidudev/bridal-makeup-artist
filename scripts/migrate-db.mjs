import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import postgres from "postgres";

const connection =
  process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connection) {
  console.error("Set DATABASE_URL to your Neon connection string in .env.");
  process.exit(1);
}
const sql = postgres(connection, { max: 1, prepare: false });

try {
  await sql`create table if not exists public.studio_migrations (
    name text primary key, checksum text not null, applied_at timestamptz not null default now()
  )`;
  const directory = new URL("../database/migrations/", import.meta.url);
  const names = (await readdir(directory))
    .filter((name) => /^\d+_.+\.sql$/.test(name))
    .sort();
  for (const name of names) {
    const source = (await readFile(new URL(name, directory), "utf8")).trim();
    const body = source.replace(/^begin;\s*/i, "").replace(/\s*commit;$/i, "");
    const checksum = createHash("sha256")
      .update(body.replaceAll("\r\n", "\n"))
      .digest("hex");
    await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(724302)`;
      const [applied] =
        await tx`select checksum from public.studio_migrations where name=${name}`;
      if (applied) {
        if (applied.checksum !== checksum)
          throw new Error("Migration changed after it was applied.");
        return;
      }
      await tx.unsafe(body).simple();
      await tx`insert into public.studio_migrations(name,checksum) values (${name},${checksum})`;
      console.log("Applied " + name);
    });
  }
  console.log("Studio migrations are current.");
} catch (error) {
  console.error(
    "Migration failed. Verify the connection and migration history. Database error code: " +
      (error.code ?? "unknown"),
  );
  process.exitCode = 1;
} finally {
  await sql.end();
}
