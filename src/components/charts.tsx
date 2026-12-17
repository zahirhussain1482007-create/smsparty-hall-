import { EmptyState, inr } from "@/components/ui";

export function BarChart({
  data,
  color = "#3c1e4b",
  emptyTitle = "No chart data yet",
  isCurrency = true,
}: {
  data: { label: string; value: number }[];
  color?: string;
  emptyTitle?: string;
  isCurrency?: boolean;
}) {
  if (!data.length || data.every((d) => d.value === 0)) {
    return <EmptyState title={emptyTitle} hint="Charts populate automatically from real records." />;
  }

  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="space-y-2.5">
      {data.map((d) => {
        const pct = Math.max(2, Math.round((d.value / max) * 100));
        return (
          <div key={d.label} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-plum">{d.label}</span>
              <span className="money text-muted">{isCurrency ? inr(d.value) : d.value}</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-ivory">
              <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: color }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
