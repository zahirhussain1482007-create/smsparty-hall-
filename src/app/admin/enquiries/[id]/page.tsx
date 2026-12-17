import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, StatusBadge, btn, fmtDate, inputCls, inr } from "@/components/ui";
import { ENQUIRY_STATUSES, STATUS_LABEL, type EnquiryStatus } from "@/lib/constants";
import { addEnquiryNote, updateEnquiryStatus } from "../actions";

export default async function EnquiryDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: e } = await supabase
    .from("enquiries")
    .select("*, customers(id, full_name, phone, email), halls(name), assigned:profiles!enquiries_assigned_to_fkey(full_name)")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!e) notFound();
  const { data: notes } = await supabase
    .from("enquiry_notes")
    .select("id, body, kind, created_at, author:profiles(full_name)")
    .eq("enquiry_id", id)
    .order("created_at", { ascending: false });

  const c = e.customers as { id: string; full_name: string; phone: string; email: string | null };
  const hall = e.halls as { name: string } | null;
  const assigned = e.assigned as { full_name: string } | null;
  const setStatus = updateEnquiryStatus.bind(null, e.id, c.id);
  const addNote = addEnquiryNote.bind(null, e.id, c.id);

  const rows: [string, string][] = [
    ["Event type", e.event_type],
    ["Event date", fmtDate(e.event_date)],
    ["Preferred hall", hall?.name ?? "No preference"],
    ["Guests", e.guest_count ? String(e.guest_count) : "—"],
    ["Estimated budget", e.estimated_budget != null ? inr(Number(e.estimated_budget)) : "—"],
    ["Source", String(e.source).replace("_", " ")],
    ["Assigned to", assigned?.full_name || "Unassigned"],
    ["Next follow-up", fmtDate(e.next_follow_up_at)],
  ];

  return (
    <>
      <PageHeader
        title={c.full_name}
        subtitle={`${c.phone}${c.email ? " · " + c.email : ""}`}
        action={
          <div className="flex flex-wrap gap-2">
            {e.status !== "converted" && (
              <Link href={`/admin/bookings/new?enquiry=${e.id}`} className={btn.primary}>
                Convert to Booking
              </Link>
            )}
            <Link href={`/admin/customers/${c.id}`} className={btn.secondary}>Customer profile</Link>
          </div>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Enquiry details" action={<StatusBadge status={e.status as EnquiryStatus} />}>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {rows.map(([k, v]) => (
                <div key={k}><dt className="text-xs uppercase tracking-wide text-muted">{k}</dt><dd className="mt-0.5 text-sm">{v}</dd></div>
              ))}
            </dl>
            {e.requirements && (
              <div className="mt-4 border-t border-champagne/40 pt-4">
                <p className="text-xs uppercase tracking-wide text-muted">Requirements</p>
                <p className="mt-1 whitespace-pre-wrap text-sm">{e.requirements}</p>
              </div>
            )}
          </Card>
          <Card title="Notes & activity">
            <form action={addNote} className="mb-4 space-y-2">
              <textarea name="body" rows={2} placeholder="Add a note…" className={inputCls} />
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-sm text-muted" htmlFor="next_follow_up">Next follow-up</label>
                <input id="next_follow_up" type="datetime-local" name="next_follow_up" className={`${inputCls} w-auto`} />
                <button className={`${btn.royal} ml-auto`}>Save note</button>
              </div>
            </form>
            {notes?.length ? (
              <ul className="space-y-3">
                {notes.map((n) => (
                  <li key={n.id} className="border-l-2 border-champagne pl-3">
                    <p className="whitespace-pre-wrap text-sm">{n.body}</p>
                    <p className="text-xs text-muted">
                      {(n.author as unknown as { full_name: string } | null)?.full_name || "System"} · {new Date(n.created_at).toLocaleString("en-IN")}
                    </p>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No notes yet" />}
          </Card>
        </div>
        <Card title="Update status">
          <p className="mb-3 text-xs text-muted">Enquiry status is separate from task completion. Converting an enquiry to a booking happens in the Bookings module.</p>
          <div className="flex flex-wrap gap-2">
            {ENQUIRY_STATUSES.map((s) => (
              <form key={s} action={setStatus.bind(null, s)}>
                <button
                  disabled={s === e.status}
                  className={s === e.status ? "rounded-full bg-royal px-3 py-1 text-xs font-medium text-white" : "rounded-full border border-plum/20 px-3 py-1 text-xs hover:bg-ivory"}
                >
                  {STATUS_LABEL[s]}
                </button>
              </form>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
