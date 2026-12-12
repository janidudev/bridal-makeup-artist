import "server-only";

const mode =
  process.env.BOOKING_MODE ??
  (process.env.DATABASE_URL?.trim() ||
  ["preview", "production"].includes(process.env.VERCEL_ENV ?? "")
    ? "neon"
    : "demo");
if (mode !== "demo" && mode !== "neon")
  throw new Error("Invalid BOOKING_MODE. Use demo or neon.");

export const neonMode = mode === "neon";
export const productionMode = neonMode;

function required(key: string) {
  const value = process.env[key]?.trim();
  if (!value) throw new Error("Missing required configuration: " + key);
  return value;
}

export const environment = {
  get database() {
    const value = required("DATABASE_URL");
    try {
      const { protocol, hostname, searchParams } = new URL(value);
      if (!["postgres:", "postgresql:"].includes(protocol) || !hostname)
        throw new Error();
      if (
        hostname.endsWith(".neon.tech") &&
        !["require", "verify-full", "verify-ca"].includes(
          searchParams.get("sslmode") ?? "",
        )
      )
        throw new Error();
    } catch {
      throw new Error(
        "DATABASE_URL must be a PostgreSQL connection string. Keep sslmode=require in the Neon URL.",
      );
    }
    return value;
  },
  get origin() {
    const origin = new URL(required("APP_ORIGIN"));
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(
      origin.hostname,
    );
    if (
      (origin.protocol !== "https:" &&
        !(loopback && origin.protocol === "http:")) ||
      origin.username ||
      origin.password ||
      origin.pathname !== "/" ||
      origin.search ||
      origin.hash
    )
      throw new Error(
        "APP_ORIGIN must be an HTTPS origin. Localhost may use HTTP.",
      );
    return origin.origin;
  },
  get authSecret() {
    const value = required("BETTER_AUTH_SECRET");
    if (value.length < 32)
      throw new Error(
        "BETTER_AUTH_SECRET must contain at least 32 characters.",
      );
    return value;
  },
  get redisUrl() {
    return required("UPSTASH_REDIS_REST_URL");
  },
  get redisToken() {
    return required("UPSTASH_REDIS_REST_TOKEN");
  },
  get queueToken() {
    return required("QSTASH_TOKEN");
  },
  get queueCurrentKey() {
    return required("QSTASH_CURRENT_SIGNING_KEY");
  },
  get queueNextKey() {
    return required("QSTASH_NEXT_SIGNING_KEY");
  },
  get emailKey() {
    return required("RESEND_API_KEY");
  },
  get emailWebhookSecret() {
    const secret = required("RESEND_WEBHOOK_SECRET");
    if (!secret.startsWith("whsec_"))
      throw new Error(
        "Use the Signing Secret from the Resend webhook details.",
      );
    return secret;
  },
  get emailFrom() {
    return required("EMAIL_FROM");
  },
  get blobToken() {
    return required("BLOB_READ_WRITE_TOKEN");
  },
};
