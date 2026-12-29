import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { Card, PageHeader, btn, inputCls } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { VENDOR_CATEGORIES } from "@/lib/constants";
import { createVendor } from "../actions";

export default async function NewVendorPage() {
  await requireAdmin();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Register New Vendor"
        subtitle="Add a decoration, catering, photography, sound, or lighting partner."
        action={
          <Link href="/admin/vendors" className={btn.secondary}>
            Back to Vendors
          </Link>
        }
      />

      <Card title="Vendor Registration Details" className="max-w-2xl">
        <form action={createVendor} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-plum">Vendor / Business Name *</label>
              <input name="name" placeholder="e.g. Ansari Catering" required className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-plum">Service Category *</label>
              <select name="category" required className={inputCls}>
                {VENDOR_CATEGORIES.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-plum">Contact Person</label>
              <input name="contact_person" placeholder="Contact person name" className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-plum">Phone Number</label>
              <input name="phone" placeholder="Mobile / phone number" className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-plum">Email (optional)</label>
              <input name="email" type="email" placeholder="vendor@example.com" className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-plum">Address (optional)</label>
              <input name="address" placeholder="City / address" className={inputCls} />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-plum">Internal Notes (optional)</label>
            <textarea name="notes" rows={3} placeholder="Service notes, terms, or remarks…" className={inputCls} />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Link href="/admin/vendors" className={btn.secondary}>
              Cancel
            </Link>
            <SubmitButton label="Save Vendor" pendingLabel="Saving..." className={btn.primary} />
          </div>
        </form>
      </Card>
    </div>
  );
}
