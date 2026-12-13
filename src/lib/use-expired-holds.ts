import { useCallback, useSyncExternalStore } from "react";
import type { Appointment } from "./model";

const serverSnapshot = () => 0;

/** The schedule projection changes at hold expiry, independent of the clock display. */
export function useExpiredHoldThrough(enquiries: readonly Appointment[]) {
  const snapshot = useCallback(() => {
    const now = Date.now();
    return enquiries.reduce((latest, row) => {
      const expiry = Date.parse(row.holdUntil ?? "");
      return expiry <= now ? Math.max(latest, expiry) : latest;
    }, 0);
  }, [enquiries]);

  const subscribe = useCallback(
    (notify: () => void) => {
      let timer: number | undefined;
      const arm = () => {
        window.clearTimeout(timer);
        const now = Date.now();
        const next = enquiries.reduce((earliest, row) => {
          const expiry = Date.parse(row.holdUntil ?? "");
          return expiry > now ? Math.min(earliest, expiry) : earliest;
        }, Infinity);
        if (Number.isFinite(next))
          timer = window.setTimeout(
            refresh,
            Math.min(next - now, 2_147_483_647),
          );
      };
      const refresh = () => {
        notify();
        arm();
      };
      arm();
      document.addEventListener("visibilitychange", refresh);
      window.addEventListener("focus", refresh);
      return () => {
        window.clearTimeout(timer);
        document.removeEventListener("visibilitychange", refresh);
        window.removeEventListener("focus", refresh);
      };
    },
    [enquiries],
  );

  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
