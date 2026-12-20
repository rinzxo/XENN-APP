export type MembershipRow = {
  status: string;
  expires_at: string | null;
  duration_days?: number | null;
  source?: string | null;
} | null;
export type MembershipCapability = "auto_create" | "methods" | "gift_passes";
export type PlanCapabilities = {
  auto_create: boolean;
  nf_daily_limit: number | null;
  methods: boolean;
  gift_passes: number;
};
export type Gate =
  | { allowed: true }
  | { allowed: false; code: "NOT_RESELLER" | "RESELLER_EXPIRED" | "PLAN_UPGRADE_REQUIRED"; message: string };

export const EXPIRED_MESSAGE = "Masa langganan habis, silahkan berlangganan lagi.";
export const NOT_RESELLER_MESSAGE = "Fitur ini hanya untuk langganan resmi. Silahkan mulai berlangganan.";
export const AUTO_CREATE_UPGRADE_MESSAGE = "Fitur Auto Create hanya untuk langganan aktif.";
export const METHODS_UPGRADE_MESSAGE = "Fitur Method hanya tersedia untuk langganan 1 Tahun atau Lifetime.";
export const GIFT_PASSES_UPGRADE_MESSAGE = "Fitur Gift Langganan 7 Hari hanya tersedia untuk paket 1 Tahun atau Lifetime.";
export const TOPUP_MIN = 1000;
export const TOPUP_MAX = 1_000_000;

export const NF_DAILY_LIMIT_SHORT = 10;
export const NF_DAILY_LIMIT_MONTHLY = 50;
export const YEARLY_GIFT_PASS_COUNT = 3;
export const GIFT_PASS_DURATION_DAYS = 7;

export function nfQuotaExceededMessage(limit: number | null): string {
  const cap = limit ?? NF_DAILY_LIMIT_SHORT;
  return `Kuota Auto Create Netflix hari ini (${cap}/${cap}) sudah habis. Reset jam 00:00 WIB, atau upgrade ke paket 1 Tahun untuk tanpa batas.`;
}

/**
 * Capability tiers by plan duration & source:
 * - source='gift' (Admin Gift via Customer ID) or source='gift_pass' (7-day Gift Link):
 *   FULL ACCESS (Auto Create unlimited + Method included). Only >= 365d / Lifetime gets 3x Gift Pass slots.
 * - < 30 days paid (e.g. 10 days): Auto Create included (Netflix 10x/day), no Method, no Gift Pass
 * - 30..364 days paid (e.g. 1 month / 30 days): Auto Create included (Netflix 50x/day), no Method, no Gift Pass
 * - >= 365 days or null (1 year / Lifetime / Owner): Auto Create unlimited, Method included, 3x 7-day Gift Pass links
 */
export function planCapabilities(durationDays: number | null | undefined, source?: string | null): PlanCapabilities {
  const isYearlyOrLifetime = durationDays === null || durationDays === undefined || durationDays >= 365;
  if (source === "gift" || source === "gift_pass") {
    return {
      auto_create: true,
      nf_daily_limit: null,
      methods: true,
      gift_passes: isYearlyOrLifetime ? YEARLY_GIFT_PASS_COUNT : 0,
    };
  }
  if (isYearlyOrLifetime) {
    return {
      auto_create: true,
      nf_daily_limit: null,
      methods: true,
      gift_passes: YEARLY_GIFT_PASS_COUNT,
    };
  }
  if (durationDays >= 30) {
    return {
      auto_create: true,
      nf_daily_limit: NF_DAILY_LIMIT_MONTHLY,
      methods: false,
      gift_passes: 0,
    };
  }
  return {
    auto_create: true,
    nf_daily_limit: NF_DAILY_LIMIT_SHORT,
    methods: false,
    gift_passes: 0,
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
    const caps = planCapabilities(m.duration_days, m.source);
    if (cap === "auto_create" && !caps.auto_create) {
      return { allowed: false, code: "PLAN_UPGRADE_REQUIRED", message: AUTO_CREATE_UPGRADE_MESSAGE };
    }
    if (cap === "methods" && !caps.methods) {
      return { allowed: false, code: "PLAN_UPGRADE_REQUIRED", message: METHODS_UPGRADE_MESSAGE };
    }
    if (cap === "gift_passes" && caps.gift_passes <= 0) {
      return { allowed: false, code: "PLAN_UPGRADE_REQUIRED", message: GIFT_PASSES_UPGRADE_MESSAGE };
    }
  }
  return { allowed: true };
}

export function membershipCapabilities(m: MembershipRow, now: Date): PlanCapabilities {
  if (!resellerGate(m, now).allowed || !m) {
    return { auto_create: false, nf_daily_limit: 0, methods: false, gift_passes: 0 };
  }
  return planCapabilities(m.duration_days, m.source);
}

/** An expired payment source must not hide another active paid entitlement. */
export function currentPaidMembership<T extends { status: string; expires_at: string | null }>(rows: T[], now: Date): T | null {
  const active = rows.filter((row) => resellerGate(row, now).allowed);
  const lifetime = active.find((row) => row.expires_at === null);
  return lifetime ?? active.sort((a, b) => Date.parse(b.expires_at ?? "") - Date.parse(a.expires_at ?? ""))[0] ?? rows[0] ?? null;
}

export const TRIAL_DAILY_LIMIT = 10;
/** Promo price applies only when it is a real discount below the normal price. */
export function effectivePlanPrice(plan: { price: number; promo_price: number | null }) {
  return plan.promo_price != null && plan.promo_price > 0 && plan.promo_price < plan.price ? plan.promo_price : plan.price;
}
