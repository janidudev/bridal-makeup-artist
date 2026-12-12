import type { Notice, Workspace } from "./model";

export function notificationFeed(workspace: Workspace, now: number): Notice[] {
  const reminders = workspace.settings.notify
    ? workspace.bookings.flatMap((item) => {
        const start = item.start ? Date.parse(item.start) : NaN;
        if (
          item.status !== "Confirmed" ||
          !(start > now && start <= now + 48 * 60 * 60 * 1000)
        )
          return [];
        const id = "upcoming-" + item.id + "-" + start;
        if (workspace.notices.some((notice) => notice.id === id)) return [];
        const name = workspace.customers.find(
          (row) => row.id === item.customerId,
        )?.name;
        return [
          {
            id,
            at: new Date(
              Math.max(Date.parse(item.created), start - 48 * 60 * 60 * 1000),
            ).toISOString(),
            title: "Upcoming appointment",
            message: [name, item.reference].filter(Boolean).join(" · "),
            href: "/admin/bookings/" + item.id,
            read: false,
          },
        ];
      })
    : [];
  const history = workspace.notices.filter(
    (notice) =>
      !notice.id.startsWith("upcoming-") ||
      workspace.bookings.some(
        (row) =>
          row.status === "Confirmed" &&
          row.start &&
          notice.id === "upcoming-" + row.id + "-" + Date.parse(row.start),
      ),
  );
  return [...reminders, ...history].sort((a, b) => b.at.localeCompare(a.at));
}
