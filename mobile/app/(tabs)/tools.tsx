import { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/lib/auth';
import { openSubscriptionGate } from '@/lib/gate-store';
import { useThemeColors } from '@/lib/theme';
import {
  FilmIcon,
  ImageIcon,
  InboxIcon,
  MailIcon,
  PhoneSmsIcon,
  SparklesIcon,
  SwapIcon,
  SyringeIcon,
} from '@/components/StoreIcons';

type ToolEntry = {
  id: string;
  hideKey?: string;
  defaultHidden?: boolean;
  title: string;
  desc: string;
  icon: ReactNode;
  requiresAutoCreate?: boolean;
  open: (router: ReturnType<typeof useRouter>) => void;
};

const MEMBER_TOOLS: ToolEntry[] = [
  {
    id: 'nf-converter',
    title: 'NF Converter',
    desc: 'Konversi cookie Netflix ke NFToken langsung dari perangkatmu',
    icon: <SwapIcon size={20} color="#F1F1F2" />,
    open: (r) => r.push('/tool-nf-converter' as never),
  },
  {
    id: 'cookie-convert-v2',
    title: 'Cookie Convert V2',
    desc: 'Konverter cookie Netflix versi kedua di dalam aplikasi',
    icon: <SwapIcon size={20} color="#F1F1F2" />,
    open: (r) =>
      r.push({
        pathname: '/tool-webview',
        params: { tool: 'cookie-convert-v2', title: 'Cookie Convert V2' },
      } as never),
  },
  {
    id: 'cookie-convert-v3',
    title: 'Cookie Convert V3',
    desc: 'Parse Netscape & Convert cookie Netflix ke NFToken (PC, Android, TV)',
    icon: <SwapIcon size={20} color="#3DBE9A" />,
    open: (r) => r.push('/tool-cookie-convert-v3' as never),
  },
  {
    id: 'temp-mail',
    title: 'Generator Email',
    desc: 'Email sementara & baca kotak masuk otomatis',
    icon: <MailIcon size={20} color="#F1F1F2" />,
    open: (r) =>
      r.push({
        pathname: '/tool-webview',
        params: { tool: 'temp-mail', title: 'Generator Email' },
      } as never),
  },
  {
    id: 'emailqu',
    title: 'EmailQu',
    desc: 'Cek inbox & Outlook combo secara aman',
    icon: <InboxIcon size={20} color="#F1F1F2" />,
    open: (r) =>
      r.push({
        pathname: '/tool-webview',
        params: { tool: 'emailqu', title: 'EmailQu' },
      } as never),
  },
  {
    id: 'ai-image',
    title: 'AI Generate Gambar',
    desc: 'Buat gambar AI cepat untuk kebutuhan jualan',
    icon: <ImageIcon size={20} color="#F1F1F2" />,
    open: (r) => r.push('/tool-ai-image' as never),
  },
  {
    id: 'drama',
    hideKey: 'drama',
    title: 'Nonton Drama',
    desc: 'Streaming drama pendek sub Indo & English di dalam app',
    icon: <FilmIcon size={20} color="#F1F1F2" />,
    open: (r) => r.push('/tool-drama' as never),
  },
];

const AUTO_CREATE_TOOLS: ToolEntry[] = [
  {
    id: 'nf-xen',
    title: 'NF XEN V1',
    desc: 'Create link PC, Android, dan TV (hCaptcha manual in-app)',
    icon: <FilmIcon size={20} color="#F1F1F2" />,
    requiresAutoCreate: true,
    open: (r) =>
      r.push({ pathname: '/tool-webview', params: { tool: 'nf-xen', title: 'NF XEN V1' } } as never),
  },
  {
    id: 'nf-auto-gen',
    hideKey: 'nf_xen_v2',
    defaultHidden: true,
    title: 'NF XEN V2',
    desc: 'Generator link versi kedua lintas negara (hCaptcha in-app)',
    icon: <SparklesIcon size={20} color="#F1F1F2" />,
    requiresAutoCreate: true,
    open: (r) =>
      r.push({
        pathname: '/tool-webview',
        params: { tool: 'nf-auto-gen', title: 'NF XEN V2' },
      } as never),
  },
  {
    id: 'free-nokos',
    title: 'Free Nokos Xen',
    desc: 'Nomor virtual publik dan inbox SMS masuk real-time',
    icon: <PhoneSmsIcon size={20} color="#F1F1F2" />,
    requiresAutoCreate: true,
    open: (r) => r.push('/tool-free-nokos' as never),
  },
  {
    id: 'suntik-xen',
    hideKey: 'suntik_xen',
    title: 'Suntik Xen',
    desc: 'SMM gratis TikTok, Instagram, dll. (Zefame)',
    icon: <SyringeIcon size={20} color="#F1F1F2" />,
    requiresAutoCreate: true,
    open: (r) => r.push('/tool-suntik-xen' as never),
  },
  {
    id: 'smm-v2',
    hideKey: 'smm_v2',
    title: 'SMM V2',
    desc: 'Suntik gratis UI native Xensyisme (IP perangkat)',
    icon: <SyringeIcon size={20} color="#3DBE9A" />,
    requiresAutoCreate: true,
    open: (r) => r.push('/tool-smm-v2' as never),
  },
  {
    id: 'claude-reff',
    title: 'Auto Hash Claude',
    desc: 'AI jalan secara real-time · Link referral Claude Pro',
    icon: <SparklesIcon size={20} color="#D97757" />,
    requiresAutoCreate: true,
    open: (r) => r.push('/tool-claude-reff' as never),
  },
  {
    id: 'api-ai',
    title: 'API AI',
    desc: 'Katalog model AI OpenAI-compatible, tes chat, & kelola API key',
    icon: <SparklesIcon size={20} color="#3DBE9A" />,
    requiresAutoCreate: true,
    open: (r) => r.push('/tool-api-ai' as never),
  },
];

export default function ToolsScreen() {
  const c = useThemeColors();
  const router = useRouter();
  const { bootstrap } = useAuth();
  const customer = bootstrap?.customer;
  const reseller = customer?.reseller;
  const active = Boolean(reseller?.active);
  const canAutoCreate = Boolean(reseller?.capabilities?.auto_create);
  const canMethods = Boolean(reseller?.capabilities?.methods);
  const fm = (bootstrap?.settings?.['feature_maintenance'] ?? {}) as Record<string, boolean | undefined>;
  const isVisible = (tool: ToolEntry) => {
    if (!tool.hideKey) return true;
    const val = fm[tool.hideKey];
    return typeof val === 'boolean' ? !val : !tool.defaultHidden;
  };
  const visibleMemberTools = MEMBER_TOOLS.filter(isVisible);
  const visibleAutoTools = AUTO_CREATE_TOOLS.filter(isVisible);

  function handleOpen(tool: ToolEntry) {
    if (!customer) {
      router.push('/auth');
      return;
    }
    if (!active) {
      openSubscriptionGate();
      return;
    }
    if (tool.requiresAutoCreate && !canAutoCreate) {
      openSubscriptionGate({
        title: 'Upgrade Paket Diperlukan',
        message: 'Fitur Auto Create hanya tersedia untuk langganan minimal 1 Bulan atau 1 Tahun / Lifetime.',
        hideTrial: true,
      });
      return;
    }
    tool.open(router);
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.title}>TOOLS &amp; AUTO CREATE</Text>
        <Text style={styles.sub}>Kumpulan alat eksklusif member XENSYISME, langsung di dalam app.</Text>
      </View>

      <Pressable
        onPress={() => {
          if (!canMethods) {
            openSubscriptionGate({
              title: 'Langganan 1 Tahun Diperlukan',
              message:
                'Fitur Method Eksklusif hanya untuk langganan 1 Tahun atau Lifetime.',
              hideTrial: true,
            });
            return;
          }
          router.navigate('/(tabs)/methods' as never);
        }}
        style={({ pressed }) => [styles.methodBanner, pressed && { transform: [{ scale: 0.98 }] }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#A7A9AE', fontSize: 10, fontWeight: '800', letterSpacing: 1 }}>
            KHUSUS 1 TAHUN / LIFETIME
          </Text>
          <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800', marginTop: 2 }}>
            Method Eksklusif
          </Text>
          <Text style={{ color: '#8A9395', fontSize: 12, marginTop: 2 }}>
            {canMethods ? 'Akses aktif, ketuk untuk membuka' : 'Upgrade ke paket 1 Tahun untuk membuka'}
          </Text>
        </View>
        <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '800' }}>→</Text>
      </Pressable>

      <Text style={[styles.sectionTitle, { marginTop: 4 }]}>Member Tools</Text>
      {visibleMemberTools.map((tool) => (
        <Pressable
          key={tool.id}
          onPress={() => handleOpen(tool)}
          style={({ pressed }) => [styles.card, pressed && { opacity: 0.82 }]}>
          <View style={styles.iconBox}>{tool.icon}</View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{tool.title}</Text>
            <Text style={styles.cardDesc}>{tool.desc}</Text>
          </View>
          <Text style={{ color: active ? '#FFFFFF' : '#777A80', fontSize: 15 }}>→</Text>
        </Pressable>
      ))}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Auto Create</Text>
        <Text style={[styles.badge, { color: canAutoCreate ? '#3DBE9A' : '#8A9395' }]}>
          {canAutoCreate ? 'AKTIF' : 'MIN. 1 BULAN'}
        </Text>
      </View>
      {visibleAutoTools.map((tool) => (
        <Pressable
          key={tool.id}
          onPress={() => handleOpen(tool)}
          style={({ pressed }) => [styles.card, pressed && { opacity: 0.82 }]}>
          <View style={styles.iconBox}>{tool.icon}</View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{tool.title}</Text>
            <Text style={styles.cardDesc}>{tool.desc}</Text>
          </View>
          <Text style={{ color: canAutoCreate ? '#FFFFFF' : '#777A80', fontSize: 15 }}>→</Text>
        </Pressable>
      ))}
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
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', letterSpacing: 0.5 },
  sub: { color: '#8A9395', fontSize: 13, marginTop: 3 },
  methodBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    marginVertical: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  sectionTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  badge: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    gap: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { color: '#F1F1F2', fontSize: 14, fontWeight: '700' },
  cardDesc: { color: '#777A80', fontSize: 12, marginTop: 2 },
});
