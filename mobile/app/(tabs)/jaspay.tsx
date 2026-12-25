import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatIdr } from '@/lib/format';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';
import { OnboardingGate } from '@/components/OnboardingGate';

type AccountMode = 'sendiri' | 'baru';
type OwnAccount = { email: string; password: string };

type JaspayProduct = {
  key: string;
  name: string;
  unit_price: number;
  qty_max: number;
  options?: Record<string, Record<string, unknown>>;
};

type JaspayOrderState = {
  id: string;
  status: string;
  product_name?: string;
  qty?: number;
  payment_method?: 'qris' | 'balance';
  payment_status?: string;
  qr?: string | null;
  total?: number;
  error?: string;
  accounts?: { index: number; status: string; email?: string; password?: string; [key: string]: unknown }[];
  [key: string]: unknown;
};

type JaspayLink = { label: string; url: string };
const URL_RE = /https?:\/\/[^\s"'<>|]+/gi;
const SKIP_LINK_KEYS = new Set(['qr', 'qr_image', 'qris', 'qris_image', 'logo', 'logo_url', 'image', 'avatar']);

function extractLinks(source: unknown): JaspayLink[] {
  const seen = new Set<string>();
  const out: JaspayLink[] = [];
  const labelFor = (url: string, keyHint: string) => {
    const lu = url.toLowerCase();
    const lk = keyHint.toLowerCase();
    if (lu.includes('pipopay') || lk.includes('pipo')) return 'Link Pipopay';
    if (lu.includes('gomail') || lk.includes('gomail') || lk.includes('mail') || lk.includes('inbox')) return 'Link Gomail';
    if (lk.includes('pay') || lk.includes('checkout') || lu.includes('cashier')) return 'Link Pembayaran';
    if (lk.includes('invite') || lk.includes('claim')) return 'Link Klaim';
    return 'Link';
  };
  const walk = (val: unknown, keyHint: string, depth: number) => {
    if (depth > 3 || val == null) return;
    if (typeof val === 'string') {
      const m = val.match(URL_RE);
      if (!m) return;
      for (const raw of m) {
        const cleaned = raw.replace(/[.,;)\]]+$/, '');
        if (!cleaned || seen.has(cleaned)) continue;
        seen.add(cleaned);
        out.push({ label: labelFor(cleaned, keyHint), url: cleaned });
      }
      return;
    }
    if (Array.isArray(val)) {
      for (const item of val) walk(item, keyHint, depth + 1);
      return;
    }
    if (typeof val === 'object') {
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        if (SKIP_LINK_KEYS.has(k.toLowerCase())) continue;
        walk(v, k, depth + 1);
      }
    }
  };
  walk(source, '', 0);
  return out;
}

type JaspaySummary = {
  id: string;
  product_name: string;
  qty: number;
  total: number;
  status: string;
  payment_method: 'qris' | 'balance';
  payment_status: string;
  created_at: string;
};

function supportsOwnAccount(options?: Record<string, Record<string, unknown>>): boolean {
  const choices = options?.mode?.pilihan;
  return Array.isArray(choices) && choices.includes('sendiri') && choices.includes('baru');
}

function calcUnitPrice(
  p: JaspayProduct,
  mode: AccountMode | null,
  duration: number,
  garansi: 'none' | 'backfree',
): number {
  let base = p.unit_price;
  const durOpt = p.options?.duration;
  if (durOpt) {
    const perMode = durOpt.harga_per_mode as Record<string, Record<string, number>> | undefined;
    const modePrice = perMode?.[String(duration)]?.[mode ?? 'sendiri'];
    if (typeof modePrice === 'number' && modePrice > 0) {
      base = modePrice;
    } else {
      const harga = durOpt.harga as Record<string, number> | undefined;
      const durPrice = harga?.[String(duration)];
      if (typeof durPrice === 'number' && durPrice > 0) base = durPrice;
    }
  }
  const garOpt = p.options?.garansi;
  if (garOpt) {
    const garHarga = garOpt.harga_per_akun as Record<string, number> | undefined;
    const add = garHarga?.[garansi];
    if (typeof add === 'number' && add > 0) base += add;
  }
  return base;
}

export default function JaspayScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { token, bootstrap, refresh } = useAuth();
  const customer = bootstrap?.customer;

  const [tab, setTab] = useState<'order' | 'status'>('order');
  const [products, setProducts] = useState<JaspayProduct[]>([]);
  const [orders, setOrders] = useState<JaspaySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selected, setSelected] = useState<JaspayProduct | null>(null);
  const [qty, setQty] = useState(1);
  const [mode, setMode] = useState<AccountMode | null>(null);
  const [duration, setDuration] = useState<number>(7);
  const [garansi, setGaransi] = useState<'none' | 'backfree'>('none');
  // Keep own-account credentials strictly separate from new-account password
  const [ownAccounts, setOwnAccounts] = useState<OwnAccount[]>([{ email: '', password: '' }]);
  const [newAccountPassword, setNewAccountPassword] = useState('');
  const [payMethod, setPayMethod] = useState<'qris' | 'balance'>('qris');
  const [submitting, setSubmitting] = useState(false);
  const [activeOrder, setActiveOrder] = useState<JaspayOrderState | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      if (tab === 'order') {
        const res = await api.jaspayGet<{ products?: JaspayProduct[] }>('', token);
        setProducts(res.products ?? []);
      } else {
        const res = await api.jaspayGet<{ orders?: JaspaySummary[] }>('?list=1', token);
        setOrders(res.orders ?? []);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat Jaspay.');
    } finally {
      setLoading(false);
    }
  }, [tab, token]);

  useEffect(() => {
    void load();
  }, [load]);

  // Poll active Jaspay order status
  useEffect(() => {
    if (!activeOrder || !token) return;
    const st = (activeOrder.status || '').toLowerCase();
    if (['completed', 'done', 'success', 'partial', 'failed', 'cancelled', 'expired', 'error'].includes(st)) {
      return;
    }
    const timer = setInterval(async () => {
      try {
        const res = await api.jaspayGet<JaspayOrderState>(
          `?orderId=${encodeURIComponent(activeOrder.id)}`,
          token,
        );
        if (res.status) {
          setActiveOrder((prev) => ({ ...(prev ?? res), ...res }));
          if (['completed', 'done', 'success', 'partial', 'failed'].includes(res.status.toLowerCase())) {
            void refresh();
          }
        }
      } catch {
        // retry next tick
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [activeOrder, token, refresh]);

  if (!customer || !token) return <OnboardingGate />;

  function pickProduct(p: JaspayProduct) {
    setSelected(p);
    setQty(1);
    setOwnAccounts([{ email: '', password: '' }]);
    setNewAccountPassword('');
    setMode(supportsOwnAccount(p.options) ? null : 'baru');
    const durChoices = p.options?.duration?.pilihan as number[] | undefined;
    setDuration(Array.isArray(durChoices) && durChoices[0] ? durChoices[0] : 7);
    setGaransi('none');
  }

  function updateQty(next: number) {
    const count = Math.max(1, Math.min(selected?.qty_max || 10, next));
    setQty(count);
    setOwnAccounts((prev) =>
      Array.from({ length: count }, (_, i) => prev[i] ?? { email: '', password: '' }),
    );
  }

  async function submitOrder() {
    if (!selected || !token) return;
    const supportsMode = supportsOwnAccount(selected.options);
    const hasNewPass = Boolean(selected.options?.password);
    const body: Record<string, unknown> = {
      product: selected.key,
      qty,
      idempotencyKey: `jsp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      paymentMethod: payMethod,
    };

    if (supportsMode) {
      if (!mode) {
        showNotice('Pilih Mode Akun', 'Pilih Akun Sendiri atau Akun Baru terlebih dahulu.', { tone: 'error' });
        return;
      }
      body.mode = mode;
      if (mode === 'sendiri') {
        if (
          ownAccounts.some(
            (a) => !/^[^\s@:]+@[^\s@:]+\.[^\s@:]+$/.test(a.email.trim()) || !a.password.trim(),
          )
        ) {
          showNotice('Data Akun Tidak Lengkap', 'Isi email dan password setiap akun Anda.', { tone: 'error' });
          return;
        }
        body.accounts = ownAccounts.map((a) => `${a.email.trim()}:${a.password}`);
      } else if (hasNewPass) {
        if (!newAccountPassword.trim()) {
          showNotice('Password Wajib', 'Masukkan password untuk akun baru.', { tone: 'error' });
          return;
        }
        body.password = newAccountPassword.trim();
      }
    } else if (hasNewPass) {
      if (!newAccountPassword.trim()) {
        showNotice('Password Wajib', 'Masukkan password untuk akun baru.', { tone: 'error' });
        return;
      }
      body.password = newAccountPassword.trim();
    }

    if (selected.options?.duration) body.duration = duration;
    if (selected.options?.garansi) body.garansi = garansi;

    setSubmitting(true);
    try {
      const res = await api.jaspayPost<JaspayOrderState>(body, token);
      setActiveOrder({ ...res, product_name: selected.name, qty });
      setSelected(null);
      if (payMethod === 'balance') void refresh();
    } catch (e) {
      showNotice('Gagal', e instanceof Error ? e.message : 'Gagal membuat pesanan Jaspay.', { tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  const supportsMode = supportsOwnAccount(selected?.options);
  const durChoices = (selected?.options?.duration?.pilihan as number[] | undefined) ?? [];
  const hasGaransi = Boolean(selected?.options?.garansi);
  const hasPasswordOpt = Boolean(selected?.options?.password);
  const unitPrice = selected ? calcUnitPrice(selected, mode, duration, garansi) : 0;
  const total = unitPrice * qty;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={c.primary} />}>
      <View style={styles.headerRow}>
        <Pressable onPress={() => router.navigate('/(tabs)' as never)} style={styles.backBtn}>
          <Text style={{ color: '#A7A9AE', fontSize: 12, fontWeight: '700' }}>← Beranda</Text>
        </Pressable>
        <Text style={{ color: '#3DBE9A', fontSize: 12, fontWeight: '700' }}>
          Saldo: {formatIdr(customer.balance)}
        </Text>
      </View>

      <Text style={styles.title}>JASPAY</Text>
      <Text style={styles.sub}>Pesan akun aplikasi premium instan (akun sendiri / akun baru).</Text>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable
          onPress={() => {
            setTab('order');
            setSelected(null);
          }}
          style={[styles.tabPill, tab === 'order' && styles.tabPillOn]}>
          <Text style={[styles.tabPillTxt, tab === 'order' && { color: '#101113' }]}>Pesan</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setTab('status');
            setSelected(null);
          }}
          style={[styles.tabPill, tab === 'status' && styles.tabPillOn]}>
          <Text style={[styles.tabPillTxt, tab === 'status' && { color: '#101113' }]}>Riwayat</Text>
        </Pressable>
      </View>

      {error ? (
        <View style={styles.errBox}>
          <Text style={{ color: '#F87171', fontSize: 12 }}>{error}</Text>
        </View>
      ) : null}

      {tab === 'status' ? (
        loading && orders.length === 0 ? (
          <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />
        ) : orders.length === 0 ? (
          <View style={styles.card}>
            <Text style={{ color: '#8A9395', textAlign: 'center', fontSize: 13 }}>
              Belum ada pesanan Jaspay.
            </Text>
          </View>
        ) : (
          orders.map((o) => (
            <Pressable
              key={o.id}
              onPress={async () => {
                setActiveOrder({
                  id: o.id,
                  status: o.status,
                  product_name: o.product_name,
                  qty: o.qty,
                  total: o.total,
                  payment_method: o.payment_method,
                  payment_status: o.payment_status,
                });
                try {
                  const detail = await api.jaspayGet<JaspayOrderState>(
                    `?orderId=${encodeURIComponent(o.id)}`,
                    token,
                  );
                  if (detail.status) setActiveOrder((prev) => ({ ...(prev ?? detail), ...detail }));
                } catch {
                  // keep summary
                }
              }}
              style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14, flex: 1 }}>
                  {o.product_name} ×{o.qty}
                </Text>
                <Text style={{ color: '#3DBE9A', fontSize: 11, fontWeight: '800' }}>
                  {o.status.toUpperCase()}
                </Text>
              </View>
              <Text style={{ color: '#8A9395', fontSize: 12 }}>
                {formatIdr(o.total)} · {o.payment_method.toUpperCase()} ({o.payment_status})
              </Text>
            </Pressable>
          ))
        )
      ) : selected ? (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800', flex: 1 }}>
              {selected.name}
            </Text>
            <Pressable onPress={() => setSelected(null)}>
              <Text style={{ color: '#3DBE9A', fontSize: 12, fontWeight: '700' }}>Ganti</Text>
            </Pressable>
          </View>

          {supportsMode ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Mode Akun</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['sendiri', 'baru'] as const).map((m) => (
                  <Pressable
                    key={m}
                    onPress={() => {
                      setMode(m);
                      setOwnAccounts([{ email: '', password: '' }]);
                      setNewAccountPassword('');
                      setQty(1);
                    }}
                    style={[styles.payBtn, mode === m && styles.payBtnOn]}>
                    <Text style={{ color: '#F1F1F2', fontWeight: '700', fontSize: 12 }}>
                      {m === 'sendiri' ? 'Akun Sendiri' : 'Akun Baru'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {durChoices.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Durasi</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {durChoices.map((d) => (
                  <Pressable
                    key={d}
                    onPress={() => setDuration(d)}
                    style={[styles.chip, duration === d && styles.payBtnOn]}>
                    <Text style={{ color: '#F1F1F2', fontSize: 12, fontWeight: '700' }}>
                      {d} Hari
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {hasGaransi ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Garansi</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['none', 'backfree'] as const).map((g) => (
                  <Pressable
                    key={g}
                    onPress={() => setGaransi(g)}
                    style={[styles.payBtn, garansi === g && styles.payBtnOn]}>
                    <Text style={{ color: '#F1F1F2', fontSize: 12, fontWeight: '700' }}>
                      {g === 'none' ? 'Tanpa Garansi' : 'Garansi Backfree'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.rowBetween}>
            <Text style={styles.label}>Jumlah (maks {selected.qty_max})</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Pressable onPress={() => updateQty(qty - 1)} style={styles.qtyBtn}>
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>−</Text>
              </Pressable>
              <Text style={{ color: '#FFFFFF', fontWeight: '800', minWidth: 22, textAlign: 'center' }}>
                {qty}
              </Text>
              <Pressable onPress={() => updateQty(qty + 1)} style={styles.qtyBtn}>
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>+</Text>
              </Pressable>
            </View>
          </View>

          {supportsMode && mode === 'sendiri' ? (
            <View style={{ gap: 10 }}>
              <Text style={styles.label}>Kredensial Akun Sendiri</Text>
              {ownAccounts.map((acc, idx) => (
                <View key={idx} style={{ gap: 6 }}>
                  <Text style={{ color: '#777A80', fontSize: 11 }}>Akun #{idx + 1}</Text>
                  <TextInput
                    value={acc.email}
                    onChangeText={(v) =>
                      setOwnAccounts((prev) =>
                        prev.map((a, i) => (i === idx ? { ...a, email: v } : a)),
                      )
                    }
                    placeholder="Email akun"
                    placeholderTextColor="#777A80"
                    autoCapitalize="none"
                    style={styles.input}
                  />
                  <TextInput
                    value={acc.password}
                    onChangeText={(v) =>
                      setOwnAccounts((prev) =>
                        prev.map((a, i) => (i === idx ? { ...a, password: v } : a)),
                      )
                    }
                    placeholder="Password akun"
                    placeholderTextColor="#777A80"
                    secureTextEntry
                    style={styles.input}
                  />
                </View>
              ))}
            </View>
          ) : hasPasswordOpt && (!supportsMode || mode === 'baru') ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Password untuk Akun Baru</Text>
              <TextInput
                value={newAccountPassword}
                onChangeText={setNewAccountPassword}
                placeholder="Masukkan password akun baru"
                placeholderTextColor="#777A80"
                style={styles.input}
              />
            </View>
          ) : null}

          <Text style={styles.label}>Metode Pembayaran</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={() => setPayMethod('qris')}
              style={[styles.payBtn, payMethod === 'qris' && styles.payBtnOn]}>
              <Text style={{ color: '#F1F1F2', fontWeight: '700', fontSize: 12 }}>QRIS</Text>
            </Pressable>
            <Pressable
              disabled={customer.balance < total}
              onPress={() => setPayMethod('balance')}
              style={[
                styles.payBtn,
                payMethod === 'balance' && styles.payBtnOn,
                customer.balance < total && { opacity: 0.4 },
              ]}>
              <Text style={{ color: '#F1F1F2', fontWeight: '700', fontSize: 12 }}>
                Saldo ({formatIdr(customer.balance)})
              </Text>
            </Pressable>
          </View>

          <View style={[styles.rowBetween, { marginTop: 6 }]}>
            <Text style={{ color: '#8A9395', fontSize: 13 }}>Total</Text>
            <Text style={{ color: '#3DBE9A', fontSize: 18, fontWeight: '900' }}>
              {formatIdr(total)}
            </Text>
          </View>

          <Pressable disabled={submitting} onPress={submitOrder} style={styles.whiteBtn}>
            {submitting ? (
              <ActivityIndicator color="#101113" />
            ) : (
              <Text style={styles.whiteBtnText}>Buat Pesanan Jaspay</Text>
            )}
          </Pressable>
        </View>
      ) : loading && products.length === 0 ? (
        <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />
      ) : products.length === 0 ? (
        <View style={styles.card}>
          <Text style={{ color: '#8A9395', textAlign: 'center', fontSize: 13 }}>
            Produk Jaspay belum tersedia.
          </Text>
        </View>
      ) : (
        <View style={styles.grid}>
          {products.map((p) => (
            <Pressable key={p.key} onPress={() => pickProduct(p)} style={styles.prodCard}>
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }} numberOfLines={2}>
                {p.name}
              </Text>
              <Text style={{ color: '#3DBE9A', fontSize: 14, fontWeight: '800', marginTop: 6 }}>
                {formatIdr(p.unit_price)}
              </Text>
              <Text style={{ color: '#777A80', fontSize: 11, marginTop: 2 }}>
                Maks {p.qty_max} akun
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {/* Active Jaspay Order Modal */}
      <Modal
        visible={Boolean(activeOrder)}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveOrder(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: Math.max(28, insets.bottom + 20) }]}>
            {activeOrder ? (
              <ScrollView contentContainerStyle={{ gap: 10 }}>
                <View style={styles.rowBetween}>
                  <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>
                    Pesanan Jaspay
                  </Text>
                  <Pressable onPress={() => setActiveOrder(null)}>
                    <Text style={{ color: '#8A9395', fontSize: 16 }}>✕</Text>
                  </Pressable>
                </View>
                <Text style={{ color: '#C4C7CC', fontSize: 13 }}>
                  {activeOrder.product_name || 'Jaspay'} · Status:{' '}
                  <Text style={{ color: '#3DBE9A', fontWeight: '800' }}>
                    {activeOrder.status.toUpperCase()}
                  </Text>
                </Text>
                {activeOrder.qr && activeOrder.status === 'waiting_payment' ? (
                  <View style={{ alignItems: 'center', marginVertical: 8 }}>
                    <Image
                      source={{ uri: activeOrder.qr }}
                      style={{ width: 220, height: 220, borderRadius: 12, backgroundColor: '#FFFFFF' }}
                      resizeMode="contain"
                    />
                    <Text style={{ color: '#8A9395', fontSize: 11, marginTop: 6 }}>
                      Scan QRIS, status diperbarui otomatis.
                    </Text>
                  </View>
                ) : null}
                {activeOrder.accounts?.length ? (
                  <View style={{ gap: 8 }}>
                    <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                      Hasil Akun &amp; Link
                    </Text>
                    {activeOrder.accounts.map((acc, idx) => {
                      const links = extractLinks(acc);
                      const copyParts = [
                        ...(acc.email ? [acc.email] : []),
                        ...(acc.password ? [acc.password] : []),
                        ...links.map((l) => l.url),
                      ];
                      const copyAll = copyParts.join('|');
                      return (
                        <View key={acc.index ?? idx} style={styles.accBox}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>
                              #{(acc.index ?? idx) + 1} · {acc.status}
                            </Text>
                            {copyAll ? (
                              <Pressable
                                onPress={() => {
                                  void Clipboard.setStringAsync(copyAll);
                                  showNotice('Disalin', 'Akun & semua link berhasil disalin.');
                                }}
                                style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.08)' }}>
                                <Text style={{ color: '#F1F1F2', fontSize: 11, fontWeight: '700' }}>Salin Semua</Text>
                              </Pressable>
                            ) : null}
                          </View>
                          {acc.email ? (
                            <Text selectable style={{ color: '#3DBE9A', fontSize: 12 }}>
                              {acc.email}{acc.password ? ` | ${acc.password}` : ''}
                            </Text>
                          ) : null}
                          {links.map((lk, lIdx) => (
                            <View key={`${lk.url}-${lIdx}`} style={{ gap: 4, paddingTop: 6, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' }}>
                              <Text style={{ color: '#3DBE9A', fontSize: 11, fontWeight: '700' }}>{lk.label}</Text>
                              <Text selectable numberOfLines={2} style={{ color: '#C5C7CC', fontSize: 11 }}>
                                {lk.url}
                              </Text>
                              <View style={{ flexDirection: 'row', gap: 8, marginTop: 2 }}>
                                <Pressable
                                  onPress={() => void Linking.openURL(lk.url).catch(() => showNotice('Gagal', 'Tidak dapat membuka link.'))}
                                  style={{ flex: 1, backgroundColor: '#FFFFFF', borderRadius: 8, paddingVertical: 7, alignItems: 'center' }}>
                                  <Text style={{ color: '#101113', fontSize: 11, fontWeight: '800' }}>Buka Link</Text>
                                </Pressable>
                                <Pressable
                                  onPress={() => {
                                    void Clipboard.setStringAsync(lk.url);
                                    showNotice(lk.label, 'Link berhasil disalin.');
                                  }}
                                  style={{ paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', justifyContent: 'center' }}>
                                  <Text style={{ color: '#F1F1F2', fontSize: 11, fontWeight: '700' }}>Salin</Text>
                                </Pressable>
                              </View>
                            </View>
                          ))}
                        </View>
                      );
                    })}
                  </View>
                ) : null}
                {(() => {
                  const { accounts: _ignored, ...rest } = activeOrder;
                  const topLinks = extractLinks(rest);
                  if (!topLinks.length) return null;
                  return (
                    <View style={{ gap: 8 }}>
                      <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>Link Pesanan</Text>
                      {topLinks.map((lk, lIdx) => (
                        <View key={`${lk.url}-${lIdx}`} style={styles.accBox}>
                          <Text style={{ color: '#3DBE9A', fontSize: 11, fontWeight: '700' }}>{lk.label}</Text>
                          <Text selectable numberOfLines={2} style={{ color: '#C5C7CC', fontSize: 11 }}>
                            {lk.url}
                          </Text>
                          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                            <Pressable
                              onPress={() => void Linking.openURL(lk.url).catch(() => showNotice('Gagal', 'Tidak dapat membuka link.'))}
                              style={{ flex: 1, backgroundColor: '#FFFFFF', borderRadius: 8, paddingVertical: 7, alignItems: 'center' }}>
                              <Text style={{ color: '#101113', fontSize: 11, fontWeight: '800' }}>Buka Link</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                void Clipboard.setStringAsync(lk.url);
                                showNotice(lk.label, 'Link berhasil disalin.');
                              }}
                              style={{ paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', justifyContent: 'center' }}>
                              <Text style={{ color: '#F1F1F2', fontSize: 11, fontWeight: '700' }}>Salin</Text>
                            </Pressable>
                          </View>
                        </View>
                      ))}
                    </View>
                  );
                })()}
                <Pressable onPress={() => setActiveOrder(null)} style={styles.darkBtn}>
                  <Text style={{ color: '#F1F1F2', fontWeight: '700', fontSize: 13 }}>Tutup</Text>
                </Pressable>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 155,
    gap: 14,
    width: '100%',
    maxWidth: 820,
    alignSelf: 'center',
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', letterSpacing: 0.5 },
  sub: { color: '#8A9395', fontSize: 13 },
  tabPill: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
  },
  tabPillOn: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  tabPillTxt: { color: '#A7A9AE', fontSize: 12, fontWeight: '700' },
  errBox: { backgroundColor: 'rgba(248,113,113,0.12)', padding: 12, borderRadius: 12 },
  card: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 16,
    padding: 15,
    gap: 10,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  prodCard: {
    width: '48%',
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 14,
    padding: 14,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  label: { color: '#A7A9AE', fontSize: 12, fontWeight: '600' },
  input: {
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    color: '#F1F1F2',
    fontSize: 13,
  },
  payBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  payBtnOn: { borderColor: '#3DBE9A', backgroundColor: 'rgba(61,190,154,0.12)' },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#202125',
    alignItems: 'center',
    justifyContent: 'center',
  },
  whiteBtn: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  whiteBtnText: { color: '#101113', fontWeight: '800', fontSize: 13 },
  darkBtn: {
    backgroundColor: '#202125',
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  accBox: {
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(61,190,154,0.3)',
    borderRadius: 10,
    padding: 10,
    gap: 3,
  },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' },
  modalSheet: {
    maxHeight: '85%',
    backgroundColor: '#17181B',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    padding: 20,
    paddingBottom: 32,
  },
});
