"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Subscribes to Supabase Realtime changes on core operational tables
 * and triggers router.refresh() so Server Components stay in sync without manual reloads.
 */
export function RealtimeSync() {
  const router = useRouter();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const triggerRefresh = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        router.refresh();
      }, 250);
    };

    const channel = supabase
      .channel("sms-party-hall-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, triggerRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "payments" }, triggerRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "enquiries" }, triggerRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "booking_holds" }, triggerRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "vendor_commissions" }, triggerRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "vendor_assignments" }, triggerRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "vendor_referrals" }, triggerRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "vendors" }, triggerRefresh)
      .subscribe();

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      supabase.removeChannel(channel);
    };
  }, [router]);

  return null;
}
