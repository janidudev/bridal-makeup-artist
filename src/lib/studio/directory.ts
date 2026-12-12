import "server-only";
import type {
  DirectoryData,
  DirectoryKind,
  DirectoryParams,
} from "@/features/admin/directory-query";
import { initialWorkspace } from "@/lib/backend/repository";
import { sql } from "@/lib/backend/server";

export async function readDirectory<T extends DirectoryKind>(
  kind: T,
  params: DirectoryParams,
) {
  const db = sql();
  const search = "%" + params.search.replace(/[\\%_]/g, "\\$&") + "%";
  const sortColumns = {
    "": db`position`,
    name: db`name`,
    total: db`booking_count`,
    last: db`last_day`,
    next: db`next_day`,
    minutes: db`minutes`,
    price: db`price`,
    active: db`active`,
  };
  const valid =
    kind === "customers"
      ? ["", "name", "total", "last", "next"]
      : ["", "name", "minutes", "price", "active"];
  const order = valid.includes(params.sort)
    ? sortColumns[params.sort]
    : sortColumns[""];
  const direction = params.direction === "desc" ? db`desc` : db`asc`;
  const match =
    kind === "customers"
      ? db`
    select c.id, c.data->>'name' as name, -extract(epoch from c.created_at) as position,
      stats.booking_count, stats.last_day, stats.next_day,
      jsonb_strip_nulls(jsonb_build_object('id',c.id,'name',c.data->'name','email',c.data->'email','phone',c.data->'phone',
      'total',stats.booking_count,'last',stats.last_day,'next',stats.next_day)) as row
    from studio.customers c left join configuration on true
    cross join lateral (
      select count(*)::integer as booking_count,
        max(a.data->>'day') filter (where a.status='Completed') as last_day,
        min(a.data->>'day') filter (where a.status='Confirmed'
          and a.data->>'day' >= ((now() at time zone coalesce(configuration.settings->>'timezone','Australia/Sydney'))::date)::text) as next_day
      from studio.appointments a where a.kind='bookings' and a.customer_id=c.id
    ) stats
    where concat_ws(' ',c.data->>'name',c.data->>'email',c.data->>'phone') ilike ${search}
      and (${params.filter}<>'upcoming' or stats.next_day is not null)
      and (${params.filter}<>'none' or stats.next_day is null)`
      : db`
    select id,data->>'name' as name,position,(data->>'minutes')::integer as minutes,
      (data->>'price')::integer as price,(data->>'active')::boolean as active,
      jsonb_build_object('id',id,'name',data->'name','category',data->'category','minutes',data->'minutes',
        'price',data->'price','pricing',data->'pricing','active',data->'active') as row
    from studio.services
    where concat_ws(' ',data->>'name',data->>'category') ilike ${search}
      and (${params.filter}<>'Active' or data->>'active'='true')
      and (${params.filter}<>'Inactive' or data->>'active'='false')`;
  const [result] = await db<
    {
      rows: DirectoryData<T>["rows"];
      total: number;
      settings: DirectoryData<T>["settings"] | null;
    }[]
  >`
    with configuration as (select settings from studio.business where id=1),
    matched as (${match}),
    visible as (
      select row, row_number() over (order by ${order} ${direction} nulls last,id) as sequence
      from matched order by sequence limit 25 offset ${(params.page - 1) * 25}
    )
    select (select count(*)::integer from matched) as total,
      (select settings from configuration) as settings,
      coalesce((select jsonb_agg(row order by sequence) from visible),'[]') as rows`;
  const { locale, dateFormat, currency } =
    result.settings ?? initialWorkspace().settings;
  return {
    rows: result.rows,
    total: result.total,
    settings: { locale, dateFormat, currency },
  };
}
