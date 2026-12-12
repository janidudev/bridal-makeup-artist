import { randomUUID } from "node:crypto";
import { Writable } from "node:stream";
import { createInterface } from "node:readline/promises";
import { hashPassword } from "better-auth/crypto";
import postgres from "postgres";

const connection =
  process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
const email = process.argv[2]?.trim().toLowerCase();
if (
  !connection ||
  !email ||
  !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
  !process.stdin.isTTY
) {
  console.error(
    "Set DATABASE_URL and run pnpm owner:create your-address@example.com in an interactive terminal.",
  );
  process.exit(1);
}
const muted = new Writable({
  write(_chunk, _encoding, complete) {
    complete();
  },
});
const terminal = createInterface({
  input: process.stdin,
  output: muted,
  terminal: true,
});
let password;
try {
  process.stdout.write("New owner password (12 to 128 characters, hidden): ");
  password = await terminal.question("");
  process.stdout.write("\nRepeat password (hidden): ");
  if (
    password !== (await terminal.question("")) ||
    password.length < 12 ||
    password.length > 128
  ) {
    console.error("\nPasswords must match and contain 12 to 128 characters.");
    process.exitCode = 1;
  }
  process.stdout.write("\n");
} finally {
  terminal.close();
}
if (process.exitCode) process.exit(process.exitCode);

const sql = postgres(connection, { max: 1, prepare: false });
try {
  const passwordHash = await hashPassword(password);
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(724303)`;
    const [owner] = await tx`select 1 from studio.auth_users limit 1`;
    if (owner)
      throw new Error("An owner already exists. Use the password reset page.");
    const [existing] =
      await tx`select auth_user_id from studio.artists where active limit 1`;
    const id = existing?.auth_user_id ?? randomUUID();
    await tx`insert into studio.auth_users(id,name,email,email_verified)
      values (${id}, 'Studio owner', ${email}, true)`;
    await tx`insert into studio.auth_accounts(id,account_id,provider_id,user_id,password)
      values (${randomUUID()},${id},'credential',${id},${passwordHash})`;
    if (!existing)
      await tx`insert into studio.artists(auth_user_id) values (${id})`;
  });
  console.log("Studio owner provisioned.");
} catch (error) {
  console.error(
    error.code
      ? "Owner provisioning failed. Verify database access and migrations."
      : error.message,
  );
  process.exitCode = 1;
} finally {
  await sql.end();
}
