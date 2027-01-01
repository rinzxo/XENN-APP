import { useState } from 'react';
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, CheckCircle2, Copy, ExternalLink } from 'lucide-react-native';
import { useAuth } from '@/lib/auth';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';
import { AppBrandIcon } from '@/components/AppBrandIcon';

const CHATGPT_V2_PLUS_URL =
  'https://chatgpt.com/?cta_tab=personal&highlight_plan=plus&promo_campaign=plus-1-month-free#pricing';

const STEPS = [
  'Kelayakan promo ChatGPT Plus 1 bulan gratis tergantung masing-masing akun — biasanya akun lama lebih sering kebagian promo.',
  'Klik tombol Claim Plus di bawah. Jika otomatis terlempar ke aplikasi ChatGPT, klik Salin Link lalu tempel langsung di browser Chrome.',
  'Pilih paket ChatGPT Plus (promo 1 bulan gratis) apabila tersedia di akun Anda.',
  'Selesaikan pembayaran menggunakan Google Pay / VCC.',
];

export default function ToolChatGptV2PlusScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { bootstrap } = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const canAccess = Boolean(bootstrap?.customer?.reseller?.capabilities?.auto_create);

  async function openOffer() {
    setConfirmOpen(false);
    try {
      await Linking.openURL(CHATGPT_V2_PLUS_URL);
    } catch {
      showNotice('Gagal', 'Tidak dapat membuka link ChatGPT V2 Plus.');
    }
  }

  async function copyOfferLink() {
    try {
      await Clipboard.setStringAsync(CHATGPT_V2_PLUS_URL);
      setCopied(true);
      showNotice('Disalin', 'Link promo disalin. Tempel langsung di browser Chrome.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showNotice('Gagal', 'Tidak dapat menyalin link.');
    }
  }

  if (!canAccess) {
    return (
      <View style={[styles.lockWrap, { backgroundColor: c.bg }]}>
        <Stack.Screen options={{ title: 'ChatGPT V2 Plus' }} />
        <View style={[styles.lockCard, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={[styles.lockTitle, { color: c.text }]}>Langganan Diperlukan</Text>
          <Text style={[styles.lockDesc, { color: c.muted }]}>
            Fitur Claim ChatGPT V2 Plus hanya tersedia untuk member berlangganan atau Trial aktif.
          </Text>
          <Pressable
            onPress={() => router.navigate('/(tabs)/langganan' as never)}
            style={styles.whiteBtn}>
            <Text style={styles.whiteBtnText}>Lihat Paket Langganan</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: c.bg }]}>
      <Stack.Screen options={{ title: 'ChatGPT V2 Plus' }} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 24) + 20 }]}>
        <View style={[styles.hero, { backgroundColor: c.surface, borderColor: c.border }]}>
          <AppBrandIcon name="ChatGPT V2 Plus" size={48} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: c.text }]}>ChatGPT V2 Plus</Text>
            <Text style={[styles.subtitle, { color: c.muted }]}>
              Promo Plus 1 bulan gratis (tergantung akun, akun lama biasanya lebih sering dapat).
            </Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={[styles.sectionTitle, { color: c.text }]}>Cara Penggunaannya:</Text>
          <View style={{ gap: 10 }}>
            {STEPS.map((step, idx) => (
              <View key={idx} style={styles.stepRow}>
                <CheckCircle2 size={16} color="#10A37F" />
                <Text style={[styles.stepText, { color: c.text }]}>{step}</Text>
              </View>
            ))}
          </View>

          <Pressable
            onPress={() => setConfirmOpen(true)}
            style={({ pressed }) => [styles.whiteBtn, { marginTop: 8 }, pressed && { opacity: 0.85 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ExternalLink size={16} color="#101113" />
              <Text style={styles.whiteBtnText}>Claim Plus</Text>
            </View>
          </Pressable>

          <Pressable
            onPress={() => void copyOfferLink()}
            style={({ pressed }) => [
              styles.copyBtn,
              { borderColor: c.border },
              pressed && { opacity: 0.85 },
            ]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {copied ? <Check size={16} color="#10A37F" /> : <Copy size={16} color={c.text} />}
              <Text style={[styles.copyBtnText, { color: c.text }]}>
                {copied ? 'Link Disalin!' : 'Salin Link (Tempel di Chrome)'}
              </Text>
            </View>
          </Pressable>
        </View>
      </ScrollView>

      <Modal
        visible={confirmOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={[styles.modalTitle, { color: c.text }]}>Siap Claim?</Text>
            <Text style={[styles.modalDesc, { color: c.muted }]}>
              Promo tergantung kelayakan akun (akun lama biasanya lebih sering dapat). Jika terlempar ke aplikasi ChatGPT, gunakan tombol Salin Link lalu tempel di Chrome.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setConfirmOpen(false)}
                style={[styles.cancelBtn, { borderColor: c.border }]}>
                <Text style={[styles.cancelBtnText, { color: c.text }]}>Tidak</Text>
              </Pressable>
              <Pressable onPress={() => void openOffer()} style={styles.confirmBtn}>
                <Text style={styles.confirmBtnText}>Siap</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  lockWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  lockCard: { width: '100%', padding: 20, borderRadius: 20, borderWidth: 1, gap: 12 },
  lockTitle: { fontSize: 16, fontWeight: '800' },
  lockDesc: { fontSize: 13, lineHeight: 19 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, borderWidth: 1 },
  title: { fontSize: 17, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 3, lineHeight: 17 },
  card: { padding: 18, borderRadius: 20, borderWidth: 1, gap: 14 },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepText: { fontSize: 13, flex: 1, lineHeight: 19 },
  whiteBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whiteBtnText: { color: '#101113', fontSize: 14, fontWeight: '800' },
  copyBtn: {
    backgroundColor: '#202125',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyBtnText: { fontSize: 13, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    gap: 12,
    alignItems: 'center',
  },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  modalDesc: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  modalActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 6 },
  cancelBtn: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#202125',
  },
  cancelBtnText: { fontSize: 13, fontWeight: '700' },
  confirmBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  confirmBtnText: { color: '#101113', fontSize: 13, fontWeight: '800' },
});
