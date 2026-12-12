import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { hashPassword } from "better-auth/crypto";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  db: undefined as unknown,
  send: vi.fn(),
}));
vi.mock("@/lib/backend/db", () => ({ studioQueryDb: () => fixture.db }));
vi.mock("@/lib/backend/config", () => ({
  environment: {
    origin: "https://studio.example",
    authSecret: "local-authentication-fixture-secret-0001",
    emailKey: "fixture",
    emailFrom: "studio@example.com",
  },
}));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: fixture.send };
  },
}));
import { studioAuth } from "@/lib/backend/auth";
import { user, account } from "@/lib/backend/auth-schema";

let sql: PGlite;
const ownerId = crypto.randomUUID();
const email = "owner@example.com";
const password = "sample owner password";
const origin = "https://studio.example";
const headers = new Headers({ origin });
beforeAll(async () => {
  sql = await PGlite.create();
  await sql.exec("create schema studio");
  await sql.exec(
    await readFile(
      new URL(
        "../database/migrations/003_owner_auth_and_media.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const db = drizzle(sql);
  fixture.db = db;
  await db
    .insert(user)
    .values({ id: ownerId, name: "Owner", email, emailVerified: true });
  await db.insert(account).values({
    id: crypto.randomUUID(),
    accountId: ownerId,
    providerId: "credential",
    userId: ownerId,
    password: await hashPassword(password),
  });
}, 30_000);
afterAll(async () => {
  await sql?.close();
});

it("disables registration, issues secure cookies, resets through a one-time email and revokes sessions", async () => {
  fixture.send.mockResolvedValue({ error: null });
  const { api } = studioAuth();
  const registration = await api.signUpEmail({
    headers,
    body: { name: "Another user", email: "another@example.com", password },
    asResponse: true,
  });
  expect(registration.ok).toBe(false);
  const signedIn = await api.signInEmail({
    headers,
    body: { email, password },
    asResponse: true,
  });
  expect(signedIn.status).toBe(200);
  const cookies = signedIn.headers.getSetCookie();
  expect(
    cookies.some(
      (cookie) =>
        /HttpOnly/i.test(cookie) &&
        /Secure/i.test(cookie) &&
        /SameSite=Lax/i.test(cookie),
    ),
  ).toBe(true);
  const sessionHeaders = new Headers({
    cookie: cookies.map((value) => value.split(";")[0]).join("; "),
  });
  expect((await api.getSession({ headers: sessionHeaders }))?.user.id).toBe(
    ownerId,
  );

  await api.requestPasswordReset({ headers, body: { email } });
  expect(fixture.send).toHaveBeenCalledOnce();
  const content = fixture.send.mock.calls[0][0].text as string;
  const reset = new URL(content.split("\n\n").at(-1)!);
  expect(reset.origin + reset.pathname).toBe(origin + "/reset-password");
  const token = reset.searchParams.get("token")!;
  const body = { token, newPassword: "replacement owner password" };
  expect(
    (await api.resetPassword({ headers, body, asResponse: true })).ok,
  ).toBe(true);
  expect(await api.getSession({ headers: sessionHeaders })).toBeNull();
  expect(
    (await api.resetPassword({ headers, body, asResponse: true })).ok,
  ).toBe(false);
  const updated = await api.signInEmail({
    headers,
    body: { email, password: body.newPassword },
    asResponse: true,
  });
  expect(updated.ok).toBe(true);
  const updatedHeaders = new Headers({
    origin,
    cookie: updated.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; "),
  });
  expect(
    (await api.signOut({ headers: updatedHeaders, asResponse: true })).ok,
  ).toBe(true);
  expect(await api.getSession({ headers: updatedHeaders })).toBeNull();
}, 25_000);
