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
import { AppBrandIcon } from '@/components/AppBrandIcon';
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

type CatalogCardItem = CatalogProduct & {
  isAutoTool?: boolean;
  allowFree?: boolean;
  hideKey?: string;
  toolKey?: string;
  toolTitle?: string;
};

const AUTO_CATALOG_TOOLS: CatalogCardItem[] = [
  {
    id: 'auto-netflix',
    isAutoTool: true,
    allowFree: false,
    toolKey: 'nf-xen',
    toolTitle: 'Netflix (NF XEN)',
    name: 'Netflix',
    description: 'Buat link akun Netflix PC, Android, dan TV secara otomatis.',
    package_label: 'Auto Create · NF XEN',
    duration_label: 'Otomatis',
    logo_url: '/logos/apps/netflix.svg',
    accent_color: '#E50914',
    price: 0,
    display_order: -2,
    stock_count: 1,
    in_stock: true,
  },
  {
    id: 'auto-nfxen-v2',
    isAutoTool: true,
    allowFree: false,
    toolKey: 'nfxen-v2',
    toolTitle: 'NF XEN V2',
    name: 'NF XEN V2',
    description: 'Buat akun / link Netflix berdasarkan pilihan negara secara instan.',
    package_label: 'Auto Create · Pilih Negara',
    duration_label: 'Pilih Negara',
    logo_url: '/logos/apps/netflix.svg',
    accent_color: '#E50914',
    price: 0,
    display_order: -1,
    stock_count: 1,
    in_stock: true,
  },
  {
    id: 'auto-alight-motion',
    isAutoTool: true,
    allowFree: false,
    toolKey: 'am-xen',
    toolTitle: 'Alight Motion (AM XEN)',
    name: 'Alight Motion',
    description: 'Buat akun Alight Motion Pro instan atau aktivasi email sendiri.',
    package_label: 'Auto Create · AM XEN',
    duration_label: 'Otomatis',
    logo_url: '/logos/apps/alight-motion.svg',
    accent_color: '#00E5A0',
    price: 0,
    display_order: -1,
    stock_count: 1,
    in_stock: true,
  },
  {
    id: 'auto-claude-reff',
    isAutoTool: true,
    allowFree: false,
    toolKey: 'claude-reff',
    toolTitle: 'Auto Hash Claude',
    name: 'Auto Hash Claude',
    description: 'AI jalan secara real-time · Notifikasi langsung masuk saat referral Claude dikirim.',
    package_label: 'AI Real-Time · Claude Reff',
    duration_label: 'Real-Time',
    logo_url: '/logos/apps/claude.svg',
    accent_color: '#D97757',
    price: 0,
    display_order: 0,
    stock_count: 1,
    in_stock: true,
  },
  {
    id: 'auto-chatgpt-claim',
    isAutoTool: true,
    allowFree: false,
    hideKey: 'chatgpt_claim',
    toolKey: 'chatgpt-claim',
    toolTitle: 'ChatGPT',
    name: 'ChatGPT',
    description: 'Klaim promo ChatGPT (akun baru · kurangi lisensi jadi 1 · Google Pay/VCC).',
    package_label: 'Claim Promo · ChatGPT',
    duration_label: 'Claim',
    logo_url: '/logos/apps/chatgpt.svg',
    accent_color: '#10A37F',
    price: 0,
    display_order: 0,
    stock_count: 1,
    in_stock: true,
  },
  {
    id: 'auto-chatgpt-v2-plus',
    isAutoTool: true,
    allowFree: false,
    hideKey: 'chatgpt_v2_plus',
    toolKey: 'chatgpt-v2-plus',
    toolTitle: 'ChatGPT V2 Plus',
    name: 'ChatGPT V2 Plus',
    description: 'Promo ChatGPT Plus 1 bulan gratis (tergantung kelayakan akun, akun lama biasanya lebih sering dapat · tersedia tombol Salin Link untuk Chrome).',
    package_label: 'Claim Promo · ChatGPT Plus',
    duration_label: '1 Bulan Gratis',
    logo_url: '/logos/apps/chatgpt.svg',
    accent_color: '#10A37F',
    price: 0,
    display_order: 0,
    stock_count: 1,
    in_stock: true,
  },
];

export default function HomeScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= 720;
  const { t } = useI18n();
  const router = useRouter();
  const { token, bootstrap, isLoading, isRefetching, error, refresh } = useAuth();

  const listRef = useRef<FlatList<CatalogCardItem>>(null);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CatalogCardItem | null>(null);
  const [processingNote, setProcessingNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);

  const customer = bootstrap?.customer ?? null;
  const catalog = bootstrap?.catalog ?? [];
  const plans = bootstrap?.plans ?? [];

  const filtered = useMemo<CatalogCardItem[]>(() => {
    const q = search.trim().toLowerCase();
    const fm = (bootstrap?.settings?.['feature_maintenance'] ?? {}) as Record<string, boolean | undefined>;
    const visibleAuto = AUTO_CATALOG_TOOLS.filter((t) => !t.hideKey || fm[t.hideKey] !== true);
    const combined: CatalogCardItem[] = [...visibleAuto, ...catalog];
    if (!q) return combined;
    return combined.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.package_label || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q),
    );
  }, [bootstrap?.settings, catalog, search]);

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

  function openBuyModal(item: CatalogCardItem) {
    if (!token || !customer) {
      router.push('/auth');
      return;
    }
    if (item.isAutoTool && item.toolKey) {
      if (!item.allowFree && !customer.reseller.active) {
        openSubscriptionGate();
        return;
      }
      if (item.toolKey === 'am-xen') {
        router.push('/tool-am-xen' as never);
        return;
      }
      if (item.toolKey === 'claude-reff') {
        router.push('/tool-claude-reff' as never);
        return;
      }
      if (item.toolKey === 'chatgpt-claim') {
        router.push('/tool-chatgpt-claim' as never);
        return;
      }
      if (item.toolKey === 'chatgpt-v2-plus') {
        router.push('/tool-chatgpt-v2-plus' as never);
        return;
      }
      if (item.toolKey === 'nfxen-v2') {
        router.push('/tool-nfxen-v2' as never);
        return;
      }
      router.push({
        pathname: '/tool-webview',
        params: { tool: item.toolKey, title: item.toolTitle || item.name },
      } as never);
      return;
    }
    if (!customer.reseller.active) {
      openSubscriptionGate();
      return;
    }
    setProcessingNote(
      item.in_stock ? '' : 'Layanan sedang maintenance. Silakan coba kembali beberapa saat lagi.',
    );
    setSelected(item);
  }

  async function handleCreateFreeAccount() {
    if (!selected || !token) return;
    setSubmitting(true);
    setProcessingNote('');
    try {
      const res = await api.createFreeAccount(selected.id, token);
      setSelected(null);
      await refresh();
      showNotice('Berhasil', 'Akun berhasil dibuat! Hasil langsung dikirim.');
      router.push({
        pathname: '/library/[id]',
        params: {
          id: res.item.id,
          name: res.item.name,
          quantity: '1',
          orderCode: res.item.order_code,
        },
      } as never);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'NOT_RESELLER') {
        setSelected(null);
        openSubscriptionGate();
        return;
      }
      if (e instanceof ApiError && e.code === 'PROCESSING') {
        const msg =
          e.message || 'Akun lagi diproses oleh sistem. Silakan coba kembali beberapa saat lagi.';
        setProcessingNote(msg);
        showNotice('Lagi Diproses', msg);
        void refresh();
        return;
      }
      showNotice('Gagal', e instanceof Error ? e.message : 'Gagal membuat akun.', { tone: 'error' });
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
      const lbl = res.label || (res.hours ? `${res.hours} Jam` : `${res.days} Hari`);
      showNotice('Trial Aktif', `Trial ${lbl} berhasil diklaim! Semua fitur Auto Create terbuka.`);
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
                  Buat App Prem Sepuasnya Dan Sebebasnya. Nikmati mesin Auto Create eksklusif di
                  XENSYISME.
                </Text>

                <View style={styles.heroActions}>
                  <Pressable
                    onPress={() => listRef.current?.scrollToOffset({ offset: 680, animated: true })}
                    style={({ pressed }) => [styles.whiteBtn, pressed && { opacity: 0.88 }]}>
                    <Text style={styles.whiteBtnText}>Buat Akun Sekarang</Text>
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
                  <Text style={styles.sectionTitle}>Katalog Auto Create</Text>
                  <Text style={styles.sectionSub}>
                    Pilih aplikasi premium untuk buat akun gratis secara instan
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
          const ready = item.isAutoTool || item.in_stock;
          const badgeText = item.isAutoTool ? 'OTOMATIS' : item.in_stock ? 'SIAP' : 'Maintenance';
          const footerText = item.isAutoTool
            ? 'Buat Akun Otomatis'
            : item.in_stock
              ? 'GRATIS · Buat Akun'
              : 'Lagi Maintenance';
          return (
            <Pressable
              onPress={() => openBuyModal(item)}
              style={({ pressed }) => [
                styles.prodCard,
                { opacity: ready ? 1 : 0.78 },
                pressed && { transform: [{ scale: 0.97 }] },
              ]}>
              <View style={styles.prodTop}>
                <AppBrandIcon name={item.name} logoUrl={item.logo_url} size={40} />
                <View
                  style={[
                    styles.stockBadge,
                    {
                      backgroundColor: ready
                        ? c.successBg
                        : 'rgba(251, 191, 36, 0.14)',
                    },
                  ]}>
                  <Text
                    style={{
                      color: ready ? c.success : '#FBBF24',
                      fontSize: 10,
                      fontWeight: '700',
                    }}>
                    {badgeText}
                  </Text>
                </View>
              </View>
              <Text style={styles.prodName} numberOfLines={2}>
                {item.name}
              </Text>
              <Text style={styles.prodMeta} numberOfLines={1}>
                {[item.package_label, item.duration_label].filter(Boolean).join(' · ') || 'Auto Create'}
              </Text>
              <Text
                style={[
                  styles.prodPrice,
                  { color: ready ? '#3DBE9A' : '#FBBF24', fontSize: 12.5 },
                ]}>
                {footerText}
              </Text>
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
                      Klaim Trial ({bootstrap.trial_offer.label || (bootstrap.trial_offer.hours ? `${bootstrap.trial_offer.hours} Jam` : `${bootstrap.trial_offer.days} Hari`)})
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
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14 }}>
                          {plan.name}
                        </Text>
                        {plan.final_price < plan.price ? (
                          <View style={{ backgroundColor: 'rgba(61,190,154,0.16)', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 }}>
                            <Text style={{ color: '#3DBE9A', fontSize: 9.5, fontWeight: '800' }}>PROMO</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={{ color: '#8E939A', fontSize: 12 }}>
                        {plan.duration_days ? `${plan.duration_days} Hari` : 'Lifetime'}
                        {plan.final_price < plan.price ? ` · Normal ${formatIdr(plan.price)}` : ''}
                      </Text>
                      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 22, marginTop: 4 }}>
                        {formatIdr(plan.final_price)}
                      </Text>
                      <Text style={{ color: '#B4B7BD', fontSize: 11.5, marginTop: 4 }}>
                        ✓ Buat App Prem Sepuasnya (11 Aplikasi &amp; Tools)
                      </Text>
                      <Text style={{ color: caps.methods ? '#F1F1F2' : '#8E939A', fontSize: 11.5 }}>
                        {caps.methods ? '✓ Include Method (Foto & Video)' : '✕ Tanpa Method Eksklusif'}
                      </Text>
                      <Text style={{ color: caps.gift_passes ? '#3DBE9A' : '#8E939A', fontSize: 11.5, fontWeight: caps.gift_passes ? '600' : '400' }}>
                        {caps.gift_passes ? `✓ Bonus ${caps.gift_passes} Link Gift` : '✕ Tanpa Bonus Link Gift'}
                      </Text>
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

      {/* Bottom Sheet Auto Create Modal */}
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
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <AppBrandIcon name={selected.name} logoUrl={selected.logo_url} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalTitle}>{selected.name}</Text>
                    <Text style={{ color: '#8A9395', fontSize: 12, marginTop: 2 }}>
                      Auto Create · Gratis Member
                    </Text>
                  </View>
                </View>

                {selected.description ? (
                  <Text style={{ color: '#A7A9AE', fontSize: 12.5, marginTop: 12, lineHeight: 19 }}>
                    {selected.description}
                  </Text>
                ) : null}

                <View
                  style={{
                    marginTop: 14,
                    padding: 12,
                    borderRadius: 14,
                    backgroundColor: '#101113',
                    borderWidth: 1,
                    borderColor: 'rgba(255,255,255,0.08)',
                    gap: 8,
                  }}>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: '#8A9395', fontSize: 12 }}>Status Mesin</Text>
                    <Text
                      style={{
                        color: selected.in_stock ? '#3DBE9A' : '#FBBF24',
                        fontWeight: '700',
                        fontSize: 12,
                      }}>
                      {selected.in_stock ? 'SIAP DIGUNAKAN' : 'LAGI MAINTENANCE'}
                    </Text>
                  </View>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: '#8A9395', fontSize: 12 }}>Biaya</Text>
                    <Text style={{ color: '#3DBE9A', fontWeight: '700', fontSize: 12 }}>
                      GRATIS (Khusus Member)
                    </Text>
                  </View>
                </View>

                {processingNote ? (
                  <View
                    style={{
                      marginTop: 12,
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: 'rgba(251, 191, 36, 0.12)',
                      borderWidth: 1,
                      borderColor: 'rgba(251, 191, 36, 0.30)',
                    }}>
                    <Text style={{ color: '#FDE68A', fontSize: 12, lineHeight: 18 }}>
                      {processingNote}
                    </Text>
                  </View>
                ) : null}

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
                  <Pressable onPress={() => setSelected(null)} style={[styles.darkBtn, { flex: 1 }]}>
                    <Text style={styles.darkBtnText}>Tutup</Text>
                  </Pressable>
                  <Pressable
                    disabled={submitting}
                    onPress={handleCreateFreeAccount}
                    style={[styles.whiteBtn, { flex: 2 }]}>
                    {submitting ? (
                      <ActivityIndicator color="#101113" />
                    ) : (
                      <Text style={styles.whiteBtnText}>
                        {selected.in_stock ? 'Buat Akun Gratis' : 'Coba Buat Akun'}
                      </Text>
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
