import { describe, it, expect } from 'vitest';
import { validatePlayPurchase, PLAY_PACKAGE, PLAY_PRODUCT, PLAY_PLANS } from './play-billing-rules';
const now = new Date('2026-11-23T00:00:00Z');
function purchase(plan = 'reseller-monthly', state = 'SUBSCRIPTION_STATE_ACTIVE', expiry = '2026-12-23T00:00:00Z') {
 return { subscriptionState: state, externalAccountIdentifiers: { obfuscatedExternalAccountId: 'owner' }, lineItems: [{ productId: 'xensy_reseller', expiryTime: expiry, prepaidPlan: {}, offerDetails: { basePlanId: plan } }] };
}
describe('Google Play prepaid rules', () => {
 it('preserves Android package ID', () => expect(PLAY_PACKAGE).toBe('dev.xenobv.xensyisme'));
 it('uses exact product ID', () => expect(PLAY_PRODUCT).toBe('xensy_reseller'));
 for (const plan of PLAY_PLANS) it(`accepts prepaid ${plan}`, () => expect(validatePlayPurchase(purchase(plan), 'owner', now).active).toBe(true));
 it('rejects token belonging to another customer', () => expect(() => validatePlayPurchase(purchase(), 'other', now)).toThrow('PURCHASE_OWNER_MISMATCH'));
 it('never grants pending purchase', () => expect(validatePlayPurchase(purchase('reseller-monthly', 'SUBSCRIPTION_STATE_PENDING'), 'owner', now).active).toBe(false));
 it('expires at provider expiry, not a guessed duration', () => expect(validatePlayPurchase(purchase('reseller-monthly', 'SUBSCRIPTION_STATE_ACTIVE', '2026-11-23T00:00:00Z'), 'owner', now).active).toBe(false));
 it('rejects auto-renewing plan', () => { const p = purchase(); const i = p.lineItems[0]; if (!i) throw Error('Missing fixture'); const { prepaidPlan, ...auto } = i; expect(() => validatePlayPurchase({ ...p, lineItems: [auto] }, 'owner', now)).toThrow('INVALID_PREPAID_PLAN'); });
 it('rejects unlisted base plan', () => expect(() => validatePlayPurchase(purchase('other'), 'owner', now)).toThrow());
 it('manual extension uses extended provider expiry', () => expect(validatePlayPurchase(purchase('reseller-yearly', 'SUBSCRIPTION_STATE_ACTIVE', '2028-02-01T00:00:00Z'), 'owner', now).expiry).toBe('2028-02-01T00:00:00Z'));
 it('revoked/expired purchase grants nothing', () => expect(validatePlayPurchase(purchase('reseller-monthly', 'SUBSCRIPTION_STATE_EXPIRED'), 'owner', now).active).toBe(false));
});
