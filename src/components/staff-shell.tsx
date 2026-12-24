"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Bell, CalendarDays, IndianRupee, LogOut } from "lucide-react";
import { clsx } from "clsx";
import { signOut } from "@/app/login/actions";
import { RealtimeSync } from "@/components/realtime-sync";

const STAFF_NAV = [
  { href: "/staff", label: "Booking Calendar", short: "Calendar", icon: CalendarDays },
  { href: "/staff/reminders", label: "Reminders", short: "Reminders", icon: Bell },
  { href: "/staff/payments", label: "Pending Payments", short: "Payments", icon: IndianRupee },
] as const;

export function StaffShell({
  user,
  overdueReminders = 0,
  pendingPaymentsCount = 0,
  children,
}: {
  user: { name: string; role: string };
  overdueReminders?: number;
  pendingPaymentsCount?: number;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const active = (href: string) => (href === "/staff" ? path === "/staff" : path.startsWith(href));

  return (
    <div className="min-h-screen bg-ivory">
      <RealtimeSync />
      {/* Compact Desktop Sidebar: ONLY 3 main sections */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-royal text-white md:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-white/10 px-4">
          <Image
            src="/logo.jpg"
            alt="SMS Party Hall"
            width={36}
            height={36}
            className="h-9 w-9 shrink-0 rounded-md border border-champagne/40 object-cover"
          />
          <div className="min-w-0">
            <p className="truncate font-heading text-base text-champagne">S.M.S Party Hall</p>
            <p className="text-[11px] text-white/60">Staff Portal</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Staff navigation">
          {STAFF_NAV.map((item) => {
            const on = active(item.href);
            const Icon = item.icon;
            const badge =
              item.href === "/staff/reminders" && overdueReminders > 0
                ? overdueReminders
                : item.href === "/staff/payments" && pendingPaymentsCount > 0
                  ? pendingPaymentsCount
                  : 0;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={clsx(
                  "flex items-center gap-3 rounded-md border-l-[3px] px-3 py-2.5 text-sm font-medium transition-colors",
                  on
                    ? "border-gold bg-white/10 text-white"
                    : "border-transparent text-white/75 hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className="truncate">{item.label}</span>
                {badge > 0 && (
                  <span className="ml-auto rounded-full bg-gold px-1.5 py-0.5 text-[10px] font-bold text-plum">
                    {badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3">
          {user.role === "admin" && (
            <Link
              href="/admin"
              className="mb-2 block rounded-md border border-champagne/30 px-3 py-1.5 text-center text-xs text-champagne hover:bg-white/10"
            >
              Switch to Admin View
            </Link>
          )}
          <div className="flex items-center gap-2.5">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-champagne text-xs font-semibold text-royal">
              {(user.name || "S").charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium">{user.name}</p>
              <p className="text-[11px] capitalize text-white/60">{user.role}</p>
            </div>
            <form action={signOut}>
              <button aria-label="Sign out" title="Sign out" className="rounded p-1.5 text-white/80 hover:bg-white/10">
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-champagne/60 bg-royal px-4 text-white md:hidden">
        <div className="flex items-center gap-2">
          <Image src="/logo.jpg" alt="SMS Party Hall" width={32} height={32} className="h-8 w-8 rounded border border-champagne/40 object-cover" />
          <span className="font-heading text-base text-champagne">S.M.S Party Hall</span>
        </div>
        <form action={signOut}>
          <button aria-label="Sign out" className="rounded p-1.5 text-white/80 hover:bg-white/10">
            <LogOut className="h-4 w-4" />
          </button>
        </form>
      </header>

      <main className="px-4 pb-24 pt-5 md:pl-64 md:pr-8 md:pt-6 md:pb-10">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>

      {/* Mobile Bottom Navigation: ONLY 3 items */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-champagne bg-royal md:hidden" aria-label="Mobile navigation">
        {STAFF_NAV.map((item) => {
          const on = active(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={clsx(
                "flex flex-1 flex-col items-center gap-0.5 border-t-2 py-2 text-[11px]",
                on ? "border-gold text-white" : "border-transparent text-white/70",
              )}
            >
              <Icon className="h-5 w-5" />
              <span>{item.short}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
