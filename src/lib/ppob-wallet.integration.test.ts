import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

// Explicitly opt in: these tests create isolated customers, never provider transactions.
const enabled = process.env['RUN_WALLET_DB_TESTS'] === '1';
const key = process.env['SUPABASE_SERVICE_ROLE_KEY'] ?? '';
const url = process.env['SUPABASE_URL'] ?? '';
describe.skipIf(!enabled || !key || !url)('PPOB wallet database regression', () => {
  function database() {
    if (!url || !key) throw new Error('Wallet regression credentials not available');
    return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith('sb_')) headers.delete('Authorization');
      headers.set('apikey', key);
      return fetch(input, { ...init, headers });
    } },
  });
  }
  let db: ReturnType<typeof database>;
  let customer = '';
  let orderId = '';
  beforeEach(async () => {
    db = database();
    customer = crypto.randomUUID();
    const { error } = await db.from('customers').insert({ id: customer, token_hash: crypto.randomUUID(), display_name: 'Isolated wallet regression', balance: 7000 });
    expect(error).toBeNull();
  });
  afterEach(async () => {
    if (!customer) return;
    await db.from('balance_ledger').delete().eq('customer_id', customer);
    await db.from('ppob_orders').delete().eq('customer_id', customer);
    const { error } = await db.from('customers').delete().eq('id', customer);
    expect(error).toBeNull();
  });
  async function balance() {
    const { data, error } = await db.from('customers').select('balance').eq('id', customer).single();
    expect(error).toBeNull();
    return data?.balance;
  }
  async function fixture(payment: 'paid' | 'pending' = 'paid', status: 'processing' | 'success' = 'processing') {
    orderId = crypto.randomUUID();
    const { error } = await db.from('ppob_orders').insert({ id: orderId, customer_id: customer, request_id: crypto.randomUUID(), order_code: `TEST-${orderId}`, game_id: 1, denom_id: 1, product_code: 'TEST_ONLY', product_name: 'Regression fixture', target_id: '081234567890', cost: 5000, total: 6000, payment_status: payment, fulfillment_status: status });
    expect(error).toBeNull();
  }
  async function fail() {
    const { error } = await db.from('ppob_orders').update({ fulfillment_status: 'failed' }).eq('id', orderId);
    expect(error).toBeNull();
  }
  function buy(request: string) {
    return db.rpc('ppob_balance_create', { _customer: customer, _request: request, _code: `TEST-${request}`, _game: 1, _denom: 1, _product: 'TEST_ONLY', _name: 'Regression balance fixture', _target: '081234567890', _server: '', _cost: 5000, _total: 6000 });
  }
  it('returns the full Rp6,000 sale amount after confirmed failure', async () => {
    await fixture(); await fail();
    expect(await balance()).toBe(13000);
    const { data } = await db.from('balance_ledger').select('amount,kind').eq('ppob_order_id', orderId);
    expect(data).toEqual([{ amount: 6000, kind: 'ppob_refund' }]);
  });
  it('never refunds the same order twice', async () => {
    await fixture(); await Promise.all([fail(), fail(), fail()]);
    expect(await balance()).toBe(13000);
    const { count } = await db.from('balance_ledger').select('id', { count: 'exact', head: true }).eq('ppob_order_id', orderId);
    expect(count).toBe(1);
  });
  it('does not credit unpaid failed orders', async () => {
    await fixture('pending'); await fail(); expect(await balance()).toBe(7000);
  });
  it('does not refund successful orders on a late failed response', async () => {
    await fixture('paid', 'success'); await fail(); expect(await balance()).toBe(7000);
  });
  it('charges Rp6,000 once for repeated balance purchase requests', async () => {
    const request = crypto.randomUUID();
    const [first, repeat] = await Promise.all([buy(request), buy(request)]);
    expect(first.error).toBeNull(); expect(repeat.error).toBeNull();
    expect(first.data).toBe(repeat.data); expect(await balance()).toBe(1000);
  });
  it('prevents two concurrent purchases from overspending the same balance', async () => {
    const results = await Promise.all([buy(crypto.randomUUID()), buy(crypto.randomUUID())]);
    expect(results.filter(r => !r.error)).toHaveLength(1);
    expect(results.filter(r => r.error?.message.includes('INSUFFICIENT_BALANCE'))).toHaveLength(1);
    expect(await balance()).toBe(1000);
  });
  it('makes a failed balance payment reusable for the next purchase', async () => {
    const first = await buy(crypto.randomUUID()); expect(first.error).toBeNull();
    if (!first.data) throw new Error('Missing fixture order');
    orderId = first.data; await fail(); expect(await balance()).toBe(7000);
    const next = await buy(crypto.randomUUID()); expect(next.error).toBeNull();
    expect(await balance()).toBe(1000);
  });
});