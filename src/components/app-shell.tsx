"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { clsx } from "clsx";
import {
  BarChart3,
  Bell,
  BookMarked,
  CalendarDays,
  Circle,
  Handshake,
  IndianRupee,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MessageSquarePlus,
  PanelLeft,
  Percent,
  Search,
  Settings,
  Sparkles,
  Store,
  Users,
} from "lucide-react";
import { NAV } from "@/lib/constants";
import { signOut } from "@/app/login/actions";
import { markNotificationRead } from "@/app/admin/tasks/actions";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  BarChart3,
  BookMarked,
  CalendarDays,
  Handshake,
  IndianRupee,
  LayoutDashboard,
  ListChecks,
  MessageSquarePlus,
  Percent,
  Settings,
  Sparkles,
  Store,
  Users,
};
const Icon = ({ name, className }: { name: string; className?: string }) => {
  const C = ICON_MAP[name] ?? Circle;
  return <C className={className} />;
};

export type ShellNotification = {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  created_at: string;
};

export function AppShell({
  user,
  notifications = [],
  overdueCount = 0,
  children,
}: {
  user: { name: string; role: string };
  notifications?: ShellNotification[];
  overdueCount?: number;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const active = (href: string) => (href === "/admin" ? path === href : path.startsWith(href));
  const current = NAV.find((n) => active(n.href));
  const badgeCount = notifications.length + (overdueCount > 0 ? 1 : 0);

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside
        className={clsx(
          "fixed inset-y-0 left-0 z-30 hidden flex-col bg-royal text-white transition-[width] duration-200 md:flex",
          collapsed ? "w-[68px]" : "w-64",
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-3">
          <Link href="/admin" className="flex min-w-0 items-center gap-2.5">
            <img src="/logo.jpg" alt="SMS Party Hall" className="h-9 w-9 shrink-0 rounded-md border border-champagne/40 object-cover" />
            {!collapsed && <span className="truncate font-heading text-base text-champagne">SMS Party Hall</span>}
          </Link>
          <button
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded p-1.5 text-white/80 hover:bg-white/10"
          >
            <PanelLeft className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
          {NAV.map((n) => {
            const on = active(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                title={n.label}
                className={clsx(
                  "flex items-center gap-3 rounded-md border-l-[3px] px-3 py-2 text-sm font-medium transition-colors hover:bg-white/10",
                  on ? "border-gold bg-white/10 text-white" : "border-transparent text-white/75",
                )}
              >
                <Icon name={n.icon} className="h-[18px] w-[18px] shrink-0" />
                {!collapsed && <span className="truncate">{n.label}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-champagne font-semibold text-royal">
              {(user.name || "U").charAt(0).toUpperCase()}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{user.name || "User"}</p>
                <p className="text-xs capitalize text-white/60">{user.role}</p>
              </div>
            )}
            <form action={signOut}>
              <button aria-label="Sign out" title="Sign out" className="rounded p-1.5 text-white/80 hover:bg-white/10">
                <LogOut className="h-[18px] w-[18px]" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className={clsx("transition-[padding] duration-200", collapsed ? "md:pl-[68px]" : "md:pl-64")}>
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-champagne/60 bg-white px-4 md:px-8">
          <div className="min-w-0">
            <p className="text-xs text-muted">SMS Party Hall / {current?.label ?? "Admin"}</p>
            <p className="truncate font-heading text-lg font-semibold">{current?.label ?? "Admin"}</p>
          </div>

          <form action="/admin/enquiries" className="ml-auto hidden max-w-xs flex-1 md:block">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
              <input
                name="q"
                placeholder="Search enquiries by name or phone"
                aria-label="Search enquiries"
                className="w-full rounded-md border border-plum/15 bg-ivory py-2 pl-9 pr-3 text-sm focus:border-royal focus:outline-none"
              />
            </div>
          </form>

          <div className="relative ml-auto md:ml-0">
            <button
              type="button"
              onClick={() => setNotifOpen((o) => !o)}
              aria-label="Notifications"
              className="relative rounded-md border border-plum/15 p-2 text-plum hover:bg-ivory"
            >
              <Bell className="h-4 w-4" />
              {badgeCount > 0 && (
                <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-plum">
                  {badgeCount}
                </span>
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-lg border border-champagne bg-white p-3 shadow-lg">
                <div className="mb-2 flex items-center justify-between border-b border-champagne/40 pb-2">
                  <p className="text-sm font-semibold">Notifications</p>
                  <button onClick={() => setNotifOpen(false)} className="text-xs text-muted hover:text-plum">Close</button>
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                  {overdueCount > 0 && (
                    <Link
                      href="/admin/tasks?view=overdue"
                      onClick={() => setNotifOpen(false)}
                      className="block rounded-md bg-danger/10 p-2.5 text-danger hover:bg-danger/15"
                    >
                      <b>{overdueCount} overdue task{overdueCount === 1 ? "" : "s"}</b> — review in Tasks & Reminders
                    </Link>
                  )}
                  {notifications.length ? (
                    notifications.map((n) => (
                      <div key={n.id} className="rounded-md border border-champagne/50 bg-ivory/60 p-2.5">
                        <p className="font-medium text-plum">{n.title}</p>
                        {n.body && <p className="mt-0.5 text-muted">{n.body}</p>}
                        <div className="mt-1.5 flex items-center justify-between">
                          {n.link && (
                            <Link href={n.link} onClick={() => setNotifOpen(false)} className="text-royal hover:underline">
                              Open
                            </Link>
                          )}
                          <form action={markNotificationRead.bind(null, n.id)}>
                            <button className="text-muted hover:text-plum">Mark read</button>
                          </form>
                        </div>
                      </div>
                    ))
                  ) : (
                    overdueCount === 0 && <p className="py-4 text-center text-muted">No unread notifications.</p>
                  )}
                </div>
              </div>
            )}
          </div>

          <Link
            href="/admin/assistant"
            className="hidden items-center gap-1.5 rounded-md bg-royal px-3 py-2 text-xs font-medium text-white hover:bg-royal-700 sm:inline-flex"
          >
            <Sparkles className="h-3.5 w-3.5 text-gold" />AI Assistant
          </Link>
        </header>
        <main className="px-4 pb-24 pt-6 md:px-8 md:pb-10">{children}</main>
      </div>

      {/* Floating AI Assistant button (mobile + quick access) */}
      {!path.startsWith("/admin/assistant") && (
        <Link
          href="/admin/assistant"
          aria-label="Open AI Assistant"
          className="fixed bottom-20 right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full border border-champagne bg-royal text-gold shadow-md transition-transform hover:scale-105 md:bottom-6 md:right-6"
        >
          <Sparkles className="h-5 w-5" />
        </Link>
      )}

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-champagne bg-royal md:hidden">
        {NAV.slice(0, 5).map((n) => (
          <Link
            key={n.href}
            href={n.href}
            className={clsx(
              "flex flex-1 flex-col items-center gap-0.5 border-t-2 py-2 text-[11px]",
              active(n.href) ? "border-gold text-white" : "border-transparent text-white/70",
            )}
          >
            <Icon name={n.icon} className="h-5 w-5" />
            {n.label.split(" ")[0]}
          </Link>
        ))}
      </nav>
    </div>
  );
}
