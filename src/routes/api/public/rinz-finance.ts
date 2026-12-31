import { createFileRoute } from '@tanstack/react-router';
import { supabaseAdmin } from '@/integrations/supabase/client.server';

const XENN_SHARE_RATE = 0.15;

function verifyRinzFinanceKey(rawProvided: string | null): boolean {
  const expected = String(process.env.RINZ_FINANCE_API_KEY || '').trim();
  if (!expected || !rawProvided) return false;
  const provided = rawProvided.trim();
  if (provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return diff === 0;
}

export const Route = createFileRoute('/api/public/rinz-finance')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!verifyRinzFinanceKey(request.headers.get('x-rinz-finance-key'))) {
          return Response.json(
            { error: 'Unauthorized Rinz Finance API key.' },
            { status: 401, headers: { 'cache-control': 'no-store' } }
          );
        }

        const { data: orders, error } = await supabaseAdmin
          .from('orders')
          .select('order_type, payment_status, price_snapshot, provider_amount, created_at, paid_at')
          .eq('payment_status', 'paid')
          .not('order_type', 'in', '(balance_topup,product)')
          .limit(10000);

        if (error) {
          return Response.json(
            { error: 'Gagal memuat data langganan XENN PROJECT.' },
            { status: 500, headers: { 'cache-control': 'no-store' } }
          );
        }

        const toWibDate = (iso: string) =>
          new Date(new Date(iso).getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
        const nowWib = new Date(Date.now() + 7 * 3600 * 1000);
        const todayStr = nowWib.toISOString().slice(0, 10);
        const thisMonthStr = todayStr.slice(0, 7);
        const thisYearStr = todayStr.slice(0, 4);

        const emptyBucket = () => ({
          tx_count: 0,
          gross_revenue_idr: 0,
          net_profit_idr: 0,
          rinz_share_idr: 0,
        });

        const url = new URL(request.url);
        const rawFrom = url.searchParams.get('from') || '';
        const rawTo = url.searchParams.get('to') || '';
        const hasRange = /^\d{4}-\d{2}-\d{2}$/.test(rawFrom) && /^\d{4}-\d{2}-\d{2}$/.test(rawTo);

        const buckets = {
          all_time: emptyBucket(),
          this_year: emptyBucket(),
          this_month: emptyBucket(),
          today: emptyBucket(),
        };
        const customRange = hasRange ? emptyBucket() : undefined;

        const addOrder = (b: ReturnType<typeof emptyBucket>, gross: number) => {
          const share = Math.round(gross * XENN_SHARE_RATE);
          b.tx_count += 1;
          b.gross_revenue_idr += gross;
          b.net_profit_idr += gross;
          b.rinz_share_idr += share;
        };

        for (const o of orders ?? []) {
          const gross = Number(o.provider_amount ?? o.price_snapshot ?? 0);
          if (gross <= 0) continue;
          const ts = o.paid_at || o.created_at;
          const wibDay = toWibDate(ts);
          const wibMonth = wibDay.slice(0, 7);
          const wibYear = wibDay.slice(0, 4);

          addOrder(buckets.all_time, gross);
          if (wibYear === thisYearStr) addOrder(buckets.this_year, gross);
          if (wibMonth === thisMonthStr) addOrder(buckets.this_month, gross);
          if (wibDay === todayStr) addOrder(buckets.today, gross);
          if (customRange && wibDay >= rawFrom && wibDay <= rawTo) addOrder(customRange, gross);
        }

        return Response.json(
          {
            ticker: 'XENN',
            name: 'XENN PROJECT',
            ownership_pct: 15,
            profit_source: '15% dari Langganan XENN PROJECT',
            currency: 'IDR',
            ...buckets,
            ...(customRange ? { custom_range: customRange } : {}),
            updated_at: new Date().toISOString(),
          },
          { status: 200, headers: { 'cache-control': 'no-store' } }
        );
      },
    },
  },
});
