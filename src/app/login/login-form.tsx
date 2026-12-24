"use client";

import { useActionState, useState } from "react";
import { Loader2, ShieldCheck, UserCheck } from "lucide-react";
import { clsx } from "clsx";
import { signIn } from "./actions";
import { btn, inputCls } from "@/components/ui";

export function LoginForm({ next }: { next?: string }) {
  const [roleTab, setRoleTab] = useState<"admin" | "employee">(
    next?.startsWith("/staff") ? "employee" : "admin",
  );
  const [state, action, pending] = useActionState(signIn, undefined);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <input type="hidden" name="expected_role" value={roleTab} />

      {/* Role Selector */}
      <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-champagne/60 bg-ivory p-1">
        <button
          type="button"
          onClick={() => setRoleTab("admin")}
          className={clsx(
            "flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors",
            roleTab === "admin" ? "bg-[#302039] text-white shadow-xs" : "text-plum hover:bg-white/70",
          )}
        >
          <ShieldCheck className="h-3.5 w-3.5 text-[#D6B875]" />
          Admin Login
        </button>
        <button
          type="button"
          onClick={() => setRoleTab("employee")}
          className={clsx(
            "flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors",
            roleTab === "employee" ? "bg-[#302039] text-white shadow-xs" : "text-plum hover:bg-white/70",
          )}
        >
          <UserCheck className="h-3.5 w-3.5 text-[#D6B875]" />
          Staff Login
        </button>
      </div>

      <div>
        <label htmlFor="email" className="mb-1 block text-sm font-medium">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required className={inputCls} />
      </div>
      <div>
        <label htmlFor="password" className="mb-1 block text-sm font-medium">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className={inputCls} />
      </div>

      {state?.error && (
        <p role="alert" className="rounded-md bg-danger/10 p-2.5 text-xs font-medium text-danger">
          {state.error}
        </p>
      )}

      <button disabled={pending} className={`${btn.primary} w-full`}>
        {pending && <Loader2 className="h-4 w-4 animate-spin" />}
        Sign in as {roleTab === "admin" ? "Admin" : "Staff"}
      </button>
    </form>
  );
}
