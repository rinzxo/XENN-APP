import { z } from 'zod';
import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { getCustomer } from './customer-api.server';
import { payCreate, payStatus } from './kasera.server';
import { isPaidStatus, isExpiredStatus, isFailedStatus } from './payinaja.server';
import { md5 } from 'js-md5';
import { providerCatalogSchema, publicCatalog, createPpobSchema, sellingPrice, products, stableId, needsServer, providerOutcome, isStaleProcessing } from './ppob-rules';

import { assertFeatureOpen } from './feature-maintenance.server';
import { cached } from './shared-cache.server';
import { ppobCategory } from './ppob-rules';

const BASE = 'https://haybi.id/api';
function creds() {
  const username = process.env['H2H_USERNAME'], key = process.env['H2H_API_KEY'];
  if (!username || !key) throw new Error('Layanan top up belum terhubung.');
  return { username, key };
}
const h2hResult = z.object({ status: z.string(), rc: z.union([z.string(), z.number()]).transform(String).optional(), sn: z.string().nullish(), ref_id: z.string().nullish() }).passthrough();
async function h2h(path: string, refId: string, extra: Record<string, unknown> = {}) {
  const { username, key } = creds();
  const response = await fetch(`${BASE}/h2h/${path}`, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ username, ref_id: refId, sign: md5(username + key + refId), ...extra }), signal: AbortSignal.timeout(25000) });
  if (!response.ok) { console.error('[topup] HTTP', response.status); throw new Error(`Layanan top up sedang gangguan (${response.status}).`); }
  return h2hResult.parse(await response.json());
}
function catalog() {
  // Share the large price list in memory for a minute so a visitor spike doesn't re-read it per request.
  return cached('ppob_catalog', 60_000, loadCatalog);
}
async function loadCatalog() {
  let { data: cache } = await supabaseAdmin.from('ppob_catalog_cache').select('payload,refreshed_at,next_refresh_at').eq('id', 'kios_mitu').maybeSingle();
  if (!cache?.payload || Date.parse(cache.next_refresh_at) <= Date.now() || !providerCatalogSchema.safeParse(cache.payload).success) {
    const { data: acquired } = await supabaseAdmin.rpc('ppob_acquire_sync');
    if (acquired || !cache?.payload || !providerCatalogSchema.safeParse(cache.payload).success) {
      const response = await fetch(`${BASE}/public/pricelist`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(25000) });
      if (!response.ok) throw new Error('Katalog top up belum tersedia.');
      const result = providerCatalogSchema.parse(await response.json());
      await supabaseAdmin.from('ppob_catalog_cache').upsert({ id: 'kios_mitu', payload: result, refreshed_at: new Date().toISOString(), next_refresh_at: new Date(Date.now() + 30 * 60000).toISOString() });
      return result;
    }
  }
  if (!cache.refreshed_at || Date.now() - Date.parse(cache.refreshed_at) > 2 * 3600000) throw new Error('Harga top up perlu diperbarui. Coba kembali nanti.');
  return providerCatalogSchema.parse(cache.payload);
}
const statusBody = z.object({ action: z.literal('status'), order_id: z.string().uuid() });
const safeOrder = (o: { id: string; order_code: string; product_name: string; target_id: string; total: number; payment_status: string; fulfillment_status: string; qris_image: string | null; expires_at: string | null; voucher: string | null; created_at: string; payment_method: string; refunded_at: string | null }) => ({
  id: o.id, code: o.order_code, product: o.product_name, target: o.target_id, total: o.total, payment: o.payment_status, status: o.fulfillment_status, qr: o.qris_image, expires: o.expires_at, voucher: o.voucher, created: o.created_at, method: o.payment_method, refunded: o.refunded_at,
});
async function sendOrder(order: { id: string; order_code: string; product_code: string; target_id: string; server_id: string }) {
  let next = 'processing', voucher: string | null = null;
  try {
    const result = await h2h('transaksi', order.order_code, { produk: order.product_code, no_tujuan: `${order.target_id}${order.server_id}` });
    next = providerOutcome(result, true); voucher = result.sn || null;
  } catch { /* A timeout is not a failure: query the same reference, never resend. */ }
  const { error } = await supabaseAdmin.from('ppob_orders').update({ fulfillment_status: next, provider_trx_id: order.order_code, voucher, updated_at: new Date().toISOString() }).eq('id', order.id).eq('fulfillment_status', 'sending');
  if (error) throw new Error('Status top up sedang diperiksa. Jangan membeli ulang.');
}
export async function handlePpob(request: Request) {
  try {
    const customer = await getCustomer(request);
    if (!customer) return Response.json({ ok: false, error: 'Masuk ke akun terlebih dahulu.' }, { status: 401 });
    const raw = await request.json();
    const { action } = z.object({ action: z.enum(['catalog', 'create', 'status', 'history', 'wallet']) }).parse(raw);
    if (action === 'catalog') await assertFeatureOpen(ppobCategory.catch('pulsa').parse(raw.category));
    if (action === 'catalog') return Response.json({ ok: true, games: publicCatalog(await catalog()) }, { headers: { 'cache-control': 'no-store' } });
    if (action === 'wallet' || action === 'history') {
      // Also reconcile definitive failures created before automatic refunds were introduced.
      const { error: refundError } = await supabaseAdmin.from('ppob_orders').update({ fulfillment_status: 'failed' }).eq('customer_id', customer.id).eq('payment_status', 'paid').eq('fulfillment_status', 'failed').is('refunded_at', null);
      if (refundError) throw new Error('Pengembalian saldo sedang diperiksa.');
      if (action === 'wallet') {
        const { data: wallet, error } = await supabaseAdmin.from('customers').select('balance').eq('id', customer.id).single();
        if (error) throw new Error('Saldo belum dapat dimuat.');
        return Response.json({ ok: true, balance: wallet.balance }, { headers: { 'cache-control': 'no-store' } });
      }
      const { data, error } = await supabaseAdmin.from('ppob_orders').select('*').eq('customer_id', customer.id).order('created_at', { ascending: false }).limit(30);
      if (error) throw new Error('Riwayat PPOB belum dapat dimuat.');
      const rows = data || [];
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]!;
        if (
          row.payment_status === 'paid' &&
          !row.refunded_at &&
          (row.fulfillment_status === 'processing' || row.fulfillment_status === 'sending') &&
          isStaleProcessing(row.paid_at || row.created_at)
        ) {
          let nextStatus: 'failed' | 'success' | 'processing' = 'failed';
          let voucher: string | null = row.voucher || null;
          if (row.provider_trx_id) {
            try {
              const st = await h2h('cek-status', row.provider_trx_id);
              if (!st.ref_id || st.ref_id === row.provider_trx_id) {
                const outcome = providerOutcome(st, false);
                nextStatus = outcome === 'success' ? 'success' : 'failed';
                if (st.sn) voucher = st.sn;
              }
            } catch {
              // Provider check failed after 20+ min stuck processing: proceed with auto-refund.
            }
          }
          const { data: updated } = await supabaseAdmin
            .from('ppob_orders')
            .update({ fulfillment_status: nextStatus, voucher, updated_at: new Date().toISOString() })
            .eq('id', row.id)
            .in('fulfillment_status', ['processing', 'sending'])
            .select('*')
            .maybeSingle();
          if (updated) rows[i] = updated;
        }
      }
      return Response.json({ ok: true, orders: rows.map(safeOrder) }, { headers: { 'cache-control': 'no-store' } });
    }
    if (action === 'create') {
      if (!customer.auth_user_id || !customer.email) return Response.json({ ok: false, error: 'Daftar atau masuk dengan email untuk membeli.' }, { status: 403 });
      const input = createPpobSchema.parse(raw);
      const { data: previous } = await supabaseAdmin.from('ppob_orders').select('*').eq('customer_id', customer.id).eq('request_id', input.request_id).maybeSingle();
      if (previous) return Response.json({ ok: true, order: safeOrder(previous) });
      const product = products(await catalog()).find(p => p.gameId === input.game_id && stableId(p.code) === input.denom_id);
      if (!product) throw new Error('Produk tidak tersedia.');
      await assertFeatureOpen(product.category);
      if (needsServer(product.gameName) && !input.server_id) throw new Error('Masukkan Zone ID / server.');
      if (['pulsa', 'kuota'].includes(product.category) && !/^(?:08\d{8,12}|628\d{8,12})$/.test(input.target_id)) throw new Error('Nomor HP harus diawali 08 atau 628.');
      const total = sellingPrice(product.cost);
      const code = `PPOB-${crypto.randomUUID()}`;
      if (input.payment_method === 'balance') {
        const { data: id, error } = await supabaseAdmin.rpc('ppob_balance_create', { _customer: customer.id, _request: input.request_id, _code: code, _game: product.gameId, _denom: input.denom_id, _product: product.code, _name: product.name, _target: input.target_id, _server: input.server_id, _cost: product.cost, _total: total });
        if (error || !id) throw new Error(error?.message.includes('INSUFFICIENT_BALANCE') ? 'Saldo Anda tidak cukup. Isi saldo Xensyisme terlebih dahulu.' : 'Pesanan belum dapat dibuat. Periksa riwayat.');
        const { data: balanceOrder } = await supabaseAdmin.from('ppob_orders').select('*').eq('id', id).single();
        if (!balanceOrder) throw new Error('Periksa pesanan di riwayat.');
        return Response.json({ ok: true, order: safeOrder(balanceOrder) });
      }
      const { data: order, error } = await supabaseAdmin.from('ppob_orders').insert({ customer_id: customer.id, request_id: input.request_id, order_code: code, game_id: product.gameId, denom_id: input.denom_id, product_code: product.code, product_name: product.name, target_id: input.target_id, server_id: input.server_id, cost: product.cost, total }).select('*').single();
      if (error || !order) throw new Error('Pesanan belum dapat dibuat. Periksa riwayat sebelum mencoba lagi.');
      const payment = await payCreate(code, total, customer.display_name);
      const { data: saved, error: saveError } = await supabaseAdmin.from('ppob_orders').update({ payment_provider_id: payment.provider_id || null, qris_image: payment.qris_image || null, expires_at: payment.expires_at || null }).eq('id', order.id).select('*').single();
      if (saveError || !saved) throw new Error('QRIS belum siap. Hubungi CS dengan kode pesanan di riwayat.');
      return Response.json({ ok: true, order: safeOrder(saved) });
    }
    const input = statusBody.parse(raw);
    const { data: order } = await supabaseAdmin.from('ppob_orders').select('*').eq('id', input.order_id).eq('customer_id', customer.id).maybeSingle();
    if (!order) return Response.json({ ok: false, error: 'Pesanan tidak ditemukan.' }, { status: 404 });
    if (order.payment_status === 'pending' && order.payment_provider_id) {
      const payment = await payStatus(order.payment_provider_id);
      if (payment?.order_id === order.order_code && payment.total_amount === order.total) {
        if (isPaidStatus(payment.status)) {
          const { data: claimed, error } = await supabaseAdmin.rpc('ppob_claim_fulfillment', { _order: order.id, _customer: customer.id, _amount: order.total });
          if (error) throw new Error('Status pembayaran belum dapat diperbarui.');
          if (claimed) await sendOrder(order);
        } else if (isExpiredStatus(payment.status) || isFailedStatus(payment.status)) {
          await supabaseAdmin.from('ppob_orders').update({ payment_status: isExpiredStatus(payment.status) ? 'expired' : 'failed' }).eq('id', order.id).eq('payment_status', 'pending');
        }
      }
    }
    if (order.payment_status === 'paid' && order.fulfillment_status === 'waiting') {
      const { data: claimed, error } = await supabaseAdmin.from('ppob_orders').update({ fulfillment_status: 'sending', provider_trx_id: order.order_code, updated_at: new Date().toISOString() }).eq('id', order.id).eq('payment_status', 'paid').eq('fulfillment_status', 'waiting').select('id').maybeSingle();
      if (error) throw new Error('Pesanan sedang diperiksa.');
      if (claimed) await sendOrder(order);
    }
    if (order.payment_status === 'paid' && order.fulfillment_status === 'failed' && !order.refunded_at) {
      const { error } = await supabaseAdmin.from('ppob_orders').update({ fulfillment_status: 'failed' }).eq('id', order.id).eq('fulfillment_status', 'failed').is('refunded_at', null);
      if (error) throw new Error('Pengembalian saldo sedang diperiksa.');
    }
    const { data: current } = await supabaseAdmin.from('ppob_orders').select('*').eq('id', order.id).eq('customer_id', customer.id).single();
    if (!current) throw new Error('Pesanan tidak ditemukan.');
    if (current.provider_trx_id && (current.fulfillment_status === 'processing' || (current.fulfillment_status === 'sending' && Date.now() - Date.parse(current.updated_at) > 30000))) {
      const stale = current.payment_status === 'paid' && !current.refunded_at && isStaleProcessing(current.paid_at || current.created_at);
      try {
        const status = await h2h('cek-status', current.provider_trx_id);
        if (!status.ref_id || status.ref_id === current.provider_trx_id) {
          let fulfillment = providerOutcome(status, false);
          if (fulfillment === 'processing' && stale) fulfillment = 'failed';
          const { data: updated, error } = await supabaseAdmin.from('ppob_orders').update({ fulfillment_status: fulfillment, voucher: status.sn || null, updated_at: new Date().toISOString() }).eq('id', order.id).in('fulfillment_status', ['processing', 'sending']).select('*').maybeSingle();
          if (error) throw new Error('Status dan pengembalian saldo sedang diperiksa.');
          if (updated) return Response.json({ ok: true, order: safeOrder(updated) });
        }
      } catch (checkErr) {
        if (!stale) throw checkErr;
        const { data: updated } = await supabaseAdmin.from('ppob_orders').update({ fulfillment_status: 'failed', updated_at: new Date().toISOString() }).eq('id', order.id).in('fulfillment_status', ['processing', 'sending']).select('*').maybeSingle();
        if (updated) return Response.json({ ok: true, order: safeOrder(updated) });
      }
    } else if (
      current.payment_status === 'paid' &&
      !current.refunded_at &&
      (current.fulfillment_status === 'processing' || current.fulfillment_status === 'sending') &&
      isStaleProcessing(current.paid_at || current.created_at)
    ) {
      const { data: updated } = await supabaseAdmin.from('ppob_orders').update({ fulfillment_status: 'failed', updated_at: new Date().toISOString() }).eq('id', order.id).in('fulfillment_status', ['processing', 'sending']).select('*').maybeSingle();
      if (updated) return Response.json({ ok: true, order: safeOrder(updated) });
    }
    return Response.json({ ok: true, order: safeOrder(current) });
  } catch (error) {
    const message = error instanceof z.ZodError ? 'Data top up tidak valid.' : error instanceof Error ? error.message : 'Layanan top up belum tersedia.';
    return Response.json({ ok: false, error: message }, { status: 400, headers: { 'cache-control': 'no-store' } });
  }
}

export async function getPpobPublicCatalog() {
  return publicCatalog(await catalog());
}

export async function getPpobApiProducts() {
  return products(await catalog()).map((p) => ({
    product_code: p.code,
    name: p.name,
    game_name: p.gameName,
    category: p.category,
    needs_server: needsServer(p.gameName),
    price: sellingPrice(p.cost),
  }));
}

export async function createPpobBalanceOrderForApi(customerId: string, input: { product_code: string; target_id: string; server_id?: string | undefined; request_id?: string | undefined }) {
  const requestId = input.request_id || `api-${crypto.randomUUID()}`;
  const { data: previous } = await supabaseAdmin.from('ppob_orders').select('*').eq('customer_id', customerId).eq('request_id', requestId).maybeSingle();
  if (previous) return safeOrder(previous);
  const product = products(await catalog()).find(p => p.code.toLowerCase() === input.product_code.trim().toLowerCase());
  if (!product) throw new Error('Produk PPOB tidak tersedia.');
  await assertFeatureOpen(product.category);
  const serverId = (input.server_id || '').trim();
  if (needsServer(product.gameName) && !serverId) throw new Error('Masukkan server_id / Zone ID untuk produk ini.');
  if (['pulsa', 'kuota'].includes(product.category) && !/^(?:08\d{8,12}|628\d{8,12})$/.test(input.target_id)) throw new Error('Nomor HP harus diawali 08 atau 628.');
  const total = sellingPrice(product.cost);
  const code = `PPOB-${crypto.randomUUID()}`;
  const { data: id, error } = await supabaseAdmin.rpc('ppob_balance_create', {
    _customer: customerId, _request: requestId, _code: code, _game: product.gameId, _denom: stableId(product.code),
    _product: product.code, _name: product.name, _target: input.target_id, _server: serverId, _cost: product.cost, _total: total,
  });
  if (error || !id) throw new Error(error?.message.includes('INSUFFICIENT_BALANCE') ? 'INSUFFICIENT_BALANCE' : 'Pesanan PPOB belum dapat dibuat.');
  const { data: order } = await supabaseAdmin.from('ppob_orders').select('*').eq('id', id).single();
  if (!order) throw new Error('Pesanan PPOB tidak ditemukan.');
  const { data: claimed } = await supabaseAdmin.from('ppob_orders')
    .update({ fulfillment_status: 'sending', provider_trx_id: order.order_code, updated_at: new Date().toISOString() })
    .eq('id', order.id).eq('payment_status', 'paid').eq('fulfillment_status', 'waiting').select('id').maybeSingle();
  if (claimed) await sendOrder(order);
  const { data: latest } = await supabaseAdmin.from('ppob_orders').select('*').eq('id', order.id).single();
  return safeOrder(latest || order);
}

export async function getPpobOrderStatusForApi(customerId: string, idOrCode: string) {
  const isUuid = /^[0-9a-f-]{36}$/i.test(idOrCode);
  const query = supabaseAdmin.from('ppob_orders').select('*').eq('customer_id', customerId);
  const { data: order } = await (isUuid ? query.eq('id', idOrCode) : query.eq('order_code', idOrCode)).maybeSingle();
  if (!order) return null;
  if (order.payment_status === 'paid' && order.fulfillment_status === 'waiting') {
    const { data: claimed } = await supabaseAdmin.from('ppob_orders')
      .update({ fulfillment_status: 'sending', provider_trx_id: order.order_code, updated_at: new Date().toISOString() })
      .eq('id', order.id).eq('payment_status', 'paid').eq('fulfillment_status', 'waiting').select('id').maybeSingle();
    if (claimed) await sendOrder(order);
  }
  if (order.payment_status === 'paid' && order.fulfillment_status === 'failed' && !order.refunded_at) {
    await supabaseAdmin.from('ppob_orders').update({ fulfillment_status: 'failed' }).eq('id', order.id).eq('fulfillment_status', 'failed').is('refunded_at', null);
  }
  const { data: current } = await supabaseAdmin.from('ppob_orders').select('*').eq('id', order.id).eq('customer_id', customerId).single();
  if (!current) return null;
  if (current.provider_trx_id && (current.fulfillment_status === 'processing' || (current.fulfillment_status === 'sending' && Date.now() - Date.parse(current.updated_at) > 30000))) {
    const stale = current.payment_status === 'paid' && !current.refunded_at && isStaleProcessing(current.paid_at || current.created_at);
    try {
      const status = await h2h('cek-status', current.provider_trx_id);
      if (!status.ref_id || status.ref_id === current.provider_trx_id) {
        let fulfillment = providerOutcome(status, false);
        if (fulfillment === 'processing' && stale) fulfillment = 'failed';
        const { data: updated } = await supabaseAdmin.from('ppob_orders')
          .update({ fulfillment_status: fulfillment, voucher: status.sn || null, updated_at: new Date().toISOString() })
          .eq('id', order.id).in('fulfillment_status', ['processing', 'sending']).select('*').maybeSingle();
        if (updated) return safeOrder(updated);
      }
    } catch {
      if (stale) {
        const { data: updated } = await supabaseAdmin.from('ppob_orders')
          .update({ fulfillment_status: 'failed', updated_at: new Date().toISOString() })
          .eq('id', order.id).in('fulfillment_status', ['processing', 'sending']).select('*').maybeSingle();
        if (updated) return safeOrder(updated);
      }
    }
  }
  return safeOrder(current);
}