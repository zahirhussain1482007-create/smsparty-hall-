import { Card, PageHeader } from "@/components/ui";

export default function PaymentHistoryLoading() {
  return (
    <div className="space-y-6">
      <PageHeader title="Payment History" subtitle="Loading transaction records…" />
      <Card className="space-y-3 p-6">
        <div className="h-10 w-full animate-pulse rounded-lg bg-plum/10" />
        <div className="h-12 w-full animate-pulse rounded-lg bg-plum/10" />
        <div className="h-12 w-full animate-pulse rounded-lg bg-plum/10" />
        <div className="h-12 w-full animate-pulse rounded-lg bg-plum/10" />
      </Card>
    </div>
  );
}
