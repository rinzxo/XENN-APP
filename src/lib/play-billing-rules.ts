import { z } from 'zod';
export const PLAY_PACKAGE = 'dev.xenobv.xensyisme';
export const PLAY_PRODUCT = 'xensy_reseller';
export const PLAY_PLANS = ['reseller-monthly', 'reseller-quarterly', 'reseller-yearly'] as const;
export const playPurchaseSchema = z.object({
  subscriptionState: z.string(),
  acknowledgementState: z.string().optional(),
  linkedPurchaseToken: z.string().optional(),
  externalAccountIdentifiers: z.object({ obfuscatedExternalAccountId: z.string().optional() }).optional(),
  lineItems: z.array(z.object({
    productId: z.string(), expiryTime: z.string().datetime().optional(),
    prepaidPlan: z.object({ allowExtendAfterTime: z.string().optional() }).passthrough().optional(),
    offerDetails: z.object({ basePlanId: z.string() }).passthrough().optional(),
  }).passthrough()).max(20),
}).passthrough();
export function validatePlayPurchase(input: unknown, accountId: string, now = new Date()) {
  const purchase = playPurchaseSchema.parse(input);
  if (purchase.externalAccountIdentifiers?.obfuscatedExternalAccountId !== accountId) throw new Error('PURCHASE_OWNER_MISMATCH');
  const item = purchase.lineItems.find(i => i.productId === PLAY_PRODUCT);
  if (!item || !item.prepaidPlan || !PLAY_PLANS.some(p => p === item.offerDetails?.basePlanId)) throw new Error('INVALID_PREPAID_PLAN');
  const expiry = item.expiryTime;
  if (!expiry) {
    if (purchase.subscriptionState === 'SUBSCRIPTION_STATE_PENDING') return { purchase, item, active: false, pending: true, expiry: null };
    throw new Error('INVALID_EXPIRY');
  }
  const active = ['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_CANCELED'].includes(purchase.subscriptionState) && Date.parse(expiry) > now.getTime();
  return { purchase, item, expiry, active, pending: purchase.subscriptionState === 'SUBSCRIPTION_STATE_PENDING' };
}
