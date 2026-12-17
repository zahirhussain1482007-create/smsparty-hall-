import Link from "next/link";
import { notFound } from "next/navigation";
import { clsx } from "clsx";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, StatusBadge, fmtDate, inr } from "@/components/ui";
import type { EnquiryStatus } from "@/lib/constants";

const TABS = [
  ["details", "Details"], ["enquiries", "Enquiries"], ["followups", "Follow-ups"],
  ["bookings", "Bookings"], ["payments", "Payments"], ["vendors", "Vendor requirements"], ["notes", "Internal notes"],
] as const;

export default async function CustomerProfile({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const requestedTab = (await searchParams).tab;
  const tab = TABS.find(([k]) => k === requestedTab)?.[0] ?? "details";
  const supabase = await createClient();
  const { data: c } = await supabase.from("customers").select("*").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!c) notFound();

  let body: React.ReactNode = null;
  if (tab === "details") {
    body = (
      <dl className="grid gap-4 sm:grid-cols-2">
        {[["Name", c.full_name], ["Phone", c.phone], ["Email", c.email ?? "—"], ["Address", c.address ?? "—"], ["Customer since", fmtDate(c.created_at)]].map(([k, v]) => (
          <div key={k}><dt className="text-xs uppercase tracking-wide text-muted">{k}</dt><dd className="mt-0.5 text-sm">{v}</dd></div>
        ))}
      </dl>
    );
  } else if (tab === "enquiries") {
    const { data } = await supabase.from("enquiries").select("id, event_type, event_date, status, created_at").eq("customer_id", id).is("deleted_at", null).order("created_at", { ascending: false });
    body = data?.length ? (
      <ul className="divide-y divide-champagne/40">
        {data.map((e) => (
          <li key={e.id}><Link href={`/admin/enquiries/${e.id}`} className="flex items-center justify-between py-3 hover:bg-ivory/60">
            <span>{e.event_type} · {fmtDate(e.event_date)} <span className="text-xs text-muted">(enquired {fmtDate(e.created_at)})</span></span>
            <StatusBadge status={e.status as EnquiryStatus} />
          </Link></li>
        ))}
      </ul>
    ) : <EmptyState title="No enquiries" />;
  } else if (tab === "followups" || tab === "notes") {
    const { data } = await supabase.from("enquiry_notes").select("id, body, kind, created_at, author:profiles(full_name)").eq("customer_id", id)
      .in("kind", tab === "followups" ? ["follow_up", "status_change"] : ["note"]).order("created_at", { ascending: false });
    body = data?.length ? (
      <ul className="space-y-3">
        {data.map((n) => (
          <li key={n.id} className="border-l-2 border-champagne pl-3">
            <p className="whitespace-pre-wrap text-sm">{n.body}</p>
            <p className="text-xs text-muted">{(n.author as unknown as { full_name: string } | null)?.full_name || "System"} · {new Date(n.created_at).toLocaleString("en-IN")}</p>
          </li>
        ))}
      </ul>
    ) : <EmptyState title={tab === "followups" ? "No follow-up history" : "No internal notes"} />;
  } else if (tab === "bookings") {
    const { data } = await supabase.from("bookings").select("id, booking_no, event_category, start_at, status, total_amount").eq("customer_id", id).is("deleted_at", null).order("start_at", { ascending: false });
    body = data?.length ? (
      <ul className="divide-y divide-champagne/40">
        {data.map((b) => (
          <li key={b.id} className="flex justify-between py-3 text-sm">
            <span>#{b.booking_no} · {b.event_category} · {fmtDate(b.start_at)} <span className="capitalize text-muted">({b.status})</span></span>
            <span className="money">{inr(Number(b.total_amount))}</span>
          </li>
        ))}
      </ul>
    ) : <EmptyState title="No bookings" hint="Bookings appear here once an enquiry is converted." />;
  } else if (tab === "payments") {
    const { data } = await supabase.from("payments").select("id, txn_no, kind, amount, mode, txn_date").eq("customer_id", id).order("created_at", { ascending: false });
    body = data?.length ? (
      <ul className="divide-y divide-champagne/40">
        {data.map((p) => (
          <li key={p.id} className="flex justify-between py-3 text-sm">
            <span>TXN-{p.txn_no} · <span className="capitalize">{p.kind}</span> · {p.mode} · {fmtDate(p.txn_date)}</span>
            <span className="money">{p.kind === "refund" ? "−" : ""}{inr(Number(p.amount))}</span>
          </li>
        ))}
      </ul>
    ) : <EmptyState title="No payments recorded" />;
  } else {
    body = <EmptyState title="No vendor requirements" hint="Vendor referrals for this customer's bookings will be listed here." />;
  }

  return (
    <>
      <PageHeader title={c.full_name} subtitle={c.phone} />
      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-champagne/60">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/admin/customers/${id}?tab=${k}`}
            className={clsx("whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium", tab === k ? "border-gold text-plum" : "border-transparent text-muted hover:text-plum")}>
            {l}
          </Link>
        ))}
      </div>
      <Card>{body}</Card>
    </>
  );
}
