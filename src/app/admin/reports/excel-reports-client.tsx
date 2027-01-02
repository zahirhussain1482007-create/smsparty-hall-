"use client";

import { useMemo, useState } from "react";
import { FileSpreadsheet, Printer } from "lucide-react";
import { Card, EmptyState, btn, inputCls, inr, tableCls } from "@/components/ui";
import {
  buildThreeReportsData,
  generateThreeSheetExcelXml,
  type ReportDataset,
  type ReportPeriodMode,
} from "@/lib/excel-reports";

function monthStr(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function lastDayOfMonth(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return `${ym}-${String(last).padStart(2, "0")}`;
}

function defaultFyStartYear(d: Date) {
  return d.getMonth() + 1 >= 4 ? d.getFullYear() : d.getFullYear() - 1;
}

export function ExcelReportsClient({ dataset }: { dataset: ReportDataset }) {
  const now = useMemo(() => new Date(), []);
  const [activeReport, setActiveReport] = useState<1 | 2 | 3>(1);
  const [periodMode, setPeriodMode] = useState<ReportPeriodMode>("month");
  const [singleMonth, setSingleMonth] = useState(() => monthStr(now));
  const [customStartMonth, setCustomStartMonth] = useState(() => `${defaultFyStartYear(now)}-04`);
  const [customEndMonth, setCustomEndMonth] = useState(() => monthStr(now));
  const [fyStartYear, setFyStartYear] = useState(() => defaultFyStartYear(now));
  const [investmentInput, setInvestmentInput] = useState<string>("0");

  const periodConfig = useMemo(() => {
    if (periodMode === "month") {
      const [y, m] = singleMonth.split("-").map(Number);
      const fy = m >= 4 ? y : y - 1;
      const label = new Date(`${singleMonth}-01T00:00:00`).toLocaleDateString("en-IN", {
        month: "long",
        year: "numeric",
      });
      return {
        startDate: `${singleMonth}-01`,
        endDate: lastDayOfMonth(singleMonth),
        periodLabel: label,
        fileSlug: singleMonth,
        fyStartYear: fy,
      };
    }
    if (periodMode === "custom") {
      const a = customStartMonth <= customEndMonth ? customStartMonth : customEndMonth;
      const b = customStartMonth <= customEndMonth ? customEndMonth : customStartMonth;
      const [y, m] = b.split("-").map(Number);
      const fy = m >= 4 ? y : y - 1;
      const la = new Date(`${a}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
      const lb = new Date(`${b}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
      return {
        startDate: `${a}-01`,
        endDate: lastDayOfMonth(b),
        periodLabel: `${la} to ${lb}`,
        fileSlug: `${a}_to_${b}`,
        fyStartYear: fy,
      };
    }
    return {
      startDate: `${fyStartYear}-04-01`,
      endDate: `${fyStartYear + 1}-03-31`,
      periodLabel: `FY ${fyStartYear}-${String(fyStartYear + 1).slice(-2)} (Apr ${fyStartYear} – Mar ${fyStartYear + 1})`,
      fileSlug: `FY-${fyStartYear}-${String(fyStartYear + 1).slice(-2)}`,
      fyStartYear,
    };
  }, [periodMode, singleMonth, customStartMonth, customEndMonth, fyStartYear]);

  const reports = useMemo(
    () =>
      buildThreeReportsData(dataset, {
        ...periodConfig,
        investmentAmount: Math.max(0, Number(investmentInput) || 0),
      }),
    [dataset, periodConfig, investmentInput],
  );

  function handleDownloadExcel() {
    const xml = generateThreeSheetExcelXml(reports);
    const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `SMS-Party-Hall-Reports-${reports.fileSlug}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const currentYear = now.getFullYear();
  const fyOptions = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1];

  return (
    <div className="space-y-6">
      {/* Compact Date / Financial Year Selection & Excel Download */}
      <Card className="space-y-4 p-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["month", "Individual Month"],
                ["custom", "Custom Month Selection"],
                ["fy", "Full Financial Year (Apr–Mar)"],
              ] as [ReportPeriodMode, string][]
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPeriodMode(mode)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  periodMode === mode
                    ? "bg-[#302039] text-white"
                    : "border border-champagne/60 bg-ivory/70 text-plum hover:bg-champagne/30"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleDownloadExcel} className={btn.primary}>
              <FileSpreadsheet className="h-4 w-4" />
              Download Excel (3 Sheets)
            </button>
            <button type="button" onClick={() => window.print()} className={btn.royal}>
              <Printer className="h-4 w-4" />
              Print / PDF
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          {periodMode === "month" && (
            <div>
              <label className="mb-1 block text-xs text-muted">Select Month</label>
              <input
                type="month"
                value={singleMonth}
                onChange={(e) => setSingleMonth(e.target.value)}
                className={inputCls}
              />
            </div>
          )}

          {periodMode === "custom" && (
            <>
              <div>
                <label className="mb-1 block text-xs text-muted">From Month</label>
                <input
                  type="month"
                  value={customStartMonth}
                  onChange={(e) => setCustomStartMonth(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted">To Month</label>
                <input
                  type="month"
                  value={customEndMonth}
                  onChange={(e) => setCustomEndMonth(e.target.value)}
                  className={inputCls}
                />
              </div>
            </>
          )}

          {periodMode === "fy" && (
            <div>
              <label className="mb-1 block text-xs text-muted">Financial Year (April – March)</label>
              <select
                value={fyStartYear}
                onChange={(e) => setFyStartYear(Number(e.target.value))}
                className={inputCls}
              >
                {fyOptions.map((y) => (
                  <option key={y} value={y}>
                    April {y} to March {y + 1}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs text-muted">Investment (A) ₹</label>
            <input
              type="number"
              min="0"
              value={investmentInput}
              onChange={(e) => setInvestmentInput(e.target.value)}
              className={`${inputCls} w-36`}
            />
          </div>

          <div className="ml-auto text-right text-xs text-muted">
            Selected Period: <b className="text-plum">{reports.periodLabel}</b>
          </div>
        </div>
      </Card>

      {/* ONLY 3 Report Options */}
      <div className="flex flex-wrap gap-2 print:hidden">
        {(
          [
            [1, "1. Monthly Wise Details & Yearly Wise Details"],
            [2, "2. Annual Income & Expense"],
            [3, "3. Monthly Income & Expense"],
          ] as [1 | 2 | 3, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveReport(id)}
            className={activeReport === id ? btn.royal : btn.secondary}
          >
            {label}
          </button>
        ))}
      </div>

      {/* REPORT 1: MONTHLY WISE DETAILS & YEARLY WISE DETAILS */}
      {activeReport === 1 && (
        <div className="space-y-6">
          <Card title={`Monthly Wise Details — ${reports.periodLabel}`} className="overflow-hidden !p-0">
            {!reports.report1Monthly.length ? (
              <div className="p-6">
                <EmptyState title="No daily records in selected period" hint="Select another month or financial year above." />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className={`${tableCls.table} min-w-[820px]`}>
                  <thead className="bg-[#302039] text-xs uppercase tracking-wider text-white">
                    <tr>
                      <th className={tableCls.th}>Date</th>
                      <th className={`${tableCls.th} text-right`}>No. of Bookings</th>
                      <th className={`${tableCls.th} text-right`}>No. of Function Held</th>
                      <th className={`${tableCls.th} text-right`}>Total Amount</th>
                      <th className={`${tableCls.th} text-right`}>Total Expense</th>
                      <th className={`${tableCls.th} text-right`}>Cash in Hand</th>
                      <th className={`${tableCls.th} text-right`}>Bank</th>
                    </tr>
                  </thead>
                  <tbody className={tableCls.tbody}>
                    {reports.report1Monthly.map((row) => (
                      <tr key={row.dateLabel} className={tableCls.tr}>
                        <td className={`${tableCls.td} font-medium text-plum`}>{row.dateLabel}</td>
                        <td className={`${tableCls.td} text-right`}>{row.bookingsCount}</td>
                        <td className={`${tableCls.td} text-right`}>{row.functionsHeld}</td>
                        <td className={`${tableCls.td} money text-right font-semibold`}>{inr(row.totalAmount)}</td>
                        <td className={`${tableCls.td} money text-right text-red-600`}>{inr(row.totalExpense)}</td>
                        <td className={`${tableCls.td} money text-right font-semibold text-plum`}>{inr(row.cashInHand)}</td>
                        <td className={`${tableCls.td} money text-right font-semibold text-royal`}>{inr(row.bank)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title={`Yearly Wise Details — ${reports.fyLabel}`} className="overflow-hidden !p-0">
            <div className="overflow-x-auto">
              <table className={`${tableCls.table} min-w-[820px]`}>
                <thead className="bg-[#302039] text-xs uppercase tracking-wider text-white">
                  <tr>
                    <th className={tableCls.th}>Date</th>
                    <th className={`${tableCls.th} text-right`}>No. of Bookings</th>
                    <th className={`${tableCls.th} text-right`}>No. of Function Held</th>
                    <th className={`${tableCls.th} text-right`}>Total Amount</th>
                    <th className={`${tableCls.th} text-right`}>Total Expense</th>
                    <th className={`${tableCls.th} text-right`}>Cash in Hand</th>
                    <th className={`${tableCls.th} text-right`}>Bank</th>
                  </tr>
                </thead>
                <tbody className={tableCls.tbody}>
                  {reports.report1Yearly.map((row) => (
                    <tr key={row.dateLabel} className={tableCls.tr}>
                      <td className={`${tableCls.td} font-medium text-plum`}>{row.dateLabel}</td>
                      <td className={`${tableCls.td} text-right`}>{row.bookingsCount}</td>
                      <td className={`${tableCls.td} text-right`}>{row.functionsHeld}</td>
                      <td className={`${tableCls.td} money text-right font-semibold`}>{inr(row.totalAmount)}</td>
                      <td className={`${tableCls.td} money text-right text-red-600`}>{inr(row.totalExpense)}</td>
                      <td className={`${tableCls.td} money text-right font-semibold text-plum`}>{inr(row.cashInHand)}</td>
                      <td className={`${tableCls.td} money text-right font-semibold text-royal`}>{inr(row.bank)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* REPORT 2: ANNUAL INCOME AND EXPENSE */}
      {activeReport === 2 && (
        <div className="grid gap-6 lg:grid-cols-2">
          {[
            { heading: `Previous Financial Year — ${reports.report2PrevFy.fyLabel}`, s: reports.report2PrevFy },
            { heading: `Selected Financial Year — ${reports.report2SelectedFy.fyLabel}`, s: reports.report2SelectedFy },
          ].map(({ heading, s }) => (
            <Card key={heading} title={heading} className="overflow-hidden !p-0">
              <table className={tableCls.table}>
                <thead className="bg-[#302039] text-xs uppercase tracking-wider text-white">
                  <tr>
                    <th className={tableCls.th}>Particulars</th>
                    <th className={`${tableCls.th} text-right`}>Details</th>
                  </tr>
                </thead>
                <tbody className={tableCls.tbody}>
                  <tr className={tableCls.tr}>
                    <td className={`${tableCls.td} font-medium text-plum`}>Total No of Bookings</td>
                    <td className={`${tableCls.td} text-right font-bold text-plum`}>{s.totalBookings}</td>
                  </tr>
                  <tr className={tableCls.tr}>
                    <td className={`${tableCls.td} font-medium text-plum`}>Total Income</td>
                    <td className={`${tableCls.td} money text-right font-bold text-emerald-700`}>{inr(s.totalIncome)}</td>
                  </tr>
                  <tr className={tableCls.tr}>
                    <td className={`${tableCls.td} font-medium text-plum`}>Other Income</td>
                    <td className={`${tableCls.td} money text-right font-bold text-plum`}>{inr(s.otherIncome)}</td>
                  </tr>
                  <tr className={tableCls.tr}>
                    <td className={`${tableCls.td} font-medium text-plum`}>Total Overall Expense</td>
                    <td className={`${tableCls.td} money text-right font-bold text-red-600`}>{inr(s.totalOverallExpense)}</td>
                  </tr>
                  <tr className={tableCls.tr}>
                    <td className={`${tableCls.td} font-medium text-plum`}>Available Cash in Hand</td>
                    <td className={`${tableCls.td} money text-right font-bold text-plum`}>{inr(s.availableCash)}</td>
                  </tr>
                  <tr className={tableCls.tr}>
                    <td className={`${tableCls.td} font-medium text-plum`}>Available Cash in Bank</td>
                    <td className={`${tableCls.td} money text-right font-bold text-royal`}>{inr(s.availableBank)}</td>
                  </tr>
                </tbody>
              </table>
            </Card>
          ))}
        </div>
      )}

      {/* REPORT 3: MONTHLY INCOME & EXPENSE */}
      {activeReport === 3 && (
        <div className="grid gap-6 xl:grid-cols-12">
          {/* A. Monthly Income */}
          <Card title={`A. Monthly Income — ${reports.periodLabel}`} className="overflow-hidden !p-0 xl:col-span-4">
            <table className={tableCls.table}>
              <thead className="bg-[#302039] text-xs uppercase tracking-wider text-white">
                <tr>
                  <th className={tableCls.th}>Particulars</th>
                  <th className={`${tableCls.th} text-right`}>Cash</th>
                  <th className={`${tableCls.th} text-right`}>Bank</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {reports.report3Income.map((row) => (
                  <tr key={row.particulars} className={tableCls.tr}>
                    <td className={`${tableCls.td} text-xs font-medium text-plum`}>{row.particulars}</td>
                    <td className={`${tableCls.td} money text-right text-xs`}>{inr(row.cash)}</td>
                    <td className={`${tableCls.td} money text-right text-xs`}>{inr(row.bank)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-champagne bg-ivory font-bold">
                  <td className={`${tableCls.td} text-plum`}>Total</td>
                  <td className={`${tableCls.td} money text-right text-plum`}>{inr(reports.incomeTotalCash)}</td>
                  <td className={`${tableCls.td} money text-right text-royal`}>{inr(reports.incomeTotalBank)}</td>
                </tr>
                <tr className="bg-[#E9E2ED]/60 font-bold">
                  <td className={`${tableCls.td} text-plum`}>Total Amount (Cash + Bank)</td>
                  <td colSpan={2} className={`${tableCls.td} money text-right text-emerald-700`}>
                    {inr(reports.incomeGrandTotal)}
                  </td>
                </tr>
              </tbody>
            </table>
          </Card>

          {/* B. Monthly Expense */}
          <Card title={`B. Monthly Expense — ${reports.periodLabel}`} className="overflow-hidden !p-0 xl:col-span-5">
            <table className={tableCls.table}>
              <thead className="bg-[#302039] text-xs uppercase tracking-wider text-white">
                <tr>
                  <th className={tableCls.th}>Particulars</th>
                  <th className={`${tableCls.th} text-right`}>Cash</th>
                  <th className={`${tableCls.th} text-right`}>Bank</th>
                </tr>
              </thead>
              <tbody className={tableCls.tbody}>
                {reports.report3Expense.map((row) => (
                  <tr key={row.particulars} className={tableCls.tr}>
                    <td className={`${tableCls.td} text-xs font-medium text-plum`}>{row.particulars}</td>
                    <td className={`${tableCls.td} money text-right text-xs`}>{inr(row.cash)}</td>
                    <td className={`${tableCls.td} money text-right text-xs`}>{inr(row.bank)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-champagne bg-ivory font-bold">
                  <td className={`${tableCls.td} text-plum`}>Total</td>
                  <td className={`${tableCls.td} money text-right text-red-700`}>{inr(reports.expenseTotalCash)}</td>
                  <td className={`${tableCls.td} money text-right text-red-700`}>{inr(reports.expenseTotalBank)}</td>
                </tr>
                <tr className="bg-[#E9E2ED]/60 font-bold">
                  <td className={`${tableCls.td} text-plum`}>Total Amount (Cash + Bank)</td>
                  <td colSpan={2} className={`${tableCls.td} money text-right text-red-700`}>
                    {inr(reports.expenseGrandTotal)}
                  </td>
                </tr>
              </tbody>
            </table>
          </Card>

          {/* C. Investment and Financial Summary (Yellow Highlighted) */}
          <div className="xl:col-span-3">
            <div className="overflow-hidden rounded-xl border-2 border-amber-400 bg-[#FEF08A] shadow-sm">
              <header className="border-b border-amber-400 bg-[#FDE047] px-4 py-3">
                <h3 className="font-heading text-sm font-bold uppercase tracking-wide text-[#302039]">
                  C. Investment &amp; Financial Summary
                </h3>
              </header>
              <dl className="divide-y divide-amber-300/80 text-sm">
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="font-semibold text-[#302039]">Investment (A)</dt>
                  <dd className="money font-bold text-[#302039]">{inr(reports.investmentA)}</dd>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="font-semibold text-[#302039]">Total Income (B)</dt>
                  <dd className="money font-bold text-emerald-800">{inr(reports.totalIncomeB)}</dd>
                </div>
                <div className="flex items-center justify-between bg-[#FDE047]/60 px-4 py-3">
                  <dt className="font-bold text-[#302039]">Total (A + B)</dt>
                  <dd className="money font-bold text-[#302039]">{inr(reports.totalAB)}</dd>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="font-semibold text-[#302039]">Total Expense (C)</dt>
                  <dd className="money font-bold text-red-700">{inr(reports.totalExpenseC)}</dd>
                </div>
                <div className="flex items-center justify-between bg-[#FDE047] px-4 py-3.5 text-base">
                  <dt className="font-bold text-[#302039]">Balance Amount (+)</dt>
                  <dd className={`money font-extrabold ${reports.balanceAmount >= 0 ? "text-emerald-900" : "text-red-800"}`}>
                    {inr(reports.balanceAmount)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
