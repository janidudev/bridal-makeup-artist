import { expect, it, vi } from "vitest";
import { PrefetchScheduler } from "@/lib/prefetch-scheduler";

it("deduplicates speculative work, prioritizes explicit intent and releases failed slots", async () => {
  const queue = new PrefetchScheduler();
  const order: string[] = [];
  const first = Promise.withResolvers<void>();
  const second = Promise.withResolvers<void>();
  queue.enqueue("first", 1, () => {
    order.push("first");
    return first.promise;
  });
  queue.enqueue("second", 1, () => {
    order.push("second");
    return second.promise;
  });
  queue.enqueue("idle", 4, async () => {
    order.push("idle");
  });
  queue.enqueue("intent", 1, async () => {
    order.push("intent");
  });
  queue.enqueue("intent", 1, async () => {
    order.push("duplicate");
  });
  await vi.waitFor(() => expect(order).toEqual(["first", "second"]));
  first.reject(new Error("network"));
  await vi.waitFor(() =>
    expect(order).toEqual(["first", "second", "intent", "idle"]),
  );
  second.resolve();
});

it("drops a queued hover after the pointer leaves and accepts fresh intent for the same key", async () => {
  const queue = new PrefetchScheduler(1);
  const blocked = Promise.withResolvers<void>();
  const oldIntent = new AbortController();
  const old = vi.fn(async () => undefined);
  const fresh = vi.fn(async () => undefined);
  queue.enqueue("running", 1, () => blocked.promise);
  queue.enqueue("record", 1, old, oldIntent.signal);
  oldIntent.abort();
  queue.enqueue("record", 1, fresh);
  blocked.resolve();
  await vi.waitFor(() => expect(fresh).toHaveBeenCalledOnce());
  expect(old).not.toHaveBeenCalled();
});
