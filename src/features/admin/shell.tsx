"use client";
import {
  Bell,
  CalendarDays,
  ChevronsUpDown,
  CircleHelp,
  ExternalLink,
  Globe,
  Inbox,
  LayoutDashboard,
  Menu,
  PanelLeft,
  Settings,
  Sparkles,
  Users,
  Clock3,
  ClipboardList,
  LogOut,
  LoaderCircle,
} from "lucide-react";
import { DropdownMenu } from "radix-ui";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { endOwnerSession, leaveOwnerSession } from "@/lib/sign-out";
import { GlobalSearch } from "./global-search";
import {
  useAdminShell,
  useNotificationSummary,
  useOwnerScope,
} from "./server-state";
import { STUDIO_CHANGES } from "@/lib/query-provider";
import { Sidebar, SidebarProvider, useSidebar } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Media } from "@/components/shared";
import { useWorkspace } from "@/lib/repository";
import { notificationFeed } from "@/lib/notices";
import { useNow } from "@/lib/use-now";
import { appointmentDefaults, appointmentListQuery } from "./appointment-query";
import { directoryDefaults, directoryQuery } from "./directory-query";
import { configurationQuery } from "./configuration-query";
import { calendarQuery, dashboardQuery } from "./schedule-query";
import { dayOf } from "@/lib/time";
const nav = [
  {
    label: "Workspace",
    links: [
      { label: "Overview", slug: "", icon: LayoutDashboard },
      { label: "Enquiries", slug: "enquiries", icon: Inbox },
      { label: "Bookings", slug: "bookings", icon: ClipboardList },
      { label: "Calendar", slug: "calendar", icon: CalendarDays },
      { label: "Customers", slug: "customers", icon: Users },
    ],
  },
  {
    label: "Business",
    links: [
      { label: "Services", slug: "services", icon: Sparkles },
      { label: "Availability", slug: "availability", icon: Clock3 },
      { label: "Website", slug: "website", icon: Globe },
      { label: "Settings", slug: "settings", icon: Settings },
    ],
  },
];
export const adminLinks = nav.flatMap((group) => group.links);
export function AdminShell({
  children,
  production = false,
}: {
  children: ReactNode;
  production?: boolean;
}) {
  return (
    <SidebarProvider>
      <Shell production={production}>{children}</Shell>
    </SidebarProvider>
  );
}
function Shell({
  children,
  production,
}: {
  children: ReactNode;
  production: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { compact, open, toggle, toggleMobile, close } = useSidebar();
  const owner = useOwnerScope();
  const { workspace } = useWorkspace("admin", !owner);
  const { data: summary } = useAdminShell();
  const { data: notificationSummary } = useNotificationSummary();
  const profile = summary?.profile ?? (owner ? undefined : workspace?.settings);
  const page = pathname.split("/")[2] ?? "";
  const name =
    profile?.name ?? (production ? "Bridal Studio" : "Lumière Bridal");
  const artist =
    profile?.artist ?? (production ? "Studio owner" : "Isabelle Martin");
  const initials = artist
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("");
  const count =
    summary?.newEnquiries ??
    (!owner
      ? (workspace?.enquiries.filter((item) => item.status === "New").length ??
        0)
      : 0);
  const now = useNow();
  function prefetchDestination(slug: string) {
    const destination = "/admin" + (slug ? "/" + slug : "");
    if (pathname === destination) return;
    router.prefetch(destination, { kind: "full" });
    if (!owner) return;
    switch (slug) {
      case "":
        void queryClient.prefetchQuery(dashboardQuery(owner));
        break;
      case "calendar":
        void import("./calendar").catch(() => {
          // The calendar route retries its own chunk when opened.
        });
        void queryClient.prefetchQuery(
          calendarQuery(
            owner,
            dayOf(Date.now(), profile?.timezone ?? "Australia/Sydney").slice(
              0,
              7,
            ),
          ),
        );
        break;
      case "bookings":
      case "enquiries":
        void queryClient.prefetchQuery(
          appointmentListQuery(owner, slug, appointmentDefaults),
        );
        break;
      case "customers":
      case "services":
        void queryClient.prefetchQuery(
          directoryQuery(owner, slug, directoryDefaults),
        );
        break;
      case "availability":
      case "website":
      case "settings":
        void queryClient.prefetchQuery(configurationQuery(owner, slug));
        break;
    }
  }
  useEffect(() => {
    if (!owner || !window.matchMedia("(hover: hover)").matches) return;
    const timer = window.setTimeout(() => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const kind = pathname === "/admin/bookings" ? "enquiries" : "bookings";
      router.prefetch("/admin/" + kind, { kind: "full" });
      void queryClient.prefetchQuery(
        appointmentListQuery(owner, kind, appointmentDefaults),
      );
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [owner, pathname, queryClient, router]);
  const unread = owner
    ? Boolean(notificationSummary?.unreadCount)
    : workspace && notificationFeed(workspace, now).some((n) => !n.read);
  return (
    <>
      <button
        type="button"
        className="mobile-scrim"
        aria-label="Close navigation"
        onClick={close}
      />
      <Sidebar>
        <div className="studio-brand-row">
          <Link href="/admin" className="studio-brand" onClick={close}>
            <div className="studio-mark">
              {profile?.logo ? (
                <Media
                  src={profile.logo}
                  alt=""
                  className="h-full w-full rounded-lg object-cover"
                />
              ) : (
                <Sparkles size={17} />
              )}
            </div>
            <div>
              <strong>{name}</strong>
              <small>Studio workspace</small>
            </div>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="desktop-menu studio-collapse"
            aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
            onClick={toggle}
          >
            <PanelLeft size={16} />
          </Button>
        </div>
        <nav aria-label="Administration">
          {nav.map((group) => (
            <div className="nav-group" key={group.label}>
              <h2>{group.label}</h2>
              {group.links.map(({ slug, label, icon: Icon }) => (
                <div key={label}>
                  <div className="nav-entry">
                    <Link
                      className={"nav-link" + (page === slug ? " current" : "")}
                      href={"/admin" + (slug ? "/" + slug : "")}
                      prefetch={false}
                      onMouseEnter={() => prefetchDestination(slug)}
                      onFocus={() => prefetchDestination(slug)}
                      onClick={close}
                      aria-current={page === slug ? "page" : undefined}
                      title={label}
                    >
                      <Icon size={16} />
                      <span>{label}</span>
                      {slug === "enquiries" && count > 0 && (
                        <span className="count">{count}</span>
                      )}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <Link className="nav-link" href="/" title="View website">
            <ExternalLink size={15} />
            <span>View website</span>
          </Link>
          <Account
            artist={artist}
            initials={initials}
            production={production}
          />
        </div>
      </Sidebar>
      <div className="min-w-0">
        <header className="topbar">
          <div className="topbar-start">
            <Button
              variant="ghost"
              size="icon"
              className="mobile-menu"
              aria-label="Open navigation"
              aria-controls="admin-sidebar"
              aria-expanded={open}
              onClick={toggleMobile}
            >
              <Menu size={18} />
            </Button>
            <GlobalSearch workspace={owner ? undefined : workspace} />
          </div>
          <div className="top-actions">
            {!production && (
              <span className="muted small hidden sm:inline">
                Demo workspace
              </span>
            )}
            <Button
              asChild
              variant="ghost"
              size="icon"
              className="notice-button"
            >
              <Link
                href="/admin/notifications"
                aria-label={unread ? "Notifications, unread" : "Notifications"}
              >
                <Bell size={17} />
                {unread && <i />}
              </Link>
            </Button>
            <Button
              asChild
              variant="ghost"
              size="icon"
              className="notice-button"
            >
              <Link href="/admin/calendar" aria-label="Open calendar">
                <CalendarDays size={17} />
              </Link>
            </Button>
            <Account
              artist={artist}
              initials={initials}
              production={production}
              small
            />
          </div>
        </header>
        <main id="main" className="admin-main">
          {children}
        </main>
      </div>
    </>
  );
}
function Account({
  artist,
  initials,
  production,
  small,
}: {
  artist: string;
  initials: string;
  production: boolean;
  small?: boolean;
}) {
  const queryClient = useQueryClient();
  const signingOut = useRef(false);
  const [pending, setPending] = useState(false);
  async function signOut() {
    if (signingOut.current) return;
    signingOut.current = true;
    setPending(true);
    void queryClient.cancelQueries({ queryKey: ["admin"] });
    try {
      await endOwnerSession();
    } catch {
      signingOut.current = false;
      setPending(false);
      toast.error("Could not sign out. Please try again.");
      return;
    }
    // Notify other tabs only after the session has actually been revoked.
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(STUDIO_CHANGES);
      channel.postMessage("session-ended");
      channel.close();
    }
    void queryClient.cancelQueries({ queryKey: ["admin"] });
    queryClient.removeQueries({ queryKey: ["admin"] });
    queryClient.getMutationCache().clear();
    // A full navigation disposes private layout state and prefetched router entries.
    leaveOwnerSession();
  }
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={small ? "avatar" : "profile"}
          aria-label="Account menu"
        >
          <span className="avatar">{initials}</span>
          {!small && (
            <>
              <span className="min-w-0 flex-1">
                <strong>{artist}</strong>
                <small>Studio owner</small>
              </span>
              <ChevronsUpDown size={14} className="muted" />
            </>
          )}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          sideOffset={6}
          align="end"
          className="surface dropdown"
        >
          <DropdownMenu.Item asChild>
            <Link href="/admin/settings">
              <Settings size={15} /> Account settings
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild>
            <Link href="/admin/notifications">
              <Bell size={15} /> Notifications
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild>
            <Link href="/login">
              <CircleHelp size={15} /> Sign-in details
            </Link>
          </DropdownMenu.Item>
          {production && (
            <DropdownMenu.Item
              disabled={pending}
              onSelect={(event) => {
                event.preventDefault();
                void signOut();
              }}
              className="flex items-center gap-2"
            >
              {pending ? (
                <LoaderCircle
                  size={18}
                  className="animate-spin motion-reduce:animate-none"
                />
              ) : (
                <LogOut size={18} />
              )}
              {pending ? "Signing out..." : "Sign out"}
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
