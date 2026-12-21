import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { api, ApiError, GiftPassItem, ResellerPlan } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { setActiveOrder } from '@/lib/checkout-store';
import { CANONICAL_SITE_URL } from '@/lib/config';
import { formatIdr, formatShortDate } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';

/** 1:1 exact match of #page-langganan in src/customer/app.html */
export default function LanggananScreen() {
  const c = useThemeColors();
  const { lang } = useI18n();
  const router = useRouter();
  const { token, bootstrap, refresh } = useAuth();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [giftPasses, setGiftPasses] = useState<GiftPassItem[]>([]);
  const [loadingGifts, setLoadingGifts] = useState(false);
  const [giftInput, setGiftInput] = useState('');

  const customer = bootstrap?.customer ?? null;
  const reseller = customer?.reseller;
  const plans = bootstrap?.plans ?? [];
  const trialOffer = bootstrap?.trial_offer ?? null;

  const isActive = Boolean(reseller?.active);
  const canGift = Boolean(isActive && (reseller?.capabilities?.gift_passes ?? 0) > 0);

  const loadGifts = useCallback(async () => {
    if (!token || !canGift) return;
    setLoadingGifts(true);
    try {
      const res = await api.giftPasses(token);
      setGiftPasses(res.passes ?? []);
    } catch {
      // ignore transient error
    } finally {
      setLoadingGifts(false);
    }
  }, [token, canGift]);

  useEffect(() => {
    void loadGifts();
  }, [loadGifts]);

  async function handleClaimTrial() {
    if (!token) return;
    setBusyId('trial');
    try {
      const res = await api.claimTrial(token);
      await refresh();
      showNotice('Free User Aktif', `Akses Free User ${res.days} hari berhasil diaktifkan!`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'EMAIL_NOT_VERIFIED') {
        showNotice('Verifikasi Email Diperlukan', e.message, {
          tone: 'error',
          actionLabel: 'Buka Profil',
          onAction: () => router.navigate('/(tabs)/profile' as never),
        });
      } else {
        showNotice('Gagal', e instanceof Error ? e.message : 'Akses Free User tidak tersedia.', { tone: 'error' });
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleClaimGiftPass() {
    if (!token || !giftInput.trim()) return;
    setBusyId('gift_claim');
    try {
      const res = await api.claimGiftPass(giftInput.trim(), token);
      setGiftInput('');
      await refresh();
      showNotice('Gift 7 Hari Aktif', `Langganan Gift Pass ${res.days} hari berhasil diaktifkan!`);
    } catch (e) {
      showNotice('Gagal', e instanceof Error ? e.message : 'Gagal mengklaim gift pass.', { tone: 'error' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleBuyPlan(plan: ResellerPlan) {
    if (!token) return;
    setBusyId(plan.id);
    try {
      const res = await api.createOrder(
        { type: 'reseller_access', id: plan.id, quantity: 1, payment_method: 'qris' },
        token,
      );
      if (!res.paid_with_balance) {
        setActiveOrder(res.order);
        router.push('/checkout');
      }
    } catch (e) {
      showNotice('Gagal', e instanceof Error ? e.message : 'Gagal membuat pesanan langganan.', { tone: 'error' });
    } finally {
      setBusyId(null);
    }
  }

  const statusPill = isActive
    ? (reseller?.plan || 'AKTIF').toUpperCase()
    : reseller?.trial
      ? 'FREE USER'
      : 'FREE';
  const statusText = isActive
    ? reseller?.expires_at
      ? `Langganan aktif sampai ${formatShortDate(reseller.expires_at, lang)}.`
      : 'Langganan aktif (Lifetime).'
    : reseller?.trial
      ? `Free User aktif (${reseller.trial.remaining}/${reseller.trial.limit} sisa Alight Motion hari ini).`
      : 'Kamu belum berlangganan. Aktifkan Free User atau pilih paket di bawah.';

  const trialClaimDisabled = isActive || Boolean(reseller?.trial_claimed) || !trialOffer;
  const availableGiftCount = giftPasses.filter((p) => p.status === 'available').length;
  const giftBaseUrl =
    Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(':8081', ':8080')
      : CANONICAL_SITE_URL;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={styles.content}>
      {/* Title Block */}
      <View>
        <Text style={styles.pageTitle}>LANGGANAN</Text>
        <Text style={styles.pageSub}>Pilih Free User gratis atau langganan resmi Xensyisme.</Text>
      </View>

      {/* Transparent Status Kamu row */}
      <View style={styles.statusBand}>
        <View style={styles.rowBetween}>
          <Text style={styles.statusLabel}>Status Kamu</Text>
          <View style={[styles.pillMuted, isActive && { backgroundColor: c.primaryBg }]}>
            <Text style={[styles.pillMutedText, isActive && { color: c.primary }]}>{statusPill}</Text>
          </View>
        </View>
        <Text style={styles.statusDesc}>{statusText}</Text>
      </View>

      {/* Gift Pass 7 Hari (3 Slot) for 1 Tahun / Lifetime */}
      {canGift ? (
        <View style={[styles.sectionCard, { borderColor: 'rgba(61,190,154,0.35)' }]}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.cardHeading}>Gift Langganan 7 Hari</Text>
              <Text style={styles.statusDesc}>
                Bagikan link Full Akses 7 hari gratis ke 3 teman (khusus paket 1 Tahun / Lifetime).
              </Text>
            </View>
            <View style={[styles.pillMuted, { backgroundColor: c.primaryBg }]}>
              <Text style={[styles.pillMutedText, { color: c.primary }]}>
                {availableGiftCount}/{giftPasses.length || 3} SLOT
              </Text>
            </View>
          </View>

          {loadingGifts && giftPasses.length === 0 ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <View style={{ gap: 8 }}>
              {giftPasses.map((gp) => {
                const link = `${giftBaseUrl}/gift/${gp.code}`;
                const claimed = gp.status === 'claimed';
                return (
                  <View
                    key={gp.id}
                    style={[
                      styles.giftRow,
                      !claimed && { borderColor: 'rgba(61,190,154,0.30)' },
                    ]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>
                        Slot #{gp.slot_index} · {claimed ? 'Sudah Diklaim' : `Gift ${gp.duration_days} Hari`}
                      </Text>
                      <Text style={{ color: '#8E939A', fontSize: 11 }} numberOfLines={1}>
                        {claimed ? `Oleh ${gp.claimed_by_name || 'Member'}` : gp.code}
                      </Text>
                    </View>
                    {claimed ? (
                      <View style={styles.pillMuted}>
                        <Text style={styles.pillMutedText}>TERPAKAI</Text>
                      </View>
                    ) : (
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <Pressable
                          onPress={async () => {
                            await Clipboard.setStringAsync(link);
                            showNotice('Link Disalin', `Link Gift Slot #${gp.slot_index} siap dibagikan.`);
                          }}
                          style={styles.giftCopyBtn}>
                          <Text style={styles.giftCopyTxt}>Salin Link</Text>
                        </Pressable>
                        {Platform.OS !== 'web' ? (
                          <Pressable
                            onPress={() =>
                              void Share.share({
                                message: `Klaim langganan Xensyisme 7 Hari gratis dari saya: ${link}`,
                              })
                            }
                            style={styles.giftShareBtn}>
                            <Text style={{ color: '#F1F1F2', fontSize: 11, fontWeight: '700' }}>
                              Bagikan
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      ) : null}

      {/* Claim Gift Pass box for non-subscribed accounts */}
      {!isActive ? (
        <View style={styles.sectionCard}>
          <Text style={styles.cardHeading}>Punya Link / Kode Gift 7 Hari?</Text>
          <Text style={styles.statusDesc}>
            Tempel link atau kode GIFT dari teman paket 1 Tahun untuk langsung aktif 7 hari gratis.
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              value={giftInput}
              onChangeText={setGiftInput}
              placeholder="Tempel link atau GIFT-..."
              placeholderTextColor="#8E939A"
              autoCapitalize="characters"
              style={styles.giftInput}
            />
            <Pressable
              disabled={busyId !== null || !giftInput.trim()}
              onPress={() => void handleClaimGiftPass()}
              style={[
                styles.giftClaimBtn,
                (busyId !== null || !giftInput.trim()) && { opacity: 0.5 },
              ]}>
              {busyId === 'gift_claim' ? (
                <ActivityIndicator color="#101113" size="small" />
              ) : (
                <Text style={{ color: '#101113', fontWeight: '800', fontSize: 12 }}>Klaim</Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Card: Keuntungan Free User */}
      <View style={styles.sectionCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardHeading}>Keuntungan Free User</Text>
          <View style={styles.pillMuted}>
            <Text style={styles.pillMutedText}>
              {trialOffer ? `${trialOffer.days} HARI GRATIS` : 'GRATIS'}
            </Text>
          </View>
        </View>

        <View style={styles.checklist}>
          <CheckRow ok text="Gratis daftar akun tanpa biaya langganan" />
          <CheckRow ok text="Beli produk Alight Motion maksimal 10 akun/hari (reset 00.00 WIB)" />
          <CheckRow ok text="Akses Top Up Pulsa, Kuota, Top Up Game, PPOB & Jaspay" />
          <CheckRow ok text="Ikut program Referral & tarik komisi saldo" />
          <CheckRow ok={false} text="Aplikasi lain di katalog terkunci (khusus langganan resmi)" />
          <CheckRow ok={false} text="Tools, Auto Create, Method, Developer & API Key terkunci" />
        </View>

        {trialOffer ? (
          <Pressable
            disabled={trialClaimDisabled || busyId !== null}
            onPress={() => void handleClaimTrial()}
            style={({ pressed }) => [
              styles.trialBtn,
              trialClaimDisabled && { opacity: 0.45 },
              pressed && !trialClaimDisabled && { opacity: 0.85 },
            ]}>
            {busyId === 'trial' ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.trialBtnText}>
                {reseller?.trial_claimed
                  ? 'Free User Sudah Pernah Diklaim'
                  : `Aktifkan Free User ${trialOffer.days} Hari`}
              </Text>
            )}
          </Pressable>
        ) : null}
      </View>

      {/* Card: Keuntungan Langganan */}
      <View style={styles.sectionCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardHeading}>Keuntungan Langganan</Text>
          <View style={styles.pillWhite}>
            <Text style={styles.pillWhiteText}>RESMI</Text>
          </View>
        </View>

        <View style={styles.checklist}>
          <CheckRow ok text="Beli semua aplikasi di katalog tanpa batas harian" />
          <CheckRow ok text="Akses semua Tools & Auto Create (Free Nokos, Suntik Xen, NF XEN)" />
          <CheckRow ok text="Limit Create Netflix: 10x/hari (10h), 50x/hari (30h), Tanpa Batas (1 Tahun)" />
          <CheckRow ok text="Paket 1 Tahun: Include Method Eksklusif + 3 Link Gift 7 Hari" />
          <CheckRow ok text="Developer: API Key XENSY_, saldo & integrasi reseller" />
        </View>
      </View>

      {/* Price List */}
      <View style={{ gap: 14 }}>
        <Text style={styles.cardHeading}>Price List</Text>
        {plans.length === 0 ? (
          <View style={styles.sectionCard}>
            <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>
              Paket langganan belum tersedia.
            </Text>
          </View>
        ) : (
          <View style={styles.planGrid}>
            {plans.map((p) => {
              const promo = p.final_price < p.price;
              const d = p.duration_days;
              const caps = p.capabilities ?? {
                auto_create: true,
                nf_daily_limit: !d || d >= 365 ? null : d >= 30 ? 50 : 10,
                methods: !d || d >= 365,
                gift_passes: !d || d >= 365 ? 3 : 0,
              };
              const nfLabel =
                caps.nf_daily_limit === null
                  ? 'Auto Create Netflix Tanpa Batas'
                  : `Auto Create Netflix ${caps.nf_daily_limit}x / hari`;
              return (
                <View key={p.id} style={styles.planCard}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.planName}>{p.name}</Text>
                    {promo ? <Text style={styles.promoLabel}>PROMO</Text> : null}
                  </View>
                  <Text style={styles.planPrice}>{formatIdr(p.final_price)}</Text>
                  <Text style={styles.planDur}>
                    {p.duration_days ? `${p.duration_days} Hari` : 'Lifetime'}
                    {promo ? ` · ${formatIdr(p.price)}` : ''}
                  </Text>

                  <View style={styles.planBenefits}>
                    <CheckRow ok text="Semua aplikasi premium & Tools" />
                    <CheckRow ok text={nfLabel} />
                    <CheckRow
                      ok={caps.methods}
                      text={caps.methods ? 'Include Method Eksklusif (Link)' : 'Tanpa Method Eksklusif'}
                    />
                    {caps.gift_passes ? (
                      <CheckRow ok text={`Bonus ${caps.gift_passes} Link Gift Langganan 7 Hari`} />
                    ) : null}
                  </View>

                  <Pressable
                    disabled={busyId !== null}
                    onPress={() => void handleBuyPlan(p)}
                    style={({ pressed }) => [
                      styles.planActionBtn,
                      pressed && { opacity: 0.85 },
                    ]}>
                    {busyId === p.id ? (
                      <ActivityIndicator color="#101113" size="small" />
                    ) : (
                      <Text style={styles.planActionText}>Berlangganan</Text>
                    )}
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

function CheckRow({ ok, text }: { ok: boolean; text: string }) {
  return (
    <View style={styles.checkRow}>
      <Text style={[styles.checkIcon, { color: ok ? '#3DBE9A' : '#8E939A' }]}>{ok ? '✓' : '✕'}</Text>
      <Text style={styles.checkText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 145,
    gap: 20,
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
  },
  pageTitle: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', letterSpacing: -0.3 },
  pageSub: { color: '#8E939A', fontSize: 12, marginTop: 4 },
  statusBand: { paddingVertical: 6, gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  statusLabel: { color: '#B4B7BD', fontSize: 12, fontWeight: '600' },
  statusDesc: { color: '#8E939A', fontSize: 12, lineHeight: 18 },
  pillMuted: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  pillMutedText: { color: '#B4B7BD', fontSize: 10, fontWeight: '700', letterSpacing: 0.4 },
  pillWhite: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  pillWhiteText: { color: '#101113', fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  sectionCard: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 16,
    padding: 20,
    gap: 14,
  },
  cardHeading: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  checklist: { gap: 9 },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  checkIcon: { fontSize: 13, fontWeight: '800', width: 16, textAlign: 'center' },
  checkText: { color: '#B4B7BD', fontSize: 12, lineHeight: 18, flex: 1 },
  trialBtn: {
    width: '100%',
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
  },
  trialBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  giftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  giftCopyBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  giftCopyTxt: { color: '#101113', fontSize: 11, fontWeight: '800' },
  giftShareBtn: {
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  giftInput: {
    flex: 1,
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#FFFFFF',
    fontSize: 12,
  },
  giftClaimBtn: {
    backgroundColor: '#3DBE9A',
    borderRadius: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planGrid: { gap: 14 },
  planCard: {
    minHeight: 280,
    padding: 22,
    gap: 10,
    borderRadius: 10,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  planName: { color: '#F1F1F2', fontSize: 13, fontWeight: '600' },
  promoLabel: { color: '#8E939A', fontSize: 10, fontWeight: '700' },
  planPrice: { color: '#FFFFFF', fontSize: 28, fontWeight: '700' },
  planDur: { color: '#8E939A', fontSize: 12 },
  planBenefits: {
    borderTopWidth: 1,
    borderTopColor: '#30383B',
    paddingTop: 14,
    marginTop: 4,
    gap: 10,
  },
  planActionBtn: {
    marginTop: 'auto',
    paddingVertical: 11,
    borderRadius: 8,
    backgroundColor: '#F1F1F2',
    alignItems: 'center',
  },
  planActionText: { color: '#101113', fontSize: 12, fontWeight: '700' },
});
