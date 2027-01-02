import Link from "next/link";
import { clsx } from "clsx";
import { Inbox } from "lucide-react";
import { STATUS_LABEL, STATUS_STYLE, type EnquiryStatus } from "@/lib/constants";

export const btn = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-lg bg-[#D6B875] px-4 py-2 text-sm font-semibold text-[#302039] transition-colors hover:bg-[#e3c685] disabled:opacity-60",
  secondary:
    "inline-flex items-center justify-center gap-2 rounded-lg border border-champagne/70 bg-white px-4 py-2 text-sm font-medium text-plum transition-colors hover:bg-ivory disabled:opacity-60",
  royal:
    "inline-flex items-center justify-center gap-2 rounded-lg bg-[#302039] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#50365F] disabled:opacity-60",
};
export const inputCls =
  "w-full rounded-lg border border-champagne/70 bg-white px-3 py-2 text-sm text-plum placeholder:text-muted/70 focus:border-royal focus:outline-none";

export const tableCls = {
  wrap: "overflow-x-auto rounded-xl border border-champagne/50 bg-white/90 shadow-sm",
  table: "w-full text-left text-[13.5px]",
  thead: "bg-[#302039] text-xs uppercase tracking-wider text-white",
  th: "whitespace-nowrap px-4 py-3 font-semibold",
  tbody: "divide-y divide-champagne/40 bg-white",
  tr: "even:bg-ivory/50 hover:bg-[#E9E2ED]/30 transition-colors",
  td: "px-4 py-3 align-middle",
};

export function Card({ children, className, title, action }: {
  children: React.ReactNode; className?: string; title?: string; action?: React.ReactNode;
}) {
  return (
    <section className={clsx("rounded-xl border border-champagne/50 bg-white/90 shadow-sm backdrop-blur-sm", className)}>
      {title && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-champagne/40 px-5 py-3.5">
          <h2 className="font-heading text-[16px] font-semibold leading-snug text-plum">{title}</h2>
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

const METRIC_TONE = {
  default: "text-plum",
  emerald: "text-emerald-800",
  red: "text-red-700",
  royal: "text-royal",
} as const;

export function Metric({
  label,
  value,
  hint,
  icon,
  tone = "default",
  className,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  tone?: keyof typeof METRIC_TONE;
  className?: string;
}) {
  return (
    <div
      className={clsx(
        "flex h-full flex-col rounded-xl border border-champagne/50 bg-white/90 p-5 shadow-sm backdrop-blur-sm transition-shadow hover:shadow-md",
        className,
      )}
    >
      <div className="flex h-9 items-start justify-between gap-2">
        <p className="line-clamp-2 text-xs font-medium uppercase leading-snug tracking-wide text-muted">
          {label}
        </p>
        {icon && <span className="shrink-0">{icon}</span>}
      </div>
      <p className={clsx("money mt-2 text-2xl font-bold leading-none tabular-nums", METRIC_TONE[tone])}>
        {value}
      </p>
      <p className="mt-auto pt-2.5 truncate text-xs leading-snug text-muted">
        {hint ?? "\u00A0"}
      </p>
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: {
  title: string; subtitle?: string; action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold leading-tight text-plum md:text-[26px]">{title}</h1>
        {subtitle && <p className="mt-1 text-[13.5px] leading-snug text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
export const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
