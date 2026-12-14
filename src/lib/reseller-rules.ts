export type MembershipRow = { status: string; expires_at: string | null } | null;
export type Gate = { allowed: true } | { allowed: false; code: "NOT_RESELLER" | "RESELLER_EXPIRED"; message: string };

export const EXPIRED_MESSAGE = "Masa langganan habis, silahkan berlangganan lagi.";
export const NOT_RESELLER_MESSAGE = "Fitur ini hanya untuk langganan resmi. Silahkan mulai berlangganan.";
export const TOPUP_MIN = 1000;
export const TOPUP_MAX = 1_000_000;

/** Only an active, unexpired membership may use paid features and the API. */
export function resellerGate(m: MembershipRow, now: Date): Gate {
  if (!m) return { allowed: false, code: "NOT_RESELLER", message: NOT_RESELLER_MESSAGE };
  const expired = m.status === "expired" || (m.status === "active" && m.expires_at !== null && new Date(m.expires_at) <= now);
  if (m.status === "active" && !expired) return { allowed: true };
  return { allowed: false, code: "RESELLER_EXPIRED", message: EXPIRED_MESSAGE };
}

/** An expired payment source must not hide another active paid entitlement. */
export function currentPaidMembership<T extends { status: string; expires_at: string | null }>(rows: T[], now: Date): T | null {
  const active = rows.filter(row => resellerGate(row, now).allowed);
  const lifetime = active.find(row => row.expires_at === null);
  return lifetime ?? active.sort((a, b) => Date.parse(b.expires_at ?? '') - Date.parse(a.expires_at ?? ''))[0] ?? rows[0] ?? null;
}

export const TRIAL_DAILY_LIMIT = 10;
/** Promo price applies only when it is a real discount below the normal price. */
export function effectivePlanPrice(plan: { price: number; promo_price: number | null }) {
  return plan.promo_price != null && plan.promo_price > 0 && plan.promo_price < plan.price ? plan.promo_price : plan.price;
}
