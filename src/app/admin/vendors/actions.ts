"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";

export async function createVendor(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();

  const name = String(formData.get("name") ?? "").trim();
  const category = String(formData.get("category") ?? "other");
  const contact_person = String(formData.get("contact_person") ?? "").trim() || null;
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const email = String(formData.get("email") ?? "").trim() || null;
  const address = String(formData.get("address") ?? "").trim() || null;
  const commission_type = String(formData.get("commission_type") ?? "none");
  const commission_rate = formData.get("commission_rate") ? Number(formData.get("commission_rate")) : null;
  const commission_fixed = formData.get("commission_fixed") ? Number(formData.get("commission_fixed")) : null;
  const commission_agreement = String(formData.get("commission_agreement") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (!name) return;

  const { data } = await supabase
    .from("vendors")
    .insert({
      name,
      category,
      contact_person,
      phone,
      email,
      address,
      commission_type,
      commission_rate,
      commission_fixed,
      commission_agreement,
      notes,
    })
    .select("id")
    .single();

  revalidatePath("/admin/vendors");
  revalidatePath("/admin/calendar");
  revalidatePath("/admin/bookings");
  revalidatePath("/admin/reports");
  revalidatePath("/staff");

  redirect(data?.id ? `/admin/vendors/${data.id}` : "/admin/vendors");
}

export async function updateVendorProfile(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();

  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const category = String(formData.get("category") ?? "other");
  const contact_person = String(formData.get("contact_person") ?? "").trim() || null;
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const email = String(formData.get("email") ?? "").trim() || null;
  const address = String(formData.get("address") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (!id || !name) return;

  await supabase
    .from("vendors")
    .update({ name, category, contact_person, phone, email, address, notes })
    .eq("id", id);

  revalidatePath("/admin/vendors");
  revalidatePath(`/admin/vendors/${id}`);
  revalidatePath("/admin/calendar");
  revalidatePath("/admin/bookings");
  revalidatePath("/admin/reports");
  revalidatePath("/staff");
}

export async function deleteOrDeactivateVendor(id: string) {
  const me = await requireAdmin();
  const supabase = await createClient();

  const [agCount, txnCount, assignCount] = await Promise.all([
    supabase.from("vendor_agreements").select("id", { count: "exact", head: true }).eq("vendor_id", id),
    supabase.from("vendor_payment_transactions").select("id", { count: "exact", head: true }).eq("vendor_id", id),
    supabase.from("vendor_assignments").select("id", { count: "exact", head: true }).eq("vendor_id", id),
  ]);

  const hasHistory = ((agCount.count ?? 0) + (txnCount.count ?? 0) + (assignCount.count ?? 0)) > 0;

  if (hasHistory) {
    await supabase.from("vendors").update({ is_active: false }).eq("id", id);
    await supabase.from("expense_audit_logs").insert({
      actor_id: me.id,
      action: "deactivate_vendor",
      entity_table: "vendors",
      record_id: id,
      old_data: { is_active: true },
      new_data: { is_active: false, reason: "has_historical_records" },
    });
  } else {
    await supabase.from("vendors").update({ deleted_at: new Date().toISOString(), is_active: false }).eq("id", id);
    await supabase.from("expense_audit_logs").insert({
      actor_id: me.id,
      action: "delete_vendor",
      entity_table: "vendors",
      record_id: id,
      old_data: null,
      new_data: { deleted: true },
    });
  }

  revalidatePath("/admin/vendors");
  revalidatePath(`/admin/vendors/${id}`);
  revalidatePath("/admin/calendar");
  revalidatePath("/staff");
}

export async function toggleVendorActive(id: string, isActive: boolean) {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("vendors").update({ is_active: !isActive }).eq("id", id);
  revalidatePath("/admin/vendors");
  revalidatePath(`/admin/vendors/${id}`);
  revalidatePath("/admin/calendar");
  revalidatePath("/staff");
}

export async function createReferral(formData: FormData) {
  const me = await requireAdmin();
  const supabase = await createClient();

  const booking_id = String(formData.get("booking_id") ?? "");
  const vendor_id = String(formData.get("vendor_id") ?? "");
  const category = String(formData.get("category") ?? "other");
  const requirements = String(formData.get("requirements") ?? "").trim() || null;
  if (!booking_id || !vendor_id) return;

  const [{ data: booking }, { data: vendor }] = await Promise.all([
    supabase.from("bookings").select("customer_id").eq("id", booking_id).maybeSingle(),
    supabase.from("vendors").select("commission_type, commission_rate, commission_fixed").eq("id", vendor_id).maybeSingle(),
  ]);
  if (!booking) return;

  const { data: ref, error } = await supabase
    .from("vendor_referrals")
    .insert({
      booking_id,
      customer_id: booking.customer_id,
      vendor_id,
      category,
      referred_by: me.id,
    })
    .select("id")
    .single();
  if (error || !ref) return;

  await supabase.from("vendor_assignments").upsert(
    { booking_id, vendor_id, requirements },
    { onConflict: "booking_id,vendor_id" },
  );

  const cType = vendor?.commission_type ?? "none";
  const expected = cType === "fixed" ? vendor?.commission_fixed ?? null : null;
  await supabase.from("vendor_commissions").insert({
    referral_id: ref.id,
    commission_type: cType,
    agreed_rate: vendor?.commission_rate ?? null,
    agreed_fixed: vendor?.commission_fixed ?? null,
    expected_amount: expected,
    status: cType === "none" ? "not_agreed" : "agreed",
  });

  revalidatePath("/admin/referrals");
  revalidatePath("/admin/commissions");
  revalidatePath(`/admin/bookings/${booking_id}`);
}

export async function updateCommission(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  const deal_amount = formData.get("deal_amount") ? Number(formData.get("deal_amount")) : null;
  const commission_type = String(formData.get("commission_type") ?? "none");
  const agreed_rate = formData.get("agreed_rate") ? Number(formData.get("agreed_rate")) : null;
  const agreed_fixed = formData.get("agreed_fixed") ? Number(formData.get("agreed_fixed")) : null;
  const status = String(formData.get("status") ?? "agreed");
  if (!id) return;

  let expected_amount: number | null = null;
  if (commission_type === "percentage" && deal_amount != null && agreed_rate != null) {
    expected_amount = Math.round((deal_amount * agreed_rate) / 100 * 100) / 100;
  } else if (commission_type === "fixed" && agreed_fixed != null) {
    expected_amount = agreed_fixed;
  }

  await supabase
    .from("vendor_commissions")
    .update({ deal_amount, commission_type, agreed_rate, agreed_fixed, expected_amount, status })
    .eq("id", id);

  revalidatePath("/admin/commissions");
  revalidatePath("/admin");
}

export async function recordCommissionPayment(formData: FormData) {
  const me = await requireAdmin();
  const supabase = await createClient();
  const commission_id = String(formData.get("commission_id") ?? "");
  const amount = Number(formData.get("amount"));
  const mode = String(formData.get("mode") ?? "upi");
  const received_on = String(formData.get("received_on") ?? "") || new Date().toISOString().slice(0, 10);
  const reference = String(formData.get("reference") ?? "").trim() || null;

  if (!commission_id || Number.isNaN(amount) || amount <= 0) return;

  await supabase.from("vendor_commission_payments").insert({
    commission_id,
    amount,
    mode,
    received_on,
    reference,
    recorded_by: me.id,
  });

  const [{ data: comm }, { data: pays }] = await Promise.all([
    supabase.from("vendor_commissions").select("expected_amount").eq("id", commission_id).maybeSingle(),
    supabase.from("vendor_commission_payments").select("amount").eq("commission_id", commission_id),
  ]);

  const paid = (pays ?? []).reduce((s, p) => s + Number(p.amount), 0);
  const exp = Number(comm?.expected_amount ?? 0);
  const nextStatus = exp > 0 && paid >= exp ? "received" : "partially_received";
  await supabase.from("vendor_commissions").update({ status: nextStatus }).eq("id", commission_id);

  revalidatePath("/admin/commissions");
  revalidatePath("/admin/vendors");
  revalidatePath("/admin");
}

export async function saveVendorAgreement(formData: FormData) {
  const me = await requireAdmin();
  const supabase = await createClient();

  const id = String(formData.get("id") ?? "");
  const vendor_id = String(formData.get("vendor_id") ?? "");
  const booking_id = String(formData.get("booking_id") ?? "");
  const agreed_vendor_amount = Math.max(0, Number(formData.get("agreed_vendor_amount")) || 0);
  const commission_pct = formData.get("commission_pct") ? Number(formData.get("commission_pct")) : null;
  let commission_amount = Math.max(0, Number(formData.get("commission_amount")) || 0);
  if (commission_pct != null && commission_pct > 0 && commission_amount === 0) {
    commission_amount = Math.round(((agreed_vendor_amount * commission_pct) / 100) * 100) / 100;
  }
  const vendor_paid_amount = Math.max(0, Number(formData.get("vendor_paid_amount")) || 0);
  const commission_received_amount = Math.max(0, Number(formData.get("commission_received_amount")) || 0);
  const commission_status = String(formData.get("commission_status") ?? "pending");
  const payment_status = String(formData.get("payment_status") ?? "pending");
  const payment_mode = String(formData.get("payment_mode") ?? "").trim();
  const rawNotes = String(formData.get("notes") ?? "").trim().replace(/\s*\[mode:[a-z_]+\]/gi, "").trim();
  const notes = payment_mode
    ? [rawNotes, `[mode:${payment_mode}]`].filter(Boolean).join(" ")
    : rawNotes || null;

  let resolvedVendorId = vendor_id;
  let resolvedBookingId = booking_id;

  if (id) {
    const { data: prev } = await supabase
      .from("vendor_agreements")
      .select("vendor_id, booking_id, agreed_vendor_amount, commission_amount")
      .eq("id", id)
      .maybeSingle();

    const { data: updated, error: ue } = await supabase
      .from("vendor_agreements")
      .update({
        agreed_vendor_amount,
        commission_amount,
        commission_pct,
        vendor_paid_amount,
        commission_received_amount,
        commission_status,
        payment_status,
        notes,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("vendor_id, booking_id")
      .maybeSingle();

    if (!ue && updated) {
      resolvedVendorId = updated.vendor_id;
      resolvedBookingId = updated.booking_id;
    }

    if (prev && (Number(prev.agreed_vendor_amount) !== agreed_vendor_amount || Number(prev.commission_amount) !== commission_amount)) {
      await supabase.from("expense_audit_logs").insert({
        actor_id: me.id,
        action: "update_vendor_agreement",
        entity_table: "vendor_agreements",
        record_id: id,
        old_data: { agreed_vendor_amount: prev.agreed_vendor_amount, commission_amount: prev.commission_amount },
        new_data: { agreed_vendor_amount, commission_amount, vendor_id: resolvedVendorId, booking_id: prev.booking_id },
      });
    }
  } else if (vendor_id && booking_id) {
    const [{ data: b }, { data: v }] = await Promise.all([
      supabase.from("bookings").select("customer_id").eq("id", booking_id).maybeSingle(),
      supabase.from("vendors").select("category").eq("id", vendor_id).maybeSingle(),
    ]);
    if (b && v) {
      await supabase.from("vendor_agreements").upsert(
        {
          vendor_id,
          booking_id,
          customer_id: b.customer_id,
          service_category: v.category,
          agreed_vendor_amount,
          commission_amount,
          commission_pct,
          vendor_paid_amount,
          commission_received_amount,
          commission_status,
          payment_status,
          notes,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "vendor_id,booking_id" },
      );
    }
  }

  // Always sync into vendor_referrals + vendor_commissions so base schema stays in sync even without migration 0004
  if (resolvedVendorId && resolvedBookingId) {
    const { data: refRow } = await supabase
      .from("vendor_referrals")
      .select("id")
      .eq("vendor_id", resolvedVendorId)
      .eq("booking_id", resolvedBookingId)
      .maybeSingle();

    let referralId = refRow?.id;
    if (!referralId) {
      const [{ data: b }, { data: v }] = await Promise.all([
        supabase.from("bookings").select("customer_id").eq("id", resolvedBookingId).maybeSingle(),
        supabase.from("vendors").select("category").eq("id", resolvedVendorId).maybeSingle(),
      ]);
      if (b && v) {
        const { data: insRef } = await supabase
          .from("vendor_referrals")
          .insert({
            booking_id: resolvedBookingId,
            customer_id: b.customer_id,
            vendor_id: resolvedVendorId,
            category: v.category,
            referred_by: me.id,
          })
          .select("id")
          .single();
        referralId = insRef?.id;
      }
    }

    if (referralId) {
      const { data: existingComm } = await supabase
        .from("vendor_commissions")
        .select("id, deal_amount, expected_amount")
        .eq("referral_id", referralId)
        .maybeSingle();

      const nextStatus = commission_amount > 0 ? "agreed" : "not_agreed";
      if (existingComm) {
        await supabase
          .from("vendor_commissions")
          .update({
            deal_amount: agreed_vendor_amount,
            commission_type: commission_amount > 0 ? "fixed" : "none",
            agreed_fixed: commission_amount,
            expected_amount: commission_amount,
            status: commission_status === "received" ? "received" : nextStatus,
          })
          .eq("id", existingComm.id);
      } else {
        await supabase.from("vendor_commissions").insert({
          referral_id: referralId,
          deal_amount: agreed_vendor_amount,
          commission_type: commission_amount > 0 ? "fixed" : "none",
          agreed_fixed: commission_amount,
          expected_amount: commission_amount,
          status: nextStatus,
        });
      }
    }
  }

  revalidatePath("/admin/vendors");
  if (resolvedVendorId) revalidatePath(`/admin/vendors/${resolvedVendorId}`);
  revalidatePath("/admin/reports");
  revalidatePath("/admin/calendar");
  revalidatePath("/admin");
}


export async function recordVendorTransaction(formData: FormData) {
  const me = await requireAdmin();
  const supabase = await createClient();

  const agreement_id = String(formData.get("agreement_id") ?? "");
  const vendor_id = String(formData.get("vendor_id") ?? "");
  const kind = String(formData.get("kind") ?? "vendor_payment") === "commission_receipt" ? "commission_receipt" : "vendor_payment";
  const amount = Math.max(0, Number(formData.get("amount")) || 0);
  const payment_date = String(formData.get("payment_date") ?? "") || new Date().toISOString().slice(0, 10);
  const payment_mode = String(formData.get("payment_mode") ?? "upi");
  const transaction_reference = String(formData.get("transaction_reference") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (!agreement_id || !vendor_id || amount <= 0) return;

  const { data: ag } = await supabase
    .from("vendor_agreements")
    .select("booking_id, agreed_vendor_amount, commission_amount, vendor_paid_amount, commission_received_amount")
    .eq("id", agreement_id)
    .maybeSingle();

  if (!ag) return;

  await supabase.from("vendor_payment_transactions").insert({
    agreement_id,
    vendor_id,
    booking_id: ag.booking_id,
    kind,
    amount,
    payment_date,
    payment_mode,
    transaction_reference,
    notes,
    recorded_by: me.id,
  });

  if (ag) {
    if (kind === "vendor_payment") {
      const nextPaid = Number(ag.vendor_paid_amount || 0) + amount;
      const nextStatus = nextPaid >= Number(ag.agreed_vendor_amount || 0) && Number(ag.agreed_vendor_amount || 0) > 0
        ? "paid"
        : "partially_paid";
      await supabase
        .from("vendor_agreements")
        .update({ vendor_paid_amount: nextPaid, payment_status: nextStatus, updated_at: new Date().toISOString() })
        .eq("id", agreement_id);
    } else {
      const nextCommRec = Number(ag.commission_received_amount || 0) + amount;
      const nextCommStatus = nextCommRec >= Number(ag.commission_amount || 0) && Number(ag.commission_amount || 0) > 0
        ? "received"
        : "partially_received";
      await supabase
        .from("vendor_agreements")
        .update({ commission_received_amount: nextCommRec, commission_status: nextCommStatus, updated_at: new Date().toISOString() })
        .eq("id", agreement_id);
    }
  }

  revalidatePath("/admin/vendors");
  revalidatePath(`/admin/vendors/${vendor_id}`);
  revalidatePath("/admin/reports");
  revalidatePath("/admin");
}
