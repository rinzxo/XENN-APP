import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getCustomer, isCustomerEmailVerified } from "./customer-api.server";
import { creatorApplicationSchema, referralCodeSchema, referralRewardFor, withdrawalSchema } from "./referral-rules";
import { currentPaidMembership, resellerGate } from "./reseller-rules";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
function fail(message: string, status = 400) { return json({ ok: false, error: message }, status); }
function rpcError(message: string) {
  const map: Record<string, string> = {
    REFERRAL_NOT_FOUND: "Kode referral tidak ditemukan.",
    SELF_REFERRAL: "Kamu tidak bisa memakai kode undangan sendiri.",
    SUBSCRIPTION_REQUIRED: "Langganan aktif diperlukan untuk mengajukan Kreator Preset.",
    CREATOR_ALREADY_PENDING: "Pengajuan kreatormu sedang menunggu admin.",
    CREATOR_ALREADY_APPROVED: "Kamu sudah menjadi Kreator Preset terverifikasi.",
    MIN_WITHDRAWAL: "Minimal penarikan Rp10.000.",
    INSUFFICIENT_REFERRAL_BALANCE: "Saldo referral tidak cukup.",
    WITHDRAWAL_PENDING: "Selesaikan penarikan yang sedang diproses terlebih dahulu.",
    WITHDRAWAL_NOT_PENDING: "Penarikan sudah diproses dan tidak dapat diubah.",
    REFERRAL_MODE_LOCKED: "Kamu sudah memilih Kreator Preset dan tidak bisa kembali menjadi Member Biasa.",
    REFERRAL_MODE_INVALID: "Jenis referral tidak valid.",
  };
  for (const [key, value] of Object.entries(map)) if (message.includes(key)) return value;
  return "Permintaan referral gagal diproses. Coba lagi.";
}

async function dashboard(customerId: string) {
  const { data: account, error: accountError } = await supabaseAdmin.rpc("referral_ensure_account", { _customer: customerId });
  if (accountError || !account) throw accountError ?? new Error("Akun referral gagal dibuat.");
  const now = new Date();
  const [memberships, attributions, rewards, withdrawals] = await Promise.all([
    supabaseAdmin.from("reseller_memberships").select("id,status,source,expires_at").eq("customer_id", customerId).neq("source", "trial").order("created_at", { ascending: false }),
    supabaseAdmin.from("referral_attributions").select("invitee_customer_id,created_at").eq("referrer_customer_id", customerId).order("created_at", { ascending: false }).limit(200),
    supabaseAdmin.from("referral_rewards").select("id,invitee_customer_id,amount,created_at").eq("referrer_customer_id", customerId).order("created_at", { ascending: false }).limit(500),
    supabaseAdmin.from("referral_withdrawals").select("*").eq("customer_id", customerId).order("created_at", { ascending: false }).limit(50),
  ]);
  const current = currentPaidMembership(memberships.data ?? [], now);
  const eligible = true; // Referral is available to every authenticated customer.
  const inviteeIds = (attributions.data ?? []).map((row) => row.invitee_customer_id);
  const { data: people } = inviteeIds.length ? await supabaseAdmin.from("customers").select("id,display_name").in("id", inviteeIds) : { data: [] };
  const names = new Map((people ?? []).map((person) => [person.id, person.display_name]));
  const rewardRows = rewards.data ?? [];
  const invitees = (attributions.data ?? []).map((row) => {
    const ownRewards = rewardRows.filter((reward) => reward.invitee_customer_id === row.invitee_customer_id);
    return { id: row.invitee_customer_id, name: names.get(row.invitee_customer_id) ?? "Pengguna Xensyisme", joined_at: row.created_at, payments: ownRewards.length, earned: ownRewards.reduce((sum, reward) => sum + reward.amount, 0) };
  });
  return {
    account,
    eligible,
    membership: current ? { plan_active: resellerGate(current, now).allowed, expires_at: current.expires_at, creator_trial: current.source === "creator_trial" } : null,
    rate: referralRewardFor(account.creator_status),
    invitees,
    rewards: rewardRows.slice(0, 100),
    withdrawals: withdrawals.data ?? [],
  };
}

export async function handleReferral(request: Request): Promise<Response> {
  try {
    const me = await getCustomer(request);
    if (!me) return fail("Masuk ke akun Xensyisme untuk membuka referral.", 401);
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const action = z.enum(["state", "bind", "set_mode", "apply_creator", "withdraw", "cancel_withdrawal"]).catch("state").parse(body["action"]);
    const { data: allowed } = await supabaseAdmin.rpc("hit_rate_limit", { _bucket: `referral:${me.id}`, _max: 120, _window_seconds: 60 });
    if (allowed === false) return fail("Terlalu banyak permintaan. Tunggu sebentar.", 429);

    if (action === "bind") {
      const parsed = referralCodeSchema.safeParse(body["code"]);
      if (!parsed.success) return fail("Kode referral tidak valid.");
      const { error } = await supabaseAdmin.rpc("referral_bind", { _invitee: me.id, _code: parsed.data });
      if (error) return fail(rpcError(error.message));
    } else if (action === "set_mode") {
      const parsed = z.enum(["member", "creator"]).safeParse(body["mode"]);
      if (!parsed.success) return fail("Jenis referral tidak valid.");
      const { error } = await supabaseAdmin.rpc("referral_set_mode", { _customer: me.id, _mode: parsed.data });
      if (error) return fail(rpcError(error.message));
    } else if (action === "apply_creator") {
      const parsed = creatorApplicationSchema.safeParse(body);
      if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Data kreator tidak valid.");
      const { error } = await supabaseAdmin.rpc("referral_apply_creator", { _customer: me.id, _full_name: parsed.data.full_name, _tiktok_name: parsed.data.tiktok_name, _tiktok_url: parsed.data.tiktok_url, _instagram_url: parsed.data.instagram_url, _youtube_url: parsed.data.youtube_url });
      if (error) return fail(rpcError(error.message));
      const { error: modeError } = await supabaseAdmin.rpc("referral_set_mode", { _customer: me.id, _mode: "creator" });
      if (modeError && !modeError.message.includes("REFERRAL_MODE_LOCKED")) return fail(rpcError(modeError.message));
    } else if (action === "withdraw") {
      if (!isCustomerEmailVerified(me)) {
        return json({ ok: false, error: "EMAIL_NOT_VERIFIED", message: "Verifikasi email terlebih dahulu di menu Profil sebelum menarik komisi." }, 403);
      }
      const parsed = withdrawalSchema.safeParse(body);
      if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Data penarikan tidak valid.");
      const { error } = await supabaseAdmin.rpc("referral_request_withdrawal", { _customer: me.id, _amount: parsed.data.amount, _method: parsed.data.method, _destination_name: parsed.data.destination_name, _destination_number: parsed.data.destination_number, _bank_name: parsed.data.bank_name });
      if (error) return fail(rpcError(error.message));
    } else if (action === "cancel_withdrawal") {
      const id = z.string().uuid().safeParse(body["withdrawal_id"]);
      if (!id.success) return fail("Penarikan tidak valid.");
      const { error } = await supabaseAdmin.rpc("referral_cancel_withdrawal", { _customer: me.id, _withdrawal: id.data });
      if (error) return fail(rpcError(error.message));
    }
    return json({ ok: true, ...(await dashboard(me.id)) });
  } catch (error) {
    console.error("[referral]", error);
    return fail(error instanceof Error && error.message.includes("SUBSCRIPTION_REQUIRED") ? rpcError(error.message) : "Referral sedang tidak dapat dimuat. Coba lagi.", 500);
  }
}
