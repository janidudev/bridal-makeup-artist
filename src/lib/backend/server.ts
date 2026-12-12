import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { studioAuth } from "./auth";
import { sql } from "./db";

export { sql, studioQueryDb } from "./db";

export async function artist() {
  const session = await studioAuth().api.getSession({
    headers: await headers(),
  });
  if (!session) return undefined;
  const [owner] =
    await sql()`select 1 from studio.artists where auth_user_id::text=${session.user.id} and active`;
  return owner ? session.user : undefined;
}
export const requestArtist = cache(artist);
