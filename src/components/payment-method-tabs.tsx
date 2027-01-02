"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { PAYMENT_MODES } from "@/lib/constants";

const TAB_MODES = PAYMENT_MODES.filter(([k]) => k !== "other");

export function PaymentMethodTabs({
  name = "payment_mode",
  value,
  defaultValue = "upi",
  onChange,
  disabled = false,
  label = "Payment Method",
  dark = false,
}: {
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (mode: string) => void;
  disabled?: boolean;
  label?: string;
  dark?: boolean;
}) {
  const [internal, setInternal] = useState(defaultValue);
  const current = value !== undefined ? value : internal;

  function select(m: string) {
    if (disabled) return;
    if (value === undefined) setInternal(m);
    onChange?.(m);
  }

  return (
    <div className="space-y-1.5">
      {label && (
        <span
          className={clsx(
            "block text-xs font-semibold uppercase tracking-wide",
            dark ? "text-white/80" : "text-muted",
          )}
        >
          {label}
        </span>
      )}
      <input type="hidden" name={name} value={current} />
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={label}>
        {TAB_MODES.map(([k, lbl]) => {
          const active = current === k;
          return (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={active}
              disabled={disabled}
              onClick={() => select(k)}
              className={clsx(
                "rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all disabled:opacity-50",
                active
                  ? dark
                    ? "bg-[#D6B875] text-[#302039] shadow-xs"
                    : "bg-[#302039] text-white shadow-xs"
                  : dark
                    ? "border border-white/25 bg-white/10 text-white hover:bg-white/20"
                    : "border border-champagne/70 bg-white text-plum hover:bg-ivory",
              )}
            >
              {lbl}
            </button>
          );
        })}
      </div>
    </div>
  );
}
