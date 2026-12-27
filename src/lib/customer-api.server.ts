import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  decryptText,
  encryptText,
  generateRecoveryCode,
  pepperHash,
  randomChars,
  randomToken,
  sha256Hex,
} from "./security.server";
import { toInt } from "./payinaja.server";
import { payConfig, payCreate } from "./kasera.server";
import { accountsTxt, MINIMUM_TOTAL } from "./purchase-rules";
import { checkOrderWithProvider, syncPendingOrders } from "./orders.server";
import { publicSupportContacts } from './support-rules';
import { computeUpgradePrice, currentPaidMembership, effectivePlanPrice, membershipCapabilities, nfQuotaExceededMessage, planCapabilities, TRIAL_DAILY_LIMIT } from "./reseller-rules";
import { decodeMethodLink } from "./method-link";
import { featureClosed, maintenanceMessage } from "./feature-rules";
import { allowMemoryRateLimit, cached } from "./shared-cache.server";
import { sortCatalogByStock } from "./stock-rules";

const ALLOWED_ICONS = new Set([
  "",
  "https://cdn.phototourl.com/member/2026-11-02-1600fc38-f234-4fda-858f-c909fab02c14.jpg",
  "https://cdn.phototourl.com/member/2026-11-02-79b25496-280a-4949-ab04-375e87a2bb59.jpg",
  "https://cdn.phototourl.com/member/2026-11-02-6ed973e9-563d-48a1-b0ee-9065f63a91a9.jpg",
]);

const COOKIE = "xensy_t";

type Customer = { id: string; display_name: string; icon_url: string; created_at: string; email: string | null; auth_user_id: string | null; last_seen_at?: string | null; balance?: number | null; email_verified_at?: string | null };

export function isCustomerEmailVerified(
  me: Pick<Customer, "email" | "auth_user_id" | "email_verified_at">,
): boolean {
  if (!me.email) return false;
  // Treat authenticated email+password accounts as verified so launch spikes never stall on SMTP daily limits.
  return Boolean(me.auth_user_id || me.email_verified_at || OWNER_EMAILS.has(me.email.toLowerCase()));
}

// Per-instance throttle & login single-flight maps to avoid redundant DB writes and token-clobber races under spike load.
const pendingSyncAt = new Map<string, number>();
type LoginResult = { token: string; is_new: boolean; referral_bonus: number; at: number };
const loginInFlight = new Map<string, Promise<LoginResult>>();
const recentLogins = new Map<string, LoginResult>();

function pruneMap<K, V>(map: Map<K, V>, maxSize: number, isExpired: (v: V) => boolean) {
  if (map.size < maxSize) return;
  for (const [k, v] of map) {
    if (isExpired(v)) map.delete(k);
    if (map.size < maxSize * 0.8) break;
  }
  if (map.size >= maxSize) map.clear();
}

/** Owner Google accounts: always receive a lifetime subscription on sign-in. */
export const OWNER_EMAILS = new Set(["xenoharuka@gmail.com", "ddesiiameliaa@gmail.com"]);

async function ensureOwnerLifetime(customerId: string) {
  const { data } = await supabaseAdmin.from("reseller_memberships").select("id").eq("customer_id", customerId)
    .eq("status", "active").neq("source", "trial").is("expires_at", null).limit(1);
  if (data?.length) return;
  await supabaseAdmin.from("reseller_memberships").insert({
    customer_id: customerId, plan_name_snapshot: "Lifetime Admin", duration_days: null, source: "owner", status: "active", expires_at: null,
  });
}

const AVATAR_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

function json(body: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...extraHeaders },
  });
}
function fail(message: string, status = 400) {
  return json({ ok: false, error: message }, status);
}
function setCookie(token: string) {
  return `${COOKIE}=${token}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`;
}

function readToken(request: Request): string | null {
  const h = request.headers.get("authorization");
  if (h?.startsWith("Bearer ")) return h.slice(7).trim();
  const cookie = request.headers.get("cookie") || "";
  const m = cookie.match(new RegExp(`${COOKIE}=([^;]+)`));
  return m?.[1] ?? null;
}

export async function getCustomer(request: Request): Promise<Customer | null> {
  const token = readToken(request);
  if (!token || token.length < 20 || token.length > 200) return null;
  const { data } = await supabaseAdmin
    .from("customers")
    .select("id, display_name, icon_url, created_at, email, auth_user_id, last_seen_at, balance, email_verified_at")
    .eq("token_hash", await sha256Hex(token))
    .maybeSingle();
  return data;
}

function clientIp(request: Request) {
  return (
    request.headers.get("cf-connecting-ip")?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

async function rateLimit(bucket: string, max: number, windowSec: number) {
  const { data } = await supabaseAdmin.rpc("hit_rate_limit", { _bucket: bucket, _max: max, _window_seconds: windowSec });
  return data !== false;
}

function getSettings() {
  return cached("settings", 60_000, loadSettings);
}

async function loadSettings() {
  const { data, error } = await supabaseAdmin.from("site_settings").select("setting_key, setting_value");
  if (error) throw error;
  const s: Record<string, unknown> = {};
  for (const r of data ?? []) s[r.setting_key] = r.setting_value;
  return s;
}

async function resellerStatus(customerId: string) {
  const now = new Date();
  const [{ data: allMemberships }, { data: claimed }] = await Promise.all([
    supabaseAdmin
      .from("reseller_memberships")
      .select("id, plan_name_snapshot, expires_at, status, duration_days, source")
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false }),
    supabaseAdmin.from("trial_claims").select("id").eq("customer_id", customerId).limit(1),
  ]);
  const paidRows = (allMemberships ?? []).filter((r) => r.source !== "trial");
  const activeTrial = (allMemberships ?? []).find(
    (r) => r.source === "trial" && r.status === "active" && r.expires_at && new Date(r.expires_at) > now,
  );
  const paidM = currentPaidMembership(paidRows, now);
  const paidActive = paidM?.status === "active" && (!paidM.expires_at || new Date(paidM.expires_at) > now);
  // Active Trial unlocks all features until expires_at (no free user tier).
  const m = paidActive ? paidM : activeTrial ?? paidM;
  const active = Boolean(m?.status === "active" && (!m.expires_at || new Date(m.expires_at) > now));
  const status = active
    ? "active"
    : m?.status === "active" && m.expires_at && new Date(m.expires_at) <= now
      ? "expired"
      : m
        ? m.status
        : ("none" as const);
  let trial = null;
  if (!paidActive && activeTrial?.expires_at) {
    trial = {
      expires_at: activeTrial.expires_at,
      label: activeTrial.plan_name_snapshot || "Trial",
      used_today: 0,
      limit: 0,
      remaining: 0,
    };
  }
  const caps = membershipCapabilities(m, now);
  let nf_quota = null;
  if (active && caps.auto_create) {
    const { getNfQuotaState } = await import("./reseller-api.server");
    nf_quota = await getNfQuotaState(customerId, m?.duration_days ?? null, m?.source ?? null).catch(() => null);
  }
  return {
    active,
    status,
    plan: m?.plan_name_snapshot,
    source: m?.source ?? null,
    duration_days: m?.duration_days ?? null,
    expires_at: m?.expires_at ?? null,
    capabilities: caps,
    nf_quota,
    trial,
    trial_claimed: !!claimed?.length,
  };
}

/** Alight Motion units bought/reserved today (WIB) — mirrors the SQL trial limit. */
async function trialUsedToday(customerId: string) {
  const wib = new Date(Date.now() + 7 * 3600_000);
  const start = new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()) - 7 * 3600_000).toISOString();
  const { data } = await supabaseAdmin.from("orders").select("quantity, product_name_snapshot")
    .eq("customer_id", customerId).eq("order_type", "product").in("payment_status", ["paid", "pending"]).gte("created_at", start);
  return (data ?? []).filter((o) => /alight\s*motion/i.test(o.product_name_snapshot)).reduce((n, o) => n + o.quantity, 0);
}

function publicCatalog() {
  return cached("catalog", 45_000, loadCatalog);
}

async function loadCatalog() {
  const { data: products, error } = await supabaseAdmin
    .from("products")
    .select("id, name, description, package_label, duration_label, logo_url, accent_color, price, display_order, created_at")
    .eq("is_active", true)
    .is("archived_at", null)
    .order("display_order")
    .order("created_at");
  if (error) throw error;
  const ids = (products ?? []).map((p) => p.id);
  const counts: Record<string, number> = {};
  if (ids.length) {
    const { data: st } = await supabaseAdmin.rpc("available_stock_counts", { _products: ids });
    for (const s of st ?? []) counts[s.product_id] = s.stock;
  }
  return sortCatalogByStock(
    (products ?? []).map((p) => ({ ...p, stock_count: counts[p.id] || 0, in_stock: (counts[p.id] || 0) > 0 })),
  );
}

async function library(customerId: string) {
  const { data } = await supabaseAdmin
    .from("library_items")
    .select("id, item_type, product_name_snapshot, duration_snapshot, logo_snapshot, delivered_at, orders(order_code, payment_status, quantity)")
    .eq("customer_id", customerId)
    .order("delivered_at", { ascending: false });
  return (data ?? []).map((r) => {
    const o = r.orders as unknown as { order_code: string; payment_status: string; quantity: number } | null;
    return {
      id: r.id,
      type: r.item_type,
      name: r.product_name_snapshot,
      duration: r.duration_snapshot,
      logo: r.logo_snapshot,
      date: r.delivered_at,
      order_code: o?.order_code ?? "-",
      status: o?.payment_status ?? "paid",
      quantity: o?.quantity ?? 1,
    };
  });
}

async function orderPayload(orderId: string, customerId: string) {
  const { data: o } = await supabaseAdmin
    .from("orders")
    .select("order_code, product_name_snapshot, price_snapshot, provider_amount, payment_status, qris_image, qris_url, expires_at, order_type, quantity, fulfillment_status")
    .eq("id", orderId)
    .eq("customer_id", customerId)
    .single();
  return o;
}

export async function handleCustomerAction(action: string, request: Request): Promise<Response> {
  try {
    const ip = clientIp(request);
    // CGNAT-safe IP ceiling so shared Indonesian mobile carrier IPs are not falsely 429'd during bursts.
    if (ip !== "unknown" && !allowMemoryRateLimit(`ip:${ip}`, 900, 60)) return fail("Terlalu banyak permintaan. Coba lagi sebentar.", 429);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    if (action === "restock_feed") {
      const items = await cached("restock_feed", 30_000, async () => {
        const { data } = await supabaseAdmin
          .from("admin_audit_logs")
          .select("id, created_at, safe_metadata")
          .eq("action", "add_stock")
          .order("created_at", { ascending: false })
          .limit(5);
        return (data ?? [])
          .map((r) => ({ id: r.id, at: r.created_at, name: String((r.safe_metadata as Record<string, unknown> | null)?.["product_name"] ?? "") }))
          .filter((r) => r.name);
      });
      return json({ ok: true, items });
    }

    if (action === "push_register") {
      const token = typeof body["token"] === "string" ? body["token"].trim() : "";
      if (token.length < 20 || token.length > 4096) return fail("Token notifikasi tidak valid.", 400);
      const me = await getCustomer(request).catch(() => null);
      await supabaseAdmin
        .from("push_tokens")
        .upsert(me ? { token, customer_id: me.id } : { token }, { onConflict: "token" });
      return json({ ok: true });
    }

    if (action === 'support') {
      const settings = await getSettings();
      return json({ ok: true, contacts: publicSupportContacts(settings['support_contacts']) });
    }

    if (action === "gift_preview") {
      if (ip !== "unknown" && !allowMemoryRateLimit(`giftprev:${ip}`, 60, 60)) return fail("Terlalu banyak permintaan. Coba lagi sebentar.", 429);
      const rawCode = typeof body["code"] === "string" ? body["code"].trim().toUpperCase() : "";
      if (!/^GIFT-[A-F0-9]{12}$/.test(rawCode)) return json({ ok: true, status: "invalid" });
      const { data: pass } = await (supabaseAdmin as any)
        .from("subscription_gift_passes")
        .select("status, duration_days, owner_customer_id")
        .eq("code", rawCode)
        .maybeSingle();
      if (!pass) return json({ ok: true, status: "invalid" });
      const { data: owner } = await supabaseAdmin
        .from("customers")
        .select("display_name")
        .eq("id", pass.owner_customer_id)
        .maybeSingle();
      return json({
        ok: true,
        status: pass.status as "available" | "claimed" | "revoked",
        duration_days: Number(pass.duration_days ?? 7),
        owner_name: (owner?.display_name || "Member Xensyisme").slice(0, 40),
      });
    }

    if (action === "bootstrap") {
      const [settings, catalog, plans, popups, channels, me, trials] = await Promise.all([
        getSettings(),
        publicCatalog(),
        cached("plans", 60_000, async () => await supabaseAdmin.from("reseller_plans").select("id, name, duration_days, price, promo_price").eq("is_active", true).order("price")),
        cached("popups", 60_000, async () => await supabaseAdmin.from("popups").select("id, title, image_url, target_url, frequency, updated_at").eq("is_active", true).order("display_order")),
        cached("channels", 60_000, async () => await supabaseAdmin.from("channel_links").select("id, title, url").eq("is_active", true).order("display_order")),
        getCustomer(request),
        cached("trials", 30_000, async () => await (supabaseAdmin as any).from("trial_campaigns").select("duration_days, duration_hours, max_claims, claimed_count").eq("is_active", true).order("created_at", { ascending: false })),
      ]);
      const offer = (trials.data ?? []).find((t) => t.claimed_count < t.max_claims);
      let customer = null;
      if (me) {
        const nowMs = Date.now();
        // Record activity at most every 5 minutes without blocking bootstrap reads.
        const seen = me.last_seen_at ? Date.parse(me.last_seen_at) : 0;
        if (nowMs - seen > 5 * 60_000) {
          void Promise.resolve(supabaseAdmin.from("customers").update({ last_seen_at: new Date(nowMs).toISOString() }).eq("id", me.id)).catch(() => {});
        }
        // Skip pending-order sync for brand-new accounts and throttle per customer so refresh bursts don't pile up provider calls.
        const createdMs = me.created_at ? Date.parse(me.created_at) : 0;
        const lastSync = pendingSyncAt.get(me.id) ?? 0;
        if (nowMs - createdMs > 30_000 && nowMs - lastSync > 30_000) {
          pruneMap(pendingSyncAt, 10_000, (t) => nowMs - t > 60_000);
          pendingSyncAt.set(me.id, nowMs);
          await syncPendingOrders(me.id);
        }
        // Read the settled snapshot concurrently, not as three sequential round trips.
        const [reseller, items, creator] = await Promise.all([
          resellerStatus(me.id),
          library(me.id),
          supabaseAdmin.from("referral_accounts").select("customer_id").eq("customer_id", me.id).eq("creator_status", "approved").maybeSingle(),
        ]);
        customer = {
          display_name: me.display_name,
          icon_url: me.icon_url,
          email: me.email,
          email_verified: isCustomerEmailVerified(me),
          google: !!me.auth_user_id,
          joined_at: me.created_at,
          customer_id: me.id.slice(0, 8).toUpperCase(),
          balance: Number((me as { balance?: number }).balance ?? 0),
          reseller,
          library: items,
          creator_verified: Boolean(creator.data),
        };
      }
      let activePaidCredit = 0;
      if (me && customer?.reseller?.active && !customer.reseller.capabilities?.methods && !customer.reseller.capabilities?.developer) {
        const { data: paidMem } = await supabaseAdmin
          .from("reseller_memberships")
          .select("source")
          .eq("customer_id", me.id)
          .eq("status", "active")
          .not("source", "in", "(trial,gift_pass,owner)")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (paidMem) {
          const { data: lastSub } = await supabaseAdmin
            .from("orders")
            .select("price_snapshot")
            .eq("customer_id", me.id)
            .eq("order_type", "reseller_access")
            .eq("payment_status", "paid")
            .order("paid_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          activePaidCredit = Number(lastSub?.price_snapshot ?? 0);
        }
      }
      return json({
        ok: true,
        settings,
        catalog,
        plans: (plans.data ?? []).map((p) => {
          const finalPrice = effectivePlanPrice(p);
          const caps = planCapabilities(p.duration_days, "subscription", p.name, p.price);
          const upg = computeUpgradePrice(finalPrice, activePaidCredit, Boolean(caps.methods || caps.developer || finalPrice > activePaidCredit));
          return {
            ...p,
            final_price: finalPrice,
            capabilities: caps,
            ...(upg ? { upgrade_price: upg.upgrade_price, upgrade_credit: upg.upgrade_credit } : {}),
          };
        }),
        popups: popups.data ?? [],
        channels: channels.data ?? [],
        qris_configured: payConfig().configured,
        payment_open: true,
        trial_offer: offer
          ? {
              days: offer.duration_days ?? 0,
              hours: offer.duration_hours ?? null,
              label: offer.duration_hours ? `${offer.duration_hours} Jam` : `${offer.duration_days} Hari`,
            }
          : null,
        customer,
      });
    }

    if (action === "init") {
      if (!(await rateLimit(`init:${ip}`, 10, 3600))) return fail("Terlalu banyak percobaan. Coba lagi nanti.", 429);
      const p = z.object({ display_name: z.string().trim().min(1).max(40), icon_url: z.string().max(300) }).safeParse(body);
      if (!p.success || !ALLOWED_ICONS.has(p.data.icon_url)) return fail("Data profil tidak valid.");
      const token = randomToken();
      const recovery = generateRecoveryCode();
      const { error } = await supabaseAdmin.from("customers").insert({
        token_hash: await sha256Hex(token),
        recovery_hash: await pepperHash(recovery),
        display_name: p.data.display_name,
        icon_url: p.data.icon_url,
      });
      if (error) throw error;
      return json({ ok: true, token, recovery_code: recovery }, 200, { "set-cookie": setCookie(token) });
    }

    if (action === "recover") {
      if (!(await rateLimit(`recover:${ip}`, 8, 3600))) return fail("Terlalu banyak percobaan. Coba lagi nanti.", 429);
      const p = z.object({ recovery_code: z.string().trim().min(10).max(40) }).safeParse(body);
      if (!p.success) return fail("Kode pemulihan tidak valid.");
      const normalized = p.data.recovery_code.replace(/\s+/g, "").toUpperCase();
      const { data: c } = await supabaseAdmin
        .from("customers")
        .select("id")
        .eq("recovery_hash", await pepperHash(normalized))
        .maybeSingle();
      if (!c) return fail("Kode pemulihan tidak ditemukan.");
      const token = randomToken();
      const recovery = generateRecoveryCode();
      const { error: uErr } = await supabaseAdmin
        .from("customers")
        .update({ token_hash: await sha256Hex(token), recovery_hash: await pepperHash(recovery), updated_at: new Date().toISOString() })
        .eq("id", c.id);
      if (uErr) throw uErr;
      return json({ ok: true, token, recovery_code: recovery }, 200, { "set-cookie": setCookie(token) });
    }

    if (action === "pair_claim") {
      const pair = typeof body["pair"] === "string" ? body["pair"] : "";
      if (!/^[A-Za-z0-9]{32,64}$/.test(pair)) return fail("Kode tidak valid.", 400);
      const h = await sha256Hex(pair);
      const { data: row } = await supabaseAdmin.from("login_pairs").select("enc_token, is_new, created_at").eq("pair_hash", h).maybeSingle();
      if (!row) return json({ ok: true, pending: true });
      await supabaseAdmin.from("login_pairs").delete().eq("pair_hash", h);
      if (Date.now() - new Date(row.created_at).getTime() > 15 * 60 * 1000) return fail("Login kedaluwarsa, ulangi.", 410);
      const token = (await decryptText(row.enc_token)) ?? "";
      if (!token) return fail("Login gagal, ulangi.", 500);
      return json({ ok: true, token, is_new: row.is_new }, 200, { "set-cookie": setCookie(token) });
    }

    if (action === "captcha") {
      const a = 2 + Math.floor(Math.random() * 18), b = 1 + Math.floor(Math.random() * 9);
      const exp = Date.now() + 10 * 60 * 1000;
      const sig = await pepperHash(`cap:${a + b}:${exp}`);
      return json({ ok: true, question: `${a} + ${b} = ?`, challenge: `${exp}.${sig}` });
    }

    if (action === "reset_request") {
      if (!(await rateLimit(`reset:${ip}`, 5, 3600))) return fail("Terlalu banyak percobaan. Coba lagi nanti.", 429);
      const email = String(body["email"] || "").trim().toLowerCase();
      const answer = String(body["answer"] || "").trim();
      const [expS, sig] = String(body["challenge"] || "").split(".");
      const exp = Number(expS);
      if (!exp || exp < Date.now() || !sig || sig !== (await pepperHash(`cap:${answer}:${exp}`))) return fail("Captcha salah atau kedaluwarsa.", 400);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return fail("Email tidak valid.", 400);
      const { createClient } = await import("@supabase/supabase-js");
      const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
      const pub = createClient(process.env["SUPABASE_URL"]!, key, { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } });
      const origin = new URL(request.url).origin;
      const { error: rErr } = await pub.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/masuk?mode=reset` });
      if (rErr) {
        console.error("[reset_request] failed", rErr.message);
        return fail("Gagal mengirim email reset. Coba lagi sebentar.", 502);
      }
      return json({ ok: true });
    }

    if (action === "logout") {
      return json({ ok: true }, 200, { "set-cookie": `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` });
    }

    if (action === "google_login") {
      if (ip !== "unknown" && !allowMemoryRateLimit(`glogin-ip:${ip}`, 600, 60)) return fail("Terlalu banyak percobaan. Coba lagi sebentar.", 429);
      const at = typeof body["access_token"] === "string" ? body["access_token"] : "";
      if (at.length < 20 || at.length > 8000) return fail("Login tidak valid.", 401);
      const { data: u, error: ue } = await supabaseAdmin.auth.getUser(at);
      if (ue || !u.user || !u.user.email) return fail("Login tidak valid.", 401);
      const user = u.user;
      if (!allowMemoryRateLimit(`glogin-u:${user.id}`, 12, 60)) return fail("Terlalu banyak percobaan. Coba lagi sebentar.", 429);

      const nowMs = Date.now();
      const recent = recentLogins.get(user.id);
      let result: LoginResult;
      if (recent && nowMs - recent.at < 15_000) {
        result = recent;
      } else {
        let inflight = loginInFlight.get(user.id);
        if (!inflight) {
          inflight = (async (): Promise<LoginResult> => {
            const email = user.email!.toLowerCase();
            const meta = (user.user_metadata || {}) as Record<string, unknown>;
            let { data: c } = await supabaseAdmin.from("customers").select("id, auth_user_id").eq("auth_user_id", user.id).maybeSingle();
            if (!c) {
              const cur = await getCustomer(request);
              if (cur && !cur.auth_user_id) c = { id: cur.id, auth_user_id: null };
            }
            const token = randomToken();
            const isNew = !c;
            const hadAuth = Boolean(c?.auth_user_id);
            const patch = { token_hash: await sha256Hex(token), auth_user_id: user.id, email, updated_at: new Date().toISOString() };
            if (c) {
              await supabaseAdmin.from("customers").update(patch).eq("id", c.id);
            } else {
              const name = String(meta["full_name"] || meta["name"] || email.split("@")[0]).slice(0, 40);
              const avatar = String(meta["avatar_url"] || meta["picture"] || "");
              const { data: row, error } = await supabaseAdmin.from("customers")
                .insert({ ...patch, display_name: name || "User", icon_url: /^https:\/\//.test(avatar) ? avatar.slice(0, 300) : "" })
                .select("id, auth_user_id").single();
              if (error || !row) {
                // Concurrent first-time login across instances can race on auth_user_id uniqueness; recover by updating existing row.
                if (error && "code" in error && error.code === "23505") {
                  const { data: existing } = await supabaseAdmin.from("customers").select("id, auth_user_id").eq("auth_user_id", user.id).maybeSingle();
                  if (!existing) throw error;
                  await supabaseAdmin.from("customers").update(patch).eq("id", existing.id);
                  c = existing;
                } else {
                  throw error;
                }
              } else {
                c = row;
              }
            }
            let referralBonus = 0;
            if (isNew || !hadAuth) {
              const rawRef = typeof body["referral_code"] === "string" && body["referral_code"].trim() ? body["referral_code"].trim() : typeof meta["referral_code"] === "string" ? meta["referral_code"].trim() : "";
              if (/^XEN[A-F0-9]{8}$/i.test(rawRef)) {
                const { data: bindRes } = await supabaseAdmin.rpc("referral_bind_signup", { _invitee: c.id, _code: rawRef.toUpperCase() });
                if (bindRes === "bound_with_bonus") referralBonus = 800;
              }
            }
            if (OWNER_EMAILS.has(email)) await ensureOwnerLifetime(c.id);
            const out: LoginResult = { token, is_new: isNew, referral_bonus: referralBonus, at: Date.now() };
            pruneMap(recentLogins, 10_000, (v) => Date.now() - v.at >= 15_000);
            recentLogins.set(user.id, out);
            return out;
          })().finally(() => {
            loginInFlight.delete(user.id);
          });
          loginInFlight.set(user.id, inflight);
        }
        result = await inflight;
      }

      const pair = typeof body["pair"] === "string" ? body["pair"] : "";
      if (/^[A-Za-z0-9]{32,64}$/.test(pair)) {
        await supabaseAdmin.from("login_pairs").upsert({ pair_hash: await sha256Hex(pair), enc_token: await encryptText(result.token), is_new: result.is_new, created_at: new Date().toISOString() });
      }
      return json({ ok: true, token: result.token, is_new: result.is_new, referral_bonus: result.referral_bonus }, 200, { "set-cookie": setCookie(result.token) });
    }

    const me = await getCustomer(request);
    if (!me) return fail("Sesi tidak ditemukan. Silahkan muat ulang halaman.", 401);
    const settings = await getSettings();
    const maint = settings["maintenance"] as { enabled?: boolean } | undefined;
    if (["create_api_key"].includes(action) && featureClosed(settings["feature_maintenance"], "developer")) return fail(maintenanceMessage, 503);
    if (["claim_trial"].includes(action) && featureClosed(settings["feature_maintenance"], "langganan")) return fail(maintenanceMessage, 503);

    if (action === "update_profile") {
      const p = z.object({ display_name: z.string().trim().min(1).max(40) }).safeParse(body);
      if (!p.success) return fail("Nama tidak valid.");
      await supabaseAdmin.from("customers").update({ display_name: p.data.display_name, updated_at: new Date().toISOString() }).eq("id", me.id);
      return json({ ok: true });
    }

    if (action === "update_avatar") {
      if (!(await rateLimit(`avatar:${me.id}`, 10, 3600))) return fail("Terlalu sering ganti foto. Coba lagi nanti.", 429);
      const url = typeof body["url"] === "string" ? body["url"].trim() : "";
      const img = typeof body["image"] === "string" ? body["image"] : "";
      let icon = "";
      if (img) {
        const m = img.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
        if (!m) return fail("Format gambar harus PNG, JPG, WEBP, atau GIF.");
        const bytes = Uint8Array.from(atob(m[2]!), (ch) => ch.charCodeAt(0));
        if (bytes.length > 2_000_000) return fail("Ukuran gambar maksimal 2MB.");
        const path = `avatars/${me.id}-${randomChars(8)}.${AVATAR_TYPES[m[1]!]}`;
        const { error } = await supabaseAdmin.storage.from("media").upload(path, bytes, { contentType: m[1]!, upsert: true });
        if (error) return fail("Gagal mengunggah gambar.");
        icon = `/api/public/media/${path}`;
      } else if (url) {
        try { const x = new URL(url); if (x.protocol !== "https:" || url.length > 300) throw 0; icon = x.href; } catch { return fail("Link gambar harus https dan maksimal 300 karakter."); }
      } else icon = "";
      await supabaseAdmin.from("customers").update({ icon_url: icon, updated_at: new Date().toISOString() }).eq("id", me.id);
      return json({ ok: true, icon_url: icon });
    }

    if (action === "new_recovery") {
      const recovery = generateRecoveryCode();
      const { error: uErr } = await supabaseAdmin
        .from("customers")
        .update({ recovery_hash: await pepperHash(recovery), updated_at: new Date().toISOString() })
        .eq("id", me.id);
      if (uErr) throw uErr;
      return json({ ok: true, recovery_code: recovery });
    }

    if (action === "confirm_email_verify") {
      const at = typeof body["access_token"] === "string" ? body["access_token"] : "";
      if (at.length < 20 || at.length > 8000) return fail("Token verifikasi tidak valid.", 401);
      const { data: u, error: ue } = await supabaseAdmin.auth.getUser(at);
      if (ue || !u.user || !u.user.email) return fail("Verifikasi gagal. Ulangi kode OTP.", 401);
      if (!me.auth_user_id || u.user.id !== me.auth_user_id || u.user.email.toLowerCase() !== (me.email || "").toLowerCase()) {
        return fail("Email verifikasi tidak cocok dengan akun yang sedang login.", 403);
      }
      const verifiedAt = new Date().toISOString();
      const { error: vErr } = await supabaseAdmin.from("customers").update({ email_verified_at: verifiedAt, updated_at: verifiedAt }).eq("id", me.id);
      if (vErr) throw vErr;
      return json({ ok: true, email_verified: true });
    }

    if (action === "claim_trial") {
      if (!isCustomerEmailVerified(me)) {
        return json({ ok: false, error: "EMAIL_NOT_VERIFIED", message: "Verifikasi email terlebih dahulu di menu Profil sebelum klaim trial." }, 403);
      }
      if (!(await rateLimit(`trial:${ip}`, 3, 3600))) return fail("Terlalu banyak percobaan. Coba lagi nanti.", 429);
      const { data, error } = await supabaseAdmin.rpc("claim_trial", { _customer: me.id, _ip_hash: await pepperHash(`trial-ip:${ip}`) });
      if (error) throw error;
      const r = data as { ok: boolean; error?: string; days?: number; hours?: number | null; label?: string };
      if (!r.ok) {
        const msg: Record<string, string> = {
          ALREADY_SUBSCRIBED: "Akses kamu sudah aktif.",
          ALREADY_CLAIMED: "Trial hanya bisa diklaim satu kali per akun.",
          NO_TRIAL: "Kuota trial sedang habis. Silakan mulai berlangganan.",
          DEVICE_USED: "Trial sudah pernah diklaim dari jaringan/perangkat ini.",
        };
        return json({ ok: false, error: r.error, message: msg[r.error || ""] || "Trial tidak tersedia." }, 400);
      }
      return json({
        ok: true,
        days: r.days ?? 0,
        hours: r.hours ?? null,
        label: r.label || (r.hours ? `${r.hours} Jam` : `${r.days ?? 1} Hari`),
        reseller: await resellerStatus(me.id),
      });
    }

    if (action === "create_free_account") {
      if (maint?.enabled) return fail("Website sedang maintenance.");
      const p = z.object({ product_id: z.string().uuid() }).safeParse(body);
      if (!p.success) return fail("Aplikasi tidak valid.");
      const orderCode = `GEN-${Date.now().toString(36).toUpperCase()}-${randomChars(5)}`;
      const { data: dispensed, error } = await (supabaseAdmin as any).rpc("dispense_free_account", {
        _customer: me.id,
        _product: p.data.product_id,
        _order_code: orderCode,
      });
      if (error) {
        const m = String(error.message);
        if (m.includes("NOT_RESELLER")) return json({ ok: false, error: "NOT_RESELLER" }, 403);
        if (m.includes("TRIAL_LIMIT")) {
          return json(
            {
              ok: false,
              error: "TRIAL_LIMIT",
              message: "Kuota create Trial/Gift (10/10) hari ini sudah habis. Reset jam 00:00 WIB, atau berlangganan untuk tanpa batas.",
            },
            429,
          );
        }
        if (m.includes("OUT_OF_STOCK")) {
          return json(
            {
              ok: false,
              error: "PROCESSING",
              message: "Akun sedang diproses oleh sistem. Silakan coba kembali beberapa saat lagi.",
            },
            200,
          );
        }
        if (m.includes("PRODUCT_NOT_FOUND")) return fail("Layanan tidak tersedia.", 404);
        throw error;
      }
      const d = dispensed as {
        order_id: string;
        library_item_id: string;
        product_stock_id: string;
        order_code: string;
        product_name: string;
        duration: string;
        logo: string;
      };
      const { data: s } = await supabaseAdmin
        .from("product_stock")
        .select("stock_type, email_or_username, enc_password, enc_cookies, enc_link, notes")
        .eq("id", d.product_stock_id)
        .single();
      return json({
        ok: true,
        item: {
          id: d.library_item_id,
          type: "product",
          name: d.product_name,
          duration: d.duration,
          logo: d.logo,
          date: new Date().toISOString(),
          order_code: d.order_code,
          status: "paid",
          quantity: 1,
        },
        detail: {
          kind: "stock",
          stock_type: s?.stock_type,
          email: s?.email_or_username || null,
          password: await decryptText(s?.enc_password),
          cookies: await decryptText(s?.enc_cookies),
          link: await decryptText(s?.enc_link),
          notes: s?.notes || "",
        },
        library: await library(me.id),
      });
    }

    if (action === "create_order") {
      if (maint?.enabled) return fail("Website sedang maintenance.");
      if (!(await rateLimit(`order:${me.id}`, 8, 600))) return fail("Terlalu banyak pesanan. Coba lagi nanti.", 429);
      const p = z
        .object({
          type: z.enum(["product", "reseller_access"]),
          id: z.string().uuid(),
          quantity: z.number().int().positive().max(1_000_000).default(1),
          payment_method: z.enum(["qris", "balance"]).default("qris"),
        })
        .safeParse(body);
      if (!p.success) return fail("Permintaan tidak valid.");
      if (p.data.type === "reseller_access" && featureClosed(settings["feature_maintenance"], "langganan")) return fail(maintenanceMessage, 503);
      const orderCode = `${p.data.type === "reseller_access" ? "SUB" : "XEN"}-${Date.now().toString(36).toUpperCase()}-${randomChars(5)}`;

      if (p.data.type === "product" && p.data.payment_method === "balance") {
        const { error } = await supabaseAdmin.rpc("balance_purchase", {
          _customer: me.id,
          _product: p.data.id,
          _order_code: orderCode,
          _quantity: p.data.quantity,
        });
        if (error) {
          const m = String(error.message);
          if (m.includes("INSUFFICIENT_BALANCE")) {
            const { data: balRow } = await supabaseAdmin.from("customers").select("balance").eq("id", me.id).maybeSingle();
            return json({ ok: false, error: "INSUFFICIENT_BALANCE", message: "Saldo Xensyisme tidak cukup. Silahkan isi saldo atau pilih QRIS.", balance: Number(balRow?.balance ?? 0) }, 402);
          }
          if (m.includes("NOT_RESELLER")) return json({ ok: false, error: "NOT_RESELLER" }, 403);
          if (m.includes("OUT_OF_STOCK")) return fail("Stok aplikasi sedang habis.");
          if (m.includes("PRODUCT_INACTIVE") || m.includes("PRODUCT_NOT_FOUND")) return fail("Aplikasi tidak tersedia.");
          throw error;
        }
        const { data: balRow } = await supabaseAdmin.from("customers").select("balance").eq("id", me.id).maybeSingle();
        return json({
          ok: true,
          paid_with_balance: true,
          order_code: orderCode,
          balance: Number(balRow?.balance ?? 0),
          library: await library(me.id),
        });
      }

      if (!payConfig().configured) return fail("Integrasi QRIS belum dikonfigurasi. Silahkan hubungi admin.");
      const reserveMin = 65;
      let orderId: string;
      let amount: number;

      if (p.data.type === "product") {
        const { data, error } = await supabaseAdmin.rpc("create_bulk_product_order", {
          _customer: me.id,
          _product: p.data.id,
          _order_code: orderCode,
          _reserve_minutes: reserveMin,
          _quantity: p.data.quantity,
        });
        if (error) {
          const m = String(error.message);
          if (m.includes("NOT_RESELLER")) return json({ ok: false, error: "NOT_RESELLER" }, 403);
          if (m.includes("TRIAL_PRODUCT_ONLY")) return json({ ok: false, error: "TRIAL_PRODUCT_ONLY", message: "Free User hanya bisa membeli Alight Motion. Berlangganan untuk membeli semua aplikasi." }, 403);
          if (m.includes("TRIAL_LIMIT")) {
            const left = Number(m.match(/TRIAL_LIMIT:(\d+)/)?.[1] ?? 0);
            return json({ ok: false, error: "TRIAL_LIMIT", remaining: left, message: left > 0 ? `Sisa limit Free User hari ini ${left} akun Alight Motion.` : "Limit Free User 10 akun Alight Motion hari ini sudah habis. Reset jam 00.00 WIB, atau berlangganan sekarang tanpa limit." }, 403);
          }
          if (m.includes("OUT_OF_STOCK")) return fail("Stok aplikasi sedang habis.");
          if (m.includes("MINIMUM_TOTAL")) {
            const min = m.match(/MINIMUM_TOTAL:(\d+)/)?.[1];
            return fail(`Minimal transaksi Rp1.000.${min ? ` Beli minimal ${min} akun aplikasi ini.` : " Tambah jumlah pembelian."}`);
          }
          if (m.includes("TOTAL_TOO_LARGE")) return fail("Total QRIS maksimal Rp1.000.000 untuk pembelian ini.");
          if (m.includes("PRODUCT_INACTIVE") || m.includes("PRODUCT_NOT_FOUND")) return fail("Aplikasi tidak tersedia.");
          throw error;
        }
        orderId = data as string;
      } else {
        const { data: plan } = await supabaseAdmin.from("reseller_plans").select("*").eq("id", p.data.id).eq("is_active", true).maybeSingle();
        if (!plan) return fail("Paket langganan tidak tersedia.");
        const basePrice = effectivePlanPrice(plan);
        const targetCaps = planCapabilities(plan.duration_days, "subscription", plan.name, plan.price);
        let price = basePrice;
        let isUpgrade = false;
        const { data: activeMems } = await supabaseAdmin
          .from("reseller_memberships")
          .select("status, expires_at, duration_days, source, plan_name_snapshot")
          .eq("customer_id", me.id)
          .eq("status", "active")
          .order("created_at", { ascending: false });
        const curMem = currentPaidMembership(activeMems ?? [], new Date());
        if (curMem && curMem.source !== "trial" && curMem.source !== "gift_pass" && curMem.source !== "owner") {
          const curCaps = membershipCapabilities(curMem, new Date());
          if (!curCaps.methods && !curCaps.developer) {
            const { data: lastSub } = await supabaseAdmin
              .from("orders")
              .select("price_snapshot")
              .eq("customer_id", me.id)
              .eq("order_type", "reseller_access")
              .eq("payment_status", "paid")
              .order("paid_at", { ascending: false })
              .limit(1)
              .maybeSingle();
            const paidCredit = Number(lastSub?.price_snapshot ?? 0);
            const upg = computeUpgradePrice(basePrice, paidCredit, Boolean(targetCaps.methods || targetCaps.developer || basePrice > paidCredit));
            if (upg) {
              price = upg.upgrade_price;
              isUpgrade = true;
            }
          }
        }
        if (price < MINIMUM_TOTAL) return fail("Minimal pembayaran langganan Rp1.000.");
        if (price > 10_000_000) return fail("Total QRIS maksimal Rp10.000.000.");
        const { data: o, error } = await supabaseAdmin
          .from("orders")
          .insert({
            order_code: orderCode,
            customer_id: me.id,
            order_type: "reseller_access",
            plan_id: plan.id,
            product_name_snapshot: isUpgrade ? `Upgrade ${plan.name}` : `Langganan ${plan.name}`,
            duration_snapshot: plan.duration_days ? `${plan.duration_days} Hari` : "Lifetime",
            price_snapshot: price,
            unit_price_snapshot: price,
            provider: "kasera",
            expires_at: new Date(Date.now() + reserveMin * 60_000).toISOString(),
          })
          .select("id")
          .single();
        if (error) throw error;
        orderId = o.id;
      }
      const { data: ord } = await supabaseAdmin.from("orders").select("price_snapshot").eq("id", orderId).single();
      if (!ord) throw new Error("ORDER_NOT_FOUND");
      amount = ord.price_snapshot;

      if (amount < MINIMUM_TOTAL) {
        await supabaseAdmin.rpc("expire_order", { _order: orderId, _status: "failed" });
        return fail("Minimal total pembayaran QRIS Rp1.000. Tambah jumlah pembelian.");
      }
      try {
        const k = await payCreate(orderCode, amount, me.display_name);
        const { error: saveError } = await supabaseAdmin
          .from("orders")
          .update({
            provider_order_id: k.provider_id ?? null,
            provider_amount: toInt(k.total_amount) ?? amount,
            qris_image: k.qris_image ?? null,
            qris_url: k.qris_url ?? null,
            expires_at: k.expires_at ?? new Date(Date.now() + 60 * 60_000).toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", orderId);
        if (saveError) throw saveError;
      } catch (e) {
        console.error("[order] qris create failed", e);
        await supabaseAdmin.rpc("expire_order", { _order: orderId, _status: "failed" });
        return fail("Gagal membuat QRIS. Silahkan coba lagi.");
      }
      return json({ ok: true, order: await orderPayload(orderId, me.id) });
    }

    if (action === "check_order") {
      const p = z.object({ order_code: z.string().min(5).max(60) }).safeParse(body);
      if (!p.success) return fail("Order tidak valid.");
      if (!(await rateLimit(`check:${me.id}`, 30, 60))) return fail("Tunggu sebentar sebelum cek lagi.", 429);
      const { data: o } = await supabaseAdmin.from("orders").select("id").eq("order_code", p.data.order_code).eq("customer_id", me.id).maybeSingle();
      if (!o) return fail("Order tidak ditemukan.", 404);
      const status = await checkOrderWithProvider(o.id, "manual_check");
      return json({ ok: true, status, order: await orderPayload(o.id, me.id), library: await library(me.id) });
    }

    if (action === "library_detail" || action === "library_download") {
      const p = z.object({ id: z.string().uuid() }).safeParse(body);
      if (!p.success) return fail("Item tidak valid.");
      const { data: li } = await supabaseAdmin
        .from("library_items")
        .select("id, order_id, item_type, product_stock_id, access_code_id, orders(payment_status, quantity, order_code)")
        .eq("id", p.data.id)
        .eq("customer_id", me.id)
        .maybeSingle();
      const paid = (li?.orders as unknown as { payment_status: string } | null)?.payment_status === "paid";
      if (!li || !paid) return fail("Item tidak ditemukan.", 404);
      if (li.item_type === "reseller_access") {
        if (!li.access_code_id || action === "library_download") return fail("Item tidak ditemukan.", 404);
        const { data: c } = await supabaseAdmin.from("access_codes").select("enc_code, status").eq("id", li.access_code_id).single();
        return json({ ok: true, detail: { kind: "code", code: await decryptText(c?.enc_code), code_status: c?.status } });
      }
      if (action === "library_download") {
        const { data: stocks, error } = await supabaseAdmin.from("product_stock")
          .select("id, email_or_username, enc_password, enc_cookies, enc_link, notes")
          .eq("sold_order_id", li.order_id).eq("status", "sold").order("created_at").order("id");
        if (error) throw error;
        const order = li.orders as unknown as { quantity: number; order_code: string };
        if (!stocks?.length || stocks.length !== order.quantity) return fail("Akun belum lengkap. Silahkan hubungi admin.", 409);
        const accounts = await Promise.all(stocks.map(async (s) => ({
          email: s.email_or_username, password: await decryptText(s.enc_password),
          cookies: await decryptText(s.enc_cookies), link: await decryptText(s.enc_link), notes: s.notes || "",
        })));
        return json({ ok: true, filename: `${order.order_code}.txt`, content: accountsTxt(accounts) });
      }
      if (!li.product_stock_id) return fail("Item tidak ditemukan.", 404);
      const { data: s } = await supabaseAdmin
        .from("product_stock")
        .select("stock_type, email_or_username, enc_password, enc_cookies, enc_link, notes")
        .eq("id", li.product_stock_id)
        .single();
      return json({
        ok: true,
        detail: {
          kind: "stock",
          stock_type: s?.stock_type,
          email: s?.email_or_username || null,
          password: await decryptText(s?.enc_password),
          cookies: await decryptText(s?.enc_cookies),
          link: await decryptText(s?.enc_link),
          notes: s?.notes || "",
        },
      });
    }

    if (action === "wallet" || action === "create_api_key" || action === "topup") {
      const { membershipState, newApiKey } = await import("./reseller-api.server");
      const { TOPUP_MIN, TOPUP_MAX } = await import("./reseller-rules");
      const gate = await membershipState(me.id, "developer", "developer");
      if (action === "create_api_key" && !gate.allowed) return json({ ok: false, error: gate.code, message: gate.message }, 403);
      if (action === "wallet") {
        const [{ data: c }, { data: k }, { data: ledger }] = await Promise.all([
          supabaseAdmin.from("customers").select("balance").eq("id", me.id).single(),
          supabaseAdmin.from("api_keys").select("key_prefix, enc_key, created_at, last_used_at").eq("customer_id", me.id).maybeSingle(),
          supabaseAdmin.from("balance_ledger").select("amount, kind").eq("customer_id", me.id).limit(10000),
        ]);
        let topup = 0, spent = 0;
        for (const l of ledger ?? []) { if (l.kind === "topup") topup += l.amount; if (l.amount < 0) spent -= l.amount; if (l.kind === "ppob_refund") spent -= l.amount; }
        const apiKey = gate.allowed && k ? { key: k.enc_key ? await decryptText(k.enc_key) : null, key_prefix: k.key_prefix, created_at: k.created_at, last_used_at: k.last_used_at } : null;
        return json({ ok: true, balance: c?.balance ?? 0, total_topup: topup, total_spent: Math.max(0, spent), api_key: apiKey });
      }
      if (action === "create_api_key") {
        if (!isCustomerEmailVerified(me)) {
          return json({ ok: false, error: "EMAIL_NOT_VERIFIED", message: "Verifikasi email terlebih dahulu di menu Profil sebelum membuat API key." }, 403);
        }
        if (!(await rateLimit(`apikey:${me.id}`, 5, 3600))) return fail("Terlalu sering membuat API key. Coba lagi nanti.", 429);
        const key = newApiKey();
        const row = { customer_id: me.id, key_hash: await sha256Hex(key), key_prefix: key.slice(0, 10) + "…", enc_key: await encryptText(key), created_at: new Date().toISOString(), last_used_at: null };
        const { error } = await supabaseAdmin.from("api_keys").upsert(row, { onConflict: "customer_id" });
        if (error) throw error;
        return json({ ok: true, api_key: key });
      }
      // topup
      if (!me.auth_user_id || !me.email) return fail("Masuk dengan email untuk mengisi saldo.", 403);
      if (maint?.enabled) return fail("Website sedang maintenance.");
      if (!(await rateLimit(`order:${me.id}`, 8, 600))) return fail("Terlalu banyak pesanan. Coba lagi nanti.", 429);
      const p = z.object({ amount: z.number().int().min(TOPUP_MIN).max(TOPUP_MAX) }).safeParse(body);
      if (!p.success) return fail("Nominal top up Rp1.000 – Rp1.000.000.");
      if (!payConfig().configured) return fail("Integrasi QRIS belum dikonfigurasi. Silahkan hubungi admin.");
      const orderCode = `TOP-${Date.now().toString(36).toUpperCase()}-${randomChars(5)}`;
      const { data: o, error } = await supabaseAdmin.from("orders").insert({
        order_code: orderCode, customer_id: me.id, order_type: "balance_topup",
        product_name_snapshot: "Top Up Saldo", price_snapshot: p.data.amount, unit_price_snapshot: p.data.amount,
        provider: "kasera", expires_at: new Date(Date.now() + 65 * 60_000).toISOString(),
      }).select("id").single();
      if (error) throw error;
      try {
        const k = await payCreate(orderCode, p.data.amount, me.display_name);
        await supabaseAdmin.from("orders").update({
          provider_order_id: k.provider_id ?? null, provider_amount: toInt(k.total_amount) ?? p.data.amount,
          qris_image: k.qris_image ?? null, qris_url: k.qris_url ?? null,
          expires_at: k.expires_at ?? new Date(Date.now() + 60 * 60_000).toISOString(), updated_at: new Date().toISOString(),
        }).eq("id", o.id);
      } catch (e) {
        console.error("[topup] qris create failed", e);
        await supabaseAdmin.rpc("expire_order", { _order: o.id, _status: "failed" });
        return fail("Gagal membuat QRIS. Silahkan coba lagi.");
      }
      return json({ ok: true, order: await orderPayload(o.id, me.id) });
    }

    if (action === "tool_access") {
      const { getNfQuotaState, membershipState } = await import("./reseller-api.server");
      const cap =
        body["cap"] === "auto_create" || body["cap"] === "methods" || body["cap"] === "gift_passes"
          ? body["cap"]
          : undefined;
      const gate = await membershipState(me.id, "tools", cap);
      if (!gate.allowed) return json({ ok: false, error: gate.code, message: gate.message }, 403);
      const nf_quota = await getNfQuotaState(me.id).catch(() => null);
      return json({ ok: true, nf_quota });
    }

    if (action === "nf_quota_consume") {
      const { membershipState, reserveNfQuota } = await import("./reseller-api.server");
      const gate = await membershipState(me.id, "tools", "auto_create");
      if (!gate.allowed) return json({ ok: false, error: gate.code, message: gate.message }, 403);
      const quota = await reserveNfQuota(me.id);
      if (!quota.ok) {
        return json(
          {
            ok: false,
            error: "NF_QUOTA_EXCEEDED",
            message: nfQuotaExceededMessage(quota.limit),
            nf_quota: { used: quota.used, limit: quota.limit, remaining: quota.remaining },
          },
          429,
        );
      }
      return json({ ok: true, nf_quota: { used: quota.used, limit: quota.limit, remaining: quota.remaining } });
    }

    if (action === "gift_passes") {
      const { membershipState } = await import("./reseller-api.server");
      const gate = await membershipState(me.id, undefined, "gift_passes");
      if (!gate.allowed) return json({ ok: false, error: gate.code, message: gate.message }, 403);
      const now = new Date();
      const { data: mRows } = await supabaseAdmin
        .from("reseller_memberships")
        .select("id, status, expires_at, duration_days, source")
        .eq("customer_id", me.id)
        .neq("source", "trial")
        .order("created_at", { ascending: false });
      const activeM = currentPaidMembership(mRows ?? [], now);
      if (!activeM) return json({ ok: false, error: "NOT_RESELLER", message: "Langganan aktif tidak ditemukan." }, 403);
      await (supabaseAdmin as any).rpc("ensure_gift_passes", { _customer: me.id, _membership: activeM.id });
      const { data: passes, error: pErr } = await (supabaseAdmin as any)
        .from("subscription_gift_passes")
        .select("id, slot_index, code, duration_days, status, claimed_by_customer_id, claimed_at")
        .eq("owner_customer_id", me.id)
        .eq("source_membership_id", activeM.id)
        .order("slot_index", { ascending: true });
      if (pErr) throw pErr;
      const claimedIds = (passes ?? [])
        .map((p: { claimed_by_customer_id: string | null }) => p.claimed_by_customer_id)
        .filter((x: string | null): x is string => Boolean(x));
      const names = new Map<string, string>();
      if (claimedIds.length) {
        const { data: custs } = await supabaseAdmin.from("customers").select("id, display_name").in("id", claimedIds);
        for (const c of custs ?? []) names.set(c.id, c.display_name || "Member");
      }
      return json({
        ok: true,
        passes: (passes ?? []).map((p: any) => ({
          id: p.id,
          slot_index: Number(p.slot_index),
          code: p.code,
          duration_days: Number(p.duration_days ?? 7),
          status: p.status,
          claimed_by_name: p.claimed_by_customer_id ? names.get(p.claimed_by_customer_id) ?? "Member" : null,
          claimed_at: p.claimed_at ?? null,
        })),
      });
    }

    if (action === "claim_gift_pass") {
      if (!(await rateLimit(`claim-gift:${me.id}`, 10, 3600))) return fail("Terlalu banyak percobaan. Coba lagi nanti.", 429);
      const raw = typeof body["code"] === "string" ? body["code"].trim() : "";
      const extracted = raw.match(/GIFT-[A-F0-9]{12}/i)?.[0]?.toUpperCase() ?? "";
      if (!extracted) return fail("Kode atau link gift tidak valid.", 400);
      const { data, error } = await (supabaseAdmin as any).rpc("claim_gift_pass", {
        _customer: me.id,
        _code: extracted,
      });
      if (error) throw error;
      const r = data as { ok?: boolean; error?: string; days?: number; expires_at?: string };
      if (!r?.ok) {
        const msg: Record<string, string> = {
          NOT_FOUND: "Link gift tidak ditemukan atau tidak valid.",
          ALREADY_USED: "Link gift ini sudah diklaim oleh orang lain.",
          SELF_CLAIM: "Kamu tidak bisa mengklaim link gift milik sendiri.",
          EMAIL_ACCOUNT_REQUIRED: "Masuk atau daftar menggunakan akun email terlebih dahulu untuk klaim gift.",
          ALREADY_CLAIMED_BEFORE: "Akun kamu sudah pernah mengklaim Gift Pass sebelumnya (maksimal 1x per akun).",
          ALREADY_SUBSCRIBED: "Akun kamu sedang memiliki langganan aktif. Gift 7 Hari hanya untuk akun yang belum berlangganan.",
        };
        return json({ ok: false, error: r?.error || "CLAIM_FAILED", message: msg[r?.error || ""] || "Gagal mengklaim gift pass." }, 400);
      }
      return json({ ok: true, days: r.days ?? 7, expires_at: r.expires_at ?? null, reseller: await resellerStatus(me.id) });
    }

    if (action === "methods") {
      const { membershipState } = await import("./reseller-api.server");
      const gate = await membershipState(me.id, undefined, "methods");
      if (!gate.allowed) return json({ ok: false, error: gate.code, message: gate.message }, 403);
      const { signMethodMediaUrl } = await import("./r2.server");
      const { rows, mediaRows } = await cached("methods_raw", 30_000, async () => {
        const [{ data: mRows, error: mErr }, { data: mmRows, error: mmErr }] = await Promise.all([
          supabaseAdmin.from("methods").select("id, title, description, display_order, created_at, updated_at").eq("is_active", true).order("display_order").order("created_at", { ascending: false }),
          supabaseAdmin.from("method_media").select("id, method_id, media_type, storage_provider, storage_path, mime_type, caption, display_order, created_at").order("display_order").order("created_at"),
        ]);
        if (mErr || mmErr) throw mErr ?? mmErr;
        return { rows: mRows ?? [], mediaRows: mmRows ?? [] };
      });
      const signed = await Promise.all(
        mediaRows.map(async (m) => ({
          m,
          url: await signMethodMediaUrl(m.storage_provider, m.storage_path, 300),
        })),
      );
      const byMethod = new Map<string, { id: string; media_type: string; url: string; mime_type: string; caption: string }[]>();
      for (const { m, url } of signed) {
        if (!url) continue;
        const list = byMethod.get(m.method_id) ?? [];
        list.push({ id: m.id, media_type: m.media_type, url, mime_type: m.mime_type, caption: m.caption });
        byMethod.set(m.method_id, list);
      }
      return json({
        ok: true,
        watermark: me.id.slice(0, 8).toUpperCase(),
        methods: rows.map((r) => {
          const decoded = decodeMethodLink(r.description);
          return {
            ...r,
            link_url: decoded.link_url,
            description: decoded.description,
            media: byMethod.get(r.id) ?? [],
          };
        }),
      });
    }

    return fail("Aksi tidak dikenal.", 404);
  } catch (e) {
    console.error("[customer-api]", action, e);
    return fail("Terjadi kesalahan. Silahkan coba lagi.", 500);
  }
}
