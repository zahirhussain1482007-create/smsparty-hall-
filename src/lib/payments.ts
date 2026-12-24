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
  total_booking_amount: number;
  total_paid: number;
  balance: number;
  status: "Pending" | "Fully Paid" | "Overpaid (Admin Review)";
  latest_txn_date: string;
  items: RawPaymentRow[];
};

export function buildConsolidatedPayments(
  bookings: {
    id: string;
    booking_no: number;
    start_at: string;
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

    rows.push({
      booking_id: b.id,
      booking_no: b.booking_no,
      txn_id: `TXN-${firstTxnNo}`,
      customer_name: b.customer_name,
      event_date: b.start_at,
      total_booking_amount: totalBooking,
      total_paid: totalPaid,
      balance,
      status,
      latest_txn_date: latestDate,
      items,
    });
  }

  return rows.sort((a, b) => b.latest_txn_date.localeCompare(a.latest_txn_date) || b.booking_no - a.booking_no);
}
