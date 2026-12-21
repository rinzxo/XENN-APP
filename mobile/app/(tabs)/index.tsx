import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError, CatalogProduct, ResellerPlan } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { resolveMediaUrl } from '@/lib/config';
import { setActiveOrder } from '@/lib/checkout-store';
import { formatIdr } from '@/lib/format';
import { openSubscriptionGate } from '@/lib/gate-store';
import { useI18n } from '@/lib/i18n';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';
import {
  BoltIcon,
  CardIcon,
  CrosshairIcon,
  FlameIcon,
  FourPointStarIcon,
  GamepadIcon,
  PhoneIcon,
  PlayRectIcon,
  SadFaceIcon,
  SearchIcon,
  SparklesIcon,
  StarFilledIcon,
  ValorantIcon,
  WifiIcon,
} from '@/components/StoreIcons';

const logoImg = require('../../assets/images/xensyisme-logo.png');

const SERVICES = [
  { id: 'pulsa', label: 'Pulsa' },
  { id: 'kuota', label: 'Kuota' },
  { id: 'game', label: 'Top Up Game' },
  { id: 'ppob', label: 'PPOB' },
  { id: 'jaspay', label: 'Jaspay' },
  { id: 'auto-create', label: 'Auto Create' },
  { id: 'method', label: 'Method' },
] as const;

const GAMES = [
  { key: 'Mobile Legends', label: 'Mobile Legends', kind: 'gamepad', logo: '/logos/ppob/ml.jpg' },
  { key: 'Free Fire', label: 'Free Fire', kind: 'flame', logo: '/logos/ppob/ff.jpg' },
  { key: 'PUBG', label: 'PUBG Mobile', kind: 'crosshair', logo: '/logos/ppob/pubg.jpg' },
  { key: 'Genshin', label: 'Genshin Impact', kind: 'sparkles', logo: '/logos/ppob/genshin.jpg' },
  { key: 'Valorant', label: 'Valorant', kind: 'valorant', logo: '/logos/ppob/valorant.webp' },
  { key: '', label: 'Game Lainnya', kind: 'gamepad', logo: '' },
] as const;

function renderServiceIcon(id: string) {
  switch (id) {
    case 'pulsa':
      return <PhoneIcon size={26} color="#F1F1F2" strokeWidth={1.6} />;
    case 'kuota':
      return <WifiIcon size={26} color="#F1F1F2" strokeWidth={1.6} />;
    case 'game':
      return <GamepadIcon size={26} color="#F1F1F2" strokeWidth={1.6} />;
    case 'ppob':
      return <BoltIcon size={26} color="#F1F1F2" strokeWidth={1.6} />;
    case 'jaspay':
      return <CardIcon size={26} color="#F1F1F2" strokeWidth={1.6} />;
    case 'auto-create':
      return <SparklesIcon size={26} color="#F1F1F2" strokeWidth={1.6} />;
    case 'method':
      return <PlayRectIcon size={26} color="#F1F1F2" strokeWidth={1.6} />;
    default:
      return <GamepadIcon size={26} color="#F1F1F2" strokeWidth={1.6} />;
  }
}

function renderGameIcon(kind: string) {
  switch (kind) {
    case 'flame':
      return <FlameIcon size={21} color="#8A9395" strokeWidth={1.6} />;
    case 'crosshair':
      return <CrosshairIcon size={21} color="#8A9395" strokeWidth={1.6} />;
    case 'sparkles':
      return <SparklesIcon size={21} color="#8A9395" strokeWidth={1.6} />;
    case 'valorant':
      return <ValorantIcon size={21} color="#8A9395" strokeWidth={1.6} />;
    default:
      return <GamepadIcon size={21} color="#8A9395" strokeWidth={1.6} />;
  }
}

export default function HomeScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= 720;
  const { t } = useI18n();
  const router = useRouter();
  const { token, bootstrap, isLoading, isRefetching, error, refresh } = useAuth();

  const listRef = useRef<FlatList<CatalogProduct>>(null);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CatalogProduct | null>(null);
  const [qty, setQty] = useState(1);
  const [payMethod, setPayMethod] = useState<'qris' | 'balance'>('qris');
  const [submitting, setSubmitting] = useState(false);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);

  const customer = bootstrap?.customer ?? null;
  const catalog = bootstrap?.catalog ?? [];
  const plans = bootstrap?.plans ?? [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.package_label || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q),
    );
  }, [catalog, search]);

  function openService(id: string) {
    if (id === 'method') {
      if (!customer?.reseller.capabilities?.methods) {
        openSubscriptionGate({
          title: 'Langganan 1 Tahun Diperlukan',
          message:
            'Fitur Method Eksklusif (Foto & Video) hanya untuk langganan 1 Tahun atau Lifetime. Upgrade sekarang untuk membuka akses.',
          hideTrial: true,
        });
        return;
      }
      router.navigate('/(tabs)/methods' as never);
      return;
    }
    if (id === 'auto-create') {
      if (!customer?.reseller.capabilities?.auto_create) {
        openSubscriptionGate({
          title: customer?.reseller.active ? 'Upgrade Paket Diperlukan' : 'Langganan Diperlukan',
          message: customer?.reseller.active
            ? 'Fitur Auto Create hanya tersedia untuk langganan minimal 1 Bulan atau 1 Tahun / Lifetime.'
            : 'Fitur ini hanya untuk langganan resmi minimal 1 Bulan. Mulai berlangganan sekarang untuk membuka semua fitur.',
          hideTrial: Boolean(customer?.reseller.active),
        });
        return;
      }
      router.navigate('/(tabs)/auto-create' as never);
      return;
    }
    if (id === 'jaspay') {
      router.navigate('/(tabs)/jaspay' as never);
      return;
    }
    router.navigate({ pathname: '/(tabs)/ppob', params: { tab: id } } as never);
  }

  function openGame(gameKey: string) {
    router.navigate({
      pathname: '/(tabs)/ppob',
      params: gameKey ? { tab: 'game', game: gameKey } : { tab: 'game' },
    } as never);
  }

  function openBuyModal(item: CatalogProduct) {
    if (!token || !customer) {
      router.push('/auth');
      return;
    }
    const isFreeAllowedProduct = /alight\s*motion/i.test(item.name);
    if (!customer.reseller.active && !customer.reseller.trial && !isFreeAllowedProduct) {
      openSubscriptionGate();
      return;
    }
    setSelected(item);
    setQty(1);
    setPayMethod('qris');
  }

  async function handleCheckoutProduct() {
    if (!selected || !token) return;
    setSubmitting(true);
    try {
      const res = await api.createOrder(
        { type: 'product', id: selected.id, quantity: qty, payment_method: payMethod },
        token,
      );
      setSelected(null);
      if (res.paid_with_balance) {
        await refresh();
        showNotice('Berhasil', `${t('paidSuccess')} (${res.order_code})`);
        router.navigate('/(tabs)/library' as never);
      } else {
        setActiveOrder(res.order);
        router.push('/checkout');
      }
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'NOT_RESELLER' || e.code === 'TRIAL_LIMIT')) {
        setSelected(null);
        openSubscriptionGate(
          e.code === 'TRIAL_LIMIT'
            ? {
              title: 'Limit Free User Habis',
              message:
                e.message ||
                'Limit Free User 10 akun Alight Motion hari ini sudah habis. Berlangganan sekarang untuk membeli tanpa limit.',
              hideTrial: true,
            }
            : {},
        );
        return;
      }
      showNotice('Gagal', e instanceof Error ? e.message : 'Gagal membuat pesanan.', { tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBuyPlan(plan: ResellerPlan) {
    if (!token || !customer) {
      router.push('/auth');
      return;
    }
    setSubmitting(true);
    setBusyPlanId(plan.id);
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
      setSubmitting(false);
      setBusyPlanId(null);
    }
  }

  async function handleClaimTrial() {
    if (!token || !customer) {
      router.push('/auth');
      return;
    }
    setSubmitting(true);
    setBusyPlanId('trial');
    try {
      const res = await api.claimTrial(token);
      await refresh();
      showNotice('Trial Aktif', `Trial ${res.days} hari berhasil diklaim!`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'EMAIL_NOT_VERIFIED') {
        showNotice('Verifikasi Email Diperlukan', e.message, {
          tone: 'error',
          actionLabel: 'Buka Profil',
          onAction: () => router.navigate('/(tabs)/profile' as never),
        });
      } else {
        showNotice('Gagal', e instanceof Error ? e.message : 'Trial tidak tersedia.', { tone: 'error' });
      }
    } finally {
      setSubmitting(false);
      setBusyPlanId(null);
    }
  }

  if (isLoading && !bootstrap) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <ActivityIndicator size="large" color={c.text} />
      </View>
    );
  }

  const totalOrder = selected ? selected.price * qty : 0;
  const canPayBalance = Boolean(customer && customer.balance >= totalOrder && totalOrder > 0);

  return (
    <View style={[styles.container, { backgroundColor: c.bg }]}>
      <FlatList
        ref={listRef}
        data={filtered}
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={refresh} tintColor="#FFFFFF" />
        }
        ListHeaderComponent={
          <View style={styles.headerWrap}>
            {/* Hero Welcome Card matching app.html */}
            <View style={[styles.heroCard, isWide && styles.heroCardWide]}>
              <View pointerEvents="none" style={styles.heroGlow} />

              <View
                style={[
                  styles.heroTextCol,
                  { alignItems: isWide ? 'flex-start' : 'center' },
                ]}>
                <View style={styles.heroPill}>
                  <StarFilledIcon size={13} color="#FBBF24" />
                  <Text style={styles.heroPillText}>Koleksi Terbaru</Text>
                </View>

                <Text style={[styles.heroTitle, isWide && { textAlign: 'left', fontSize: 32, lineHeight: 38 }]}>
                  Selamat datang,{' '}
                  <Text style={{ color: '#F1F1F2' }}>{customer?.display_name || 'Pengguna'}</Text>
                </Text>

                <Text style={[styles.heroDesc, isWide && { textAlign: 'left' }]}>
                  Temukan berbagai aplikasi premium pilihan. Nikmati pengalaman digital eksklusif di
                  XENSYISME.
                </Text>

                <View style={styles.heroActions}>
                  <Pressable
                    onPress={() => listRef.current?.scrollToOffset({ offset: 680, animated: true })}
                    style={({ pressed }) => [styles.whiteBtn, pressed && { opacity: 0.88 }]}>
                    <Text style={styles.whiteBtnText}>Jelajahi Katalog</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => router.navigate('/(tabs)/langganan' as never)}
                    style={({ pressed }) => [styles.darkBtn, pressed && { opacity: 0.82 }]}>
                    <Text style={styles.darkBtnText}>Berlangganan</Text>
                  </Pressable>
                </View>
              </View>

              {/* Companion Showcase Box matching app.html */}
              <View style={styles.showcaseBox}>
                <View style={styles.showcaseSparkle}>
                  <FourPointStarIcon size={17} color="rgba(255,255,255,0.32)" />
                </View>
                <View style={styles.dashedRing}>
                  <View style={styles.crosshairH} />
                  <View style={styles.crosshairV} />
                </View>
                <Image source={logoImg} style={styles.showcaseLogo} />
              </View>
            </View>

            {/* Top Up & Pulsa 4-col Service Grid */}
            <View style={{ gap: 16 }}>
              <Text style={styles.sectionTitle}>Top Up &amp; Pulsa</Text>
              <View style={[styles.serviceGrid, isWide && { maxWidth: 600 }]}>
                {SERVICES.map((svc) => (
                  <Pressable
                    key={svc.id}
                    onPress={() => openService(svc.id)}
                    style={({ pressed }) => [styles.serviceItem, pressed && { opacity: 0.78 }]}>
                    <LinearGradient
                      colors={['rgba(46, 50, 58, 0.72)', 'rgba(26, 28, 33, 0.82)']}
                      start={{ x: 0.2, y: 0 }}
                      end={{ x: 0.8, y: 1 }}
                      style={styles.serviceIconBox}>
                      {renderServiceIcon(svc.id)}
                    </LinearGradient>
                    <Text style={styles.serviceLabel} numberOfLines={2}>
                      {svc.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Top Up Game Grid (2-col mobile, 3-col wide matching storefront.css) */}
            <View style={{ gap: 14 }}>
              <Text style={styles.sectionTitle}>Top Up Game</Text>
              <View style={styles.gameGrid}>
                {GAMES.map((g) => (
                  <Pressable
                    key={g.label}
                    onPress={() => openGame(g.key)}
                    style={({ pressed }) => [
                      styles.gameCardOuter,
                      isWide && { width: '31.8%' },
                      pressed && { opacity: 0.82 },
                    ]}>
                    <LinearGradient
                      colors={['rgba(36, 39, 46, 0.64)', 'rgba(23, 24, 27, 0.78)']}
                      start={{ x: 0.15, y: 0 }}
                      end={{ x: 0.85, y: 1 }}
                      style={styles.gameCard}>
                      {g.logo && resolveMediaUrl(g.logo) ? (
                        <Image
                          source={{ uri: resolveMediaUrl(g.logo)! }}
                          style={{ width: 26, height: 26, borderRadius: 7, backgroundColor: '#101113' }}
                          resizeMode="cover"
                        />
                      ) : (
                        renderGameIcon(g.kind)
                      )}
                      <Text style={styles.gameLabel} numberOfLines={1}>
                        {g.label}
                      </Text>
                    </LinearGradient>
                  </Pressable>
                ))}
              </View>
              <Pressable
                onPress={() =>
                  router.navigate({ pathname: '/(tabs)/ppob', params: { tab: 'history' } } as never)
                }>
                <Text style={{ color: '#8A9395', fontSize: 11.5 }}>Riwayat Top Up →</Text>
              </Pressable>
            </View>

            {/* Catalog Section Heading & Search */}
            <View style={{ gap: 12 }}>
              <View style={isWide ? styles.catalogHeadWide : { gap: 10 }}>
                <View>
                  <Text style={styles.sectionTitle}>Katalog Aplikasi</Text>
                  <Text style={styles.sectionSub}>
                    Pilih lisensi aplikasi premium yang kamu butuhkan
                  </Text>
                </View>
                <View style={[styles.searchWrap, isWide && { width: 280 }]}>
                  <SearchIcon size={16} color="#8A9395" />
                  <TextInput
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Cari aplikasi..."
                    placeholderTextColor="#777A80"
                    style={styles.searchInput}
                  />
                  {search.length > 0 ? (
                    <Pressable onPress={() => setSearch('')} hitSlop={8}>
                      <Text style={{ color: '#8A9395', fontSize: 14 }}>✕</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </View>

            {error ? (
              <View style={[styles.errBox, { backgroundColor: c.dangerBg }]}>
                <Text style={{ color: c.danger, fontSize: 12 }}>{error.message}</Text>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <SadFaceIcon size={34} color="#777A80" />
            <Text style={styles.emptyTitle}>Katalog belum tersedia</Text>
            <Text style={styles.emptySub}>{t('emptyCatalog')}</Text>
          </View>
        }
        renderItem={({ item }) => {
          const logo = resolveMediaUrl(item.logo_url);
          return (
            <Pressable
              onPress={() => item.in_stock && openBuyModal(item)}
              style={({ pressed }) => [
                styles.prodCard,
                { opacity: item.in_stock ? 1 : 0.55 },
                pressed && item.in_stock && { transform: [{ scale: 0.97 }] },
              ]}>
              <View style={styles.prodTop}>
                {logo ? (
                  <Image source={{ uri: logo }} style={styles.prodLogo} />
                ) : (
                  <View style={styles.prodLogoFallback}>
                    <Text style={{ color: c.silverLight, fontWeight: '800', fontSize: 13 }}>
                      {item.name.slice(0, 2).toUpperCase()}
                    </Text>
                  </View>
                )}
                <View
                  style={[
                    styles.stockBadge,
                    { backgroundColor: item.in_stock ? c.successBg : c.dangerBg },
                  ]}>
                  <Text
                    style={{
                      color: item.in_stock ? c.success : c.danger,
                      fontSize: 10,
                      fontWeight: '700',
                    }}>
                    {item.in_stock ? `${item.stock_count}` : t('outOfStock')}
                  </Text>
                </View>
              </View>
              <Text style={styles.prodName} numberOfLines={2}>
                {item.name}
              </Text>
              <Text style={styles.prodMeta} numberOfLines={1}>
                {[item.package_label, item.duration_label].filter(Boolean).join(' · ') || 'Digital'}
              </Text>
              <Text style={styles.prodPrice}>{formatIdr(item.price)}</Text>
            </Pressable>
          );
        }}
        ListFooterComponent={
          plans.length > 0 ? (
            <View style={{ marginTop: 22, gap: 12 }}>
              <Text style={styles.sectionTitle}>{t('plansTitle')}</Text>
              {bootstrap?.trial_offer && !customer?.reseller.trial_claimed && !customer?.reseller.active ? (
                <Pressable disabled={submitting} onPress={handleClaimTrial} style={styles.trialBtn}>
                  {busyPlanId === 'trial' ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                      {t('claimTrial')} ({bootstrap.trial_offer.days} Hari)
                    </Text>
                  )}
                </Pressable>
              ) : null}
              {plans.map((plan) => {
                const d = plan.duration_days;
                const caps = plan.capabilities ?? {
                  auto_create: true,
                  nf_daily_limit: !d || d >= 365 ? null : d >= 30 ? 50 : 10,
                  methods: !d || d >= 365,
                  gift_passes: !d || d >= 365 ? 3 : 0,
                };
                const nfText =
                  caps.nf_daily_limit === null
                    ? '✓ Auto Create Netflix Tanpa Batas'
                    : `✓ Auto Create Netflix ${caps.nf_daily_limit}x / hari`;
                return (
                  <View key={plan.id} style={styles.planCard}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14 }}>
                        {plan.name}
                      </Text>
                      <Text style={{ color: '#8E939A', fontSize: 12 }}>
                        {plan.duration_days ? `${plan.duration_days} Hari` : 'Lifetime'}
                      </Text>
                      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 22, marginTop: 4 }}>
                        {formatIdr(plan.final_price)}
                      </Text>
                      <Text style={{ color: '#B4B7BD', fontSize: 11.5, marginTop: 4 }}>
                        ✓ Semua aplikasi premium &amp; Tools
                      </Text>
                      <Text style={{ color: '#F1F1F2', fontSize: 11.5 }}>{nfText}</Text>
                      <Text style={{ color: caps.methods ? '#F1F1F2' : '#8E939A', fontSize: 11.5 }}>
                        {caps.methods ? '✓ Include Method (Foto & Video)' : '✕ Tanpa Method Eksklusif'}
                      </Text>
                      {caps.gift_passes ? (
                        <Text style={{ color: '#3DBE9A', fontSize: 11.5, fontWeight: '600' }}>
                          ✓ Bonus {caps.gift_passes} Link Gift 7 Hari
                        </Text>
                      ) : null}
                    </View>
                    <Pressable
                      disabled={submitting}
                      onPress={() => handleBuyPlan(plan)}
                      style={styles.whiteBtn}>
                      {busyPlanId === plan.id ? (
                        <ActivityIndicator size="small" color="#101113" />
                      ) : (
                        <Text style={styles.whiteBtnText}>{t('buy')}</Text>
                      )}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ) : undefined
        }
      />

      {/* Bottom Sheet Checkout Modal */}
      <Modal
        visible={Boolean(selected)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelected(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: Math.max(28, insets.bottom + 20) }]}>
            <View style={styles.sheetHandle} />
            {selected ? (
              <>
                <Text style={styles.modalTitle}>{selected.name}</Text>
                {selected.description ? (
                  <Text style={{ color: '#8A9395', fontSize: 12, marginTop: 6, lineHeight: 18 }}>
                    {selected.description}
                  </Text>
                ) : null}

                <View style={[styles.rowBetween, { marginTop: 18 }]}>
                  <Text style={{ color: '#A7A9AE', fontWeight: '600', fontSize: 13 }}>
                    {t('quantity')}
                  </Text>
                  <View style={styles.qtyRow}>
                    <Pressable onPress={() => setQty((n) => Math.max(1, n - 1))} style={styles.qtyBtn}>
                      <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 16 }}>−</Text>
                    </Pressable>
                    <Text
                      style={{ color: '#FFFFFF', fontWeight: '700', minWidth: 32, textAlign: 'center' }}>
                      {qty}
                    </Text>
                    <Pressable
                      onPress={() => setQty((n) => Math.min(selected.stock_count || 1, n + 1))}
                      style={styles.qtyBtn}>
                      <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 16 }}>+</Text>
                    </Pressable>
                  </View>
                </View>

                <Text
                  style={{
                    color: '#A7A9AE',
                    fontWeight: '600',
                    fontSize: 13,
                    marginTop: 16,
                    marginBottom: 8,
                  }}>
                  {t('paymentMethod')}
                </Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable
                    onPress={() => setPayMethod('qris')}
                    style={[
                      styles.methodBtn,
                      payMethod === 'qris' && { borderColor: '#FFFFFF', backgroundColor: '#282A30' },
                    ]}>
                    <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 13 }}>{t('payQris')}</Text>
                  </Pressable>
                  <Pressable
                    disabled={!canPayBalance}
                    onPress={() => setPayMethod('balance')}
                    style={[
                      styles.methodBtn,
                      payMethod === 'balance' && {
                        borderColor: '#FFFFFF',
                        backgroundColor: '#282A30',
                      },
                      !canPayBalance && { opacity: 0.4 },
                    ]}>
                    <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 12 }}>
                      {t('payBalance')} ({formatIdr(customer?.balance ?? 0)})
                    </Text>
                  </Pressable>
                </View>

                <View style={[styles.rowBetween, { marginTop: 18 }]}>
                  <Text style={{ color: '#8A9395', fontSize: 13 }}>{t('total')}</Text>
                  <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 20 }}>
                    {formatIdr(totalOrder)}
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
                  <Pressable onPress={() => setSelected(null)} style={[styles.darkBtn, { flex: 1 }]}>
                    <Text style={styles.darkBtnText}>Batal</Text>
                  </Pressable>
                  <Pressable
                    disabled={submitting}
                    onPress={handleCheckoutProduct}
                    style={[styles.whiteBtn, { flex: 2 }]}>
                    {submitting ? (
                      <ActivityIndicator color="#101113" />
                    ) : (
                      <Text style={styles.whiteBtnText}>{t('buyNow')}</Text>
                    )}
                  </Pressable>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: {
    padding: 16,
    paddingBottom: 155,
    width: '100%',
    maxWidth: 1060,
    alignSelf: 'center',
  },
  gridRow: { gap: 12, marginBottom: 12 },
  headerWrap: { gap: 26, marginBottom: 16 },
  heroCard: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 32,
    padding: 24,
    gap: 22,
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  heroCardWide: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 36,
  },
  heroGlow: {
    position: 'absolute',
    top: -90,
    left: -90,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  heroTextCol: {
    flex: 1,
    gap: 12,
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  heroPillText: { color: '#A7A9AE', fontSize: 11.5, fontWeight: '500' },
  heroTitle: { color: '#FFFFFF', fontSize: 25, fontWeight: '800', lineHeight: 32, textAlign: 'center' },
  heroDesc: { color: '#A7A9AE', fontSize: 13.5, lineHeight: 21, textAlign: 'center', maxWidth: 460 },
  heroActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  showcaseBox: {
    width: 230,
    height: 230,
    borderRadius: 28,
    backgroundColor: '#141518',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  showcaseSparkle: {
    position: 'absolute',
    top: 14,
    right: 16,
  },
  dashedRing: {
    position: 'absolute',
    width: 176,
    height: 176,
    borderRadius: 88,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  crosshairH: {
    position: 'absolute',
    width: '100%',
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  crosshairV: {
    position: 'absolute',
    height: '100%',
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  showcaseLogo: { width: 104, height: 104, borderRadius: 24 },
  whiteBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whiteBtnText: { color: '#101113', fontWeight: '700', fontSize: 12 },
  darkBtn: {
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  darkBtnText: { color: '#F1F1F2', fontWeight: '600', fontSize: 12 },
  sectionTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  sectionSub: { color: '#777A80', fontSize: 12, marginTop: 2 },
  serviceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  serviceItem: {
    width: '23%',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 4,
  },
  serviceIconBox: {
    width: 58,
    height: 58,
    borderRadius: 8,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceLabel: {
    color: '#F1F1F2',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  gameGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  gameCardOuter: {
    width: '48%',
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  gameCard: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  gameLabel: { color: '#F1F1F2', fontSize: 12, fontWeight: '500', flex: 1 },
  catalogHeadWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    color: '#F1F1F2',
    padding: 0,
  },
  errBox: { padding: 12, borderRadius: 12 },
  emptyBox: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 18,
    paddingVertical: 42,
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { color: '#F1F1F2', fontSize: 14, fontWeight: '700' },
  emptySub: { color: '#777A80', fontSize: 12 },
  prodCard: {
    flex: 1,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 18,
    padding: 13,
    gap: 6,
  },
  prodTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  prodLogo: { width: 42, height: 42, borderRadius: 10 },
  prodLogoFallback: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#202125',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stockBadge: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 999 },
  prodName: { color: '#F1F1F2', fontSize: 14, fontWeight: '700', marginTop: 4 },
  prodMeta: { color: '#777A80', fontSize: 11 },
  prodPrice: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', marginTop: 4 },
  trialBtn: {
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#202125',
    alignItems: 'center',
  },
  planCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
    borderRadius: 10,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    gap: 12,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#17181B',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignSelf: 'center',
    marginBottom: 16,
  },
  modalTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  qtyBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodBtn: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#202125',
    alignItems: 'center',
  },
});
