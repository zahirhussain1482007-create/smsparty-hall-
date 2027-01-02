"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Building2, Download, FileSpreadsheet, Landmark, Printer, RotateCcw, Search, Wallet } from "lucide-react";
import { Card, EmptyState, Metric, btn, fmtDate, inputCls, inr, tableCls } from "@/components/ui";
import { BarChart } from "@/components/charts";
import { isBankPaymentMode, paymentModeLabel } from "@/lib/constants";
import { computePaymentCollectionSummary } from "@/lib/payments";

export type CollectionTxnRow = {
  id: string;
  txn_no: number;
  booking_id: string;
  booking_no: number;
  booking_status: string;
  customer_name: string;
  customer_phone: string;
  kind: string;
  mode: string;
  amount: number;
  txn_date: string;
  reference: string | null;
  receipt_id: string | null;
  receipt_no: string | null;
};

type PresetKey = "all" | "today" | "yesterday" | "week" | "month" | "custom";

function isoLocal(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function escHtml(v: string | number) {
  return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function PaymentCollectionReportClient({ rows }: { rows: CollectionTxnRow[] }) {
  const [preset, setPreset] = useState<PresetKey>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [modeFilter, setModeFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [bookingQuery, setBookingQuery] = useState("");
  const [customerQuery, setCustomerQuery] = useState("");

  function applyPreset(p: PresetKey) {
    setPreset(p);
    const now = new Date();
    const today = isoLocal(now);
    if (p === "all") {
      setFrom("");
      setTo("");
    } else if (p === "today") {
      setFrom(today);
      setTo(today);
    } else if (p === "yesterday") {
      const y = new Date(now);
      y.setDate(now.getDate() - 1);
      const yd = isoLocal(y);
      setFrom(yd);
      setTo(yd);
    } else if (p === "week") {
      const w = new Date(now);
      w.setDate(now.getDate() - now.getDay());
      setFrom(isoLocal(w));
      setTo(today);
    } else if (p === "month") {
      setFrom(`${today.slice(0, 7)}-01`);
      setTo(today);
    }
  }

  const filtered = useMemo(() => {
    const bq = bookingQuery.trim().replace(/^#/, "").toLowerCase();
    const cq = customerQuery.trim().toLowerCase();

    return rows.filter((r) => {
      if (from && r.txn_date < from) return false;
      if (to && r.txn_date > to) return false;
      if (modeFilter === "bank_all") {
        if (!isBankPaymentMode(r.mode)) return false;
      } else if (modeFilter && r.mode !== modeFilter) {
        return false;
      }
      if (typeFilter && r.kind !== typeFilter) return false;
      if (bq && !String(r.booking_no).includes(bq) && !`txn-${r.txn_no}`.includes(bq)) return false;
      if (cq && !r.customer_name.toLowerCase().includes(cq) && !r.customer_phone.toLowerCase().includes(cq)) {
        return false;
      }
      return true;
    });
  }, [rows, from, to, modeFilter, typeFilter, bookingQuery, customerQuery]);

  const summary = useMemo(() => computePaymentCollectionSummary(filtered), [filtered]);
  const bankRows = useMemo(() => filtered.filter((r) => isBankPaymentMode(r.mode)), [filtered]);
  const cashRows = useMemo(() => filtered.filter((r) => !isBankPaymentMode(r.mode)), [filtered]);

  function exportExcel() {
    const summaryRows: (string | number)[][] = [
      ["1. Gross Bank Collection (UPI / Bank Transfer / Card)", summary.grossBank],
      ["2. Gross Cash Collection (Cash)", summary.grossCash],
      ["3. Total Gross Collections", summary.grossTotal],
      ["4. Bank Refunds", summary.bankRefunds],
      ["5. Cash Refunds", summary.cashRefunds],
      ["6. Net Bank Collections", summary.netBank],
      ["7. Net Cash Collections", summary.netCash],
      ["8. Total Net Collections", summary.totalNet],
    ];

    const txnHeaders = [
      "Transaction ID",
      "Booking ID",
      "Customer Name",
      "Date",
      "Payment Method",
      "Channel",
      "Transaction Type",
      "Amount (INR)",
      "Reference",
    ];
    const txnBody = filtered.map((r) => [
      `TXN-${r.txn_no}`,
      `#${r.booking_no}`,
      r.customer_name,
      r.txn_date,
      paymentModeLabel(r.mode),
      isBankPaymentMode(r.mode) ? "Bank / Digital" : "Cash",
      r.kind.toUpperCase(),
      r.kind === "refund" ? -r.amount : r.amount,
      r.reference ?? "",
    ]);

    const html = `<html><head><meta charset="utf-8" /></head><body>
      <h3>S.M.S Party Hall — Payment Collection Report (Bank vs Cash)</h3>
      <table border="1" cellspacing="0" cellpadding="4">
        <thead><tr><th style="background:#302039;color:#fff;">Metric</th><th style="background:#302039;color:#fff;">Amount (INR)</th></tr></thead>
        <tbody>${summaryRows
          .map((r) => `<tr><td>${escHtml(r[0])}</td><td>${escHtml(r[1])}</td></tr>`)
          .join("")}</tbody>
      </table>
      <br/>
      <table border="1" cellspacing="0" cellpadding="4">
        <thead><tr>${txnHeaders
          .map((h) => `<th style="background:#302039;color:#fff;">${escHtml(h)}</th>`)
          .join("")}</tr></thead>
        <tbody>${txnBody
          .map((r) => `<tr>${r.map((c) => `<td>${escHtml(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody>
      </table>
    </body></html>`;

    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sms-payment-collection-report-${isoLocal(new Date())}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Filters & Export Bar */}
      <Card className="space-y-4 p-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", "All Time"],
                ["today", "Today"],
                ["yesterday", "Yesterday"],
                ["week", "This Week"],
                ["month", "This Month"],
                ["custom", "Custom Range"],
              ] as [PresetKey, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => applyPreset(k)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  preset === k
                    ? "bg-[#302039] text-white"
                    : "border border-champagne/60 bg-ivory/70 text-plum hover:bg-champagne/30"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportExcel} className={btn.primary}>
              <FileSpreadsheet className="h-4 w-4" />
              Export Excel
            </button>
            <button type="button" onClick={() => window.print()} className={btn.royal}>
              <Printer className="h-4 w-4" />
              Export / Print PDF
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs text-muted">From Date</label>
            <input
              type="date"
              value={from}
              onChange={(e) => {
                setPreset("custom");
                setFrom(e.target.value);
              }}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted">To Date</label>
            <input
              type="date"
              value={to}
              onChange={(e) => {
                setPreset("custom");
                setTo(e.target.value);
              }}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted">Payment Method</label>
            <select value={modeFilter} onChange={(e) => setModeFilter(e.target.value)} className={inputCls}>
              <option value="">All Methods</option>
              <option value="bank_all">Bank / Digital (All)</option>
              <option value="upi">UPI</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="card">Card</option>
              <option value="cash">Cash</option>
              <option value="cheque">Cheque</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted">Transaction Type</label>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={inputCls}>
              <option value="">All Types</option>
              <option value="advance">Advance Payment</option>
              <option value="subsequent">Balance / Subsequent</option>
              <option value="final">Final Payment</option>
              <option value="adjustment">Additional Payment</option>
              <option value="refund">Refund</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted">Booking ID</label>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
              <input
                value={bookingQuery}
                onChange={(e) => setBookingQuery(e.target.value)}
                placeholder="#1 or TXN-1"
                className={`${inputCls} pl-8`}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted">Customer Name</label>
            <div className="flex gap-1.5">
              <input
                value={customerQuery}
                onChange={(e) => setCustomerQuery(e.target.value)}
                placeholder="Name or phone"
                className={inputCls}
              />
              {(from || to || modeFilter || typeFilter || bookingQuery || customerQuery) && (
                <button
                  type="button"
                  title="Reset filters"
                  onClick={() => {
                    applyPreset("all");
                    setModeFilter("");
                    setTypeFilter("");
                    setBookingQuery("");
                    setCustomerQuery("");
                  }}
                  className={btn.secondary}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* 8 Summary Sections */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Metric
          label="1. Payment in Bank"
          value={inr(summary.grossBank)}
          hint="UPI, Bank Transfer, Card"
          icon={<Landmark className="h-4 w-4 text-royal" />}
        />
        <Metric
          label="2. Payment in Cash"
          value={inr(summary.grossCash)}
          hint="Cash"
          icon={<Wallet className="h-4 w-4 text-emerald-700" />}
        />
        <Metric
          label="3. Total Gross Collections"
          value={inr(summary.grossTotal)}
          hint={`${filtered.filter((r) => r.kind !== "refund").length} collections`}
          icon={<Building2 className="h-4 w-4 text-plum" />}
        />
        <Metric
          label="4. Bank Refunds"
          value={inr(summary.bankRefunds)}
          hint="Refunded via Bank/Digital"
          icon={<Download className="h-4 w-4 text-red-600" />}
        />
        <Metric
          label="5. Cash Refunds"
          value={inr(summary.cashRefunds)}
          hint="Refunded via Cash"
          icon={<Download className="h-4 w-4 text-red-600" />}
        />
        <Metric
          label="6. Net Bank Collections"
          value={inr(summary.netBank)}
          hint="Gross Bank − Bank Refunds"
          icon={<Landmark className="h-4 w-4 text-emerald-700" />}
        />
        <Metric
          label="7. Net Cash Collections"
          value={inr(summary.netCash)}
          hint="Gross Cash − Cash Refunds"
          icon={<Wallet className="h-4 w-4 text-emerald-700" />}
        />
        <Metric
          label="8. Total Net Collections"
          value={inr(summary.totalNet)}
          hint="Net Bank + Net Cash"
          icon={<Building2 className="h-4 w-4 text-emerald-700" />}
        />
      </div>

      {/* Visual Breakdown & Channel Comparison */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Bank vs Cash Net Collection Comparison">
          <BarChart
            data={[
              { label: "Gross Bank Collection", value: summary.grossBank },
              { label: "Bank Refunds", value: summary.bankRefunds },
              { label: "Net Bank Collection", value: Math.max(summary.netBank, 0) },
              { label: "Gross Cash Collection", value: summary.grossCash },
              { label: "Cash Refunds", value: summary.cashRefunds },
              { label: "Net Cash Collection", value: Math.max(summary.netCash, 0) },
            ]}
          />
        </Card>

        <Card title="Breakdown by Payment Method">
          <div className="overflow-x-auto">
            <table className={tableCls.table}>
              <thead className="bg-[#302039] text-xs uppercase tracking-wider text-white">
                <tr>
                  <th className={tableCls.th}>Method</th>
                  <th className={tableCls.th}>Channel</th>
                  <th className={`${tableCls.th} text-right`}>Gross</th>
                  <th className={`${tableCls.th} text-right`}>Refunds</th>
                  <th className={`${tableCls.th} text-right`}>Net</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {["upi", "bank_transfer", "card", "cash", "cheque", "other"]
                  .filter((m) => summary.byMode[m])
                  .map((m) => {
                    const row = summary.byMode[m];
                    return (
                      <tr key={m} className={tableCls.tr}>
                        <td className={`${tableCls.td} font-semibold text-plum`}>{paymentModeLabel(m)}</td>
                        <td className={`${tableCls.td} text-xs text-muted`}>
                          {isBankPaymentMode(m) ? "Bank / Digital" : "Cash"}
                        </td>
                        <td className={`${tableCls.td} money text-right`}>{inr(row.gross)}</td>
                        <td className={`${tableCls.td} money text-right text-red-600`}>{inr(row.refund)}</td>
                        <td className={`${tableCls.td} money text-right font-bold text-emerald-700`}>{inr(row.net)}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Bank Transactions Table */}
      <Card title={`Bank / Digital Transactions (${bankRows.length})`} className="overflow-hidden !p-0">
        {!bankRows.length ? (
          <div className="p-6">
            <EmptyState title="No bank/digital transactions match" hint="Adjust filters to view UPI, Bank Transfer, or Card transactions." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className={`${tableCls.table} min-w-[820px]`}>
              <thead className="bg-[#302039] text-xs uppercase tracking-wider text-white">
                <tr>
                  <th className={tableCls.th}>TXN ID</th>
                  <th className={tableCls.th}>Booking ID</th>
                  <th className={tableCls.th}>Customer</th>
                  <th className={tableCls.th}>Date</th>
                  <th className={tableCls.th}>Method</th>
                  <th className={tableCls.th}>Type</th>
                  <th className={`${tableCls.th} text-right`}>Amount</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {bankRows.map((r) => (
                  <tr key={r.id} className={tableCls.tr}>
                    <td className={`${tableCls.td} font-semibold text-plum`}>TXN-{r.txn_no}</td>
                    <td className={tableCls.td}>
                      <Link href={`/admin/bookings/${r.booking_id}`} className="font-semibold text-royal hover:underline">
                        #{r.booking_no}
                      </Link>
                    </td>
                    <td className={tableCls.td}>{r.customer_name}</td>
                    <td className={tableCls.td}>{fmtDate(r.txn_date)}</td>
                    <td className={tableCls.td}>{paymentModeLabel(r.mode)}</td>
                    <td className={`${tableCls.td} capitalize`}>{r.kind}</td>
                    <td className={`${tableCls.td} money text-right font-bold ${r.kind === "refund" ? "text-red-600" : "text-plum"}`}>
                      {r.kind === "refund" ? "−" : ""}{inr(r.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Cash Transactions Table */}
      <Card title={`Cash Transactions (${cashRows.length})`} className="overflow-hidden !p-0">
        {!cashRows.length ? (
          <div className="p-6">
            <EmptyState title="No cash transactions match" hint="Adjust filters to view Cash transactions." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className={`${tableCls.table} min-w-[820px]`}>
              <thead className="bg-[#302039] text-xs uppercase tracking-wider text-white">
                <tr>
                  <th className={tableCls.th}>TXN ID</th>
                  <th className={tableCls.th}>Booking ID</th>
                  <th className={tableCls.th}>Customer</th>
                  <th className={tableCls.th}>Date</th>
                  <th className={tableCls.th}>Method</th>
                  <th className={tableCls.th}>Type</th>
                  <th className={`${tableCls.th} text-right`}>Amount</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {cashRows.map((r) => (
                  <tr key={r.id} className={tableCls.tr}>
                    <td className={`${tableCls.td} font-semibold text-plum`}>TXN-{r.txn_no}</td>
                    <td className={tableCls.td}>
                      <Link href={`/admin/bookings/${r.booking_id}`} className="font-semibold text-royal hover:underline">
                        #{r.booking_no}
                      </Link>
                    </td>
                    <td className={tableCls.td}>{r.customer_name}</td>
                    <td className={tableCls.td}>{fmtDate(r.txn_date)}</td>
                    <td className={tableCls.td}>{paymentModeLabel(r.mode)}</td>
                    <td className={`${tableCls.td} capitalize`}>{r.kind}</td>
                    <td className={`${tableCls.td} money text-right font-bold ${r.kind === "refund" ? "text-red-600" : "text-plum"}`}>
                      {r.kind === "refund" ? "−" : ""}{inr(r.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
