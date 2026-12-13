// Browser-safe half of the Web Vitals contract. Keep this file free of imports: the reporter
// ships to every page, and pulling the validation library in here would add ~35 KB to each.
// Privacy by construction: pages are reported as a route *pattern* only, because quote links
// carry secret tokens and admin URLs carry record ids.

const publicRoutes = new Set([
  "/",
  "/about",
  "/contact",
  "/portfolio",
  "/services",
  "/book",
  "/login",
  "/reset-password",
]);
const adminSections = new Set([
  "enquiries",
  "bookings",
  "calendar",
  "customers",
  "services",
  "availability",
  "website",
  "settings",
  "notifications",
]);

export function vitalRoute(pathname: string) {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (publicRoutes.has(path)) return path;
  if (path.startsWith("/quote/")) return "/quote/[token]";
  if (path === "/admin") return "/admin";
  if (path.startsWith("/admin/")) {
    const [section, ...rest] = path.slice("/admin/".length).split("/");
    if (!adminSections.has(section)) return "/admin/other";
    return rest.length ? `/admin/${section}/[id]` : `/admin/${section}`;
  }
  return "other";
}
/** A route is valid only if it is already in its normalised form. */
export const isVitalRoute = (route: string) => route === vitalRoute(route);

export const vitalNames = ["CLS", "FCP", "INP", "LCP", "TTFB"] as const;
