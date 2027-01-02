import { isBankPaymentMode } from "./constants";

export type PaymentCollectionSummary = {
  grossBank: number;
  grossCash: number;
  grossTotal: number;
  bankRefunds: number;
  cashRefunds: number;
  totalRefunds: number;
  netBank: number;
  netCash: number;
  totalNet: number;
  byMode: Record<string, { gross: number; refund: number; net: number; count: number }>;
};

export function computePaymentCollectionSummary(
  payments: { kind: string; mode: string; amount: number | string }[],
): PaymentCollectionSummary {
  let grossBank = 0;
  let grossCash = 0;
  let bankRefunds = 0;
  let cashRefunds = 0;
  const byMode: Record<string, { gross: number; refund: number; net: number; count: number }> = {};

  for (const p of payments) {
    const amt = Number(p.amount || 0);
    const mode = p.mode || "other";
    const isBank = isBankPaymentMode(mode);
    const isRefund = p.kind === "refund";

    if (!byMode[mode]) byMode[mode] = { gross: 0, refund: 0, net: 0, count: 0 };
    byMode[mode].count += 1;

    if (isRefund) {
      byMode[mode].refund += amt;
      byMode[mode].net -= amt;
      if (isBank) bankRefunds += amt;
      else cashRefunds += amt;
    } else {
      byMode[mode].gross += amt;
      byMode[mode].net += amt;
      if (isBank) grossBank += amt;
      else grossCash += amt;
    }
  }

  const grossTotal = grossBank + grossCash;
  const totalRefunds = bankRefunds + cashRefunds;
  const netBank = grossBank - bankRefunds;
  const netCash = grossCash - cashRefunds;
  const totalNet = netBank + netCash;

  return {
    grossBank,
    grossCash,
    grossTotal,
    bankRefunds,
    cashRefunds,
    totalRefunds,
    netBank,
    netCash,
    totalNet,
    byMode,
  };
}

export type RawPaymentRow = {
  id: string;
  txn_no: number;
  booking_id: string;
  kind: string;
  amount: number;
  mode: string;
  txn_date: string;
  reference: string | null;
  recorded_by: string;
};

export type ConsolidatedPaymentRow = {
  booking_id: string;
  booking_no: number;
  txn_id: string;
  customer_name: string;
  event_date: string;
  booking_date: string;
  total_booking_amount: number;
  total_paid: number;
  balance: number;
  status: "Pending" | "Fully Paid" | "Overpaid (Admin Review)";
  latest_txn_date: string;
  advance_date: string | null;
  part_payment_dates: string[];
  full_payment_date: string | null;
  items: RawPaymentRow[];
};

export function buildConsolidatedPayments(
  bookings: {
    id: string;
    booking_no: number;
    start_at: string;
    created_at?: string | null;
    total_amount: number;
    customer_name: string;
  }[],
  payments: RawPaymentRow[],
): ConsolidatedPaymentRow[] {
  const byBooking = new Map<string, RawPaymentRow[]>();
  for (const p of payments) {
    const list = byBooking.get(p.booking_id);
    if (list) list.push(p);
    else byBooking.set(p.booking_id, [p]);
  }

  const rows: ConsolidatedPaymentRow[] = [];
  for (const b of bookings) {
    const items = (byBooking.get(b.id) ?? []).sort((a, c) => a.txn_no - c.txn_no);
    if (!items.length) continue;

    const totalPaid = items.reduce(
      (sum, p) => sum + (p.kind === "refund" ? -Number(p.amount) : Number(p.amount)),
      0,
    );
    const totalBooking = Number(b.total_amount);
    const balance = totalBooking - totalPaid;
    const status: ConsolidatedPaymentRow["status"] =
      balance > 0 ? "Pending" : balance === 0 ? "Fully Paid" : "Overpaid (Admin Review)";

    const firstTxnNo = items[0].txn_no;
    const latestDate = items.reduce((max, p) => (p.txn_date > max ? p.txn_date : max), items[0].txn_date);
    const advanceDate = items.find((p) => p.kind === "advance")?.txn_date ?? null;
    const partPaymentDates = items
      .filter((p) => p.kind === "subsequent" || p.kind === "adjustment")
      .map((p) => p.txn_date);
    const finalTxn = items.find((p) => p.kind === "final");
    const fullPaymentDate =
      finalTxn?.txn_date ?? (balance <= 0 ? latestDate : null);

    rows.push({
      booking_id: b.id,
      booking_no: b.booking_no,
      txn_id: `TXN-${firstTxnNo}`,
      customer_name: b.customer_name,
      event_date: b.start_at,
      booking_date: (b.created_at ?? b.start_at).slice(0, 10),
      total_booking_amount: totalBooking,
      total_paid: totalPaid,
      balance,
      status,
      latest_txn_date: latestDate,
      advance_date: advanceDate,
      part_payment_dates: partPaymentDates,
      full_payment_date: fullPaymentDate,
      items,
    });
  }

  return rows.sort((a, b) => b.latest_txn_date.localeCompare(a.latest_txn_date) || b.booking_no - a.booking_no);
}
