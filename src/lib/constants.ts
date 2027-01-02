export const ENQUIRY_STATUSES = [
  "new", "visited", "follow_up", "interested", "negotiation", "converted", "lost", "cancelled",
] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const STATUS_LABEL: Record<EnquiryStatus, string> = {
  new: "New", visited: "Visited", follow_up: "Follow-up", interested: "Interested",
  negotiation: "Negotiation", converted: "Confirmed", lost: "Lost", cancelled: "Cancelled",
};

export const STATUS_STYLE: Record<EnquiryStatus, string> = {
  new: "bg-royal/10 text-royal",
  visited: "bg-champagne/40 text-plum",
  follow_up: "bg-gold/30 text-plum",
  interested: "bg-royal/15 text-royal",
  negotiation: "bg-champagne/60 text-plum",
  converted: "bg-success/15 text-success",
  lost: "bg-danger/10 text-danger",
  cancelled: "bg-plum/10 text-muted",
};

export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const PRIORITY_STYLE: Record<TaskPriority, string> = {
  low: "bg-plum/10 text-muted",
  medium: "bg-champagne/50 text-plum",
  high: "bg-gold/40 text-plum",
  urgent: "bg-danger/15 text-danger",
};

export const BOOKING_STATUSES = ["provisional", "confirmed", "completed", "cancelled"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const BOOKING_STYLE: Record<BookingStatus, string> = {
  provisional: "bg-gold/35 text-plum border-gold",
  confirmed: "bg-royal text-white border-royal",
  completed: "bg-champagne/70 text-plum border-champagne",
  cancelled: "bg-danger/10 text-danger border-danger/30",
};

export const PAYMENT_KINDS = ["advance", "subsequent", "final", "refund", "adjustment"] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number];

export const PAYMENT_MODES = [
  ["upi", "UPI"],
  ["bank_transfer", "Bank Transfer"],
  ["card", "Card"],
  ["cash", "Cash"],
  ["cheque", "Cheque"],
  ["other", "Other"],
] as const;

export const BANK_DIGITAL_MODES = ["upi", "bank_transfer", "card", "cheque"] as const;

export function isBankPaymentMode(mode: string): boolean {
  return mode !== "cash";
}

export function paymentModeLabel(mode: string): string {
  const found = PAYMENT_MODES.find(([k]) => k === mode);
  return found ? found[1] : mode.replace("_", " ").toUpperCase();
}

export const VENDOR_CATEGORIES = [
  ["decoration", "Decoration"], ["photography", "Photography"], ["videography", "Videography"],
  ["catering", "Catering"], ["sound_lighting", "Sound & Lighting"], ["other", "Other Services"],
] as const;
export type VendorCategory = (typeof VENDOR_CATEGORIES)[number][0];

export const COMMISSION_STATUSES = [
  ["not_agreed", "Not agreed"], ["agreed", "Agreed"], ["pending", "Pending"],
  ["partially_received", "Partially received"], ["received", "Received"],
  ["disputed", "Disputed"], ["cancelled", "Cancelled"],
] as const;
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number][0];

export const EVENT_TYPES = [
  "Marriage", "Reception", "Engagement", "Birthday", "Anniversary",
  "Puberty", "Get Together", "Baby shower", "Corporate event", "Other",
];
export const ENQUIRY_SOURCES = [
  ["walk_in", "Walk-in"], ["phone", "Phone call"], ["whatsapp", "WhatsApp"],
  ["website", "Website"], ["referral", "Referral"], ["social", "Social media"], ["other", "Other"],
] as const;

export const NAV = [
  { href: "/admin", label: "Dashboard", icon: "LayoutDashboard" },
  { href: "/admin/calendar", label: "Booking Calendar", icon: "CalendarDays" },
  { href: "/admin/enquiries", label: "Order Management", icon: "MessageSquarePlus" },
  { href: "/admin/payments", label: "Payments", icon: "IndianRupee" },
  { href: "/admin/vendors", label: "Vendors", icon: "Store" },
  { href: "/admin/expenses", label: "Expenses", icon: "Receipt" },
  { href: "/admin/reports", label: "Reports", icon: "BarChart3" },
] as const;

export const EXPENSE_SUBNAV = [
  { href: "/admin/expenses", label: "Expense Dashboard" },
  { href: "/admin/expenses/functions", label: "Function Expenses" },
  { href: "/admin/expenses/salaries", label: "Salary Management" },
  { href: "/admin/expenses/monthly", label: "Other Monthly Expenses" },
  { href: "/admin/expenses/setup", label: "Categories & Teams" },
] as const;
