"use client";

import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { btn, inputCls } from "@/components/ui";
import { EVENT_TYPES } from "@/lib/constants";

export function PublicEnquiryForm() {
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState("sending");
    const form = e.currentTarget;
    const res = await fetch("/api/enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form).entries())),
    });
    if (res.ok) { setState("done"); form.reset(); }
    else { setMsg((await res.json().catch(() => ({}))).error ?? "Something went wrong."); setState("error"); }
  }

  if (state === "done")
    return (
      <div className="rounded-lg bg-white p-8 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
        <p className="mt-3 font-heading text-xl">Thank you!</p>
        <p className="mt-1 text-sm text-muted">Your enquiry has been received. Our team will contact you shortly.</p>
      </div>
    );

  return (
    <form onSubmit={submit} className="grid gap-4 rounded-lg bg-white p-6 sm:grid-cols-2">
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <input name="full_name" placeholder="Your name *" required className={inputCls} aria-label="Your name" />
      <input name="phone" placeholder="Mobile number *" inputMode="tel" required className={inputCls} aria-label="Mobile number" />
      <input name="email" type="email" placeholder="Email (optional)" className={inputCls} aria-label="Email" />
      <select name="event_type" required defaultValue="" className={inputCls} aria-label="Event type">
        <option value="" disabled>Event type *</option>
        {EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}
      </select>
      <input name="event_date" type="date" className={inputCls} aria-label="Event date" />
      <input name="guest_count" type="number" min={1} placeholder="Approx. guests" className={inputCls} aria-label="Guest count" />
      <textarea name="message" rows={3} placeholder="Tell us about your event" className={`${inputCls} sm:col-span-2`} aria-label="Message" />
      {state === "error" && <p role="alert" className="text-sm text-danger sm:col-span-2">{msg}</p>}
      <button disabled={state === "sending"} className={`${btn.primary} sm:col-span-2`}>
        {state === "sending" && <Loader2 className="h-4 w-4 animate-spin" />} Send enquiry
      </button>
    </form>
  );
}
