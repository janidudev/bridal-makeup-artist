import "server-only";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { environment } from "./config";

let database: ReturnType<typeof postgres> | undefined;
let queryDatabase: ReturnType<typeof drizzle> | undefined;
export function sql() {
  return (database ??= postgres(environment.database, {
    max: 4,
    prepare: false,
    idle_timeout: 20,
  }));
}
export function studioQueryDb() {
  // This adapter modifies postgres.js codecs. Keep raw schedule transactions on their original client.
  return (queryDatabase ??= drizzle(
    postgres(environment.database, {
      max: 2,
      prepare: false,
      idle_timeout: 20,
    }),
  ));
}
