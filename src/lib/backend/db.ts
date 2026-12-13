import "server-only";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { environment } from "./config";

// A new Neon connection costs about six round trips (TCP, SSL, TLS, SCRAM, first query), so
// reusing one across normal browsing pauses matters. Probes against the pooled endpoint kept
// connections healthy through 100 s of idleness with no errors (docs/performance-audit/evidence).
// Do not raise this without repeating that probe: sockets can die while a serverless instance
// is suspended, and a write already sent on a dead socket cannot be retried safely.
const IDLE_SECONDS = 120;
let database: ReturnType<typeof postgres> | undefined;
let queryDatabase: ReturnType<typeof drizzle> | undefined;
export function sql() {
  return (database ??= postgres(environment.database, {
    max: 4,
    prepare: false,
    idle_timeout: IDLE_SECONDS,
  }));
}
export function studioQueryDb() {
  // This adapter modifies postgres.js codecs. Keep raw schedule transactions on their original client.
  return (queryDatabase ??= drizzle(
    postgres(environment.database, {
      max: 2,
      prepare: false,
      idle_timeout: IDLE_SECONDS,
    }),
  ));
}
