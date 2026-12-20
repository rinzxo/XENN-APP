import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { resolveMediaUrl } from '@/lib/config';
import { formatIdr } from '@/lib/format';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';
import { OnboardingGate } from '@/components/OnboardingGate';

type PpobTab = 'pulsa' | 'kuota' | 'game' | 'ppob' | 'history';

type PpobGame = {
  id: number;
  name: string;
  image?: string;
  category: 'pulsa' | 'kuota' | 'game' | 'ppob';
  targetType: string;
  denoms: { id: number; name: string; price: number }[];
};

type PpobOrder = {
  id: string;
  code: string;
  product: string;
  target: string;
  total: number;
  payment: string;
  status: string;
  qr: string | null;
  expires: string | null;
  voucher: string | null;
  created: string;
  method: string;
  refunded: string | null;
};

const TABS: { id: PpobTab; label: string }[] = [
  { id: 'pulsa', label: 'Pulsa' },
  { id: 'kuota', label: 'Kuota' },
  { id: 'game', label: 'Top Up Game' },
  { id: 'ppob', label: 'PPOB' },
  { id: 'history', label: 'Riwayat' },
];

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export default function PpobScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; game?: string }>();
  const { token, bootstrap, refresh } = useAuth();
  const customer = bootstrap?.customer;

  const initialTab: PpobTab =
    params.tab === 'kuota' || params.tab === 'game' || params.tab === 'ppob' || params.tab === 'history'
      ? params.tab
      : 'pulsa';

  const [tab, setTab] = useState<PpobTab>(initialTab);
  const [games, setGames] = useState<PpobGame[]>([]);
  const [orders, setOrders] = useState<PpobOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedGame, setSelectedGame] = useState<PpobGame | null>(null);
  const [selectedDenom, setSelectedDenom] = useState<{ id: number; name: string; price: number } | null>(null);
  const [targetId, setTargetId] = useState('');
  const [serverId, setServerId] = useState('');
  const [payMethod, setPayMethod] = useState<'qris' | 'balance'>('qris');
  const [submitting, setSubmitting] = useState(false);
  const [activeOrder, setActiveOrder] = useState<PpobOrder | null>(null);

  useEffect(() => {
    if (
      params.tab === 'pulsa' ||
      params.tab === 'kuota' ||
      params.tab === 'game' ||
      params.tab === 'ppob' ||
      params.tab === 'history'
    ) {
      setTab(params.tab);
    }
    if (params.game) setSearch(params.game);
  }, [params.tab, params.game]);

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      if (tab === 'history') {
        const res = await api.ppob<{ ok: true; orders: PpobOrder[] }>({ action: 'history' }, token);
        setOrders(res.orders ?? []);
      } else {
        const res = await api.ppob<{ ok: true; games: PpobGame[] }>(
          { action: 'catalog', category: tab },
          token,
        );
        const list = res.games ?? [];
        setGames(list);
        if (params.game) {
          const match = list.find(
            (g) => g.category === tab && g.name.toLowerCase().includes(params.game!.toLowerCase()),
          );
          if (match) setSelectedGame(match);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat layanan PPOB.');
    } finally {
      setLoading(false);
    }
  }, [tab, token, params.game]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Live poll active order while pending or processing
  useEffect(() => {
    if (!activeOrder || !token) return;
    const done =
      ['success', 'failed'].includes(activeOrder.status) ||
      ['expired', 'failed'].includes(activeOrder.payment);
    if (done) return;
    const timer = setInterval(async () => {
      try {
        const res = await api.ppob<{ ok: true; order: PpobOrder }>(
          { action: 'status', order_id: activeOrder.id },
          token,
        );
        setActiveOrder(res.order);
        if (res.order.status === 'success' || res.order.status === 'failed') {
          void refresh();
        }
      } catch {
        // retry on next tick
      }
    }, 4500);
    return () => clearInterval(timer);
  }, [activeOrder, token, refresh]);

  const filteredGames = useMemo(() => {
    if (tab === 'history') return [];
    const q = search.trim().toLowerCase();
    return games.filter(
      (g) => g.category === tab && (!q || g.name.toLowerCase().includes(q)),
    );
  }, [games, tab, search]);

  if (!customer || !token) return <OnboardingGate />;

  async function handleOrder() {
    if (!selectedGame || !selectedDenom || !token) return;
    const cleanTarget = targetId.trim();
    if (cleanTarget.length < 3) {
      showNotice('Tujuan Wajib Diisi', 'Masukkan nomor HP / User ID tujuan yang valid.', { tone: 'error' });
      return;
    }
    if (selectedGame.targetType === 'server' && !serverId.trim()) {
      showNotice('Zone ID Wajib', 'Masukkan Zone ID / Server ID game.', { tone: 'error' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.ppob<{ ok: true; order: PpobOrder }>(
        {
          action: 'create',
          request_id: makeUuid(),
          game_id: selectedGame.id,
          denom_id: selectedDenom.id,
          target_id: cleanTarget,
          server_id: serverId.trim(),
          payment_method: payMethod,
        },
        token,
      );
      setActiveOrder(res.order);
      if (payMethod === 'balance') void refresh();
    } catch (e) {
      showNotice('Gagal', e instanceof Error ? e.message : 'Gagal membuat pesanan PPOB.', { tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={loadData} tintColor={c.primary} />}>
      <View style={styles.headerRow}>
        <Pressable onPress={() => router.navigate('/(tabs)' as never)} style={styles.backBtn}>
          <Text style={{ color: '#A7A9AE', fontSize: 12, fontWeight: '700' }}>← Beranda</Text>
        </Pressable>
        <Text style={{ color: '#3DBE9A', fontSize: 12, fontWeight: '700' }}>
          Saldo: {formatIdr(customer.balance)}
        </Text>
      </View>

      <Text style={styles.title}>TOP UP &amp; PPOB</Text>
      <Text style={styles.sub}>Pulsa, kuota, voucher game, e-wallet &amp; PLN otomatis 24 jam.</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
        {TABS.map((tItem) => {
          const active = tab === tItem.id;
          return (
            <Pressable
              key={tItem.id}
              onPress={() => {
                setTab(tItem.id);
                setSelectedGame(null);
                setSelectedDenom(null);
              }}
              style={[styles.tabPill, active && styles.tabPillOn]}>
              <Text style={[styles.tabPillTxt, active && { color: '#101113' }]}>{tItem.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {error ? (
        <View style={styles.errBox}>
          <Text style={{ color: '#F87171', fontSize: 12 }}>{error}</Text>
        </View>
      ) : null}

      {tab === 'history' ? (
        loading && orders.length === 0 ? (
          <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />
        ) : orders.length === 0 ? (
          <View style={styles.card}>
            <Text style={{ color: '#8A9395', textAlign: 'center', fontSize: 13 }}>
              Belum ada riwayat transaksi PPOB.
            </Text>
          </View>
        ) : (
          orders.map((ord) => (
            <Pressable
              key={ord.id}
              onPress={() => setActiveOrder(ord)}
              style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14, flex: 1 }}>
                  {ord.product}
                </Text>
                <Text
                  style={{
                    color:
                      ord.status === 'success'
                        ? '#3DBE9A'
                        : ord.status === 'failed' || ord.payment === 'expired'
                          ? '#F87171'
                          : '#FBBF24',
                    fontSize: 11,
                    fontWeight: '800',
                    textTransform: 'uppercase',
                  }}>
                  {ord.status}
                </Text>
              </View>
              <Text style={{ color: '#8A9395', fontSize: 12 }}>
                Tujuan: {ord.target} · {formatIdr(ord.total)}
              </Text>
              {ord.voucher ? (
                <Text style={{ color: '#3DBE9A', fontSize: 11 }}>SN: {ord.voucher}</Text>
              ) : null}
            </Pressable>
          ))
        )
      ) : selectedGame ? (
        <View style={{ gap: 14 }}>
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                {resolveMediaUrl(selectedGame.image) ? (
                  <Image
                    source={{ uri: resolveMediaUrl(selectedGame.image)! }}
                    style={styles.gameLogoLg}
                    resizeMode="cover"
                  />
                ) : null}
                <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800', flex: 1 }} numberOfLines={2}>
                  {selectedGame.name}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  setSelectedGame(null);
                  setSelectedDenom(null);
                }}>
                <Text style={{ color: '#3DBE9A', fontSize: 12, fontWeight: '700' }}>Ganti</Text>
              </Pressable>
            </View>

            <Text style={styles.label}>
              {tab === 'pulsa' || tab === 'kuota' ? 'Nomor HP (08...)' : 'User ID / Nomor Tujuan'}
            </Text>
            <TextInput
              value={targetId}
              onChangeText={setTargetId}
              placeholder={tab === 'pulsa' || tab === 'kuota' ? '081234567890' : 'Masukkan ID tujuan'}
              placeholderTextColor="#777A80"
              style={styles.input}
            />

            {selectedGame.targetType === 'server' ? (
              <>
                <Text style={styles.label}>Zone ID / Server</Text>
                <TextInput
                  value={serverId}
                  onChangeText={(v) => setServerId(v.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  placeholder="Contoh: 2145"
                  placeholderTextColor="#777A80"
                  style={styles.input}
                />
              </>
            ) : null}
          </View>

          <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>Pilih Nominal</Text>
          <View style={styles.denomGrid}>
            {selectedGame.denoms.map((d) => {
              const on = selectedDenom?.id === d.id;
              return (
                <Pressable
                  key={d.id}
                  onPress={() => setSelectedDenom(d)}
                  style={[styles.denomCard, on && styles.denomCardOn]}>
                  <Text style={{ color: '#F1F1F2', fontSize: 12, fontWeight: '600' }} numberOfLines={2}>
                    {d.name}
                  </Text>
                  <Text style={{ color: '#3DBE9A', fontSize: 13, fontWeight: '800', marginTop: 6 }}>
                    {formatIdr(d.price)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {selectedDenom ? (
            <View style={styles.card}>
              <Text style={styles.label}>Metode Pembayaran</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable
                  onPress={() => setPayMethod('qris')}
                  style={[styles.payBtn, payMethod === 'qris' && styles.payBtnOn]}>
                  <Text style={{ color: '#F1F1F2', fontWeight: '700', fontSize: 12 }}>QRIS</Text>
                </Pressable>
                <Pressable
                  disabled={customer.balance < selectedDenom.price}
                  onPress={() => setPayMethod('balance')}
                  style={[
                    styles.payBtn,
                    payMethod === 'balance' && styles.payBtnOn,
                    customer.balance < selectedDenom.price && { opacity: 0.4 },
                  ]}>
                  <Text style={{ color: '#F1F1F2', fontWeight: '700', fontSize: 12 }}>
                    Saldo ({formatIdr(customer.balance)})
                  </Text>
                </Pressable>
              </View>
              <Pressable disabled={submitting} onPress={handleOrder} style={styles.whiteBtn}>
                {submitting ? (
                  <ActivityIndicator color="#101113" />
                ) : (
                  <Text style={styles.whiteBtnText}>
                    Bayar {formatIdr(selectedDenom.price)}
                  </Text>
                )}
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : (
        <>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Cari operator / game..."
            placeholderTextColor="#777A80"
            style={styles.input}
          />
          {loading && filteredGames.length === 0 ? (
            <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />
          ) : filteredGames.length === 0 ? (
            <View style={styles.card}>
              <Text style={{ color: '#8A9395', textAlign: 'center', fontSize: 13 }}>
                Produk kategori ini belum tersedia.
              </Text>
            </View>
          ) : (
            <View style={styles.denomGrid}>
              {filteredGames.map((g) => {
                const logo = resolveMediaUrl(g.image);
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => {
                      setSelectedGame(g);
                      setSelectedDenom(null);
                    }}
                    style={styles.gameGridCard}>
                    {logo ? (
                      <Image source={{ uri: logo }} style={styles.gameLogo} resizeMode="cover" />
                    ) : (
                      <View style={styles.gameLogoFallback}>
                        <Text style={{ color: '#A7A9AE', fontWeight: '800', fontSize: 13 }}>
                          {g.name.slice(0, 2).toUpperCase()}
                        </Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' }} numberOfLines={2}>
                        {g.name}
                      </Text>
                      <Text style={{ color: '#8A9395', fontSize: 11, marginTop: 3 }}>
                        {g.denoms.length} produk
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </>
      )}

      {/* Active Order / QRIS Modal */}
      <Modal
        visible={Boolean(activeOrder)}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveOrder(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: Math.max(28, insets.bottom + 20) }]}>
            {activeOrder ? (
              <>
                <View style={styles.rowBetween}>
                  <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>
                    Status Transaksi PPOB
                  </Text>
                  <Pressable onPress={() => setActiveOrder(null)}>
                    <Text style={{ color: '#8A9395', fontSize: 16 }}>✕</Text>
                  </Pressable>
                </View>
                <Text style={{ color: '#C4C7CC', fontSize: 13 }}>{activeOrder.product}</Text>
                <Text style={{ color: '#8A9395', fontSize: 12 }}>
                  Tujuan: {activeOrder.target} · Total: {formatIdr(activeOrder.total)}
                </Text>
                <Text style={{ color: '#3DBE9A', fontSize: 13, fontWeight: '800' }}>
                  Pembayaran: {activeOrder.payment.toUpperCase()} · Status: {activeOrder.status.toUpperCase()}
                </Text>

                {activeOrder.qr && activeOrder.payment === 'pending' ? (
                  <View style={{ alignItems: 'center', marginVertical: 10 }}>
                    <Image
                      source={{ uri: activeOrder.qr }}
                      style={{ width: 220, height: 220, borderRadius: 12, backgroundColor: '#FFFFFF' }}
                      resizeMode="contain"
                    />
                    <Text style={{ color: '#8A9395', fontSize: 11, marginTop: 6 }}>
                      Scan QRIS di atas, status dicek otomatis setiap 4 detik.
                    </Text>
                  </View>
                ) : null}

                {activeOrder.voucher ? (
                  <Pressable
                    onPress={() => {
                      void Clipboard.setStringAsync(activeOrder.voucher!);
                      showNotice('Disalin', 'SN / Voucher disalin.');
                    }}
                    style={styles.snBox}>
                    <Text style={{ color: '#8A9395', fontSize: 11 }}>SN / Kode Voucher (tap salin)</Text>
                    <Text style={{ color: '#3DBE9A', fontWeight: '800', fontSize: 13, marginTop: 2 }}>
                      {activeOrder.voucher}
                    </Text>
                  </Pressable>
                ) : null}

                <Pressable onPress={() => setActiveOrder(null)} style={styles.darkBtn}>
                  <Text style={{ color: '#F1F1F2', fontWeight: '700', fontSize: 13 }}>Tutup</Text>
                </Pressable>
              </>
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
  tabRow: { gap: 8, paddingVertical: 2 },
  tabPill: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    paddingHorizontal: 14,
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
    padding: 14,
    gap: 8,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  label: { color: '#A7A9AE', fontSize: 12, fontWeight: '600', marginTop: 4 },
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
  denomGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  denomCard: {
    width: '48%',
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 14,
    padding: 13,
  },
  gameGridCard: {
    width: '48%',
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 14,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  gameLogo: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#101113',
  },
  gameLogoLg: {
    width: 42,
    height: 42,
    borderRadius: 11,
    backgroundColor: '#101113',
  },
  gameLogoFallback: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#202125',
    alignItems: 'center',
    justifyContent: 'center',
  },
  denomCardOn: { borderColor: '#3DBE9A', backgroundColor: 'rgba(61,190,154,0.10)' },
  payBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
  },
  payBtnOn: { borderColor: '#3DBE9A', backgroundColor: 'rgba(61,190,154,0.12)' },
  whiteBtn: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  whiteBtnText: { color: '#101113', fontWeight: '800', fontSize: 13 },
  darkBtn: {
    backgroundColor: '#202125',
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  snBox: {
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(61,190,154,0.35)',
    borderRadius: 12,
    padding: 12,
  },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: '#17181B',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    padding: 20,
    paddingBottom: 32,
    gap: 8,
  },
});
