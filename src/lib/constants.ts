export const ENQUIRY_STATUSES = [
  "new", "visited", "follow_up", "interested", "negotiation", "converted", "lost", "cancelled",
] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const STATUS_LABEL: Record<EnquiryStatus, string> = {
  new: "New", visited: "Visited", follow_up: "Follow-up", interested: "Interested",
  negotiation: "Negotiation", converted: "Converted", lost: "Lost", cancelled: "Cancelled",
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
  ["cash", "Cash"], ["upi", "UPI"], ["card", "Card"],
  ["bank_transfer", "Bank Transfer"], ["cheque", "Cheque"], ["other", "Other"],
] as const;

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
  "Wedding", "Reception", "Engagement", "Birthday", "Anniversary",
  "Baby shower", "Corporate event", "Other",
];
export const ENQUIRY_SOURCES = [
  ["walk_in", "Walk-in"], ["phone", "Phone call"], ["whatsapp", "WhatsApp"],
  ["website", "Website"], ["referral", "Referral"], ["social", "Social media"], ["other", "Other"],
] as const;

export const NAV = [
  { href: "/admin", label: "Dashboard", icon: "LayoutDashboard" },
  { href: "/admin/enquiries", label: "Enquiries", icon: "MessageSquarePlus" },
  { href: "/admin/customers", label: "Customers", icon: "Users" },
  { href: "/admin/tasks", label: "Tasks & Reminders", icon: "ListChecks" },
  { href: "/admin/calendar", label: "Booking Calendar", icon: "CalendarDays" },
  { href: "/admin/bookings", label: "Bookings", icon: "BookMarked" },
  { href: "/admin/payments", label: "Payments", icon: "IndianRupee" },
  { href: "/admin/vendors", label: "Vendors", icon: "Store" },
  { href: "/admin/referrals", label: "Vendor Referrals", icon: "Handshake" },
  { href: "/admin/commissions", label: "Commissions", icon: "Percent" },
  { href: "/admin/reports", label: "Revenue & Reports", icon: "BarChart3" },
  { href: "/admin/assistant", label: "AI Assistant", icon: "Sparkles" },
  { href: "/admin/settings", label: "Settings", icon: "Settings" },
] as const;
