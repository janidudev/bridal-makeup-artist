import type { QueryClient, QueryKey } from "@tanstack/react-query";

type Probe = { id: number; resource: string; observed: boolean };
let sequence = 0;
const signals = new WeakMap<AbortSignal, Probe>();
const speculation = new WeakMap<QueryClient, Map<string, Probe>>();

function emit(event: Record<string, unknown>) {
  window.dispatchEvent(
    new CustomEvent("studio-query-profile", { detail: event }),
  );
}

export function recordSpeculation(
  client: QueryClient,
  key: QueryKey,
  signal: AbortSignal,
) {
  const query = client.getQueryCache().find({ queryKey: key, exact: true });
  if (!query || query.getObserversCount()) return;
  const probe = { id: ++sequence, resource: String(key[2]), observed: false };
  let active = speculation.get(client);
  if (!active) {
    active = new Map();
    speculation.set(client, active);
  }
  active.set(query.queryHash, probe);
  signals.set(signal, probe);
  emit({ type: "speculation", ...probe });
}

export function watchQueryConsumption(client: QueryClient) {
  return client.getQueryCache().subscribe(({ type, query }) => {
    const probe = speculation.get(client)?.get(query.queryHash);
    if (type === "removed") speculation.get(client)?.delete(query.queryHash);
    if (type !== "observerAdded" || query.queryKey[0] !== "admin") return;
    emit({
      type: "observer",
      resource: query.queryKey[2],
      cached: query.state.data !== undefined,
      invalidated: query.state.isInvalidated,
      fetching: query.state.fetchStatus === "fetching",
    });
    if (
      probe &&
      !probe.observed &&
      !query.state.isInvalidated &&
      (query.state.fetchStatus === "fetching" || !query.isStale())
    ) {
      probe.observed = true;
      emit({ type: "consumed", id: probe.id, resource: probe.resource });
    }
  });
}

export function recordProfileResponse(
  signal: AbortSignal | null | undefined,
  url: string,
  start: number,
  status: number,
) {
  const probe = signal && signals.get(signal);
  if (!probe) return;
  const entries = performance.getEntriesByName(
    new URL(url, location.origin).href,
    "resource",
  ) as PerformanceResourceTiming[];
  const transfer = entries
    .filter((entry) => entry.startTime >= start - 1)
    .at(0);
  emit({
    type: "response",
    id: probe.id,
    status,
    bytes: transfer?.encodedBodySize ?? null,
  });
}
