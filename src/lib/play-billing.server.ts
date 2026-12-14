import { SignJWT, importPKCS8, jwtVerify, createRemoteJWKSet } from 'jose';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { getCustomer } from './customer-api.server';
import { encryptText, decryptText, sha256Hex } from './security.server';
import { PLAY_PACKAGE, PLAY_PRODUCT, validatePlayPurchase, playPurchaseSchema } from './play-billing-rules';

// This helper is server-only. Never return provider bodies, tokens, keys or JWTs.
function database() {
 const url = process.env['SUPABASE_URL']; const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
 if (!url || !key) throw new Error('BACKEND_NOT_CONFIGURED');
 return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
async function publisherAuth() {
 const raw = process.env['GOOGLE_PLAY_SERVICE_ACCOUNT_JSON'];
 if (!raw) throw new Error('PLAY_NOT_CONFIGURED');
 const account = z.object({ client_email: z.string().email(), private_key: z.string().min(100) }).parse(JSON.parse(raw));
 const key = await importPKCS8(account.private_key, 'RS256');
 const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/androidpublisher' })
 .setProtectedHeader({ alg: 'RS256' }).setIssuer(account.client_email).setAudience('https://oauth2.googleapis.com/token').setIssuedAt().setExpirationTime('5m').sign(key);
 const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }), signal: AbortSignal.timeout(15000) });
 if (!res.ok) throw new Error('PLAY_VERIFICATION_UNAVAILABLE');
 return z.object({ access_token: z.string() }).parse(await res.json()).access_token;
}
async function readPurchase(token: string, auth: string) {
 const res = await fetch(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PLAY_PACKAGE}/purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`, { headers: { Authorization: `Bearer ${auth}` }, signal: AbortSignal.timeout(15000) });
 if (!res.ok) throw new Error('PLAY_VERIFICATION_UNAVAILABLE');
 return playPurchaseSchema.parse(await res.json());
}
async function acknowledge(token: string, auth: string) {
 const res = await fetch(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PLAY_PACKAGE}/purchases/subscriptions/${PLAY_PRODUCT}/tokens/${encodeURIComponent(token)}:acknowledge`, { method: 'POST', headers: { Authorization: `Bearer ${auth}`, 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(15000) });
 if (!res.ok) throw new Error('PLAY_ACKNOWLEDGEMENT_PENDING');
}
async function synchronize(customer: string, accountId: string, token: string, source: 'verify'|'restore'|'rtdn'|'sync', eventId?: string) {
 const observed = new Date().toISOString();
 const auth = await publisherAuth(); const input = await readPurchase(token, auth);
 const result = validatePlayPurchase(input, accountId);
 if (result.pending || !result.expiry) return { ok: true, status: 'pending', active: false };
 const db = database();
 const tokenHash = await sha256Hex(token);
 const linked = input.linkedPurchaseToken ? await sha256Hex(input.linkedPurchaseToken) : null;
 const event = eventId || await sha256Hex(`${tokenHash}:${input.subscriptionState}:${result.expiry}`);
 const { error } = await db.rpc('sync_google_play_purchase', { _customer: customer, _account: accountId, _hash: tokenHash, _encrypted: await encryptText(token), _plan: result.item.offerDetails?.basePlanId, _linked: linked, _state: input.subscriptionState, _expiry: result.expiry, _active: result.active, _observed: observed, _event: event, _source: source });
 if (error) throw new Error(error.message.includes('PURCHASE_OWNER_MISMATCH') ? 'PURCHASE_OWNER_MISMATCH' : 'PLAY_SYNC_FAILED');
 // Acknowledge server-side only after durable recording; retries remain idempotent.
 if (result.active && input.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING') await acknowledge(token, auth);
 return { ok: true, status: result.active ? 'active' : 'expired', active: result.active, expires_at: result.expiry };
}
function json(body: unknown, status = 200) { return Response.json(body, { status, headers: { 'cache-control': 'no-store' } }); }
function safeFailure(error: unknown) {
 const code = error instanceof Error ? error.message : '';
 if (code === 'PURCHASE_OWNER_MISMATCH') return json({ ok: false, error: 'Pembelian bukan milik akun ini.' }, 403);
 return json({ ok: false, error: 'Verifikasi Google Play belum tersedia. Pembelian akan diperiksa kembali; jangan membeli ulang.' }, 503);
}
export async function handlePlayBilling(request: Request) {
 const customer = await getCustomer(request);
 if (!customer?.auth_user_id) return json({ ok: false, error: 'Masuk terlebih dahulu untuk menggunakan langganan Google Play.' }, 401);
 try {
  const db = database();
  const accountId = await sha256Hex(customer.id);
  const { error: bindingError } = await db.from('google_play_entitlements').upsert({ customer_id: customer.id, account_id: accountId }, { onConflict: 'customer_id', ignoreDuplicates: true });
  if (bindingError) throw new Error('PLAY_SYNC_FAILED');
  if (request.method === 'GET') return json({ ok: true, account_id: accountId, configured: !!process.env['GOOGLE_PLAY_SERVICE_ACCOUNT_JSON'], product_id: PLAY_PRODUCT });
  const body = z.object({ purchase_token: z.string().min(10).max(4096).optional(), restore: z.boolean().optional() }).parse(await request.json());
  if (body.purchase_token) return json(await synchronize(customer.id, accountId, body.purchase_token, body.restore ? 'restore' : 'verify'));
  if (!body.restore) return json({ ok: false, error: 'Pembelian tidak valid.' }, 400);
  const { data, error } = await db.from('google_play_purchases').select('encrypted_token').eq('customer_id', customer.id).eq('active', true).limit(50);
  if (error) throw new Error('PLAY_SYNC_FAILED');
  for (const row of data || []) { const token = await decryptText(row.encrypted_token); if (token) await synchronize(customer.id, accountId, token, 'sync'); }
  return json({ ok: true });
 } catch (error) { return safeFailure(error); }
}
export async function handlePlayRtdn(request: Request) {
 try {
  const audience = process.env['GOOGLE_PLAY_RTDN_AUDIENCE']; const email = process.env['GOOGLE_PLAY_RTDN_SERVICE_EMAIL'];
  if (!audience || !email) return json({ ok: false }, 503);
  const bearer = request.headers.get('authorization');
  if (!bearer?.startsWith('Bearer ')) return json({ ok: false }, 401);
  const jwks = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
  const { payload } = await jwtVerify(bearer.slice(7), jwks, { audience, issuer: ['https://accounts.google.com', 'accounts.google.com'], algorithms: ['RS256'] });
  if (payload['email'] !== email || payload['email_verified'] !== true) return json({ ok: false }, 401);
  const message = z.object({ message: z.object({ data: z.string().max(20000), messageId: z.string().max(200) }) }).parse(await request.json());
  const notification = z.object({ packageName: z.literal(PLAY_PACKAGE), testNotification: z.unknown().optional(), subscriptionNotification: z.object({ purchaseToken: z.string().min(10).max(4096), subscriptionId: z.literal(PLAY_PRODUCT).optional() }).passthrough().optional() }).passthrough().parse(JSON.parse(atob(message.message.data)));
  if (notification.testNotification) return json({ ok: true });
  const token = notification.subscriptionNotification?.purchaseToken;
  if (!token) return json({ ok: true });
  // RTDN's notificationType is not trusted for entitlement: always re-read Google.
  const purchase = await readPurchase(token, await publisherAuth());
  const accountId = purchase.externalAccountIdentifiers?.obfuscatedExternalAccountId;
  if (!accountId) return json({ ok: false }, 403);
  const { data, error } = await database().from('google_play_entitlements').select('customer_id').eq('account_id', accountId).maybeSingle();
  if (error || !data) return json({ ok: false }, 503); // Pub/Sub retries unbound purchases.
  await synchronize(data.customer_id, accountId, token, 'rtdn', `rtdn:${message.message.messageId}`);
  return json({ ok: true });
 } catch { return json({ ok: false }, 503); }
}
