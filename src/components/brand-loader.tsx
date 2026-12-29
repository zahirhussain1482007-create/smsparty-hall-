import React from "react";

export function BrandLoader({
  label = "Loading S.M.S Party Hall…",
  variant = "ivory",
}: {
  label?: string;
  variant?: "ivory" | "plum";
}) {
  const isPlum = variant === "plum";
  return (
    <div
      className={`animate-sms-fade flex min-h-[340px] w-full flex-col items-center justify-center rounded-2xl border p-8 ${
        isPlum
          ? "border-[#D6B875]/30 bg-[#302039] text-white"
          : "border-[#D6B875]/50 bg-[#F7F4EF]/90 text-[#302039]"
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="relative flex h-20 w-20 items-center justify-center">
        <div className="animate-sms-spin absolute inset-0 rounded-full border-2 border-[#D6B875]/25 border-t-[#D6B875]" />
        <div
          className={`flex h-14 w-14 items-center justify-center rounded-full border border-[#D6B875]/60 shadow-sm ${
            isPlum ? "bg-[#24162c] text-[#D6B875]" : "bg-[#302039] text-[#D6B875]"
          }`}
        >
          <span className="text-sm font-bold tracking-widest">SMS</span>
        </div>
      </div>
      <p className="mt-4 text-sm font-semibold tracking-wide">S.M.S PARTY HALL</p>
      <p className={`mt-1 text-xs ${isPlum ? "text-[#D6B875]/80" : "text-[#6B6270]"}`}>{label}</p>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="animate-sms-fade space-y-6" aria-busy="true">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="skeleton h-7 w-56" />
          <div className="skeleton h-4 w-80" />
        </div>
        <div className="skeleton h-9 w-36" />
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-[#D6B875]/40 bg-white p-4 shadow-xs">
            <div className="skeleton h-3 w-24" />
            <div className="skeleton mt-3 h-7 w-32" />
            <div className="skeleton mt-2 h-3 w-20" />
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-[#D6B875]/40 bg-white p-5 lg:col-span-2">
          <div className="skeleton h-5 w-48" />
          <div className="skeleton mt-4 h-56 w-full" />
        </div>
        <div className="rounded-xl border border-[#D6B875]/40 bg-white p-5">
          <div className="skeleton h-5 w-36" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="skeleton h-12 w-full" />
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[#D6B875]/40 bg-white p-5">
        <div className="skeleton h-5 w-52" />
        <div className="mt-4 space-y-2.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="skeleton h-10 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function TablePageSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div className="animate-sms-fade space-y-6" aria-busy="true">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="skeleton h-7 w-52" />
          <div className="skeleton h-4 w-72" />
        </div>
        <div className="skeleton h-9 w-32" />
      </div>

      {cards > 0 && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: cards }).map((_, i) => (
            <div key={i} className="rounded-xl border border-[#D6B875]/40 bg-white p-4">
              <div className="skeleton h-3 w-24" />
              <div className="skeleton mt-3 h-6 w-28" />
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-[#D6B875]/40 bg-white p-5">
        <div className="mb-4 flex gap-3">
          <div className="skeleton h-9 w-40" />
          <div className="skeleton h-9 w-32" />
          <div className="skeleton h-9 w-32" />
        </div>
        <div className="space-y-2.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton h-11 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function CalendarSkeleton() {
  return (
    <div className="animate-sms-fade space-y-5" aria-busy="true">
      <div className="flex items-center justify-between rounded-2xl border border-[#D6B875]/40 bg-white p-4">
        <div className="skeleton h-8 w-56" />
        <div className="flex gap-2">
          <div className="skeleton h-8 w-28" />
          <div className="skeleton h-8 w-36" />
        </div>
      </div>
      <div className="grid grid-cols-7 gap-2 rounded-2xl border border-[#D6B875]/40 bg-white p-4">
        {Array.from({ length: 35 }).map((_, i) => (
          <div key={i} className="skeleton h-24 w-full" />
        ))}
      </div>
    </div>
  );
}
