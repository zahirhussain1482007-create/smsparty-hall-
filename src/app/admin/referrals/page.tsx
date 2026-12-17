import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, btn, fmtDate, inputCls } from "@/components/ui";
import { VENDOR_CATEGORIES } from "@/lib/constants";
import { createReferral } from "../vendors/actions";

export default async function ReferralsPage({ searchParams }: {
  searchParams: Promise<{ booking?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createClient();

  const [bookingsRes, vendorsRes, refsRes] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, booking_no, event_category, start_at, customers(full_name)")
      .is("deleted_at", null)
      .neq("status", "cancelled")
      .order("start_at", { ascending: false }),
    supabase.from("vendors").select("id, name, category").eq("is_active", true).is("deleted_at", null).order("name"),
    supabase
      .from("vendor_referrals")
      .select("id, category, created_at, bookings(id, booking_no, start_at), customers(full_name), vendors(name), vendor_commissions(id, status)")
      .order("created_at", { ascending: false }),
  ]);

  return (
    <>
      <PageHeader
        title="Vendor Referrals"
        subtitle="Connect customers with registered vendors and track assignments."
        action={<Link href="/admin/commissions" className={btn.secondary}>Manage Commissions</Link>}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Record Referral & Assignment">
          {!bookingsRes.data?.length || !vendorsRes.data?.length ? (
            <EmptyState
              title="Bookings and vendors required"
              hint="Ensure you have at least one active booking and one active vendor."
            />
          ) : (
            <form action={createReferral} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Booking *</label>
                <select name="booking_id" required defaultValue={sp.booking ?? ""} className={inputCls}>
                  <option value="" disabled>Select booking…</option>
                  {bookingsRes.data.map((b) => {
                    const cname = (b.customers as unknown as { full_name: string } | null)?.full_name ?? "";
                    return (
                      <option key={b.id} value={b.id}>
                        #{b.booking_no} {cname} ({b.event_category} · {fmtDate(b.start_at)})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Service category *</label>
                <select name="category" required className={inputCls}>
                  {VENDOR_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Vendor *</label>
                <select name="vendor_id" required className={inputCls}>
                  <option value="" disabled>Select vendor…</option>
                  {vendorsRes.data.map((v) => (
                    <option key={v.id} value={v.id}>{v.name} ({v.category.replace("_", " ")})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Service requirements</label>
                <textarea name="requirements" rows={3} placeholder="Stage decor, lighting, candid photography…" className={inputCls} />
              </div>
              <button className={`${btn.primary} w-full`}>Create Referral</button>
            </form>
          )}
        </Card>

        <Card title="Referral History" className="overflow-hidden !p-0 lg:col-span-2">
          {!refsRes.data?.length ? (
            <EmptyState title="No referrals yet" hint="Record a vendor referral against a booking to start tracking." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="bg-ivory text-xs uppercase tracking-wide text-muted">
                  <tr>
                    {["Booking", "Customer", "Vendor", "Category", "Commission Status", "Date"].map((h) => (
                      <th key={h} className="px-4 py-3 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-champagne/40">
                  {refsRes.data.map((r) => {
                    const b = r.bookings as unknown as { id: string; booking_no: number } | null;
                    const c = r.customers as unknown as { full_name: string } | null;
                    const v = r.vendors as unknown as { name: string } | null;
                    const comm = (r.vendor_commissions as unknown as { status: string }[] | null)?.[0];
                    return (
                      <tr key={r.id} className="hover:bg-ivory/60">
                        <td className="px-4 py-3 font-medium">
                          {b && <Link href={`/admin/bookings/${b.id}`} className="text-royal hover:underline">#{b.booking_no}</Link>}
                        </td>
                        <td className="px-4 py-3">{c?.full_name}</td>
                        <td className="px-4 py-3 font-medium">{v?.name}</td>
                        <td className="px-4 py-3 capitalize">{r.category.replace("_", " ")}</td>
                        <td className="px-4 py-3 capitalize">{comm?.status.replace("_", " ") ?? "—"}</td>
                        <td className="px-4 py-3 text-muted">{fmtDate(r.created_at)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
