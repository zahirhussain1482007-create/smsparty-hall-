import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader, btn, inputCls, inr } from "@/components/ui";
import { saveHall, savePackage, toggleHall, togglePackage, updateAppSettings, updateFloorRate, updateUserProfile, createUserAccount, removeUserAccount } from "./actions";

export default async function SettingsPage() {
  const me = await requireStaff();
  const supabase = await createClient();

  const [halls, packages, settings, profiles, floorsRes] = await Promise.all([
    supabase.from("halls").select("*").is("deleted_at", null).order("created_at"),
    supabase.from("packages").select("*").is("deleted_at", null).order("created_at"),
    supabase.from("app_settings").select("*").eq("id", true).maybeSingle(),
    supabase.from("profiles").select("id, full_name, role, is_active, created_at").order("created_at"),
    supabase.from("floors").select("*").order("sort_order"),
  ]);

  const s = settings.data;

  return (
    <>
      <PageHeader title="Settings" subtitle="Configure halls, packages, booking rules, and staff access." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Halls & Venues">
          <form action={saveHall} className="mb-5 grid gap-3 sm:grid-cols-2">
            <input name="name" placeholder="Hall name *" required className={inputCls} />
            <input name="capacity" type="number" min={1} placeholder="Capacity (guests)" className={inputCls} />
            <textarea name="description" rows={2} placeholder="Description (shown on public website)" className={`${inputCls} sm:col-span-2`} />
            <button className={`${btn.primary} sm:col-span-2`}>Add Hall</button>
          </form>
          {halls.data?.length ? (
            <ul className="divide-y divide-champagne/40">
              {halls.data.map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{h.name} {!h.is_active && <span className="text-xs text-muted">(Inactive)</span>}</p>
                    <p className="text-xs text-muted">{h.capacity ? `${h.capacity} guests` : "Capacity not set"}{h.description ? ` · ${h.description}` : ""}</p>
                  </div>
                  <form action={toggleHall.bind(null, h.id, h.is_active)}>
                    <button className={btn.secondary}>{h.is_active ? "Disable" : "Enable"}</button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No halls configured" hint="Add at least one hall so you can create bookings and show it on the public website." />
          )}
        </Card>

        <Card title="Event Packages">
          <form action={savePackage} className="mb-5 grid gap-3 sm:grid-cols-2">
            <input name="name" placeholder="Package name *" required className={inputCls} />
            <input name="base_price" type="number" min={0} placeholder="Starting price (₹)" className={inputCls} />
            <textarea name="description" rows={2} placeholder="What is included" className={`${inputCls} sm:col-span-2`} />
            <button className={`${btn.primary} sm:col-span-2`}>Add Package</button>
          </form>
          {packages.data?.length ? (
            <ul className="divide-y divide-champagne/40">
              {packages.data.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{p.name} {!p.is_active && <span className="text-xs text-muted">(Inactive)</span>}</p>
                    <p className="text-xs text-muted">
                      {p.base_price != null ? inr(Number(p.base_price)) : "Custom pricing"}
                      {p.description ? ` · ${p.description}` : ""}
                    </p>
                  </div>
                  <form action={togglePackage.bind(null, p.id, p.is_active)}>
                    <button className={btn.secondary}>{p.is_active ? "Disable" : "Enable"}</button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No packages configured" hint="Add event packages to select during booking and display on the website." />
          )}
        </Card>

        <Card title="Booking & Receipt Rules">
          {me.role !== "admin" ? (
            <p className="text-sm text-muted">Only administrators can modify system rules.</p>
          ) : (
            <form action={updateAppSettings} className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Hold expiry (hours)</label>
                <input name="hold_expiry_hours" type="number" min={1} defaultValue={s?.hold_expiry_hours ?? 48} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Receipt prefix</label>
                <input name="receipt_prefix" defaultValue={s?.receipt_prefix ?? "SMS-RC"} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Setup buffer (minutes)</label>
                <input name="setup_buffer_minutes" type="number" min={0} defaultValue={s?.setup_buffer_minutes ?? 60} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Cleanup buffer (minutes)</label>
                <input name="cleanup_buffer_minutes" type="number" min={0} defaultValue={s?.cleanup_buffer_minutes ?? 60} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Additional AC Room Rate (₹)</label>
                <input name="ac_room_price" type="number" min={0} defaultValue={s?.ac_room_price ?? 1500} className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Additional Non-AC Room Rate (₹)</label>
                <input name="non_ac_room_price" type="number" min={0} defaultValue={s?.non_ac_room_price ?? 1000} className={inputCls} />
              </div>
              <button className={`${btn.royal} sm:col-span-2`}>Save Rules</button>
            </form>
          )}
        </Card>

        <Card title="Floor Fixed Pricing (Per Session)">
          {floorsRes.data?.length ? (
            <ul className="divide-y divide-champagne/40">
              {floorsRes.data.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="font-medium text-plum">{f.name}</span>
                  <form action={updateFloorRate} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={f.id} />
                    <input name="base_rate" type="number" min={0} defaultValue={f.base_rate} className={`${inputCls} w-28 py-1 text-xs`} />
                    <button className={`${btn.secondary} py-1 text-xs`}>Update</button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No floors found" hint="Run migration 0004_master_booking_workflow.sql to initialize the 4 floors." />
          )}
        </Card>

        <Card title="Staff & User Access">
          {me.role === "admin" && (
            <form action={createUserAccount} className="mb-5 grid gap-2.5 rounded-lg border border-champagne/50 bg-ivory p-3.5 sm:grid-cols-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-plum sm:col-span-2">Create New Staff / Admin Account</p>
              <input name="full_name" placeholder="Full name *" required className={inputCls} />
              <input name="email" type="email" placeholder="Email *" required className={inputCls} />
              <input name="password" type="password" minLength={6} placeholder="Password (min 6 chars) *" required className={inputCls} />
              <select name="role" defaultValue="employee" className={inputCls}>
                <option value="employee">Staff (Employee)</option>
                <option value="admin">Admin</option>
                <option value="vendor">Vendor</option>
              </select>
              <button className={`${btn.primary} sm:col-span-2`}>Create Active Account</button>
            </form>
          )}
          {profiles.data?.length ? (
            <ul className="divide-y divide-champagne/40">
              {profiles.data.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{u.full_name || "Unnamed user"} {u.id === me.id && <span className="text-xs text-royal">(You)</span>}</p>
                    <p className="text-xs capitalize text-muted">{u.role} · {u.is_active ? "Active" : "Inactive"}</p>
                  </div>
                  {me.role === "admin" && u.id !== me.id && (
                    <div className="flex flex-wrap items-center gap-2">
                      <form action={updateUserProfile} className="flex items-center gap-2">
                        <input type="hidden" name="id" value={u.id} />
                        <select name="role" defaultValue={u.role} className={`${inputCls} w-auto py-1 text-xs`}>
                          <option value="employee">Employee</option>
                          <option value="admin">Admin</option>
                          <option value="vendor">Vendor</option>
                        </select>
                        <select name="is_active" defaultValue={String(u.is_active)} className={`${inputCls} w-auto py-1 text-xs`}>
                          <option value="true">Active</option>
                          <option value="false">Inactive</option>
                        </select>
                        <button className={`${btn.secondary} py-1 text-xs`}>Save</button>
                      </form>
                      <form action={removeUserAccount.bind(null, u.id)}>
                        <button className="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1 text-xs font-medium text-danger hover:bg-danger/20">
                          Remove
                        </button>
                      </form>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No users found" />
          )}
        </Card>
      </div>
    </>
  );
}
