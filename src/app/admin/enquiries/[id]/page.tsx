import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader, StatusBadge, btn, fmtDate, inputCls, inr } from "@/components/ui";
import { ENQUIRY_STATUSES, STATUS_LABEL, type EnquiryStatus } from "@/lib/constants";
import { addEnquiryNote, updateEnquiryStatus } from "../actions";
import { MarkRefundButton } from "./mark-refund-button";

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
  const [{ data: notes }, { data: linkedBooking }, { data: cancelLogs }] = await Promise.all([
    supabase
      .from("enquiry_notes")
      .select("id, body, kind, created_at, author:profiles(full_name)")
      .eq("enquiry_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("bookings")
      .select("id, booking_no, status, total_amount")
      .eq("enquiry_id", id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("booking_cancellation_logs")
      .select("id, action, original_amount, refund_amount, non_refundable_amount, refund_status, reason, created_at, actor:profiles!booking_cancellation_logs_actor_id_fkey(full_name)")
      .eq("enquiry_id", id)
      .order("created_at", { ascending: false }),
  ]);

  let cancelBookingMeta: {
    cancellation_date: string | null;
    cancellation_reason: string | null;
    refund_amount: number | null;
    non_refundable_amount: number | null;
    refund_status: string | null;
  } | null = null;

  let bookingPayments: {
    id: string;
    txn_no: number;
    kind: string;
    amount: number;
    mode: string;
    txn_date: string;
    reference: string | null;
  }[] = [];

  if (linkedBooking?.id) {
    const [cmRes, bpRes] = await Promise.all([
      supabase
        .from("bookings")
        .select("cancellation_date, cancellation_reason, refund_amount, non_refundable_amount, refund_status")
        .eq("id", linkedBooking.id)
        .maybeSingle(),
      supabase
        .from("payments")
        .select("id, txn_no, kind, amount, mode, txn_date, reference")
        .eq("booking_id", linkedBooking.id)
        .order("txn_no", { ascending: true }),
    ]);
    if (cmRes.data) cancelBookingMeta = cmRes.data;
    bookingPayments = (bpRes.data ?? []).map((p) => ({
      ...p,
      amount: Number(p.amount ?? 0),
    }));
  }

  const isCancelledBooking = linkedBooking?.status === "cancelled" || e.booking_status === "cancelled";
  const originalAmount = Number(
    linkedBooking?.total_amount ?? e.original_booking_amount ?? 0,
  );
  const originalCollected = bookingPayments
    .filter((p) => p.kind !== "refund")
    .reduce((s, p) => s + p.amount, 0);
  const refundTxns = bookingPayments.filter((p) => p.kind === "refund");
  const processedRefund = refundTxns.reduce((s, p) => s + p.amount, 0);
  const approvedRefund = Number(cancelBookingMeta?.refund_amount ?? e.refund_amount ?? 0);
  const refundStatus = String(
    cancelBookingMeta?.refund_status ??
      e.refund_status ??
      (processedRefund > 0 ? "refund_completed" : approvedRefund > 0 ? "" : "no_refund"),
  );
  const effectiveRefundAmount =
    processedRefund > 0 ? processedRefund : refundStatus === "refund_completed" ? approvedRefund : 0;
  const netRetainedAmount = Math.max(0, originalCollected - effectiveRefundAmount);
  const nonRefundableAmount =
    originalCollected > 0
      ? netRetainedAmount
      : Number(cancelBookingMeta?.non_refundable_amount ?? e.non_refundable_amount ?? Math.max(0, originalAmount - effectiveRefundAmount));
  const refundAmount = effectiveRefundAmount;
  const cancellationReason =
    cancelBookingMeta?.cancellation_reason ?? e.cancellation_reason ?? "—";
  const cancellationDate =
    cancelBookingMeta?.cancellation_date ?? e.cancellation_date ?? null;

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
          <Card title="Enquiry details" action={isCancelledBooking ? <span className="rounded-full border border-red-200 bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">Cancelled</span> : <StatusBadge status={e.status as EnquiryStatus} />}>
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

          {isCancelledBooking && (
            <Card
              title="Cancellation Details"
              action={
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    refundStatus === "refund_completed"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-gray-100 text-gray-700"
                  }`}
                >
                  {refundStatus === "refund_completed"
                    ? "Refund Completed"
                    : refundAmount > 0
                      ? "Not Yet Processed"
                      : "No Refund"}
                </span>
              }
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <tbody className="divide-y divide-champagne/40">
                    {linkedBooking && (
                      <tr>
                        <th className="py-2.5 pr-4 font-medium text-muted">Booking ID</th>
                        <td className="py-2.5 font-semibold text-royal">
                          <Link href={`/admin/bookings/${linkedBooking.id}`} className="underline">
                            #{String(linkedBooking.booking_no).padStart(3, "0")}
                          </Link>
                        </td>
                      </tr>
                    )}
                    <tr>
                      <th className="py-2.5 pr-4 font-medium text-muted">Booking Status</th>
                      <td className="py-2.5">
                        <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                          Cancelled
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <th className="py-2.5 pr-4 font-medium text-muted">Original Order Amount</th>
                      <td className="money py-2.5 font-semibold text-plum">{inr(originalAmount)}</td>
                    </tr>
                    <tr>
                      <th className="py-2.5 pr-4 font-medium text-muted">Original Collected Amount</th>
                      <td className="money py-2.5 font-semibold text-plum">{inr(originalCollected)}</td>
                    </tr>
                    <tr>
                      <th className="py-2.5 pr-4 font-medium text-muted">Refund Amount (Processed)</th>
                      <td className="money py-2.5 font-semibold text-red-600">
                        {inr(refundAmount)}
                        {approvedRefund > 0 && refundStatus !== "refund_completed" && (
                          <span className="ml-2 text-xs font-normal text-muted">
                            (Approved: {inr(approvedRefund)} — awaiting processing)
                          </span>
                        )}
                      </td>
                    </tr>
                    <tr>
                      <th className="py-2.5 pr-4 font-medium text-muted">Net Retained Amount</th>
                      <td className="money py-2.5 font-semibold text-plum">{inr(nonRefundableAmount)}</td>
                    </tr>
                    <tr>
                      <th className="py-2.5 pr-4 font-medium text-muted">Refund Status</th>
                      <td className="py-2.5 font-semibold">
                        <span
                          className={
                            refundStatus === "refund_completed"
                              ? "text-emerald-700"
                              : "text-muted"
                          }
                        >
                          {refundStatus === "refund_completed"
                            ? "Refund Completed"
                            : refundAmount > 0
                              ? "Not Yet Processed"
                              : "No Refund"}
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <th className="py-2.5 pr-4 font-medium text-muted">Cancellation Date</th>
                      <td className="py-2.5 text-plum">
                        {cancellationDate ? new Date(cancellationDate).toLocaleString("en-IN") : "—"}
                      </td>
                    </tr>
                    <tr>
                      <th className="py-2.5 pr-4 font-medium text-muted">Cancellation Reason</th>
                      <td className="py-2.5 text-plum">{cancellationReason || "—"}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {linkedBooking?.id && approvedRefund > 0 && refundStatus !== "refund_completed" && (
                <div className="mt-4 border-t border-champagne/40 pt-4">
                  <MarkRefundButton bookingId={linkedBooking.id} />
                </div>
              )}

              {refundTxns.length > 0 && (
                <div className="mt-4 border-t border-champagne/40 pt-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                    Refund Transaction Details
                  </p>
                  <div className="space-y-2">
                    {refundTxns.map((rt) => (
                      <div
                        key={rt.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50/70 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-red-800">TXN-{rt.txn_no}</span> ·{" "}
                          <span>{fmtDate(rt.txn_date)}</span> ·{" "}
                          <span className="uppercase">{rt.mode.replace("_", " ")}</span>
                          {rt.reference ? ` · Ref: ${rt.reference}` : ""}
                        </div>
                        <span className="money font-bold text-red-700">−{inr(rt.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Cancellation History Audit Trail */}
              <div className="mt-5 border-t border-champagne/40 pt-4">
                <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted">
                  Cancellation History
                </p>
                {cancelLogs?.length ? (
                  <ul className="space-y-2.5">
                    {cancelLogs.map((log) => (
                      <li key={log.id} className="rounded-lg border border-champagne/50 bg-ivory/60 px-3 py-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold capitalize text-plum">
                            {String(log.action).replace("_", " ")}
                          </span>
                          <span className="text-muted">
                            {new Date(log.created_at).toLocaleString("en-IN")}
                          </span>
                        </div>
                        <p className="mt-1 text-plum">
                          Refund: <b className="money">{inr(Number(log.refund_amount ?? 0))}</b> · Non-refundable:{" "}
                          <b className="money">{inr(Number(log.non_refundable_amount ?? 0))}</b>
                          {log.reason ? ` · Reason: ${log.reason}` : ""}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          By {(log.actor as unknown as { full_name: string } | null)?.full_name || "Admin"}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted">
                    Cancelled on {cancellationDate ? new Date(cancellationDate).toLocaleString("en-IN") : "record"} ·{" "}
                    Refund: {inr(refundAmount)} ({refundStatus.replace("_", " ")}).
                  </p>
                )}
              </div>
            </Card>
          )}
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
