import "server-only";

import { and, asc, count, eq, sql as expression } from "drizzle-orm";
import { neonMode } from "@/lib/backend/config";
import { initialWorkspace, publicWorkspace } from "@/lib/backend/repository";
import { sql, studioQueryDb } from "@/lib/backend/server";
import type { Workspace } from "@/lib/model";
import {
  business,
  notificationFeed,
  notifications,
  resourceRevisions,
  services,
} from "./schema";

export async function readPublicStudio() {
  const db = studioQueryDb();
  const [studio] = await db.execute<{
    settings: Workspace["settings"] | null;
    website: Workspace["website"] | null;
    catalogue: Workspace["services"];
  }>(expression`
    select
      (select settings from ${business} where id=1) as settings,
      (select website from ${business} where id=1) as website,
      coalesce((select jsonb_agg(data order by position,id) from ${services} where data->>'active'='true'),'[]') as catalogue`);
  const defaults = initialWorkspace();
  return {
    workspace: publicWorkspace({
      ...defaults,
      settings: studio.settings ?? defaults.settings,
      website: studio.website ?? defaults.website,
      services: studio.catalogue,
    }),
  };
}

export async function readMediaScope(url: string) {
  const [row] = await sql()<
    {
      public: boolean;
      portfolio: boolean;
      inspiration: boolean;
    }[]
  >`
    select
      (exists(select 1 from studio.business where id=1 and
        (settings->>'logo'=${url} or website->'portfolio' @> jsonb_build_array(jsonb_build_object('src',${url}::text))))
        or exists(select 1 from studio.services where data->>'active'='true' and data->>'image'=${url})) as public,
      exists(select 1 from studio.services where data->>'image'=${url}) as portfolio,
      exists(select 1 from studio.appointments where data->'photos' ? ${url}) as inspiration`;
  return row;
}

export async function readAdminShell() {
  const [row] = await sql()<
    {
      settings: Workspace["settings"] | null;
      count: number;
    }[]
  >`
    select (select settings from studio.business where id=1) as settings,
      (select count(*)::integer from studio.appointments where kind='enquiries' and status='New') as count`;
  const { name, artist, logo, timezone, locale, timeFormat, dateFormat } =
    row.settings ?? initialWorkspace().settings;
  return {
    profile: { name, artist, logo, timezone, locale, timeFormat, dateFormat },
    newEnquiries: row.count,
  };
}

export async function searchAdmin(term: string) {
  const escaped = "%" + term.replace(/[\\%_]/g, "\\$&") + "%";
  return sql()<
    {
      title: string;
      detail: string;
      href: string;
      section: "Customers" | "Bookings" | "Enquiries";
    }[]
  >`
    (select data->>'name' as title, coalesce(data->>'email','') as detail,
      '/admin/customers/'||id as href, 'Customers' as section
      from studio.customers
      where concat_ws(' ',data->>'name',data->>'email',data->>'phone') ilike ${escaped}
      order by data->>'name', id limit 5)
    union all
    (select coalesce(c.data->>'name',a.data->>'reference') as title,
      concat_ws(' · ',a.data->>'reference',coalesce(a.data->'lines'->0->>'name',a.status)) as detail,
      '/admin/bookings/'||a.id as href, 'Bookings' as section
      from studio.appointments a join studio.customers c on c.id=a.customer_id
      where a.kind='bookings' and concat_ws(' ',c.data->>'name',a.data->>'reference',a.status,a.data->'lines') ilike ${escaped}
      order by a.created_at desc,a.id limit 5)
    union all
    (select coalesce(c.data->>'name',a.data->>'reference') as title,
      concat_ws(' · ',a.data->>'reference',coalesce(a.data->'lines'->0->>'name',a.status)) as detail,
      '/admin/enquiries/'||a.id as href, 'Enquiries' as section
      from studio.appointments a join studio.customers c on c.id=a.customer_id
      where a.kind='enquiries' and concat_ws(' ',c.data->>'name',a.data->>'reference',a.status,a.data->'lines') ilike ${escaped}
      order by a.created_at desc,a.id limit 5)`;
}

const unread = expression`${notifications.data}->>'read' = 'false'`;
const feedUnread = expression`${notificationFeed.data}->>'read' = 'false'`;

export async function readNotificationSummary() {
  const db = studioQueryDb();
  const [[row], revisions] = await Promise.all([
    db
      .select({ unreadCount: count() })
      .from(notificationFeed)
      .where(feedUnread),
    neonMode ? db.select().from(resourceRevisions) : [],
  ]);
  return {
    unreadCount: row.unreadCount,
    revisions: Object.fromEntries(
      revisions.map(({ topic, version }) => [topic, version]),
    ),
  };
}

export async function readNotificationPage(unreadOnly: boolean, page: number) {
  const db = studioQueryDb();
  const filter = unreadOnly ? feedUnread : undefined;
  const [rows, [total]] = await Promise.all([
    db
      .select({ data: notificationFeed.data })
      .from(notificationFeed)
      .where(filter)
      .orderBy(
        expression`${notificationFeed.data}->>'at' desc`,
        asc(notificationFeed.id),
      )
      .limit(25)
      .offset((page - 1) * 25),
    db.select({ count: count() }).from(notificationFeed).where(filter),
  ]);
  return { rows: rows.map(({ data }) => data), total: total.count };
}

export async function markNotificationsRead(id?: string) {
  const db = studioQueryDb();
  return db.transaction(async (tx) => {
    // Share the lock while the legacy workspace writer is still in use.
    await tx.execute(expression`select pg_advisory_xact_lock(724301)`);
    const reminders = await tx.execute(expression`
      insert into studio.notifications(id,position,data)
      select f.id,0,jsonb_set(f.data,'{read}','true'::jsonb)
      from studio.notification_feed f
      where f.id like 'upcoming-%' and f.data->>'read'='false'
        and (${id ?? null}::text is null or f.id=${id ?? null})
      on conflict (id) do nothing returning id`);
    const rows = await tx
      .update(notifications)
      .set({
        data: expression`jsonb_set(${notifications.data}, '{read}', 'true'::jsonb)`,
      })
      .where(
        and(unread, id === undefined ? undefined : eq(notifications.id, id)),
      )
      .returning({ id: notifications.id });
    const changed = rows.length + reminders.length;
    if (changed) {
      await tx
        .update(business)
        .set({ revision: expression`${business.revision} + 1` })
        .where(eq(business.id, 1));
      if (neonMode) {
        await tx
          .insert(resourceRevisions)
          .values({ topic: "notifications", version: 1 })
          .onConflictDoUpdate({
            target: resourceRevisions.topic,
            set: { version: expression`${resourceRevisions.version} + 1` },
          });
      }
    }
    return { changed };
  });
}
