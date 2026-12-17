import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, StatusBadge, btn, fmtDate, inputCls } from "@/components/ui";
import { ENQUIRY_STATUSES, STATUS_LABEL, type EnquiryStatus } from "@/lib/constants";

const PAGE = 20;

export default async function EnquiriesPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = (sp.q ?? "").replace(/[%,()*\\]/g, " ").trim();
  const status = ENQUIRY_STATUSES.find((s) => s === sp.status);

  const supabase = await createClient();
  let query = supabase
    .from("enquiries")
    .select(
      "id, event_type, event_date, guest_count, status, created_at, next_follow_up_at, assigned:profiles!enquiries_assigned_to_fkey(full_name), customers!inner(id, full_name, phone)",
      { count: "exact" },
    )
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (status) query = query.eq("status", status);
  if (q) query = query.or(`full_name.ilike.%${q}%,phone.ilike.%${q}%`, { referencedTable: "customers" });
  const { data, count, error } = await query;
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const href = (p: number) =>
    `/admin/enquiries?${new URLSearchParams({ ...(q && { q }), ...(status && { status }), page: String(p) })}`;

  return (
    <>
      <PageHeader
        title="Enquiries"
        subtitle={`${count ?? 0} record${count === 1 ? "" : "s"}`}
        action={<Link href="/admin/enquiries/new" className={btn.primary}><Plus className="h-4 w-4" />Add New Enquiry</Link>}
      />
      <form className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
          <input name="q" defaultValue={q} placeholder="Search name or phone" className={`${inputCls} pl-9`} />
        </div>
        <select name="status" defaultValue={status ?? ""} className={`${inputCls} w-auto`} aria-label="Status">
          <option value="">All statuses</option>
          {ENQUIRY_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <button className={btn.royal}>Filter</button>
      </form>

      <Card className="overflow-hidden !p-0">
        {error ? (
          <p className="p-6 text-sm text-danger">Could not load enquiries: {error.message}</p>
        ) : !data?.length ? (
          <EmptyState
            title={q || status ? "No enquiries match your filters" : "No enquiries yet"}
            hint={q || status ? "Try clearing the search or status filter." : "Website submissions and manually added enquiries will appear here."}
            action={q || status ? undefined : { href: "/admin/enquiries/new", label: "Add New Enquiry" }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-ivory text-xs uppercase tracking-wide text-muted">
                <tr>
                  {["Customer", "Contact", "Event", "Event date", "Guests", "Assigned", "Enquired", "Next follow-up", "Status"].map((h) => (
                    <th key={h} className="px-4 py-3 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-champagne/40">
                {data.map((e) => {
                  const c = e.customers as unknown as { full_name: string; phone: string };
                  const a = e.assigned as unknown as { full_name: string } | null;
                  return (
                    <tr key={e.id} className="hover:bg-ivory/60">
                      <td className="px-4 py-3 font-medium">
                        <Link href={`/admin/enquiries/${e.id}`} className="text-royal hover:underline">{c.full_name}</Link>
                      </td>
                      <td className="px-4 py-3">{c.phone}</td>
                      <td className="px-4 py-3">{e.event_type}</td>
                      <td className="px-4 py-3">{fmtDate(e.event_date)}</td>
                      <td className="px-4 py-3">{e.guest_count ?? "—"}</td>
                      <td className="px-4 py-3">{a?.full_name || "Unassigned"}</td>
                      <td className="px-4 py-3">{fmtDate(e.created_at)}</td>
                      <td className="px-4 py-3">{fmtDate(e.next_follow_up_at)}</td>
                      <td className="px-4 py-3"><StatusBadge status={e.status as EnquiryStatus} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {pages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
          {page > 1 ? <Link href={href(page - 1)} className={btn.secondary}>Previous</Link> : <span />}
          <span className="text-muted">Page {page} of {pages}</span>
          {page < pages ? <Link href={href(page + 1)} className={btn.secondary}>Next</Link> : <span />}
        </nav>
      )}
    </>
  );
}
