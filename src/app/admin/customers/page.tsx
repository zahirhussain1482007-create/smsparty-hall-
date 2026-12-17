import Link from "next/link";
import { Search } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, btn, fmtDate, inputCls } from "@/components/ui";

const PAGE = 20;

export default async function CustomersPage({ searchParams }: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = (sp.q ?? "").replace(/[%,()*\\]/g, " ").trim();
  const supabase = await createClient();
  let query = supabase
    .from("customers")
    .select("id, full_name, phone, email, created_at", { count: "exact" })
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (q) query = query.or(`full_name.ilike.%${q}%,phone.ilike.%${q}%,email.ilike.%${q}%`);
  const { data, count, error } = await query;
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));

  return (
    <>
      <PageHeader title="Customers" subtitle="Customers are created from enquiries." />
      <form className="mb-4 flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
          <input name="q" defaultValue={q} placeholder="Search name, phone or email" className={`${inputCls} pl-9`} />
        </div>
        <button className={btn.royal}>Search</button>
      </form>
      <Card className="overflow-hidden !p-0">
        {error ? <p className="p-6 text-sm text-danger">{error.message}</p> : !data?.length ? (
          <EmptyState title={q ? "No customers match" : "No customers yet"} hint="A customer profile is created when you save the first enquiry for them." />
        ) : (
          <ul className="divide-y divide-champagne/40">
            {data.map((c) => (
              <li key={c.id}>
                <Link href={`/admin/customers/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-ivory/60">
                  <span className="font-medium">{c.full_name}</span>
                  <span className="text-sm text-muted">{c.phone}{c.email ? ` · ${c.email}` : ""} · since {fmtDate(c.created_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {pages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link className={btn.secondary} href={`/admin/customers?q=${q}&page=${page - 1}`}>Previous</Link> : <span />}
          <span className="text-muted">Page {page} of {pages}</span>
          {page < pages ? <Link className={btn.secondary} href={`/admin/customers?q=${q}&page=${page + 1}`}>Next</Link> : <span />}
        </nav>
      )}
    </>
  );
}
