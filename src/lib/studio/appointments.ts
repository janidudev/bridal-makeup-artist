import "server-only";
import type {
  AppointmentKind,
  AppointmentListData,
  AppointmentParams,
} from "@/features/admin/appointment-query";
import { initialWorkspace } from "@/lib/backend/repository";
import { sql } from "@/lib/backend/server";

export async function readAppointmentList(
  kind: AppointmentKind,
  input: AppointmentParams,
): Promise<AppointmentListData> {
  const db = sql();
  const search = "%" + input.search.replace(/[\\%_]/g, "\\$&") + "%";
  const sorting = {
    "": db`position`,
    customer: db`customer_name`,
    services: db`line_names`,
    day: db`event_day`,
    status: db`status`,
    estimate: db`estimate`,
  };
  const statuses =
    input.status === "Closed"
      ? kind === "enquiries" ? ["Accepted", "Declined", "Cancelled"] : ["Completed", "Cancelled"]
      : input.status
        ? [input.status]
        : [];
  const lineNames =
    input.sort === "services"
      ? db`
    (select string_agg(line->>'name',', ' order by ordinal)
      from jsonb_array_elements(a.data->'lines') with ordinality l(line,ordinal))`
      : db`null::text`;
  const estimate =
    input.sort === "estimate"
      ? db`
    coalesce((a.data->>'agreedPrice')::bigint,(
      select sum((line->>'price')::bigint*(line->>'quantity')::bigint)
      from jsonb_array_elements(a.data->'lines') l(line)),0)
    + case when a.data->>'location'='Salon' then 0
      else coalesce((a.data->>'travelFee')::bigint,
        coalesce((config.settings->>'travelFee')::bigint,0)
        + round(coalesce((a.data->>'distance')::numeric,0)*coalesce((config.settings->>'perKm')::numeric,0)))
      end`
      : db`null::numeric`;
  const [result] = await db<
    {
      rows: AppointmentListData["rows"];
      total: number;
      settings: AppointmentListData["settings"] | null;
    }[]
  >`
    with config as (select settings from studio.business where id=1),
    matched as (
      select a.id,a.status,a.position,c.data->>'name' as customer_name,
        a.data->>'day' as event_day,
        ${lineNames} as line_names, ${estimate} as estimate
      from studio.appointments a join studio.customers c on c.id=a.customer_id
      left join config on true
      where a.kind=${kind}
        and (cardinality(${statuses}::text[])=0 or a.status=any(${statuses}::text[]))
        and (${input.scope}<>'upcoming' or (a.status='Confirmed' and a.starts_at>=now()))
        and (${input.scope} not in ('scheduled','value') or a.status in ('Confirmed','Completed'))
        and (${input.from}='' or a.data->>'day'>=${input.from})
        and (${input.to}='' or a.data->>'day'<=${input.to})
        and (${input.month}='' or left(a.data->>'day',7)=${input.month})
        and (${input.search}='' or concat_ws(' ',c.data->>'name',c.data->>'email',a.data->>'reference',
          (select string_agg(line->>'name',' ') from jsonb_array_elements(a.data->'lines') l(line))) ilike ${search})
    ), visible as (
      select matched.*, row_number() over (order by ${sorting[input.sort]} ${input.direction === "desc" ? db`desc` : db`asc`} nulls last,id) as sequence
      from matched
      order by sequence limit 25 offset ${(input.page - 1) * 25}
    )
    select (select count(*)::integer from matched) as total,
      (select settings from config) as settings,
      coalesce((select jsonb_agg(jsonb_build_object(
        'id',visible.id,'reference',a.data->'reference','day',a.data->'day','lines',a.data->'lines',
        'status',visible.status,'customerName',customer_name,'location',a.data->'location','manualReview',a.data->'manualReview'
      ) || jsonb_strip_nulls(jsonb_build_object('start',a.data->'start','holdUntil',a.data->'holdUntil',
        'agreedPrice',a.data->'agreedPrice','travelFee',a.data->'travelFee','distance',a.data->'distance')) order by sequence)
        from visible join studio.appointments a on a.id=visible.id),'[]') as rows`;
  const {
    locale,
    timezone,
    dateFormat,
    timeFormat,
    travelFee,
    perKm,
    currency,
  } = result.settings ?? initialWorkspace().settings;
  return {
    rows: result.rows,
    total: result.total,
    settings: {
      locale,
      timezone,
      dateFormat,
      timeFormat,
      travelFee,
      perKm,
      currency,
    },
  };
}
