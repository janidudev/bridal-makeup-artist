import "server-only";
import { z } from "zod";
import type {
  ConfigurationPage,
  Configuration,
} from "@/features/admin/configuration-query";
import { type Block } from "@/lib/model";
import { DomainError } from "@/lib/domain-error";
import {
  getWorkspace,
  initialWorkspace,
  RevisionConflict,
  saveWorkspace,
} from "@/lib/backend/repository";
import {
  blockSchema,
  settingsSchema,
  websiteSchema,
} from "@/lib/backend/validation";
import { sql } from "@/lib/backend/server";

export const configurationInput = z
  .object({
    page: z.enum(["availability", "settings", "website"]),
    revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    settings: z.record(z.string(), z.unknown()).optional(),
    website: websiteSchema.optional(),
    block: blockSchema.optional(),
    removeBlock: z.string().max(100).optional(),
  })
  .refine((input) =>
    input.page === "website"
      ? Boolean(
          input.website && input.settings && !input.block && !input.removeBlock,
        )
      : input.page === "settings"
        ? Boolean(
            input.settings &&
            !input.website &&
            !input.block &&
            !input.removeBlock,
          )
        : Number(Boolean(input.settings)) +
            Number(Boolean(input.block)) +
            Number(Boolean(input.removeBlock)) ===
            1 && !input.website,
  );

export async function readConfiguration(
  page: ConfigurationPage,
): Promise<Configuration> {
  const client = sql();
  const defaults = initialWorkspace();
  const [[result], blocks] = await Promise.all([
    client<
      {
        settings: Configuration["settings"];
        website: Configuration["website"];
        revision: number;
      }[]
    >`
      select settings,website,revision::int from studio.business where id=1`,
    page === "availability"
      ? client<
          { data: Block }[]
        >`select data from studio.blocks order by lower(during),id limit 500`
      : [],
  ]);
  return {
    settings: result?.settings ?? defaults.settings,
    website:
      page === "website"
        ? (result?.website ?? defaults.website)
        : defaults.website,
    blocks: blocks.map(({ data }) => data),
    revision: result?.revision ?? 0,
  };
}

const keys = {
  website: [
    "name",
    "accent",
    "email",
    "phone",
    "logo",
    "policy",
    "cancellation",
  ],
  settings: [
    "name",
    "artist",
    "email",
    "phone",
    "address",
    "timezone",
    "currency",
    "locale",
    "timeFormat",
    "dateFormat",
    "notify",
  ],
  availability: [
    "interval",
    "holdMinutes",
    "noticeHours",
    "horizonDays",
    "bufferBefore",
    "bufferAfter",
    "travel",
    "traffic",
    "setup",
    "packing",
    "maxDistance",
    "travelFee",
    "perKm",
    "weeks",
    "exceptions",
    "earlyBridal",
    "mode",
    "areas",
    "departure",
  ],
} as const;

export async function saveConfiguration(
  input: z.infer<typeof configurationInput>,
): Promise<Configuration> {
  const previous = await getWorkspace();
  if (previous.revision !== input.revision)
    throw new RevisionConflict(
      "Settings changed in another tab. Refresh them and retry.",
    );
  const next = previous.workspace;
  if (input.settings) {
    const changes = Object.fromEntries(
      keys[input.page]
        .filter((key) => Object.hasOwn(input.settings!, key))
        .map((key) => [key, input.settings![key]]),
    );
    next.settings = settingsSchema.parse({ ...next.settings, ...changes });
    if (input.page === "settings" || input.page === "website") {
      if (
        !next.settings.name.trim() ||
        !z.email().safeParse(next.settings.email).success
      )
        throw new DomainError("Enter the business name and a valid email.");
    }
    if (input.page === "availability") {
      for (const periods of [
        ...next.settings.weeks,
        ...Object.values(next.settings.exceptions),
      ]) {
        const sorted = [...periods].sort((a, b) =>
          a.start.localeCompare(b.start),
        );
        if (
          sorted.some(
            (period, index) =>
              index > 0 &&
              (sorted[index - 1].end <= sorted[index - 1].start ||
                period.start < sorted[index - 1].end),
          )
        )
          throw new DomainError(
            "Working periods on the same day must not overlap.",
          );
      }
    }
  }
  if (input.website) {
    if (
      !input.website.headline.trim() ||
      input.website.portfolio.some((photo) => !photo.alt.trim())
    )
      throw new DomainError(
        "Add a headline and image descriptions before publishing.",
      );
    next.website = input.website;
  }
  if (input.block)
    next.blocks = [
      ...next.blocks.filter(({ id }) => id !== input.block?.id),
      input.block,
    ];
  if (input.removeBlock)
    next.blocks = next.blocks.filter(({ id }) => id !== input.removeBlock);
  const saved = await saveWorkspace(input.revision, next);
  return {
    settings: saved.workspace.settings,
    website:
      input.page === "website"
        ? saved.workspace.website
        : initialWorkspace().website,
    blocks:
      input.page === "availability"
        ? saved.workspace.blocks
            .sort((a, b) => a.start.localeCompare(b.start))
            .slice(0, 500)
        : [],
    revision: saved.revision,
  };
}
