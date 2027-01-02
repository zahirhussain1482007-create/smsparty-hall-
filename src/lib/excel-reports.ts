import { isBankPaymentMode } from "./constants";

export type ReportPeriodMode = "month" | "custom" | "fy";

export type ReportRawBooking = {
  id: string;
  booking_no: number;
  event_category: string;
  start_at: string;
  created_at: string;
  total_amount: number;
  status: string;
  notes: string | null;
};

export type ReportRawPayment = {
  id: string;
  booking_id: string;
  kind: string;
  mode: string;
  amount: number;
  txn_date: string;
};

export type ReportRawExpense = {
  id: string;
  category_name: string;
  amount: number;
  payment_mode: string;
  payment_date: string;
  payment_status: string;
};

export type ReportRawCommission = {
  id: string;
  category: string;
  vendor_name: string;
  amount: number;
  mode: string;
  date: string;
};

export type ReportDataset = {
  bookings: ReportRawBooking[];
  payments: ReportRawPayment[];
  expenses: ReportRawExpense[];
  commissions: ReportRawCommission[];
};

export type DailyOrMonthlyRow = {
  dateLabel: string;
  bookingsCount: number;
  functionsHeld: number;
  totalAmount: number;
  totalExpense: number;
  cashInHand: number;
  bank: number;
};

export type AnnualSummary = {
  fyLabel: string;
  totalBookings: number;
  totalIncome: number;
  otherIncome: number;
  totalOverallExpense: number;
  availableCash: number;
  availableBank: number;
};

export type CashBankLine = {
  particulars: string;
  cash: number;
  bank: number;
};

export type ThreeReportsOutput = {
  periodLabel: string;
  fileSlug: string;
  fyLabel: string;
  prevFyLabel: string;
  report1Monthly: DailyOrMonthlyRow[];
  report1Yearly: DailyOrMonthlyRow[];
  report2PrevFy: AnnualSummary;
  report2SelectedFy: AnnualSummary;
  report3Income: CashBankLine[];
  report3Expense: CashBankLine[];
  incomeTotalCash: number;
  incomeTotalBank: number;
  incomeGrandTotal: number;
  expenseTotalCash: number;
  expenseTotalBank: number;
  expenseGrandTotal: number;
  investmentA: number;
  totalIncomeB: number;
  totalAB: number;
  totalExpenseC: number;
  balanceAmount: number;
};

export const INCOME_CATEGORIES = [
  "Total Bookings Income",
  "Catering Commission",
  "Decoration Commission",
  "Make Up Commission",
  "Photographer Commission",
  "DJ Team Commission",
  "Extra Room Charges",
  "Music System Charges",
  "Yagam 3rd Floor",
] as const;

export const EXPENSE_CATEGORIES = [
  "Cleaning Team",
  "Corporation Garbage",
  "Elevator Operator",
  "EB Bill Payment",
  "Manager Salary",
  "Manager Sunday Expense",
  "Corporation Tax",
  "Property Tax",
  "Water Tax",
  "Bank Charges",
  "Chit Fund Susee Finance",
  "Cooper Elevator",
  "Other Expenses",
  "Cancel Function Refunded",
  "Serial Light",
] as const;

function mapCommissionCategory(cat: string, vendorName: string): (typeof INCOME_CATEGORIES)[number] {
  const s = `${cat} ${vendorName}`.toLowerCase();
  if (/cater/.test(s)) return "Catering Commission";
  if (/decor/.test(s)) return "Decoration Commission";
  if (/make\s*up|makeup/.test(s)) return "Make Up Commission";
  if (/photo|video/.test(s)) return "Photographer Commission";
  if (/dj|sound/.test(s)) return "DJ Team Commission";
  if (/music/.test(s)) return "Music System Charges";
  return "Catering Commission";
}

function mapExpenseCategory(categoryName: string): (typeof EXPENSE_CATEGORIES)[number] {
  const s = categoryName.toLowerCase();
  if (/clean/.test(s)) return "Cleaning Team";
  if (/garbage/.test(s)) return "Corporation Garbage";
  if (/cooper/.test(s)) return "Cooper Elevator";
  if (/lift|elevator/.test(s)) return "Elevator Operator";
  if (/eb|electric/.test(s)) return "EB Bill Payment";
  if (/sunday|allowance/.test(s)) return "Manager Sunday Expense";
  if (/manager.*sal|salary/.test(s)) return "Manager Salary";
  if (/corp.*tax/.test(s)) return "Corporation Tax";
  if (/property.*tax/.test(s)) return "Property Tax";
  if (/water.*tax/.test(s)) return "Water Tax";
  if (/bank.*charge/.test(s)) return "Bank Charges";
  if (/chit|susee/.test(s)) return "Chit Fund Susee Finance";
  if (/serial|light/.test(s)) return "Serial Light";
  if (/refund/.test(s)) return "Cancel Function Refunded";
  return "Other Expenses";
}

export function getFyBounds(fyStartYear: number) {
  return {
    start: `${fyStartYear}-04-01`,
    end: `${fyStartYear + 1}-03-31`,
    label: `FY ${fyStartYear}-${String(fyStartYear + 1).slice(-2)} (Apr ${fyStartYear} – Mar ${fyStartYear + 1})`,
  };
}

function computeRangeRows(
  dataset: ReportDataset,
  startDate: string,
  endDate: string,
  groupBy: "day" | "month",
): DailyOrMonthlyRow[] {
  const map = new Map<string, DailyOrMonthlyRow>();
  const ensure = (key: string, label: string) => {
    if (!map.has(key)) {
      map.set(key, {
        dateLabel: label,
        bookingsCount: 0,
        functionsHeld: 0,
        totalAmount: 0,
        totalExpense: 0,
        cashInHand: 0,
        bank: 0,
      });
    }
    return map.get(key)!;
  };

  if (groupBy === "month") {
    const startY = Number(startDate.slice(0, 4));
    for (let i = 0; i < 12; i++) {
      const d = new Date(startY, 3 + i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
      ensure(key, label);
    }
  }

  for (const b of dataset.bookings) {
    const bDate = (b.created_at || b.start_at).slice(0, 10);
    if (bDate >= startDate && bDate <= endDate) {
      const key = groupBy === "day" ? bDate : bDate.slice(0, 7);
      const label =
        groupBy === "day"
          ? new Date(`${bDate}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
          : new Date(`${key}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
      ensure(key, label).bookingsCount += 1;
    }

    const evDate = b.start_at.slice(0, 10);
    if (b.status !== "cancelled" && evDate >= startDate && evDate <= endDate) {
      const key = groupBy === "day" ? evDate : evDate.slice(0, 7);
      const label =
        groupBy === "day"
          ? new Date(`${evDate}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
          : new Date(`${key}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
      ensure(key, label).functionsHeld += 1;
    }
  }

  for (const p of dataset.payments) {
    const d = p.txn_date.slice(0, 10);
    if (d < startDate || d > endDate) continue;
    const key = groupBy === "day" ? d : d.slice(0, 7);
    const label =
      groupBy === "day"
        ? new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
        : new Date(`${key}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
    const row = ensure(key, label);
    const isBank = isBankPaymentMode(p.mode);
    if (p.kind === "refund") {
      row.totalExpense += p.amount;
      if (isBank) row.bank -= p.amount;
      else row.cashInHand -= p.amount;
    } else {
      row.totalAmount += p.amount;
      if (isBank) row.bank += p.amount;
      else row.cashInHand += p.amount;
    }
  }

  for (const c of dataset.commissions) {
    const d = c.date.slice(0, 10);
    if (d < startDate || d > endDate) continue;
    const key = groupBy === "day" ? d : d.slice(0, 7);
    const label =
      groupBy === "day"
        ? new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
        : new Date(`${key}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
    const row = ensure(key, label);
    row.totalAmount += c.amount;
    if (isBankPaymentMode(c.mode)) row.bank += c.amount;
    else row.cashInHand += c.amount;
  }

  for (const e of dataset.expenses) {
    if (e.payment_status !== "paid") continue;
    const d = e.payment_date.slice(0, 10);
    if (d < startDate || d > endDate) continue;
    const key = groupBy === "day" ? d : d.slice(0, 7);
    const label =
      groupBy === "day"
        ? new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
        : new Date(`${key}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
    const row = ensure(key, label);
    row.totalExpense += e.amount;
    if (isBankPaymentMode(e.payment_mode)) row.bank -= e.amount;
    else row.cashInHand -= e.amount;
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, v]) => v);
}

function computeAnnualSummary(dataset: ReportDataset, fyStartYear: number): AnnualSummary {
  const bounds = getFyBounds(fyStartYear);
  const totalBookings = dataset.bookings.filter((b) => {
    const d = (b.created_at || b.start_at).slice(0, 10);
    return d >= bounds.start && d <= bounds.end;
  }).length;

  let bookingCash = 0;
  let bookingBank = 0;
  let refundCash = 0;
  let refundBank = 0;

  for (const p of dataset.payments) {
    const d = p.txn_date.slice(0, 10);
    if (d < bounds.start || d > bounds.end) continue;
    const isBank = isBankPaymentMode(p.mode);
    if (p.kind === "refund") {
      if (isBank) refundBank += p.amount;
      else refundCash += p.amount;
    } else {
      if (isBank) bookingBank += p.amount;
      else bookingCash += p.amount;
    }
  }

  let otherCash = 0;
  let otherBank = 0;
  for (const c of dataset.commissions) {
    const d = c.date.slice(0, 10);
    if (d < bounds.start || d > bounds.end) continue;
    if (isBankPaymentMode(c.mode)) otherBank += c.amount;
    else otherCash += c.amount;
  }

  let expCash = 0;
  let expBank = 0;
  for (const e of dataset.expenses) {
    if (e.payment_status !== "paid") continue;
    const d = e.payment_date.slice(0, 10);
    if (d < bounds.start || d > bounds.end) continue;
    if (isBankPaymentMode(e.payment_mode)) expBank += e.amount;
    else expCash += e.amount;
  }

  const totalIncome = bookingCash + bookingBank;
  const otherIncome = otherCash + otherBank;
  const totalOverallExpense = expCash + expBank + refundCash + refundBank;
  const availableCash = bookingCash + otherCash - expCash - refundCash;
  const availableBank = bookingBank + otherBank - expBank - refundBank;

  return {
    fyLabel: bounds.label,
    totalBookings,
    totalIncome,
    otherIncome,
    totalOverallExpense,
    availableCash,
    availableBank,
  };
}

export function buildThreeReportsData(
  dataset: ReportDataset,
  opts: {
    startDate: string;
    endDate: string;
    periodLabel: string;
    fileSlug: string;
    fyStartYear: number;
    investmentAmount?: number;
  },
): ThreeReportsOutput {
  const { startDate, endDate, periodLabel, fileSlug, fyStartYear, investmentAmount = 0 } = opts;
  const selectedFy = getFyBounds(fyStartYear);
  const prevFy = getFyBounds(fyStartYear - 1);

  const report1Monthly = computeRangeRows(dataset, startDate, endDate, "day");
  const report1Yearly = computeRangeRows(dataset, selectedFy.start, selectedFy.end, "month");
  const report2PrevFy = computeAnnualSummary(dataset, fyStartYear - 1);
  const report2SelectedFy = computeAnnualSummary(dataset, fyStartYear);

  // Report 3: Monthly Income & Expense for selected [startDate, endDate]
  const incomeMap = new Map<string, { cash: number; bank: number }>();
  for (const cat of INCOME_CATEGORIES) incomeMap.set(cat, { cash: 0, bank: 0 });

  for (const p of dataset.payments) {
    const d = p.txn_date.slice(0, 10);
    if (d < startDate || d > endDate || p.kind === "refund") continue;
    const cur = incomeMap.get("Total Bookings Income")!;
    if (isBankPaymentMode(p.mode)) cur.bank += p.amount;
    else cur.cash += p.amount;
  }

  for (const c of dataset.commissions) {
    const d = c.date.slice(0, 10);
    if (d < startDate || d > endDate) continue;
    const mapped = mapCommissionCategory(c.category, c.vendor_name);
    const cur = incomeMap.get(mapped)!;
    if (isBankPaymentMode(c.mode)) cur.bank += c.amount;
    else cur.cash += c.amount;
  }

  const report3Income: CashBankLine[] = INCOME_CATEGORIES.map((particulars) => ({
    particulars,
    cash: incomeMap.get(particulars)!.cash,
    bank: incomeMap.get(particulars)!.bank,
  }));

  const expenseMap = new Map<string, { cash: number; bank: number }>();
  for (const cat of EXPENSE_CATEGORIES) expenseMap.set(cat, { cash: 0, bank: 0 });

  for (const e of dataset.expenses) {
    if (e.payment_status !== "paid") continue;
    const d = e.payment_date.slice(0, 10);
    if (d < startDate || d > endDate) continue;
    const mapped = mapExpenseCategory(e.category_name);
    const cur = expenseMap.get(mapped)!;
    if (isBankPaymentMode(e.payment_mode)) cur.bank += e.amount;
    else cur.cash += e.amount;
  }

  for (const p of dataset.payments) {
    const d = p.txn_date.slice(0, 10);
    if (d < startDate || d > endDate || p.kind !== "refund") continue;
    const cur = expenseMap.get("Cancel Function Refunded")!;
    if (isBankPaymentMode(p.mode)) cur.bank += p.amount;
    else cur.cash += p.amount;
  }

  const report3Expense: CashBankLine[] = EXPENSE_CATEGORIES.map((particulars) => ({
    particulars,
    cash: expenseMap.get(particulars)!.cash,
    bank: expenseMap.get(particulars)!.bank,
  }));

  const incomeTotalCash = report3Income.reduce((s, r) => s + r.cash, 0);
  const incomeTotalBank = report3Income.reduce((s, r) => s + r.bank, 0);
  const incomeGrandTotal = incomeTotalCash + incomeTotalBank;

  const expenseTotalCash = report3Expense.reduce((s, r) => s + r.cash, 0);
  const expenseTotalBank = report3Expense.reduce((s, r) => s + r.bank, 0);
  const expenseGrandTotal = expenseTotalCash + expenseTotalBank;

  const totalAB = investmentAmount + incomeGrandTotal;
  const balanceAmount = totalAB - expenseGrandTotal;

  return {
    periodLabel,
    fileSlug,
    fyLabel: selectedFy.label,
    prevFyLabel: prevFy.label,
    report1Monthly,
    report1Yearly,
    report2PrevFy,
    report2SelectedFy,
    report3Income,
    report3Expense,
    incomeTotalCash,
    incomeTotalBank,
    incomeGrandTotal,
    expenseTotalCash,
    expenseTotalBank,
    expenseGrandTotal,
    investmentA: investmentAmount,
    totalIncomeB: incomeGrandTotal,
    totalAB,
    totalExpenseC: expenseGrandTotal,
    balanceAmount,
  };
}

function xmlEsc(v: string | number): string {
  return String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cellStr(val: string | number, style = "cell"): string {
  return `<Cell ss:StyleID="${style}"><Data ss:Type="String">${xmlEsc(val)}</Data></Cell>`;
}

function cellNum(val: number, style = "money"): string {
  return `<Cell ss:StyleID="${style}"><Data ss:Type="Number">${Number(val || 0)}</Data></Cell>`;
}

export function generateThreeSheetExcelXml(r: ThreeReportsOutput): string {
  // Worksheet 1: Monthly Wise Details & Yearly Wise Details
  const ws1MonthlyRows = r.report1Monthly
    .map(
      (row) => `<Row ss:Height="20">
        ${cellStr(row.dateLabel)}
        ${cellNum(row.bookingsCount, "num")}
        ${cellNum(row.functionsHeld, "num")}
        ${cellNum(row.totalAmount)}
        ${cellNum(row.totalExpense)}
        ${cellNum(row.cashInHand)}
        ${cellNum(row.bank)}
      </Row>`,
    )
    .join("");

  const ws1YearlyRows = r.report1Yearly
    .map(
      (row) => `<Row ss:Height="20">
        ${cellStr(row.dateLabel)}
        ${cellNum(row.bookingsCount, "num")}
        ${cellNum(row.functionsHeld, "num")}
        ${cellNum(row.totalAmount)}
        ${cellNum(row.totalExpense)}
        ${cellNum(row.cashInHand)}
        ${cellNum(row.bank)}
      </Row>`,
    )
    .join("");

  const ws1 = `<Worksheet ss:Name="Monthly &amp; Yearly Details">
    <Table>
      <Column ss:Width="140"/><Column ss:Width="110"/><Column ss:Width="120"/><Column ss:Width="120"/><Column ss:Width="120"/><Column ss:Width="120"/><Column ss:Width="120"/>
      <Row ss:Height="24"><Cell ss:MergeAcross="6" ss:StyleID="title"><Data ss:Type="String">S.M.S PARTY HALL — MONTHLY WISE DETAILS (${xmlEsc(r.periodLabel)})</Data></Cell></Row>
      <Row ss:Height="22">${["Date", "No. of Bookings", "No. of Function Held", "Total Amount", "Total Expense", "Cash in Hand", "Bank"].map((h) => cellStr(h, "hdr")).join("")}</Row>
      ${ws1MonthlyRows || `<Row ss:Height="20"><Cell ss:MergeAcross="6" ss:StyleID="cell"><Data ss:Type="String">No records in selected period</Data></Cell></Row>`}
      <Row ss:Height="16"/>
      <Row ss:Height="24"><Cell ss:MergeAcross="6" ss:StyleID="title"><Data ss:Type="String">YEARLY WISE DETAILS (${xmlEsc(r.fyLabel)})</Data></Cell></Row>
      <Row ss:Height="22">${["Date", "No. of Bookings", "No. of Function Held", "Total Amount", "Total Expense", "Cash in Hand", "Bank"].map((h) => cellStr(h, "hdr")).join("")}</Row>
      ${ws1YearlyRows}
    </Table>
  </Worksheet>`;

  // Worksheet 2: Annual Income & Expense
  const annualRows: [string, number, number, string][] = [
    ["Total No of Bookings", r.report2PrevFy.totalBookings, r.report2SelectedFy.totalBookings, "num"],
    ["Total Income", r.report2PrevFy.totalIncome, r.report2SelectedFy.totalIncome, "money"],
    ["Other Income", r.report2PrevFy.otherIncome, r.report2SelectedFy.otherIncome, "money"],
    ["Total Overall Expense", r.report2PrevFy.totalOverallExpense, r.report2SelectedFy.totalOverallExpense, "money"],
    ["Available Cash in Hand", r.report2PrevFy.availableCash, r.report2SelectedFy.availableCash, "money"],
    ["Available Cash in Bank", r.report2PrevFy.availableBank, r.report2SelectedFy.availableBank, "money"],
  ];

  const ws2 = `<Worksheet ss:Name="Annual Income &amp; Expense">
    <Table>
      <Column ss:Width="180"/><Column ss:Width="140"/><Column ss:Width="25"/><Column ss:Width="180"/><Column ss:Width="140"/>
      <Row ss:Height="24">
        <Cell ss:MergeAcross="1" ss:StyleID="title"><Data ss:Type="String">${xmlEsc(r.prevFyLabel)}</Data></Cell>
        <Cell/>
        <Cell ss:MergeAcross="1" ss:StyleID="title"><Data ss:Type="String">${xmlEsc(r.fyLabel)}</Data></Cell>
      </Row>
      <Row ss:Height="22">
        ${cellStr("Particulars", "hdr")}${cellStr("Details", "hdr")}
        <Cell/>
        ${cellStr("Particulars", "hdr")}${cellStr("Details", "hdr")}
      </Row>
      ${annualRows
        .map(
          ([label, prevVal, curVal, st]) => `<Row ss:Height="21">
            ${cellStr(label, "boldcell")}${cellNum(prevVal, st)}
            <Cell/>
            ${cellStr(label, "boldcell")}${cellNum(curVal, st)}
          </Row>`,
        )
        .join("")}
    </Table>
  </Worksheet>`;

  // Worksheet 3: Monthly Income & Expense + Yellow Investment Summary
  const maxLines = Math.max(r.report3Income.length + 2, r.report3Expense.length + 2);
  const invSummary: [string, number][] = [
    ["Investment (A)", r.investmentA],
    ["Total Income (B)", r.totalIncomeB],
    ["Total (A + B)", r.totalAB],
    ["Total Expense (C)", r.totalExpenseC],
    ["Balance Amount (+)", r.balanceAmount],
  ];

  let ws3Rows = "";
  for (let i = 0; i < maxLines; i++) {
    let incCells = `<Cell/><Cell/><Cell/>`;
    if (i < r.report3Income.length) {
      const inc = r.report3Income[i];
      incCells = `${cellStr(inc.particulars)}${cellNum(inc.cash)}${cellNum(inc.bank)}`;
    } else if (i === r.report3Income.length) {
      incCells = `${cellStr("Total", "total")}${cellNum(r.incomeTotalCash, "totalmoney")}${cellNum(r.incomeTotalBank, "totalmoney")}`;
    } else if (i === r.report3Income.length + 1) {
      incCells = `${cellStr("Total Amount (Cash + Bank)", "total")}<Cell ss:MergeAcross="1" ss:StyleID="totalmoney"><Data ss:Type="Number">${r.incomeGrandTotal}</Data></Cell>`;
    }

    let expCells = `<Cell/><Cell/><Cell/>`;
    if (i < r.report3Expense.length) {
      const exp = r.report3Expense[i];
      expCells = `${cellStr(exp.particulars)}${cellNum(exp.cash)}${cellNum(exp.bank)}`;
    } else if (i === r.report3Expense.length) {
      expCells = `${cellStr("Total", "total")}${cellNum(r.expenseTotalCash, "totalmoney")}${cellNum(r.expenseTotalBank, "totalmoney")}`;
    } else if (i === r.report3Expense.length + 1) {
      expCells = `${cellStr("Total Amount (Cash + Bank)", "total")}<Cell ss:MergeAcross="1" ss:StyleID="totalmoney"><Data ss:Type="Number">${r.expenseGrandTotal}</Data></Cell>`;
    }

    let sumCells = "";
    if (i < invSummary.length) {
      sumCells = `<Cell/>${cellStr(invSummary[i][0], "yellow")}${cellNum(invSummary[i][1], "yellowmoney")}`;
    }

    ws3Rows += `<Row ss:Height="20">${incCells}<Cell/>${expCells}${sumCells}</Row>`;
  }

  const ws3 = `<Worksheet ss:Name="Monthly Income &amp; Expense">
    <Table>
      <Column ss:Width="170"/><Column ss:Width="105"/><Column ss:Width="105"/><Column ss:Width="20"/>
      <Column ss:Width="170"/><Column ss:Width="105"/><Column ss:Width="105"/><Column ss:Width="20"/>
      <Column ss:Width="150"/><Column ss:Width="120"/>
      <Row ss:Height="24">
        <Cell ss:MergeAcross="2" ss:StyleID="title"><Data ss:Type="String">MONTHLY INCOME (${xmlEsc(r.periodLabel)})</Data></Cell>
        <Cell/>
        <Cell ss:MergeAcross="2" ss:StyleID="title"><Data ss:Type="String">MONTHLY EXPENSE (${xmlEsc(r.periodLabel)})</Data></Cell>
        <Cell/>
        <Cell ss:MergeAcross="1" ss:StyleID="yellowhdr"><Data ss:Type="String">INVESTMENT &amp; FINANCIAL SUMMARY</Data></Cell>
      </Row>
      <Row ss:Height="22">
        ${cellStr("Particulars", "hdr")}${cellStr("Cash", "hdr")}${cellStr("Bank", "hdr")}<Cell/>
        ${cellStr("Particulars", "hdr")}${cellStr("Cash", "hdr")}${cellStr("Bank", "hdr")}<Cell/>
        ${cellStr("Summary", "yellowhdr")}${cellStr("Amount", "yellowhdr")}
      </Row>
      ${ws3Rows}
    </Table>
  </Worksheet>`;

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="title"><Font ss:Bold="1" ss:Size="11" ss:Color="#FFFFFF"/><Interior ss:Color="#302039" ss:Pattern="Solid"/><Alignment ss:Horizontal="Center" ss:Vertical="Center"/></Style>
    <Style ss:ID="hdr"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#50365F" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/></Borders><Alignment ss:Vertical="Center"/></Style>
    <Style ss:ID="cell"><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/></Borders><Alignment ss:Vertical="Center"/></Style>
    <Style ss:ID="boldcell"><Font ss:Bold="1"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/></Borders><Alignment ss:Vertical="Center"/></Style>
    <Style ss:ID="num"><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/></Borders><Alignment ss:Horizontal="Right" ss:Vertical="Center"/></Style>
    <Style ss:ID="money"><NumberFormat ss:Format="&#8377;#,##0"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D1D5DB"/></Borders><Alignment ss:Horizontal="Right" ss:Vertical="Center"/></Style>
    <Style ss:ID="total"><Font ss:Bold="1"/><Interior ss:Color="#F7F4EF" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/></Borders><Alignment ss:Vertical="Center"/></Style>
    <Style ss:ID="totalmoney"><Font ss:Bold="1"/><NumberFormat ss:Format="&#8377;#,##0"/><Interior ss:Color="#F7F4EF" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/></Borders><Alignment ss:Horizontal="Right" ss:Vertical="Center"/></Style>
    <Style ss:ID="yellowhdr"><Font ss:Bold="1" ss:Color="#302039"/><Interior ss:Color="#FDE047" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/></Borders><Alignment ss:Horizontal="Center" ss:Vertical="Center"/></Style>
    <Style ss:ID="yellow"><Font ss:Bold="1"/><Interior ss:Color="#FEF08A" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/></Borders><Alignment ss:Vertical="Center"/></Style>
    <Style ss:ID="yellowmoney"><Font ss:Bold="1"/><NumberFormat ss:Format="&#8377;#,##0"/><Interior ss:Color="#FEF08A" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/></Borders><Alignment ss:Horizontal="Right" ss:Vertical="Center"/></Style>
  </Styles>
  ${ws1}
  ${ws2}
  ${ws3}
</Workbook>`;
}
