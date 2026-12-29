"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, Download, FileSpreadsheet, Printer, TrendingUp } from "lucide-react";
import { Card, Metric, btn, fmtDate, inr, tableCls } from "@/components/ui";
import { BarChart } from "@/components/charts";

export type ProfitPeriodRow = {
  key: string;
  label: string;
  revenueCollected: number;
  bookingValue: number;
  functionExpenses: number;
  salaryExpenses: number;
  otherExpenses: number;
  vendorPaid: number;
  commissionReceived: number;
  netCashPosition: number;
};

export type EventProfitRow = {
  bookingId: string;
  bookingNo: number;
  customer: string;
  event: string;
  date: string;
  bookingValue: number;
  collected: number;
  functionExpenses: number;
  vendorAgreed: number;
  commissionEarned: number;
  netCash: number;
};

export type VendorReportRow = {
  id: string;
  name: string;
  category: string;
  bookingsCount: number;
  totalAgreed: number;
  totalCommission: number;
  totalPaid: number;
  commissionReceived: number;
};

function escHtml(v: string | number) {
  return String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function downloadExcelTable(filename: string, title: string, headers: string[], rows: (string | number)[][]) {
  const ths = headers.map((h) => `<th style="background:#302039;color:#FFFFFF;font-weight:bold;padding:6px 10px;border:1px solid #ccc;">${escHtml(h)}</th>`).join("");
  const trs = rows
    .map(
      (r) =>
        `<tr>${r
          .map((c) => `<td style="padding:5px 10px;border:1px solid #ddd;">${escHtml(c)}</td>`)
          .join("")}</tr>`
    )
    .join("");
  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="utf-8" /></head>
      <body>
        <h2>${escHtml(title)}</h2>
        <table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>
      </body>
    </html>`;
  const blob = new Blob(["\ufeff", html], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".xls") ? filename : `${filename}.xls`;
  a.click();
  URL.revokeObjectURL(url);
}

export function ProfitReportsClient({
  summary,
  dailyRows,
  monthlyRows,
  yearlyRows,
  eventRows,
  fnCategoryBreakdown,
  monthlyCategoryBreakdown,
  vendorRows,
}: {
  summary: {
    confirmedBookingValue: number;
    customerReceived: number;
    outstandingBalance: number;
    functionExpensesIncurred: number;
    functionExpensesPaid: number;
    salaryExpensesIncurred: number;
    salaryExpensesPaid: number;
    otherMonthlyIncurred: number;
    otherMonthlyPaid: number;
    vendorAgreedTotal: number;
    vendorPaidTotal: number;
    vendorCommissionEarned: number;
    vendorCommissionReceived: number;
    netCashPosition: number;
    accrualOperatingResult: number;
  };
  dailyRows: ProfitPeriodRow[];
  monthlyRows: ProfitPeriodRow[];
  yearlyRows: ProfitPeriodRow[];
  eventRows: EventProfitRow[];
  fnCategoryBreakdown: { label: string; value: number }[];
  monthlyCategoryBreakdown: { label: string; value: number }[];
  vendorRows: VendorReportRow[];
}) {
  const [tab, setTab] = useState<"monthly" | "daily" | "yearly" | "events" | "categories" | "vendors">("monthly");

  const moneyIn = summary.customerReceived + summary.vendorCommissionReceived;
  const moneyOut =
    summary.functionExpensesPaid +
    summary.salaryExpensesPaid +
    summary.otherMonthlyPaid +
    summary.vendorPaidTotal;
  const totalIncurredExpenses =
    summary.functionExpensesIncurred +
    summary.salaryExpensesIncurred +
    summary.otherMonthlyIncurred +
    summary.vendorAgreedTotal;
  const unpaidExpenses = Math.max(totalIncurredExpenses - moneyOut, 0);
  const maxBar = Math.max(moneyIn, moneyOut, 1);
  const cashMarginPct = moneyIn > 0 ? Math.round((summary.netCashPosition / moneyIn) * 100) : 0;

  function exportCurrentExcel() {
    if (tab === "events") {
      downloadExcelTable(
        "sms-party-hall-event-profit-report.xls",
        "S.M.S Party Hall - Event-wise Profit Report",
        ["Booking ID", "Customer", "Event", "Date", "Booking Value", "Collected", "Function Expenses", "Vendor Agreed", "Commission Earned", "Net Cash"],
        eventRows.map((r) => [
          `SMS${String(r.bookingNo).padStart(3, "0")}`,
          r.customer,
          r.event,
          r.date.slice(0, 10),
          r.bookingValue,
          r.collected,
          r.functionExpenses,
          r.vendorAgreed,
          r.commissionEarned,
          r.netCash,
        ]),
      );
      return;
    }
    if (tab === "vendors") {
      downloadExcelTable(
        "sms-party-hall-vendor-financial-report.xls",
        "S.M.S Party Hall - Vendor Financial Report",
        ["Vendor", "Category", "Bookings", "Total Agreed Amount", "Total Commission Amount", "Total Amount Paid", "Total Commission Received"],
        vendorRows.map((v) => [
          v.name,
          v.category,
          v.bookingsCount,
          v.totalAgreed,
          v.totalCommission,
          v.totalPaid,
          v.commissionReceived,
        ]),
      );
      return;
    }
    if (tab === "categories") {
      downloadExcelTable(
        "sms-party-hall-expense-categories-report.xls",
        "S.M.S Party Hall - Expense Category Analysis",
        ["Type", "Category", "Total Amount"],
        [
          ...fnCategoryBreakdown.map((c) => ["Function Expense", c.label, c.value]),
          ...monthlyCategoryBreakdown.map((c) => ["Monthly / Salary", c.label, c.value]),
        ],
      );
      return;
    }
    const source = tab === "daily" ? dailyRows : tab === "yearly" ? yearlyRows : monthlyRows;
    downloadExcelTable(
      `sms-party-hall-${tab}-profit-report.xls`,
      `S.M.S Party Hall - ${tab.toUpperCase()} Profit Report`,
      ["Period", "Booking Value", "Customer Collections", "Function Expenses", "Salaries", "Other Monthly", "Vendor Paid", "Commission Received", "Net Cash Position"],
      source.map((r) => [
        r.label,
        r.bookingValue,
        r.revenueCollected,
        r.functionExpenses,
        r.salaryExpenses,
        r.otherExpenses,
        r.vendorPaid,
        r.commissionReceived,
        r.netCashPosition,
      ]),
    );
  }

  function exportAllExcel() {
    const sections = [
      {
        title: "Executive Profit Summary",
        headers: ["Metric", "Amount (INR)"],
        rows: [
          ["Confirmed Booking Value", summary.confirmedBookingValue],
          ["Customer Cash Collected", summary.customerReceived],
          ["Customer Outstanding Balance", summary.outstandingBalance],
          ["Vendor Commission Received", summary.vendorCommissionReceived],
          ["Total Cash Inflow (Money In)", moneyIn],
          ["Function Expenses Paid", summary.functionExpensesPaid],
          ["Salaries Paid", summary.salaryExpensesPaid],
          ["Other Monthly Expenses Paid", summary.otherMonthlyPaid],
          ["Vendor Payments Paid", summary.vendorPaidTotal],
          ["Total Cash Outflow (Money Out)", moneyOut],
          ["Net Cash Position (Profit)", summary.netCashPosition],
          ["Accrual Operating Result", summary.accrualOperatingResult],
        ],
      },
      {
        title: "Monthly Profit Report",
        headers: ["Month", "Booking Value", "Cash Collected", "Function Exp", "Salaries", "Other Monthly", "Vendor Paid", "Comm Rec", "Net Cash"],
        rows: monthlyRows.map((r) => [r.label, r.bookingValue, r.revenueCollected, r.functionExpenses, r.salaryExpenses, r.otherExpenses, r.vendorPaid, r.commissionReceived, r.netCashPosition]),
      },
      {
        title: "Event-wise Profit Report",
        headers: ["Booking ID", "Customer", "Event", "Date", "Booking Value", "Collected", "Function Exp", "Vendor Agreed", "Comm Earned", "Net Cash"],
        rows: eventRows.map((r) => [`SMS${String(r.bookingNo).padStart(3, "0")}`, r.customer, r.event, r.date.slice(0, 10), r.bookingValue, r.collected, r.functionExpenses, r.vendorAgreed, r.commissionEarned, r.netCash]),
      },
      {
        title: "Vendor Financial Report",
        headers: ["Vendor", "Category", "Bookings", "Total Agreed", "Total Commission", "Total Paid", "Commission Received"],
        rows: vendorRows.map((v) => [v.name, v.category, v.bookingsCount, v.totalAgreed, v.totalCommission, v.totalPaid, v.commissionReceived]),
      },
    ];

    const body = sections
      .map((s) => {
        const ths = s.headers.map((h) => `<th style="background:#302039;color:#FFFFFF;font-weight:bold;padding:6px 10px;border:1px solid #ccc;">${escHtml(h)}</th>`).join("");
        const trs = s.rows.map((r) => `<tr>${r.map((c) => `<td style="padding:5px 10px;border:1px solid #ddd;">${escHtml(c)}</td>`).join("")}</tr>`).join("");
        return `<h3>${escHtml(s.title)}</h3><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table><br/>`;
      })
      .join("");

    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8" /></head><body><h2>S.M.S Party Hall - Complete Financial &amp; Profit Workbook</h2>${body}</body></html>`;
    const blob = new Blob(["\ufeff", html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sms-party-hall-complete-financial-reports.xls";
    a.click();
    URL.revokeObjectURL(url);
  }

  const activePeriodRows = tab === "daily" ? dailyRows : tab === "yearly" ? yearlyRows : monthlyRows;

  return (
    <div className="space-y-6">
      {/* Visual Profit Panel */}
      <section className="space-y-4 rounded-2xl border border-champagne/70 bg-white/95 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-champagne/40 pb-3">
          <div>
            <h2 className="font-heading text-lg font-semibold text-plum">Visual Profit &amp; Cash Flow Panel</h2>
            <p className="text-xs text-muted">
              Clear breakdown of Money In, Money Out, Pending Receivables, and Net Cash Profit across all bookings, expenses, salaries, and vendors.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            <button type="button" onClick={exportCurrentExcel} className={btn.secondary}>
              <Download className="h-4 w-4" /> Download {tab.toUpperCase()} (Excel)
            </button>
            <button type="button" onClick={exportAllExcel} className={btn.primary}>
              <FileSpreadsheet className="h-4 w-4" /> Download All Reports (Excel)
            </button>
            <button type="button" onClick={() => window.print()} className={btn.royal}>
              <Printer className="h-4 w-4" /> Print / PDF
            </button>
          </div>
        </div>

        {/* Money In vs Money Out -> Net Cash Profit Visual Flow */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="flex h-full flex-col rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="flex h-6 items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Money In (Cash Collected)</span>
              <ArrowUpRight className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="money mt-2 text-2xl font-bold leading-none tabular-nums text-emerald-800">{inr(moneyIn)}</p>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-emerald-200/70">
              <div className="h-full rounded-full bg-emerald-600" style={{ width: `${Math.round((moneyIn / maxBar) * 100)}%` }} />
            </div>
            <p className="mt-auto pt-2 text-xs text-emerald-900">
              Customer Collections: <b>{inr(summary.customerReceived)}</b> · Vendor Comm Rec: <b>{inr(summary.vendorCommissionReceived)}</b>
            </p>
          </div>

          <div className="flex h-full flex-col rounded-xl border border-amber-200 bg-amber-50/60 p-4">
            <div className="flex h-6 items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-amber-900">Money Out (Expenses Paid)</span>
              <ArrowDownRight className="h-4 w-4 text-amber-800" />
            </div>
            <p className="money mt-2 text-2xl font-bold leading-none tabular-nums text-amber-900">{inr(moneyOut)}</p>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-amber-200/70">
              <div className="h-full rounded-full bg-amber-600" style={{ width: `${Math.round((moneyOut / maxBar) * 100)}%` }} />
            </div>
            <p className="mt-auto pt-2 text-xs text-amber-950">
              Fn: <b>{inr(summary.functionExpensesPaid)}</b> · Sal: <b>{inr(summary.salaryExpensesPaid)}</b> · Monthly: <b>{inr(summary.otherMonthlyPaid)}</b> · Vendors: <b>{inr(summary.vendorPaidTotal)}</b>
            </p>
          </div>

          <div className={`flex h-full flex-col rounded-xl border p-4 text-white ${summary.netCashPosition >= 0 ? "border-emerald-700 bg-[#302039]" : "border-red-700 bg-red-900"}`}>
            <div className="flex h-6 items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-champagne">Net Cash Profit</span>
              <TrendingUp className="h-4 w-4 text-gold" />
            </div>
            <p className="money mt-2 text-2xl font-bold leading-none tabular-nums">{inr(summary.netCashPosition)}</p>
            <p className="mt-2 text-xs text-champagne">
              Cash Margin: <b>{cashMarginPct}%</b> · Accrual Operating Result: <b>{inr(summary.accrualOperatingResult)}</b>
            </p>
            <p className="mt-auto pt-2 text-[11px] text-white/80">
              Pending Customer Receivables: <b>{inr(summary.outstandingBalance)}</b> · Unpaid Expenses: <b>{inr(unpaidExpenses)}</b>
            </p>
          </div>
        </div>

        {/* Linked Payment & Expense KPIs */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Metric label="Confirmed Booking Value" value={inr(summary.confirmedBookingValue)} hint="Total agreed bookings" />
          <Metric label="Function Expenses" value={inr(summary.functionExpensesIncurred)} hint={`Paid: ${inr(summary.functionExpensesPaid)}`} />
          <Metric label="Salary Expenses" value={inr(summary.salaryExpensesIncurred)} hint={`Paid: ${inr(summary.salaryExpensesPaid)}`} />
          <Metric label="Other Monthly" value={inr(summary.otherMonthlyIncurred)} hint={`Paid: ${inr(summary.otherMonthlyPaid)}`} />
          <Metric label="Vendor Agreements" value={inr(summary.vendorAgreedTotal)} hint={`Paid: ${inr(summary.vendorPaidTotal)} · Comm Rec: ${inr(summary.vendorCommissionReceived)}`} />
        </div>
      </section>

      {/* Visual Graphs */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Monthly Cash Collected (Revenue Inflow)">
          <BarChart
            data={monthlyRows.slice(-8).map((m) => ({
              label: m.label,
              value: m.revenueCollected,
            }))}
            color="#302039"
            emptyTitle="No monthly revenue data"
          />
        </Card>
        <Card title="Monthly Total Expenses (Function + Salaries + Other + Vendors)">
          <BarChart
            data={monthlyRows.slice(-8).map((m) => ({
              label: m.label,
              value: m.functionExpenses + m.salaryExpenses + m.otherExpenses + m.vendorPaid,
            }))}
            color="#DC2626"
            emptyTitle="No monthly expense data"
          />
        </Card>
        <Card title="Monthly Net Cash Profit Trend">
          <BarChart
            data={monthlyRows.slice(-8).map((m) => ({
              label: m.label,
              value: m.netCashPosition,
            }))}
            color="#16834A"
            emptyTitle="No profit trend data"
          />
        </Card>
        <Card title="Expense Category Mix (Function & Monthly)">
          <BarChart
            data={[...fnCategoryBreakdown, ...monthlyCategoryBreakdown].slice(0, 8)}
            color="#D6B875"
            emptyTitle="No expense categories recorded"
          />
        </Card>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2 print:hidden">
        <button type="button" onClick={() => setTab("monthly")} className={tab === "monthly" ? btn.royal : btn.secondary}>
          Monthly Profit Report
        </button>
        <button type="button" onClick={() => setTab("daily")} className={tab === "daily" ? btn.royal : btn.secondary}>
          Daily Profit Report
        </button>
        <button type="button" onClick={() => setTab("yearly")} className={tab === "yearly" ? btn.royal : btn.secondary}>
          Yearly Profit Report
        </button>
        <button type="button" onClick={() => setTab("events")} className={tab === "events" ? btn.royal : btn.secondary}>
          Event-wise Profit Report
        </button>
        <button type="button" onClick={() => setTab("categories")} className={tab === "categories" ? btn.royal : btn.secondary}>
          Expense Category Analysis
        </button>
        <button type="button" onClick={() => setTab("vendors")} className={tab === "vendors" ? btn.royal : btn.secondary}>
          Vendor Financial Report
        </button>
      </div>

      {/* Period Tables (Monthly / Daily / Yearly) */}
      {(tab === "monthly" || tab === "daily" || tab === "yearly") && (
        <Card title={`${tab[0].toUpperCase()}${tab.slice(1)} Profit Breakdown`} className="overflow-hidden !p-0">
          <div className={tableCls.wrap}>
            <table className={tableCls.table}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Period</th>
                  <th className={`${tableCls.th} text-right`}>Booking Value</th>
                  <th className={`${tableCls.th} text-right`}>Cash Collected</th>
                  <th className={`${tableCls.th} text-right`}>Function Exp</th>
                  <th className={`${tableCls.th} text-right`}>Salaries</th>
                  <th className={`${tableCls.th} text-right`}>Other Monthly</th>
                  <th className={`${tableCls.th} text-right`}>Vendor Paid</th>
                  <th className={`${tableCls.th} text-right`}>Comm. Rec</th>
                  <th className={`${tableCls.th} text-right`}>Net Cash Profit</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {activePeriodRows.map((r) => (
                  <tr key={r.key} className={tableCls.tr}>
                    <td className={`${tableCls.td} font-medium text-plum`}>{r.label}</td>
                    <td className={`${tableCls.td} money text-right`}>{inr(r.bookingValue)}</td>
                    <td className={`${tableCls.td} money text-right font-semibold text-emerald-700`}>{inr(r.revenueCollected)}</td>
                    <td className={`${tableCls.td} money text-right`}>{inr(r.functionExpenses)}</td>
                    <td className={`${tableCls.td} money text-right`}>{inr(r.salaryExpenses)}</td>
                    <td className={`${tableCls.td} money text-right`}>{inr(r.otherExpenses)}</td>
                    <td className={`${tableCls.td} money text-right`}>{inr(r.vendorPaid)}</td>
                    <td className={`${tableCls.td} money text-right text-royal`}>{inr(r.commissionReceived)}</td>
                    <td
                      className={`${tableCls.td} money text-right font-bold`}
                      style={{ color: r.netCashPosition >= 0 ? "#16834A" : "#DC2626" }}
                    >
                      {inr(r.netCashPosition)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Event-wise Profit Table */}
      {tab === "events" && (
        <Card title="Event-wise Profit Report" className="overflow-hidden !p-0">
          <div className={tableCls.wrap}>
            <table className={tableCls.table}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Booking ID</th>
                  <th className={tableCls.th}>Customer &amp; Event</th>
                  <th className={tableCls.th}>Date</th>
                  <th className={`${tableCls.th} text-right`}>Booking Value</th>
                  <th className={`${tableCls.th} text-right`}>Collected</th>
                  <th className={`${tableCls.th} text-right`}>Function Exp</th>
                  <th className={`${tableCls.th} text-right`}>Vendor Agreed</th>
                  <th className={`${tableCls.th} text-right`}>Comm. Earned</th>
                  <th className={`${tableCls.th} text-right`}>Net Cash</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {eventRows.map((r) => (
                  <tr key={r.bookingId} className={tableCls.tr}>
                    <td className={`${tableCls.td} font-semibold text-plum`}>
                      <Link href={`/admin/bookings/${r.bookingId}`} className="text-royal underline">
                        SMS{String(r.bookingNo).padStart(3, "0")}
                      </Link>
                    </td>
                    <td className={tableCls.td}>
                      <div className="font-medium text-plum">{r.customer}</div>
                      <div className="text-xs text-muted">{r.event}</div>
                    </td>
                    <td className={tableCls.td}>{fmtDate(r.date)}</td>
                    <td className={`${tableCls.td} money text-right`}>{inr(r.bookingValue)}</td>
                    <td className={`${tableCls.td} money text-right text-emerald-700`}>{inr(r.collected)}</td>
                    <td className={`${tableCls.td} money text-right`}>{inr(r.functionExpenses)}</td>
                    <td className={`${tableCls.td} money text-right`}>{inr(r.vendorAgreed)}</td>
                    <td className={`${tableCls.td} money text-right text-royal`}>{inr(r.commissionEarned)}</td>
                    <td
                      className={`${tableCls.td} money text-right font-bold`}
                      style={{ color: r.netCash >= 0 ? "#16834A" : "#DC2626" }}
                    >
                      {inr(r.netCash)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Expense Category Analysis */}
      {tab === "categories" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Function Expense Categories" className="overflow-hidden !p-0">
            <div className={tableCls.wrap}>
              <table className={tableCls.table}>
                <thead className={tableCls.thead}>
                  <tr>
                    <th className={tableCls.th}>Category</th>
                    <th className={`${tableCls.th} text-right`}>Total Amount</th>
                  </tr>
                </thead>
                <tbody className={tableCls.tbody}>
                  {fnCategoryBreakdown.map((c) => (
                    <tr key={c.label} className={tableCls.tr}>
                      <td className={`${tableCls.td} font-medium text-plum`}>{c.label}</td>
                      <td className={`${tableCls.td} money text-right font-semibold`}>{inr(c.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Salary & Other Monthly Categories" className="overflow-hidden !p-0">
            <div className={tableCls.wrap}>
              <table className={tableCls.table}>
                <thead className={tableCls.thead}>
                  <tr>
                    <th className={tableCls.th}>Category</th>
                    <th className={`${tableCls.th} text-right`}>Total Amount</th>
                  </tr>
                </thead>
                <tbody className={tableCls.tbody}>
                  {monthlyCategoryBreakdown.map((c) => (
                    <tr key={c.label} className={tableCls.tr}>
                      <td className={`${tableCls.td} font-medium text-plum`}>{c.label}</td>
                      <td className={`${tableCls.td} money text-right font-semibold`}>{inr(c.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Vendor Financial Report (NO Net Payable) */}
      {tab === "vendors" && (
        <Card title="Vendor Financial Summary (Agreed, Commission, Paid & Commission Received)" className="overflow-hidden !p-0">
          <div className={tableCls.wrap}>
            <table className={tableCls.table}>
              <thead className={tableCls.thead}>
                <tr>
                  <th className={tableCls.th}>Vendor</th>
                  <th className={tableCls.th}>Category</th>
                  <th className={`${tableCls.th} text-right`}>Bookings</th>
                  <th className={`${tableCls.th} text-right`}>Total Agreed Amount</th>
                  <th className={`${tableCls.th} text-right`}>Total Commission Amount</th>
                  <th className={`${tableCls.th} text-right`}>Total Amount Paid</th>
                  <th className={`${tableCls.th} text-right`}>Total Commission Received</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {vendorRows.map((v) => (
                  <tr key={v.id} className={tableCls.tr}>
                    <td className={`${tableCls.td} font-medium text-plum`}>
                      <Link href={`/admin/vendors/${v.id}`} className="text-royal underline">
                        {v.name}
                      </Link>
                    </td>
                    <td className={`${tableCls.td} capitalize`}>{v.category.replace("_", " ")}</td>
                    <td className={`${tableCls.td} text-right`}>{v.bookingsCount}</td>
                    <td className={`${tableCls.td} money text-right font-semibold`}>{inr(v.totalAgreed)}</td>
                    <td className={`${tableCls.td} money text-right text-royal`}>{inr(v.totalCommission)}</td>
                    <td className={`${tableCls.td} money text-right`}>{inr(v.totalPaid)}</td>
                    <td className={`${tableCls.td} money text-right text-emerald-700`}>{inr(v.commissionReceived)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
