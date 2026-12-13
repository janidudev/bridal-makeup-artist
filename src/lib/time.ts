import { tzOffset, tzScan } from "@date-fns/tz";
import type { Settings } from "./model";
export const minute = 60_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

function labelFormatter(locale: string, options: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify([locale, options]);
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options);
    if (formatters.size >= 64)
      formatters.delete(formatters.keys().next().value!);
    formatters.set(key, formatter);
  }
  return formatter;
}
function parts(value: Date | string | number, zone: string) {
  let formatter = formatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    formatters.set(zone, formatter);
  }
  return Object.fromEntries(
    formatter
      .formatToParts(new Date(value))
      .map((part) => [part.type, part.value]),
  );
}
export function dayOf(value: Date | string | number, zone: string) {
  const p = parts(value, zone);
  return [p.year, p.month, p.day].join("-");
}
export function clockOf(value: Date | string | number, zone: string) {
  const p = parts(value, zone);
  return p.hour + ":" + p.minute;
}
export function addDays(day: string, increment: number) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + increment);
  return date.toISOString().slice(0, 10);
}
export function localInstants(day: string, time: string, zone: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
  )
    return [];
  const nominal = Date.parse(day + "T" + time + ":00Z");
  if (!Number.isFinite(nominal)) return [];
  const offsets = new Set([
    tzOffset(zone, new Date(nominal)),
    ...tzScan(zone, {
      start: new Date(nominal - 2 * 864e5),
      end: new Date(nominal + 2 * 864e5),
    }).map((t) => t.offset),
    tzOffset(zone, new Date(nominal - 864e5)),
  ]);
  return [...offsets]
    .map((offset) => nominal - offset * minute)
    .filter(
      (value) => dayOf(value, zone) === day && clockOf(value, zone) === time,
    )
    .sort((a, b) => a - b);
}
export function instant(
  day: string,
  time: string,
  zone: string,
  latest = false,
) {
  const dates = localInstants(day, time, zone);
  const value = latest ? dates.at(-1) : dates[0];
  return value === undefined ? undefined : new Date(value).toISOString();
}
export function timeLabel(
  value: string | number,
  settings: Pick<Settings, "locale" | "timezone" | "timeFormat">,
) {
  return labelFormatter(settings.locale, {
    timeZone: settings.timezone,
    hour: "numeric",
    minute: "2-digit",
    hour12: settings.timeFormat === "12h",
  }).format(new Date(value));
}
export function dateLabel(
  day: string,
  settings: Pick<Settings, "locale" | "dateFormat">,
  opts?: Intl.DateTimeFormatOptions,
) {
  return labelFormatter(settings.locale, {
    timeZone: "UTC",
    ...(opts ?? {
      day: "numeric",
      month: settings.dateFormat === "Long" ? "long" : "short",
      year: "numeric",
    }),
  }).format(new Date(day + "T12:00:00Z"));
}
export function dateRange(from: string, to: string) {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}
