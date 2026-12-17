import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui";
import { EnquiryForm } from "./enquiry-form";

export default async function NewEnquiryPage() {
  const me = await requireStaff();
  const supabase = await createClient();
  const [halls, staff] = await Promise.all([
    supabase.from("halls").select("id, name").eq("is_active", true).is("deleted_at", null).order("name"),
    supabase.from("profiles").select("id, full_name").eq("is_active", true).in("role", ["admin", "employee"]).order("full_name"),
  ]);
  return (
    <>
      <PageHeader title="New enquiry" subtitle="Existing customers are detected by phone number." />
      <Card className="max-w-3xl">
        <EnquiryForm
          currentUser={me.id}
          halls={(halls.data ?? []).map((h) => ({ id: h.id, name: h.name }))}
          staff={(staff.data ?? []).map((s) => ({ id: s.id, name: s.full_name || "Unnamed" }))}
        />
      </Card>
    </>
  );
}
