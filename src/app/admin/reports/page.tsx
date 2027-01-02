import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, btn } from "@/components/ui";
import type { ReportDataset } from "@/lib/excel-reports";
import { ExcelReportsClient } from "./excel-reports-client";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  await requireAdmin();
  const supabase = await createClient();

  const [
    bookingsRes,
    paymentsRes,
    fnExpRes,
    moExpRes,
    salRes,
    vendorTxnRes,
    commPayRes,
  ] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, booking_no, event_category, start_at, created_at, total_amount, status, notes")
      .is("deleted_at", null)
      .order("start_at", { ascending: true }),
    supabase
      .from("payments")
      .select("id, booking_id, kind, mode, amount, txn_date")
      .order("txn_date", { ascending: true }),
    supabase
      .from("function_expenses")
      .select("id, category_name, amount, payment_mode, payment_date, payment_status")
      .is("deleted_at", null),
    supabase
      .from("monthly_expenses")
      .select("id, category_name, month, year, amount, payment_mode, payment_date, payment_status")
      .is("deleted_at", null),
    supabase
      .from("employee_salary_records")
      .select("id, month, year, amount, payment_mode, payment_date, due_date, payment_status, employees(name, role_title)"),
    supabase
      .from("vendor_payment_transactions")
      .select("id, kind, amount, payment_mode, payment_date, vendors(name, category)"),
    supabase
      .from("vendor_commission_payments")
      .select("id, amount, mode, received_on, vendor_commissions(vendor_referrals(category, vendors(name, category)))"),
  ]);

  const expenses: ReportDataset["expenses"] = [
    ...(fnExpRes.data ?? []).map((e) => ({
      id: `fn-${e.id}`,
      category_name: e.category_name,
      amount: Number(e.amount || 0),
      payment_mode: e.payment_mode || "cash",
      payment_date: e.payment_date,
      payment_status: e.payment_status,
    })),
    ...(moExpRes.data ?? []).map((m) => ({
      id: `mo-${m.id}`,
      category_name: m.category_name,
      amount: Number(m.amount || 0),
      payment_mode: m.payment_mode || "cash",
      payment_date: m.payment_date || `${m.year}-${String(m.month).padStart(2, "0")}-01`,
      payment_status: m.payment_status,
    })),
    ...(salRes.data ?? []).map((s) => {
      const emp = s.employees as unknown as { name: string; role_title: string } | null;
      const isMgr = /manager/i.test(`${emp?.role_title ?? ""} ${emp?.name ?? ""}`);
      return {
        id: `sal-${s.id}`,
        category_name: isMgr ? "Manager Salary" : "Other Expenses",
        amount: Number(s.amount || 0),
        payment_mode: s.payment_mode || "bank_transfer",
        payment_date: s.payment_date || s.due_date || `${s.year}-${String(s.month).padStart(2, "0")}-05`,
        payment_status: s.payment_status,
      };
    }),
    ...(vendorTxnRes.error ? [] : (vendorTxnRes.data ?? []))
      .filter((t) => t.kind === "vendor_payment")
      .map((t) => ({
        id: `vp-${t.id}`,
        category_name: "Other Expenses",
        amount: Number(t.amount || 0),
        payment_mode: t.payment_mode || "upi",
        payment_date: t.payment_date,
        payment_status: "paid",
      })),
  ];

  const vCommTxns: ReportDataset["commissions"] = (vendorTxnRes.error ? [] : (vendorTxnRes.data ?? []))
    .filter((t) => t.kind === "commission_receipt")
    .map((t) => {
      const v = t.vendors as unknown as { name: string; category: string } | null;
      return {
        id: `vt-${t.id}`,
        category: v?.category ?? "",
        vendor_name: v?.name ?? "",
        amount: Number(t.amount || 0),
        mode: t.payment_mode || "upi",
        date: t.payment_date,
      };
    });

  const legacyCommTxns: ReportDataset["commissions"] =
    vCommTxns.length > 0
      ? []
      : (commPayRes.data ?? []).map((cp) => {
          const vc = cp.vendor_commissions as unknown as {
            vendor_referrals: { category: string; vendors: { name: string; category: string } | null } | null;
          } | null;
          const v = vc?.vendor_referrals?.vendors;
          return {
            id: `cp-${cp.id}`,
            category: v?.category ?? vc?.vendor_referrals?.category ?? "",
            vendor_name: v?.name ?? "",
            amount: Number(cp.amount || 0),
            mode: cp.mode || "upi",
            date: cp.received_on,
          };
        });

  const dataset: ReportDataset = {
    bookings: (bookingsRes.data ?? []).map((b) => ({
      id: b.id,
      booking_no: b.booking_no,
      event_category: b.event_category,
      start_at: b.start_at,
      created_at: b.created_at,
      total_amount: Number(b.total_amount || 0),
      status: b.status,
      notes: b.notes,
    })),
    payments: (paymentsRes.data ?? []).map((p) => ({
      id: p.id,
      booking_id: p.booking_id,
      kind: p.kind,
      mode: p.mode,
      amount: Number(p.amount || 0),
      txn_date: p.txn_date,
    })),
    expenses,
    commissions: [...vCommTxns, ...legacyCommTxns],
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial & Accounting Reports"
        subtitle="Exact three-sheet accounting reports populated live from Supabase CRM records."
        action={
          <div className="flex flex-wrap gap-2 print:hidden">
            <Link href="/admin/reports/collections" className={btn.secondary}>
              Payment Collection Report
            </Link>
            <Link href="/admin" className={btn.secondary}>
              Back to Dashboard
            </Link>
          </div>
        }
      />
      <ExcelReportsClient dataset={dataset} />
    </div>
  );
}
