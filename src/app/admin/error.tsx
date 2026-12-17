"use client";

import { btn } from "@/components/ui";

export default function AdminError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rounded-lg border border-danger/40 bg-white p-6">
      <h2 className="font-heading text-xl font-semibold text-danger">Something went wrong</h2>
      <p className="mt-2 text-sm text-muted">{error.message || "An unexpected error occurred while loading this page."}</p>
      <button type="button" onClick={reset} className={`${btn.primary} mt-4`}>
        Try again
      </button>
    </div>
  );
}
