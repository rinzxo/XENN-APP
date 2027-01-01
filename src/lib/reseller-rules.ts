export type MembershipRow = {
  status: string;
  expires_at: string | null;
  duration_days?: number | null;
  source?: string | null;
  plan_name_snapshot?: string | null;
  price?: number | null;
} | null;
export type MembershipCapability = "auto_create" | "methods" | "gift_passes" | "developer";
export type PlanCapabilities = {
  auto_create: boolean;
  nf_daily_limit: number | null;
  methods: boolean;
  gift_passes: number;
  developer: boolean;
};
export type Gate =
  | { allowed: true }
  | { allowed: false; code: "NOT_RESELLER" | "RESELLER_EXPIRED" | "PLAN_UPGRADE_REQUIRED"; message: string };

export const EXPIRED_MESSAGE = "Masa langganan habis, silahkan berlangganan lagi.";
export const NOT_RESELLER_MESSAGE = "Semua fitur terkunci. Klaim Trial atau berlangganan untuk mulai membuat akun premium.";
export const AUTO_CREATE_UPGRADE_MESSAGE = "Fitur Auto Create hanya untuk member berlangganan atau Trial aktif.";
export const METHODS_UPGRADE_MESSAGE = "Fitur Method Eksklusif hanya tersedia untuk paket Lifetime VIP (Rp300.000).";
export const GIFT_PASSES_UPGRADE_MESSAGE = "Bonus 3 Link Gift hanya tersedia untuk paket Lifetime VIP (Rp300.000).";
export const DEVELOPER_UPGRADE_MESSAGE = "Menu Developer & API Reseller hanya tersedia untuk paket Lifetime VIP (Rp300.000).";
export const TOPUP_MIN = 1000;
export const TOPUP_MAX = 1_000_000;

export const NF_DAILY_LIMIT_SHORT = 10;
export const NF_DAILY_LIMIT_MONTHLY = 50;
export const YEARLY_GIFT_PASS_COUNT = 3;
export const GIFT_PASS_DURATION_DAYS = 7;

export function nfQuotaExceededMessage(limit: number | null): string {
  const cap = limit ?? NF_DAILY_LIMIT_SHORT;
  return `Kuota create Trial/Gift hari ini (${cap}/${cap}) sudah habis. Reset jam 00:00 WIB, atau berlangganan untuk tanpa batas.`;
}

/**
 * Capability tiers:
 * - Trial & Gift Pass (source = 'trial' | 'gift_pass'): unlock all Auto Create tools with 10x/day shared limit (non-VIP: no Method, no Gift Passes)
 * - Owner / Lifetime VIP (Rp300.000) / legacy 1-Year+: unlimited Auto Create, Method included, 3x Gift Passes
 * - Paid non-VIP (existing 10-day, 1-month, Lifetime Basic Rp150.000): unlimited Auto Create, no Method, no Gift Passes
 */
export function planCapabilities(
  durationDays: number | null | undefined,
  source?: string | null,
  planName?: string | null,
  price?: number | null,
): PlanCapabilities {
  if (source === "trial" || source === "gift_pass") {
    return { auto_create: true, nf_daily_limit: NF_DAILY_LIMIT_SHORT, methods: false, gift_passes: 0, developer: false };
  }
  if (source === "owner") {
    return { auto_create: true, nf_daily_limit: null, methods: true, gift_passes: YEARLY_GIFT_PASS_COUNT, developer: true };
  }
  const hasVipPrice = typeof price === "number" && price >= 300_000;
  const hasBasicPrice = typeof price === "number" && price > 0 && price < 300_000;
  const name = (planName || "").trim();
  const isVipName = /vip|full|bonus|method|admin/i.test(name);
  const isBasicName =
    Boolean(name) &&
    !isVipName &&
    (/^lifetime(\s+basic|\s+standar)?$/i.test(name) || /\b(reguler|regular|basic|standar)\b/i.test(name));

  // Check VIP name first so promo prices (<300k) on "Lifetime VIP" never strip VIP perks.
  if (isVipName || hasVipPrice) {
    return {
      auto_create: true,
      nf_daily_limit: null,
      methods: true,
      gift_passes: YEARLY_GIFT_PASS_COUNT,
      developer: true,
    };
  }
  if (hasBasicPrice || isBasicName) {
    return { auto_create: true, nf_daily_limit: null, methods: false, gift_passes: 0, developer: false };
  }
  if (durationDays === null || durationDays === undefined || durationDays >= 365) {
    return {
      auto_create: true,
      nf_daily_limit: null,
      methods: true,
      gift_passes: YEARLY_GIFT_PASS_COUNT,
      developer: true,
    };
  }
  // Paid plans below VIP (existing 10-day, 1-month, etc.): unlimited create, non-VIP (no Method / Gift Passes / Developer)
  return {
    auto_create: true,
    nf_daily_limit: null,
    methods: false,
    gift_passes: 0,
    developer: false,
  };
}

/** Only an active, unexpired membership may use paid features and the API. */
export function resellerGate(m: MembershipRow, now: Date, cap?: MembershipCapability): Gate {
  if (!m) return { allowed: false, code: "NOT_RESELLER", message: NOT_RESELLER_MESSAGE };
  const expired = m.status === "expired" || (m.status === "active" && m.expires_at !== null && new Date(m.expires_at) <= now);
  if (m.status !== "active" || expired) {
    return { allowed: false, code: "RESELLER_EXPIRED", message: EXPIRED_MESSAGE };
  }
  if (cap) {
    const caps = planCapabilities(m.duration_days, m.source, m.plan_name_snapshot, m.price);
    if (cap === "auto_create" && !caps.auto_create) {
      return { allowed: false, code: "PLAN_UPGRADE_REQUIRED", message: AUTO_CREATE_UPGRADE_MESSAGE };
    }
    if (cap === "methods" && !caps.methods) {
      return { allowed: false, code: "PLAN_UPGRADE_REQUIRED", message: METHODS_UPGRADE_MESSAGE };
    }
    if (cap === "gift_passes" && caps.gift_passes <= 0) {
      return { allowed: false, code: "PLAN_UPGRADE_REQUIRED", message: GIFT_PASSES_UPGRADE_MESSAGE };
    }
    if (cap === "developer" && !caps.developer) {
      return { allowed: false, code: "PLAN_UPGRADE_REQUIRED", message: DEVELOPER_UPGRADE_MESSAGE };
    }
  }
  return { allowed: true };
}

export function membershipCapabilities(m: MembershipRow, now: Date): PlanCapabilities {
  if (!resellerGate(m, now).allowed || !m) {
    return { auto_create: false, nf_daily_limit: 0, methods: false, gift_passes: 0, developer: false };
  }
  return planCapabilities(m.duration_days, m.source, m.plan_name_snapshot, m.price);
}

/** An expired payment source or trial/gift must not hide an active paid entitlement. */
export function currentPaidMembership<T extends { status: string; expires_at: string | null; source?: string | null }>(rows: T[], now: Date): T | null {
  const active = rows.filter((row) => resellerGate(row, now).allowed);
  const paidActive = active.filter((row) => row.source !== "trial" && row.source !== "gift_pass");
  const pool = paidActive.length ? paidActive : active;
  const lifetime = pool.find((row) => row.expires_at === null);
  return lifetime ?? pool.sort((a, b) => Date.parse(b.expires_at ?? "") - Date.parse(a.expires_at ?? ""))[0] ?? rows[0] ?? null;
}

export const TRIAL_DAILY_LIMIT = 10;
/** Promo price applies only when it is a real discount below the normal price. */
export function effectivePlanPrice(plan: { price: number; promo_price: number | null }) {
  return plan.promo_price != null && plan.promo_price > 0 && plan.promo_price < plan.price ? plan.promo_price : plan.price;
}

/** Calculates difference-only upgrade price for an active paid non-VIP member upgrading to a higher/VIP plan. */
export function computeUpgradePrice(
  targetFinalPrice: number,
  activePaidCredit: number,
  targetIsHigherTier: boolean,
): { upgrade_price: number; upgrade_credit: number } | null {
  if (!targetIsHigherTier || !Number.isFinite(activePaidCredit) || activePaidCredit <= 0) return null;
  if (!Number.isFinite(targetFinalPrice) || targetFinalPrice <= activePaidCredit) return null;
  const upgrade_price = Math.max(1000, Math.round(targetFinalPrice - activePaidCredit));
  const upgrade_credit = Math.max(0, targetFinalPrice - upgrade_price);
  if (upgrade_credit <= 0) return null;
  return { upgrade_price, upgrade_credit };
}
