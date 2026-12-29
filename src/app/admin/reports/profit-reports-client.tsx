"use client";

import { useState } from "react";
import { Download, Printer } from "lucide-react";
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

  function exportCsv() {
    const lines: string[] = [];
    if (tab === "events") {
      lines.push("Booking ID,Customer,Event,Date,Booking Value,Collected,Function Expenses,Vendor Agreed,Commission Earned,Net Cash");
      eventRows.forEach((r) => {
        lines.push(
          `SMS${String(r.bookingNo).padStart(3, "0")},"${r.customer}","${r.event}",${r.date},${r.bookingValue},${r.collected},${r.functionExpenses},${r.vendorAgreed},${r.commissionEarned},${r.netCash}`
        );
      });
    } else if (tab === "vendors") {
      lines.push("Vendor,Category,Bookings,Total Agreed Amount,Total Commission Amount,Total Amount Paid,Total Commission Received");
      vendorRows.forEach((v) => {
        lines.push(
          `"${v.name}","${v.category}",${v.bookingsCount},${v.totalAgreed},${v.totalCommission},${v.totalPaid},${v.commissionReceived}`
        );
      });
    } else {
      const source = tab === "daily" ? dailyRows : tab === "yearly" ? yearlyRows : monthlyRows;
      lines.push("Period,Booking Value,Customer Collections,Function Expenses,Salaries,Other Monthly,Vendor Paid,Commission Received,Net Cash Position");
      source.forEach((r) => {
        lines.push(
          `"${r.label}",${r.bookingValue},${r.revenueCollected},${r.functionExpenses},${r.salaryExpenses},${r.otherExpenses},${r.vendorPaid},${r.commissionReceived},${r.netCashPosition}`
        );
      });
    }

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sms-party-hall-${tab}-profit-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const activePeriodRows = tab === "daily" ? dailyRows : tab === "yearly" ? yearlyRows : monthlyRows;

  return (
    <div className="space-y-6">
      {/* A. Revenue & B. Expenses & C. Profit Summary */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-semibold text-plum">Profit &amp; Financial Position Summary</h2>
          <div className="flex gap-2 print:hidden">
            <button type="button" onClick={exportCsv} className={btn.secondary}>
              <Download className="h-4 w-4" /> Export Excel (CSV)
            </button>
            <button type="button" onClick={() => window.print()} className={btn.royal}>
              <Printer className="h-4 w-4" /> Print / PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Metric label="Confirmed Booking Value" value={inr(summary.confirmedBookingValue)} hint="Recognized value" />
          <Metric label="Customer Cash Collected" value={inr(summary.customerReceived)} hint="Actual receipts" />
          <Metric label="Outstanding Receivables" value={inr(summary.outstandingBalance)} hint="Customer pending" />
          <Metric
            label="Net Cash Position"
            value={inr(summary.netCashPosition)}
            hint="Collections + Comm Rec − Paid Outflows"
          />
          <Metric
            label="Accrual Operating Result"
            value={inr(summary.accrualOperatingResult)}
            hint="Booking Value + Comm − Incurred Costs"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric
            label="Function Expenses (Incurred)"
            value={inr(summary.functionExpensesIncurred)}
            hint={`Paid: ${inr(summary.functionExpensesPaid)}`}
          />
          <Metric
            label="Salary Expenses (Incurred)"
            value={inr(summary.salaryExpensesIncurred)}
            hint={`Paid: ${inr(summary.salaryExpensesPaid)}`}
          />
          <Metric
            label="Other Monthly Expenses"
            value={inr(summary.otherMonthlyIncurred)}
            hint={`Paid: ${inr(summary.otherMonthlyPaid)}`}
          />
          <Metric
            label="Vendor Settlements"
            value={inr(summary.vendorPaidTotal)}
            hint={`Agreed: ${inr(summary.vendorAgreedTotal)} · Comm Rec: ${inr(summary.vendorCommissionReceived)}`}
          />
        </div>
      </section>

      {/* Graphs */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Monthly Revenue vs Total Expenses">
          <BarChart
            data={monthlyRows.slice(-8).map((m) => ({
              label: m.label,
              value: m.revenueCollected,
            }))}
            color="#302039"
            emptyTitle="No monthly revenue data"
          />
        </Card>
        <Card title="Monthly Net Cash Profit Trend">
          <BarChart
            data={monthlyRows.slice(-8).map((m) => ({
              label: m.label,
              value: m.netCashPosition,
            }))}
            color="#D6B875"
            emptyTitle="No profit trend data"
          />
        </Card>
        <Card title="Function Expense Category Breakdown">
          <BarChart data={fnCategoryBreakdown} color="#50365F" emptyTitle="No function expenses recorded" />
        </Card>
        <Card title="Salary & Other Monthly Expense Breakdown">
          <BarChart data={monthlyCategoryBreakdown} color="#302039" emptyTitle="No salary or monthly expenses recorded" />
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
                  <th className={`${tableCls.th} text-right`}>Net Cash Position</th>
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
                    <td className={`${tableCls.td} font-semibold text-plum`}>SMS{String(r.bookingNo).padStart(3, "0")}</td>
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
                    <td className={`${tableCls.td} font-medium text-plum`}>{v.name}</td>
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
