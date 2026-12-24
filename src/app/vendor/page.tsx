import { redirect } from "next/navigation";
import Image from "next/image";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/login/actions";
import { Card, EmptyState, btn, fmtDate, inputCls } from "@/components/ui";
import { updateVendorProgress } from "./actions";

export default async function VendorHome() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data: vendor } = await supabase
    .from("vendors")
    .select("id, name, category")
    .eq("user_id", auth.user.id)
    .maybeSingle();

  const assignments = vendor
    ? (
        await supabase
          .from("vendor_assignments")
          .select("id, requirements, progress, progress_note, bookings(booking_no, event_category, start_at, end_at, halls(name))")
          .eq("vendor_id", vendor.id)
          .order("created_at", { ascending: false })
      ).data ?? []
    : [];

  return (
    <div className="min-h-screen bg-ivory">
      <header className="bg-royal text-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Image src="/logo.jpg" alt="SMS Party Hall" width={36} height={36} className="h-9 w-9 rounded-md border border-champagne/40 object-cover" />
            <div>
              <p className="font-heading text-lg text-champagne">SMS Party Hall — Vendor Portal</p>
              {vendor && <p className="text-xs text-white/75">{vendor.name} ({vendor.category.replace("_", " ")})</p>}
            </div>
          </div>
          <form action={signOut}>
            <button className="rounded-md border border-white/25 px-3 py-1.5 text-xs hover:bg-white/10">Sign out</button>
          </form>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        {!vendor ? (
          <Card>
            <EmptyState
              title="Vendor profile not linked yet"
              hint="Ask an SMS Party Hall administrator to link your account to your vendor profile."
            />
          </Card>
        ) : !assignments.length ? (
          <Card>
            <EmptyState title="No assigned events yet" hint="Events assigned to you will appear here with schedules and requirements." />
          </Card>
        ) : (
          <div className="space-y-4">
            {assignments.map((a) => {
              const b = a.bookings as unknown as {
                booking_no: number;
                event_category: string;
                start_at: string;
                end_at: string;
                halls: { name: string } | null;
              } | null;
              return (
                <Card key={a.id} title={`Booking #${b?.booking_no ?? "—"} · ${b?.event_category ?? ""}`}>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2 text-sm">
                      <p><b>Hall:</b> {b?.halls?.name ?? "—"}</p>
                      <p><b>Date:</b> {fmtDate(b?.start_at)}</p>
                      <p>
                        <b>Time:</b>{" "}
                        {b?.start_at ? new Date(b.start_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—"} –{" "}
                        {b?.end_at ? new Date(b.end_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—"}
                      </p>
                      {a.requirements && (
                        <div className="rounded-md bg-ivory p-3">
                          <p className="text-xs font-medium uppercase text-muted">Service Requirements</p>
                          <p className="mt-1 whitespace-pre-wrap">{a.requirements}</p>
                        </div>
                      )}
                    </div>
                    <form action={updateVendorProgress} className="space-y-3">
                      <input type="hidden" name="id" value={a.id} />
                      <div>
                        <label className="mb-1 block text-xs font-medium text-muted">Service Progress</label>
                        <select name="progress" defaultValue={a.progress} className={inputCls}>
                          <option value="assigned">Assigned</option>
                          <option value="accepted">Accepted</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-muted">Progress Note</label>
                        <textarea name="progress_note" rows={2} defaultValue={a.progress_note ?? ""} className={inputCls} />
                      </div>
                      <button className={btn.primary}>Update Progress</button>
                    </form>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
