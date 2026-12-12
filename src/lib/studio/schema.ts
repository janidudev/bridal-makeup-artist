import {
  bigint,
  integer,
  jsonb,
  pgSchema,
  smallint,
  text,
} from "drizzle-orm/pg-core";
import type { Notice, Service, Settings, Website } from "@/lib/model";

const studio = pgSchema("studio");

export const business = studio.table("business", {
  id: smallint().primaryKey(),
  settings: jsonb().$type<Settings>().notNull(),
  website: jsonb().$type<Website>().notNull(),
  revision: bigint({ mode: "number" }).notNull(),
});

export const services = studio.table("services", {
  id: text().primaryKey(),
  data: jsonb().$type<Service>().notNull(),
  position: integer().notNull(),
});

export const notifications = studio.table("notifications", {
  id: text().primaryKey(),
  data: jsonb().$type<Notice>().notNull(),
  position: integer().notNull(),
});

export const resourceRevisions = studio.table("resource_revisions", {
  topic: text().primaryKey(),
  version: bigint({ mode: "number" }).notNull(),
});

export const notificationFeed = studio
  .view("notification_feed", {
    id: text().notNull(),
    data: jsonb().$type<Notice>().notNull(),
  })
  .existing();
