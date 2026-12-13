import "server-only";
import type { AppointmentKind } from "@/features/admin/appointment-query";
import { HttpError } from "@/lib/backend/http";
import { sql } from "@/lib/backend/server";
import type { Activity, Appointment } from "@/lib/model";

export async function appendPrivateAppointmentNote(
  kind: AppointmentKind,
  id: string,
  note: string,
  requestId: string,
) {
  return sql().begin(async (tx) => {
    // Share the lock with legacy appointment and quote writers.
    await tx`select pg_advisory_xact_lock(724301)`;
    const [record] = await tx<{ data: Appointment }[]>`
      select data from studio.appointments where id=${id} and kind=${kind} for update`;
    if (!record) throw new HttpError(404, "This record is unavailable.");
    if (record.data.activity.some(({ id }) => id === requestId))
      return record.data;
    if (record.data.activity.length >= 2000)
      throw new HttpError(422, "This record has reached its activity limit.");
    const activity: Activity = {
      id: requestId,
      at: new Date().toISOString(),
      label: "Add private note",
      note,
    };
    const serialized = tx.json(activity as never);
    const position = record.data.activity.length;
    const [updated] = await tx<{ data: Appointment }[]>`
      update studio.appointments
      set data=jsonb_set(data,'{activity}',data->'activity' || jsonb_build_array(${serialized}::jsonb))
      where id=${id} returning data`;
    await tx`insert into studio.activity(id,appointment_id,occurred_at,position,data)
      values (${activity.id},${id},${activity.at},${position},${serialized})`;
    await tx`update studio.business set revision=revision+1,updated_at=now() where id=1`;
    return updated.data;
  });
}
