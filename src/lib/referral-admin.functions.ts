import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { audit, requireAdmin } from "./admin.server";

export const getReferralAdmin = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db } = await requireAdmin(context);
  const [{ data: applications, error: ae }, { data: withdrawals, error: we }] = await Promise.all([
    db.from("referral_accounts").select("*").neq("creator_status", "member").order("creator_submitted_at", { ascending: false }).limit(200),
    db.from("referral_withdrawals").select("*").order("created_at", { ascending: false }).limit(200),
  ]);
  if (ae) throw ae;
  if (we) throw we;
  const ids = [...new Set([...(applications ?? []).map((row) => row.customer_id), ...(withdrawals ?? []).map((row) => row.customer_id)])];
  const { data: customers } = ids.length ? await db.from("customers").select("id,display_name,email").in("id", ids) : { data: [] };
  const people = new Map((customers ?? []).map((row) => [row.id, row]));
  return {
    applications: (applications ?? []).map((row) => ({ ...row, customer: people.get(row.customer_id) ?? null })),
    withdrawals: (withdrawals ?? []).map((row) => ({ ...row, customer: people.get(row.customer_id) ?? null })),
  };
});

export const reviewReferralCreator = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ customer_id: z.string().uuid(), approve: z.boolean(), note: z.string().max(500).default("") }).parse(input))
  .handler(async ({ context, data }) => {
    const admin = await requireAdmin(context);
    const { error } = await admin.db.rpc("referral_review_creator", { _customer: data.customer_id, _approve: data.approve, _note: data.note });
    if (error) throw new Error(error.message.includes("CREATOR_NOT_PENDING") ? "Pengajuan sudah diproses admin lain." : "Pengajuan kreator gagal diproses.");
    await audit(admin, data.approve ? "referral_creator_approved" : "referral_creator_rejected", "referral_account", data.customer_id, { note: data.note });
    return { ok: true };
  });

export const reviewReferralWithdrawal = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ withdrawal_id: z.string().uuid(), status: z.enum(["paid", "rejected"]), note: z.string().max(500).default("") }).parse(input))
  .handler(async ({ context, data }) => {
    const admin = await requireAdmin(context);
    const { error } = await admin.db.rpc("referral_review_withdrawal", { _withdrawal: data.withdrawal_id, _status: data.status, _note: data.note });
    if (error) throw new Error(error.message.includes("WITHDRAWAL_NOT_PENDING") ? "Penarikan sudah diproses admin lain." : "Penarikan gagal diproses.");
    await audit(admin, data.status === "paid" ? "referral_withdrawal_paid" : "referral_withdrawal_rejected", "referral_withdrawal", data.withdrawal_id, { note: data.note });
    return { ok: true };
  });
