import { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/lib/auth';
import { openSubscriptionGate } from '@/lib/gate-store';
import { useThemeColors } from '@/lib/theme';
import { AppBrandIcon } from '@/components/AppBrandIcon';
import { PhoneSmsIcon, SparklesIcon, SyringeIcon } from '@/components/StoreIcons';

type AutoItem = {
  id: string;
  hideKey?: string;
  defaultHidden?: boolean;
  allowFree?: boolean;
  title: string;
  desc: string;
  icon: ReactNode;
  action: (router: ReturnType<typeof useRouter>) => void;
};

const ITEMS: AutoItem[] = [
  {
    id: 'nf-xen',
    title: 'Netflix (NF XEN)',
    desc: 'Create link PC, Android, dan TV (hCaptcha manual in-app).',
    icon: <AppBrandIcon name="Netflix" size={30} />,
    action: (router) =>
      router.push({ pathname: '/tool-webview', params: { tool: 'nf-xen', title: 'Netflix (NF XEN)' } } as never),
  },
  {
    id: 'am-xen',
    allowFree: false,
    title: 'Alight Motion (AM XEN)',
    desc: 'Auto Create akun Alight Motion Pro instan.',
    icon: <AppBrandIcon name="Alight Motion" size={30} />,
    action: (router) => router.push('/tool-am-xen' as never),
  },
  {
    id: 'claude-reff',
    allowFree: false,
    title: 'Auto Hash Claude',
    desc: 'AI jalan secara real-time · Link referral Claude Pro + push notif.',
    icon: <AppBrandIcon name="Claude AI" size={30} />,
    action: (router) => router.push('/tool-claude-reff' as never),
  },
  {
    id: 'nf-auto-gen',
    hideKey: 'nf_xen_v2',
    defaultHidden: true,
    title: 'NF XEN V2',
    desc: 'Generator link versi kedua dengan pilihan negara & hCaptcha manual.',
    icon: <SparklesIcon size={22} color="#F1F1F2" />,
    action: (router) =>
      router.push({
        pathname: '/tool-webview',
        params: { tool: 'nf-auto-gen', title: 'NF XEN V2' },
      } as never),
  },
  {
    id: 'free-nokos',
    title: 'Free Nokos Xen',
    desc: 'Nomor publik dan SMS masuk real-time lintas negara.',
    icon: <PhoneSmsIcon size={22} color="#F1F1F2" />,
    action: (router) => router.push('/tool-free-nokos' as never),
  },
  {
    id: 'suntik-xen',
    hideKey: 'suntik_xen',
    title: 'Suntik Xen',
    desc: 'SMM gratis TikTok, Instagram, dll. untuk member aktif.',
    icon: <SyringeIcon size={22} color="#F1F1F2" />,
    action: (router) => router.push('/tool-suntik-xen' as never),
  },
  {
    id: 'smm-v2',
    hideKey: 'smm_v2',
    title: 'SMM V2',
    desc: 'Suntik gratis UI native Xensyisme (langsung dari IP perangkat kamu).',
    icon: <SyringeIcon size={22} color="#3DBE9A" />,
    action: (router) => router.push('/tool-smm-v2' as never),
  },
  {
    id: 'api-ai',
    title: 'API AI',
    desc: 'Katalog model AI OpenAI-compatible, tes chat & API key pribadi.',
    icon: <SparklesIcon size={22} color="#3DBE9A" />,
    action: (router) => router.push('/tool-api-ai' as never),
  },
];

export default function AutoCreateScreen() {
  const c = useThemeColors();
  const router = useRouter();
  const { bootstrap } = useAuth();
  const customer = bootstrap?.customer;
  const unlocked = Boolean(customer?.reseller.capabilities?.auto_create);
  const nfQuota = customer?.reseller.nf_quota;
  const fm = (bootstrap?.settings?.['feature_maintenance'] ?? {}) as Record<string, boolean | undefined>;
  const visibleItems = ITEMS.filter((item) => {
    if (!item.hideKey) return true;
    const val = fm[item.hideKey];
    return typeof val === 'boolean' ? !val : !item.defaultHidden;
  });

  function openItem(item: AutoItem) {
    if (!customer) {
      router.push('/auth');
      return;
    }
    if (!item.allowFree && !unlocked) {
      openSubscriptionGate({
        title: 'Akses Terkunci',
        message: 'Semua fitur Auto Create terkunci. Klaim Trial atau berlangganan Lifetime untuk membuka semua fitur.',
      });
      return;
    }
    item.action(router);
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <Pressable onPress={() => router.navigate('/(tabs)' as never)} style={styles.backBtn}>
          <Text style={{ color: '#A7A9AE', fontSize: 12, fontWeight: '700' }}>← Home</Text>
        </Pressable>
        <View style={[styles.badge, unlocked && styles.badgeOn]}>
          <Text style={[styles.badgeTxt, unlocked && { color: '#3DBE9A' }]}>
            {unlocked ? 'AKTIF' : 'TERKUNCI'}
          </Text>
        </View>
      </View>

      <Text style={styles.kicker}>XENSYISME</Text>
      <Text style={styles.title}>Auto Create</Text>
      <Text style={styles.sub}>
        Pilih layanan untuk mulai. Khusus langganan aktif (10 Hari: 10x/hari, 1 Bulan: 50x/hari, 1 Tahun: Tanpa Batas).
      </Text>

      {unlocked && nfQuota ? (
        <View style={styles.quotaBar}>
          <Text style={{ color: '#B4B7BD', fontSize: 12, fontWeight: '600' }}>
            Kuota Create Netflix hari ini
          </Text>
          <Text
            style={{
              color: nfQuota.remaining === 0 ? '#F87171' : '#3DBE9A',
              fontSize: 12,
              fontWeight: '800',
            }}>
            {nfQuota.limit === null
              ? 'Tanpa Batas'
              : `${nfQuota.remaining} / ${nfQuota.limit} tersisa`}
          </Text>
        </View>
      ) : null}

      <View style={styles.grid}>
        {visibleItems.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => openItem(item)}
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.82 }]}>
            <View style={styles.iconBox}>{item.icon}</View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14 }}>
                {item.title}
              </Text>
              <Text style={{ color: '#8A9395', fontSize: 12, lineHeight: 17 }}>{item.desc}</Text>
            </View>
            <Text style={{ color: unlocked ? '#FFFFFF' : '#777A80', fontWeight: '700', fontSize: 14 }}>
              →
            </Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 155,
    gap: 10,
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
  badge: {
    backgroundColor: '#202125',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  badgeOn: { borderColor: 'rgba(61,190,154,0.45)', backgroundColor: 'rgba(61,190,154,0.12)' },
  badgeTxt: { color: '#8A9395', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  kicker: { color: '#8A9395', fontSize: 10, fontWeight: '800', letterSpacing: 1.8, marginTop: 4 },
  title: { color: '#FFFFFF', fontSize: 24, fontWeight: '800' },
  sub: { color: '#8E939A', fontSize: 13 },
  quotaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 4,
  },
  grid: { gap: 10, marginTop: 6 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 16,
    padding: 15,
  },
  iconBox: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
