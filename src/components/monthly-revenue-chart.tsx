"use client";

import { useMemo, useState } from "react";
import { inr } from "@/components/ui";

export type MonthlyMetricPoint = {
  month: string; // YYYY-MM
  label: string;
  revenueCollected: number;
  bookingCount: number;
  outstandingBalance: number;
  commission: number;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatAxis(v: number) {
  if (v === 0) return "₹0";
  if (v >= 100000) return `₹${(v / 100000).toFixed(1)}L`;
  if (v >= 1000) return `₹${Math.round(v / 1000)}k`;
  return `₹${Math.round(v)}`;
}

function buildSmoothPath(pts: { x: number; y: number }[]) {
  if (!pts.length) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export function MonthlyRevenueChart({ data }: { data: MonthlyMetricPoint[] }) {
  const currentYear = String(new Date().getFullYear());
  const years = useMemo(() => {
    const set = new Set<string>([currentYear]);
    data.forEach((d) => set.add(d.month.slice(0, 4)));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [data, currentYear]);

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  // Build 12-month Jan-Dec series for selected year from actual DB aggregates
  const series = useMemo(() => {
    const byMonth = new Map(data.map((d) => [d.month, d]));
    return MONTHS.map((name, i) => {
      const key = `${selectedYear}-${String(i + 1).padStart(2, "0")}`;
      const found = byMonth.get(key);
      return {
        idx: i,
        name,
        key,
        revenueCollected: found?.revenueCollected ?? 0,
        outstandingBalance: found?.outstandingBalance ?? 0,
        commission: found?.commission ?? 0,
        bookingCount: found?.bookingCount ?? 0,
      };
    });
  }, [data, selectedYear]);

  const W = 720;
  const H = 260;
  const PAD_L = 56;
  const PAD_R = 20;
  const PAD_T = 18;
  const PAD_B = 34;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const maxVal = Math.max(
    ...series.flatMap((s) => [s.revenueCollected, s.outstandingBalance, s.commission]),
    1000,
  );
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxVal * t));

  const xOf = (i: number) => PAD_L + (i / 11) * plotW;
  const yOf = (val: number) => PAD_T + plotH - (val / maxVal) * plotH;

  const revPts = series.map((s) => ({ x: xOf(s.idx), y: yOf(s.revenueCollected) }));
  const outPts = series.map((s) => ({ x: xOf(s.idx), y: yOf(s.outstandingBalance) }));
  const comPts = series.map((s) => ({ x: xOf(s.idx), y: yOf(s.commission) }));

  const hovered = hoverIdx !== null ? series[hoverIdx] : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-4 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#302039]" />Revenue Collected
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D6B875]" />Outstanding Balance
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#8A6D9B]" />Commission
          </span>
        </div>

        <select
          value={selectedYear}
          onChange={(e) => setSelectedYear(e.target.value)}
          aria-label="Select year"
          className="rounded-lg border border-champagne/60 bg-white px-3 py-1.5 text-xs font-medium text-plum focus:border-royal focus:outline-none"
        >
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>

      {/* Hover Tooltip Banner */}
      <div className="flex min-h-[38px] flex-wrap items-center justify-between gap-2 rounded-lg border border-champagne/40 bg-ivory/80 px-3.5 py-2 text-xs">
        {hovered ? (
          <>
            <span className="font-semibold text-royal">{hovered.name} {selectedYear}</span>
            <span className="text-muted">Bookings: <b className="text-plum">{hovered.bookingCount}</b></span>
            <span className="text-muted">Collected: <b className="money text-[#302039]">{inr(hovered.revenueCollected)}</b></span>
            <span className="text-muted">Outstanding: <b className="money text-[#9b7c38]">{inr(hovered.outstandingBalance)}</b></span>
            <span className="text-muted">Commission: <b className="money text-[#50365F]">{inr(hovered.commission)}</b></span>
          </>
        ) : (
          <span className="text-muted">Hover over any month point to inspect Revenue Collected, Outstanding Balance, and Commission.</span>
        )}
      </div>

      {/* Time-Series SVG Line Graph */}
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-[260px] w-full min-w-[580px]" role="img" aria-label="Monthly Revenue Analysis">
          {/* Horizontal Gridlines & Y-Axis Currency Labels */}
          {yTicks.map((tick) => {
            const y = yOf(tick);
            return (
              <g key={tick}>
                <line x1={PAD_L} y1={y} x2={W - PAD_R} y2={y} stroke="#E9E2ED" strokeWidth={1} />
                <text x={PAD_L - 8} y={y + 4} textAnchor="end" fontSize={10} fill="#6b6270">
                  {formatAxis(tick)}
                </text>
              </g>
            );
          })}

          {/* Hover vertical guide line */}
          {hoverIdx !== null && (
            <line
              x1={xOf(hoverIdx)}
              y1={PAD_T}
              x2={xOf(hoverIdx)}
              y2={PAD_T + plotH}
              stroke="#D6B875"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          )}

          {/* Lines */}
          <path d={buildSmoothPath(outPts)} fill="none" stroke="#D6B875" strokeWidth={2.25} />
          <path d={buildSmoothPath(comPts)} fill="none" stroke="#8A6D9B" strokeWidth={2} />
          <path d={buildSmoothPath(revPts)} fill="none" stroke="#302039" strokeWidth={2.5} />

          {/* Data Points & X-Axis Labels */}
          {series.map((s) => {
            const x = xOf(s.idx);
            const active = hoverIdx === s.idx;
            return (
              <g
                key={s.key}
                onMouseEnter={() => setHoverIdx(s.idx)}
                onMouseLeave={() => setHoverIdx(null)}
                className="cursor-pointer"
              >
                {/* Invisible wider hit column for smooth hovering */}
                <rect x={x - plotW / 24} y={PAD_T} width={plotW / 12} height={plotH + PAD_B} fill="transparent" />

                <circle cx={x} cy={yOf(s.outstandingBalance)} r={active ? 5 : 3.5} fill="#D6B875" stroke="#fff" strokeWidth={1.5} />
                <circle cx={x} cy={yOf(s.commission)} r={active ? 5 : 3.5} fill="#8A6D9B" stroke="#fff" strokeWidth={1.5} />
                <circle cx={x} cy={yOf(s.revenueCollected)} r={active ? 5.5 : 4} fill="#302039" stroke="#fff" strokeWidth={1.5} />

                <text
                  x={x}
                  y={H - 10}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontWeight={active ? 600 : 400}
                  fill={active ? "#302039" : "#6b6270"}
                >
                  {s.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
