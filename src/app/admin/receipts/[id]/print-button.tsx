"use client";

import { Printer } from "lucide-react";
import { btn } from "@/components/ui";

export function PrintReceiptButton() {
  return (
    <button type="button" onClick={() => window.print()} className={`${btn.primary} print:hidden`}>
      <Printer className="h-4 w-4" />Print / Save PDF
    </button>
  );
}
