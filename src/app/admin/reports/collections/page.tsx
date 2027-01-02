import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, btn } from "@/components/ui";
import { PaymentCollectionReportClient, type CollectionTxnRow } from "./collections-report-client";

export const dynamic = "force-dynamic";

export default async function PaymentCollectionReportPage() {
  await requireAdmin();
  const supabase = await createClient();

  const { data } = await supabase
    .from("payments")
    .select(
      "id, txn_no, booking_id, kind, mode, amount, txn_date, reference, bookings!inner(id, booking_no, status, customers!inner(full_name, phone)), receipts(id, receipt_no)",
    )
    .order("txn_date", { ascending: false })
    .order("txn_no", { ascending: false });

  type RawRow = {
    id: string;
    txn_no: number;
    booking_id: string;
    kind: string;
    mode: string;
    amount: number;
    txn_date: string;
    reference: string | null;
    bookings: {
      id: string;
      booking_no: number;
      status: string;
      customers: { full_name: string; phone: string };
    };
    receipts: { id: string; receipt_no: string }[] | null;
  };

  const rows: CollectionTxnRow[] = ((data ?? []) as unknown as RawRow[]).map((r) => ({
    id: r.id,
    txn_no: r.txn_no,
    booking_id: r.booking_id,
    booking_no: r.bookings.booking_no,
    booking_status: r.bookings.status,
    customer_name: r.bookings.customers.full_name,
    customer_phone: r.bookings.customers.phone,
    kind: r.kind,
    mode: r.mode,
    amount: Number(r.amount),
    txn_date: r.txn_date,
    reference: r.reference,
    receipt_id: r.receipts?.[0]?.id ?? null,
    receipt_no: r.receipts?.[0]?.receipt_no ?? null,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment Collection Report"
        subtitle="Bank / Digital (UPI, Bank Transfer, Card) vs Cash collections, refunds, and net totals."
        action={
          <div className="flex flex-wrap gap-2 print:hidden">
            <Link href="/admin/payments/history" className={btn.secondary}>
              Payment History
            </Link>
            <Link href="/admin/reports" className={btn.secondary}>
              <ArrowLeft className="h-4 w-4" />
              Back to Reports
            </Link>
          </div>
        }
      />
      <PaymentCollectionReportClient rows={rows} />
    </div>
  );
}
