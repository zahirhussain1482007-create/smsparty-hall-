import Link from "next/link";
import { clsx } from "clsx";
import { Inbox } from "lucide-react";
import { STATUS_LABEL, STATUS_STYLE, type EnquiryStatus } from "@/lib/constants";

export const btn = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-md bg-gold px-4 py-2 text-sm font-semibold text-plum transition-colors hover:bg-gold-600 disabled:opacity-60",
  secondary:
    "inline-flex items-center justify-center gap-2 rounded-md border border-plum/15 bg-white px-4 py-2 text-sm font-medium text-plum transition-colors hover:bg-ivory disabled:opacity-60",
  royal:
    "inline-flex items-center justify-center gap-2 rounded-md bg-royal px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-royal-700 disabled:opacity-60",
};
export const inputCls =
  "w-full rounded-md border border-plum/20 bg-white px-3 py-2 text-sm text-plum placeholder:text-muted/70 focus:border-royal focus:outline-none";

export function Card({ children, className, title, action }: {
  children: React.ReactNode; className?: string; title?: string; action?: React.ReactNode;
}) {
  return (
    <section className={clsx("rounded-lg border border-champagne/60 bg-white", className)}>
      {title && (
        <header className="flex items-center justify-between border-b border-champagne/40 px-5 py-3">
          <h2 className="text-base font-semibold">{title}</h2>
          {action}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function EmptyState({ title, hint, action }: {
  title: string; hint?: string; action?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <Inbox className="h-8 w-8 text-champagne" strokeWidth={1.5} />
      <p className="font-medium text-plum">{title}</p>
      {hint && <p className="max-w-sm text-sm text-muted">{hint}</p>}
      {action && <Link href={action.href} className={clsx(btn.primary, "mt-2")}>{action.label}</Link>}
    </div>
  );
}

export function StatusBadge({ status }: { status: EnquiryStatus }) {
  return (
    <span className={clsx("inline-block rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_STYLE[status])}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function Metric({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-lg border border-champagne/60 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="money mt-2 text-2xl text-plum">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: {
  title: string; subtitle?: string; action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
export const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
