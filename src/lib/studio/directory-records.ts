import "server-only";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { sql } from "@/lib/backend/server";
import { customerSchema, serviceSchema } from "@/lib/backend/validation";
import { initialWorkspace, RevisionConflict } from "@/lib/backend/repository";
import {
  persistImage,
  rollbackUploads,
  type Upload,
} from "@/lib/backend/media";
import { DomainError } from "@/lib/domain-error";

export const recordInput = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("services"),
    requestId: z.uuid(),
    record: serviceSchema,
    previous: serviceSchema.nullable(),
    remove: z.literal(false),
  }),
  z.object({
    kind: z.literal("customers"),
    requestId: z.uuid(),
    record: customerSchema,
    previous: customerSchema.nullable(),
    remove: z.boolean(),
  }),
]);
export type RecordInput = z.infer<typeof recordInput>;

export async function readDirectoryRecord(
  kind: "services" | "customers",
  id: string,
  page = 1,
) {
  const db = sql();
  const table =
    kind === "services" ? db`studio.services` : db`studio.customers`;
  const [result] = await db`
    select b.settings, (select data from ${table} where id=${id}) as record
    from studio.business b where b.id=1`;
  const [history] =
    kind === "customers" && id !== "new"
      ? await db`
    select (select count(*)::int from studio.appointments where customer_id=${id}) as total,
    coalesce((select jsonb_agg(jsonb_build_object('kind',kind,'data',data - 'photos' - 'activity') order by created_at desc,id)
      from (select id,kind,data,created_at from studio.appointments where customer_id=${id} order by created_at desc,id limit 25 offset ${(page - 1) * 25}) visible),'[]') as rows`
      : [];
  return {
    history: history ?? { total: 0, rows: [] },
    settings: result?.settings ?? initialWorkspace().settings,
    record: result?.record ?? null,
  };
}

export async function saveDirectoryRecord(owner: string, input: RecordInput) {
  const hash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const uploads: Upload[] = [];
  try {
    // Upload before taking the transaction lock. Replayed requests skip processing.
    if (input.kind === "services" && input.record.image?.startsWith("data:")) {
      const [prior] =
        await sql()`select owner_id,request_hash,result from studio.directory_mutations where request_id=${input.requestId}`;
      if (prior) {
        if (prior.owner_id !== owner || prior.request_hash !== hash)
          throw new RevisionConflict(
            "This request ID was already used for different changes.",
          );
        return prior.result;
      }
    }
    const record = structuredClone(input.record);
    record.name = record.name.trim();
    if (!record.name) throw new DomainError("Enter a name before saving.");
    if (input.kind === "services") {
      const service = record as z.infer<typeof serviceSchema>;
      service.category = service.category.trim();
      if (!service.category || service.minutes < 5)
        throw new DomainError(
          "Enter a category and at least five service minutes.",
        );
      if (service.image)
        service.image = await persistImage(
          service.image,
          "studio-portfolio",
          uploads,
        );
    }
    const result = await sql().begin(async (tx) => {
      await tx`select set_config('lock_timeout','5000',true),set_config('statement_timeout','10000',true)`;
      // Shares the existing lock with legacy writes and scheduling transactions.
      await tx`select pg_advisory_xact_lock(724301)`;
      const [replay] =
        await tx`select owner_id,request_hash,result from studio.directory_mutations where request_id=${input.requestId}`;
      if (replay) {
        if (replay.owner_id !== owner || replay.request_hash !== hash)
          throw new RevisionConflict(
            "This request ID was already used for different changes.",
          );
        return { replay: true, saved: replay.result };
      }
      const table =
        input.kind === "services" ? tx`studio.services` : tx`studio.customers`;
      const [current] =
        await tx`select data from ${table} where id=${record.id}`;
      if (
        !isDeepStrictEqual(
          current?.data ?? null,
          JSON.parse(JSON.stringify(input.previous)),
        )
      )
        throw new RevisionConflict(
          "This record changed. Reload it before applying your changes.",
        );
      if (input.kind === "customers") {
        const customer = record as z.infer<typeof customerSchema>;
        if (input.remove) {
          const [history] =
            await tx`select 1 from studio.appointments where customer_id=${record.id} limit 1`;
          if (history)
            throw new DomainError(
              "Customers with appointment history cannot be removed.",
            );
          await tx`delete from studio.customers where id=${record.id}`;
        } else {
          const [duplicate] =
            await tx`select 1 from studio.customers where id<>${record.id} and lower(trim(data->>'email'))=lower(trim(${customer.email})) limit 1`;
          if (duplicate)
            throw new DomainError("Another customer uses that email address.");
          await tx`insert into studio.customers(id,data) values (${record.id},${tx.json(record)}) on conflict(id) do update set data=excluded.data`;
        }
      } else {
        await tx`insert into studio.services(id,data,position) values (${record.id},${tx.json(record)},(select coalesce(max(position),-1)+1 from studio.services)) on conflict(id) do update set data=excluded.data`;
      }
      const saved = { record: input.remove ? null : record };
      await tx`
        with revised as (
          update studio.business set revision=revision+1,updated_at=now() where id=1
        ), changed as (
          insert into studio.resource_revisions(topic,version) values (${input.kind},1)
          on conflict(topic) do update set version=studio.resource_revisions.version+1
        )
        insert into studio.directory_mutations(request_id,owner_id,request_hash,result)
        values (${input.requestId},${owner},${hash},${tx.json(saved)})`;
      return { replay: false, saved };
    });
    if (result.replay) await rollbackUploads(uploads);
    return result.saved;
  } catch (error) {
    await rollbackUploads(uploads);
    throw error;
  }
}
