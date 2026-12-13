"use client";
import { useLayoutEffect } from "react";
import { useReportWebVitals } from "next/web-vitals";
import { useStudioMode } from "@/lib/query-provider";
import { vitalNames, vitalRoute } from "@/lib/web-vitals-route";

type Metric = {
  name: (typeof vitalNames)[number];
  value: number;
  rating: "good" | "needs-improvement" | "poor";
  route: string;
  nav:
    | "navigate"
    | "reload"
    | "back-forward"
    | "back-forward-cache"
    | "prerender"
    | "restore"
    | "soft-navigation";
};
type Reported = Parameters<Parameters<typeof useReportWebVitals>[0]>[0];

// Module state so the callback reference stays stable (Next re-delivers metrics to new ones).
const latest = new Map<string, Metric>();
const sent = new Map<string, number>();
let active = false;
let timer: ReturnType<typeof setTimeout> | undefined;

function collect(metric: Reported) {
  if (!active || !(vitalNames as readonly string[]).includes(metric.name))
    return;
  let route = "other";
  try {
    route = vitalRoute(new URL(metric.navigationURL ?? location.href).pathname);
  } catch {
    /* keep "other" */
  }
  latest.set(metric.id, {
    name: metric.name as Metric["name"],
    value: Math.round(metric.value * 1000) / 1000,
    rating: metric.rating ?? "good",
    route,
    nav: (metric.navigationType ?? "navigate") as Metric["nav"],
  });
  // Page-load metrics go out shortly after they settle; late updates (CLS, INP) go on hide.
  timer ??= setTimeout(flush, 10_000);
}

function flush() {
  clearTimeout(timer);
  timer = undefined;
  const metrics = [...latest].filter(([id, m]) => sent.get(id) !== m.value);
  if (!active || !metrics.length) return;
  const connection = (
    navigator as Navigator & { connection?: { effectiveType?: string } }
  ).connection?.effectiveType;
  const body = JSON.stringify({
    v: 1,
    device: matchMedia("(max-width: 768px)").matches ? "mobile" : "desktop",
    net: ["4g", "3g", "2g", "slow-2g"].includes(connection ?? "")
      ? connection
      : "unknown",
    metrics: metrics.slice(0, 20).map(([, metric]) => metric),
  });
  for (const [id, metric] of metrics.slice(0, 20)) sent.set(id, metric.value);
  if (
    !navigator.sendBeacon?.(
      "/api/vitals",
      new Blob([body], { type: "application/json" }),
    )
  )
    void fetch("/api/vitals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined);
}

const hide = () => document.visibilityState === "hidden" && flush();

/** Reports Core Web Vitals anonymously. Does nothing in demo mode or when the browser asks not to be tracked. */
export function WebVitals() {
  const mode = useStudioMode();
  useReportWebVitals(collect);
  // A layout effect runs before the hook's own effect delivers metrics that have already
  // settled (TTFB, FCP), so reporting is enabled in time to keep them.
  useLayoutEffect(() => {
    const browser = navigator as Navigator & { globalPrivacyControl?: boolean };
    active =
      mode === "neon" &&
      browser.doNotTrack !== "1" &&
      browser.globalPrivacyControl !== true;
    if (!active) return;
    document.addEventListener("visibilitychange", hide);
    addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      removeEventListener("pagehide", flush);
    };
  }, [mode]);
  return null;
}
