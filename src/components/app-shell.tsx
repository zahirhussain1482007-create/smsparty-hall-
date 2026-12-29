"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { clsx } from "clsx";
import {
  BarChart3,
  Bell,
  CalendarDays,
  Circle,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  PanelLeft,
  Receipt,
  Search,
  Settings,
  Store,
  X,
} from "lucide-react";
import { EXPENSE_SUBNAV, NAV } from "@/lib/constants";
import { signOut } from "@/app/login/actions";
import { markNotificationRead } from "@/app/admin/tasks/actions";
import { RealtimeSync } from "@/components/realtime-sync";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  BarChart3,
  CalendarDays,
  IndianRupee,
  LayoutDashboard,
  MessageSquarePlus,
  Receipt,
  Store,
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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const active = (href: string) => (href === "/admin" ? path === href : path.startsWith(href));
  const current = NAV.find((n) => active(n.href)) ?? (path.startsWith("/admin/settings") ? { label: "Halls & Settings" } : null);
  const badgeCount = notifications.length + (overdueCount > 0 ? 1 : 0);

  return (
    <div className="min-h-screen bg-ivory">
      <RealtimeSync />
      {/* Desktop Midnight Plum Sidebar */}
      <aside
        className={clsx(
          "fixed inset-y-0 left-0 z-30 hidden flex-col bg-[#302039] text-white transition-[width] duration-200 md:flex",
          collapsed ? "w-[72px]" : "w-64",
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <Link href="/admin" className="flex min-w-0 items-center gap-2.5">
            <Image
              src="/logo.jpg"
              alt="S.M.S Party Hall"
              width={36}
              height={36}
              className="h-9 w-9 shrink-0 rounded-lg border border-champagne/40 object-cover"
            />
            {!collapsed && (
              <span className="truncate font-heading text-base font-bold tracking-wide !text-[#D6B875]">
                S.M.S Party Hall
              </span>
            )}
          </Link>
          <button
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded-md p-1.5 text-white/75 hover:bg-white/10"
          >
            <PanelLeft className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Admin navigation">
          {NAV.map((n) => {
            const on = active(n.href);
            const isExpenses = n.href === "/admin/expenses";
            return (
              <div key={n.href}>
                <Link
                  href={n.href}
                  title={n.label}
                  className={clsx(
                    "flex items-center gap-3 rounded-lg border-l-[3px] px-3 py-2.5 text-sm font-medium transition-colors",
                    on
                      ? "border-[#D6B875] bg-white/10 text-white"
                      : "border-transparent text-white/75 hover:bg-white/10 hover:text-white",
                  )}
                >
                  <Icon name={n.icon} className="h-[18px] w-[18px] shrink-0" />
                  {!collapsed && <span className="truncate">{n.label}</span>}
                </Link>
                {isExpenses && !collapsed && (
                  <div className="ml-6 mt-1 space-y-0.5 border-l border-white/15 pl-3">
                    {EXPENSE_SUBNAV.map((sub) => {
                      const subOn = path === sub.href;
                      return (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          className={clsx(
                            "block rounded-md px-2.5 py-1.5 text-xs transition-colors",
                            subOn
                              ? "bg-white/10 font-semibold text-[#D6B875]"
                              : "text-white/65 hover:bg-white/5 hover:text-white",
                          )}
                        >
                          {sub.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-champagne text-sm font-semibold text-[#302039]">
              {(user.name || "A").charAt(0).toUpperCase()}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{user.name || "Admin"}</p>
                <p className="text-[11px] capitalize text-white/60">{user.role}</p>
              </div>
            )}
            <Link
              href="/admin/settings"
              title="Halls & Settings"
              aria-label="Halls & Settings"
              className="rounded-md p-1.5 text-white/75 hover:bg-white/10 hover:text-white"
            >
              <Settings className="h-4 w-4" />
            </Link>
            <form action={signOut}>
              <button aria-label="Sign out" title="Sign out" className="rounded-md p-1.5 text-white/75 hover:bg-white/10 hover:text-white">
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="fixed inset-0 bg-plum/50 backdrop-blur-xs" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative z-10 flex w-64 flex-col bg-[#302039] text-white">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
              <div className="flex items-center gap-2.5">
                <Image
                  src="/logo.jpg"
                  alt="S.M.S Party Hall"
                  width={34}
                  height={34}
                  className="h-8 w-8 shrink-0 rounded-lg border border-champagne/40 object-cover"
                />
                <span className="font-heading text-base font-bold tracking-wide !text-[#D6B875]">
                  S.M.S Party Hall
                </span>
              </div>
              <button onClick={() => setMobileNavOpen(false)} className="rounded p-1 text-white/80">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {NAV.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  onClick={() => setMobileNavOpen(false)}
                  className={clsx(
                    "flex items-center gap-3 rounded-lg border-l-[3px] px-3 py-2.5 text-sm font-medium",
                    active(n.href) ? "border-[#D6B875] bg-white/10 text-white" : "border-transparent text-white/75",
                  )}
                >
                  <Icon name={n.icon} className="h-[18px] w-[18px]" />
                  <span>{n.label}</span>
                </Link>
              ))}
              <Link
                href="/admin/settings"
                onClick={() => setMobileNavOpen(false)}
                className="flex items-center gap-3 rounded-lg border-l-[3px] border-transparent px-3 py-2.5 text-sm font-medium text-white/75"
              >
                <Settings className="h-[18px] w-[18px]" />
                <span>Halls & Settings</span>
              </Link>
            </nav>
          </aside>
        </div>
      )}

      <div className={clsx("transition-[padding] duration-200", collapsed ? "md:pl-[72px]" : "md:pl-64")}>
        {/* Subtle Glassmorphism Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-champagne/40 bg-white/85 px-4 backdrop-blur-md md:px-8">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open menu"
            className="rounded-md p-2 text-plum hover:bg-ivory md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
              S.M.S Party Hall / {current?.label ?? "Admin"}
            </p>
            <p className="truncate font-heading text-lg font-semibold text-plum">
              {current?.label ?? "Dashboard"}
            </p>
          </div>

          <form action="/admin/enquiries" className="ml-auto hidden max-w-xs flex-1 md:block">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
              <input
                name="q"
                placeholder="Search customer or phone…"
                aria-label="Search"
                className="w-full rounded-lg border border-champagne/50 bg-ivory/80 py-2 pl-9 pr-3 text-sm text-plum placeholder:text-muted/70 focus:border-royal focus:bg-white focus:outline-none"
              />
            </div>
          </form>

          <div className="relative ml-auto md:ml-0">
            <button
              type="button"
              onClick={() => setNotifOpen((o) => !o)}
              aria-label="Notifications"
              className="relative rounded-lg border border-champagne/50 bg-white/80 p-2 text-plum hover:bg-ivory"
            >
              <Bell className="h-4 w-4" />
              {badgeCount > 0 && (
                <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-plum">
                  {badgeCount}
                </span>
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl border border-champagne/60 bg-white/95 p-3 shadow-lg backdrop-blur-md">
                <div className="mb-2 flex items-center justify-between border-b border-champagne/40 pb-2">
                  <p className="text-sm font-semibold text-plum">Notifications</p>
                  <button onClick={() => setNotifOpen(false)} className="text-xs text-muted hover:text-plum">Close</button>
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                  {overdueCount > 0 && (
                    <Link
                      href="/admin/reminders"
                      onClick={() => setNotifOpen(false)}
                      className="block rounded-lg bg-danger/10 p-2.5 text-danger hover:bg-danger/15"
                    >
                      <b>{overdueCount} overdue reminder{overdueCount === 1 ? "" : "s"}</b> — review now
                    </Link>
                  )}
                  {notifications.length ? (
                    notifications.map((n) => (
                      <div key={n.id} className="rounded-lg border border-champagne/50 bg-ivory/60 p-2.5">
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
        </header>

        <main className="px-4 pb-12 pt-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}
