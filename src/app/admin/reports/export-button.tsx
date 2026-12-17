"use client";

import { Download, Printer } from "lucide-react";
import { btn } from "@/components/ui";

export function ReportActions({ csvRows, filename }: { csvRows: string[][]; filename: string }) {
  function downloadCsv() {
    const csv = csvRows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex gap-2 print:hidden">
      <button type="button" onClick={downloadCsv} className={btn.secondary}>
        <Download className="h-4 w-4" />Export CSV / Excel
      </button>
      <button type="button" onClick={() => window.print()} className={btn.primary}>
        <Printer className="h-4 w-4" />Print / PDF
      </button>
    </div>
  );
}
