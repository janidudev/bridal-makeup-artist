import { expect, it } from "vitest";
import { overlayPendingRows } from "@/features/admin/record-mutation";
import { seed } from "@/lib/seed";

it("a stale background read cannot erase a pending service or duplicate it", () => {
  const original = seed().services[0];
  const record = {
    ...original,
    id: "optimistic-service",
    name: "Pending service",
  };
  const input = {
    kind: "services" as const,
    requestId: crypto.randomUUID(),
    record,
    previous: null,
    remove: false as const,
  };
  expect(
    overlayPendingRows([original], [input], true).map((row) => row.id),
  ).toContain(record.id);
  const reconciled = overlayPendingRows([record, original], [input], true);
  expect(reconciled.filter((row) => row.id === record.id)).toHaveLength(1);
  expect(reconciled.find((row) => row.id === original.id)).toEqual(original);
});
it("a pending customer removal preserves an unrelated concurrent update", () => {
  const [first, second] = seed().customers;
  const input = {
    kind: "customers" as const,
    requestId: crypto.randomUUID(),
    record: first,
    previous: first,
    remove: true,
  };
  const changed = { ...second, name: "New server name" };
  expect(overlayPendingRows([first, changed], [input], false)).toEqual([
    changed,
  ]);
});
