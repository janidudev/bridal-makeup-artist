import "server-only";
import { DomainError } from "@/lib/domain-error";
import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { Redis } from "@upstash/redis";
import { ZodError } from "zod";
import { environment, neonMode } from "./config";
import { RevisionConflict } from "./repository";
import { sql } from "./server";
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
export function sameOrigin(request: Request) {
  if (request.headers.get("origin") !== environment.origin)
    throw new HttpError(403, "This request must come from the booking site.");
}
export function respondError(error: unknown) {
  if (error instanceof HttpError)
    return json({ error: error.message }, error.status);
  if (error instanceof RevisionConflict)
    return json({ error: error.message }, 409);
  if (error instanceof ZodError)
    return json(
      { error: error.issues[0]?.message ?? "Check the submitted information." },
      422,
    );
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    error.code === "23P01"
  )
    return json(
      { error: "The reservation overlaps another appointment or hold." },
      409,
    );
  if (
    error &&
    typeof error === "object" &&
    ("code" in error || "cause" in error)
  )
    return json({ error: "The service is temporarily unavailable." }, 503);
  if (error instanceof DomainError) return json({ error: error.message }, 422);
  return json({ error: "The service is temporarily unavailable." }, 503);
}
export async function readJson(
  request: Request,
  limit: number,
): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new HttpError(415, "Send JSON for this request.");
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > limit) throw new HttpError(413, "This request is too large.");
  if (!request.body) throw new HttpError(400, "Missing request body.");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new HttpError(413, "This request is too large.");
      }
      chunks.push(value);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      throw new HttpError(400, "Invalid JSON.");
    }
  } finally {
    reader.releaseLock();
  }
}
export async function rateLimit(
  request: Request,
  kind: "quote" | "enquiry" | "auth",
) {
  const verifiedHeader = process.env.TRUSTED_CLIENT_IP_HEADER;
  const client = verifiedHeader
    ? request.headers.get(verifiedHeader)?.trim().slice(0, 100) || "shared"
    : "shared";
  const key =
    kind +
    ":" +
    createHmac("sha256", environment.authSecret)
      .update("studio-rate:v1:" + client)
      .digest("hex");
  const limit = kind === "quote" ? 150 : kind === "enquiry" ? 15 : 30;
  if (neonMode) {
    try {
      const redis = new Redis({
        url: environment.redisUrl,
        token: environment.redisToken,
        retry: false,
        signal: () => AbortSignal.timeout(750),
      });
      const bucket = Math.floor(Date.now() / 3_600_000);
      const hits = await redis.eval<number[], number>(
        "local hits=redis.call('INCR',KEYS[1]); if hits==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]); end; return hits",
        [`studio:${environment.origin}:${key}:${bucket}`],
        [7200],
      );
      if (hits > limit)
        throw new HttpError(429, "Too many requests. Please try again later.");
      return;
    } catch (error) {
      if (error instanceof HttpError) throw error;
      // The existing durable limiter protects public requests during Redis outages.
    }
  }
  const [row] = await sql()<{ hits: number }[]>`
    insert into studio.request_limits(key,bucket,hits) values (${key},date_trunc('hour',now()),1)
    on conflict(key,bucket) do update set hits=studio.request_limits.hits+1 returning hits`;
  if (row.hits > limit)
    throw new HttpError(429, "Too many requests. Please try again later.");
}
