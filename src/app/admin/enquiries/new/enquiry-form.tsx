"use client";

import { useActionState, useState } from "react";
import { Loader2, UserCheck, UserPlus } from "lucide-react";
import { createEnquiry, type FormState } from "../actions";
import { btn, inputCls } from "@/components/ui";
import { ENQUIRY_SOURCES, EVENT_TYPES } from "@/lib/constants";

type Opt = { id: string; name: string };

function Field({ label, name, error, children }: {
  label: string; name: string; error?: string; children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-sm font-medium">{label}</label>
      {children}
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

export function EnquiryForm({ halls, staff, currentUser }: { halls: Opt[]; staff: Opt[]; currentUser: string }) {
  const [state, action, pending] = useActionState<FormState | undefined, FormData>(createEnquiry, undefined);
  const [choice, setChoice] = useState("");
  const v = state?.values ?? {};
  const e = state?.fieldErrors ?? {};

  return (
    <form action={action} className="space-y-6">
      {state?.error && <p role="alert" className="rounded-md bg-danger/10 p-3 text-sm text-danger">{state.error}</p>}

      {state?.duplicates && (
        <div className="rounded-lg border border-gold bg-gold/15 p-4" role="alert">
          <p className="font-medium">A customer with this phone number already exists.</p>
          <p className="mb-3 text-sm text-muted">Choose whether this enquiry belongs to an existing customer, or is a different person.</p>
          <div className="space-y-2">
            {state.duplicates.map((d) => (
              <label key={d.id} className="flex cursor-pointer items-start gap-3 rounded-md border border-plum/15 bg-white p-3 text-sm">
                <input type="radio" name="customer_choice" value={d.id} required checked={choice === d.id}
                  onChange={() => setChoice(d.id)} className="mt-1" />
                <span>
                  <UserCheck className="mr-1 inline h-4 w-4 text-royal" />
                  <b>{d.full_name}</b> · {d.phone}{d.email ? ` · ${d.email}` : ""}
                  <span className="block text-xs text-muted">{d.enquiries} previous enquir{d.enquiries === 1 ? "y" : "ies"} — attach this enquiry to the existing profile</span>
                </span>
              </label>
            ))}
            <label className="flex cursor-pointer items-start gap-3 rounded-md border border-plum/15 bg-white p-3 text-sm">
              <input type="radio" name="customer_choice" value="new" required checked={choice === "new"}
                onChange={() => setChoice("new")} className="mt-1" />
              <span><UserPlus className="mr-1 inline h-4 w-4 text-royal" />Different person – create a new customer</span>
            </label>
          </div>
          <p className="mt-3 text-xs text-muted">Select an option, then press Save enquiry again.</p>
        </div>
      )}

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 font-heading text-lg">Customer</legend>
        <Field label="Customer name *" name="full_name" error={e.full_name}>
          <input id="full_name" name="full_name" defaultValue={v.full_name} className={inputCls} required />
        </Field>
        <Field label="Mobile number *" name="phone" error={e.phone}>
          <input id="phone" name="phone" inputMode="tel" defaultValue={v.phone} className={inputCls} required />
        </Field>
        <Field label="Email (optional)" name="email" error={e.email}>
          <input id="email" name="email" type="email" defaultValue={v.email} className={inputCls} />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 font-heading text-lg">Event</legend>
        <Field label="Event type *" name="event_type" error={e.event_type}>
          <select id="event_type" name="event_type" defaultValue={v.event_type ?? ""} className={inputCls} required>
            <option value="" disabled>Select…</option>
            {EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Event date" name="event_date" error={e.event_date}>
          <input id="event_date" name="event_date" type="date" defaultValue={v.event_date} className={inputCls} />
        </Field>
        <Field label="Preferred hall" name="hall_id" error={e.hall_id}>
          <select id="hall_id" name="hall_id" defaultValue={v.hall_id ?? ""} className={inputCls}>
            <option value="">No preference</option>
            {halls.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
        </Field>
        <Field label="Guest count" name="guest_count" error={e.guest_count}>
          <input id="guest_count" name="guest_count" type="number" min={1} defaultValue={v.guest_count} className={inputCls} />
        </Field>
        <Field label="Estimated budget (₹, optional)" name="estimated_budget" error={e.estimated_budget}>
          <input id="estimated_budget" name="estimated_budget" type="number" min={0} defaultValue={v.estimated_budget} className={inputCls} />
        </Field>
        <Field label="Enquiry source" name="source">
          <select id="source" name="source" defaultValue={v.source ?? "walk_in"} className={inputCls}>
            {ENQUIRY_SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Customer requirements" name="requirements">
            <textarea id="requirements" name="requirements" rows={3} defaultValue={v.requirements} className={inputCls} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 font-heading text-lg">Handling</legend>
        <Field label="Assigned employee" name="assigned_to">
          <select id="assigned_to" name="assigned_to" defaultValue={v.assigned_to ?? currentUser} className={inputCls}>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Initial notes" name="notes">
            <textarea id="notes" name="notes" rows={2} defaultValue={v.notes} className={inputCls} />
          </Field>
        </div>
      </fieldset>

      <button disabled={pending} className={btn.primary}>
        {pending && <Loader2 className="h-4 w-4 animate-spin" />} Save enquiry
      </button>
    </form>
  );
}
