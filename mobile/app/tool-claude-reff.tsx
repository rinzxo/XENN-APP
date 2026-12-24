import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ClaudeReffItem } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { showNotice } from '@/lib/notify';
import { registerDevicePushToken } from '@/lib/push';
import { getAutoHashClaude, setAutoHashClaude } from '@/lib/storage';
import { useThemeColors } from '@/lib/theme';
import { AppBrandIcon } from '@/components/AppBrandIcon';

function formatTimeWib(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  try {
    return (
      d.toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }) + ' WIB'
    );
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export default function ToolClaudeReffScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { token } = useAuth();

  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [autoHashOn, setAutoHashOn] = useState(true);
  const [err, setErr] = useState('');
  const [links, setLinks] = useState<ClaudeReffItem[]>([]);

  useEffect(() => {
    void getAutoHashClaude().then(setAutoHashOn).catch(() => {});
  }, []);

  const loadLinks = useCallback(
    async (method: 'GET' | 'POST' = 'GET', silent = false) => {
      if (!token) {
        setLoading(false);
        return;
      }
      if (!silent) setPending(true);
      try {
        const res = await api.claudeReff(token, method);
        setLinks(Array.isArray(res.links) ? res.links : []);
        setErr('');
      } catch (e) {
        if (!silent) setErr(e instanceof Error ? e.message : 'Gagal memuat link Claude.');
      } finally {
        setLoading(false);
        if (!silent) setPending(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void loadLinks('GET');
  }, [loadLinks]);

  useEffect(() => {
    if (!autoHashOn) return;
    const timer = setInterval(() => {
      void loadLinks('GET', true);
    }, 15_000);
    return () => clearInterval(timer);
  }, [autoHashOn, loadLinks]);

  async function toggleAutoHash() {
    if (!token) {
      router.push('/auth');
      return;
    }
    const next = !autoHashOn;
    setAutoHashOn(next);
    void setAutoHashClaude(next).catch(() => {});
    if (next) {
      showNotice('Auto Hash Claude', 'Auto Hash Claude aktif.');
      if (Platform.OS !== 'web') {
        void registerDevicePushToken(token).catch(() => {});
      }
      void loadLinks('POST');
    } else {
      showNotice('Auto Hash Claude', 'Auto Hash Claude dinonaktifkan.');
    }
  }

  async function copy(url: string) {
    await Clipboard.setStringAsync(url);
    showNotice('Link Claude', 'Berhasil disalin!');
  }

  async function openUrl(url: string) {
    try {
      await Linking.openURL(url);
    } catch {
      showNotice('Gagal', 'Tidak dapat membuka browser.');
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: c.bg }]}>
      <Stack.Screen options={{ title: 'Auto Hash Claude' }} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 24) + 20 }]}
        refreshControl={
          <RefreshControl
            refreshing={pending}
            onRefresh={() => void loadLinks('POST')}
            tintColor="#3DBE9A"
          />
        }>
        <View style={[styles.hero, { backgroundColor: c.surface, borderColor: c.border }]}>
          <AppBrandIcon name="Claude AI" size={46} />
          <View style={{ flex: 1 }}>
            <View style={styles.titleRow}>
              <Text style={[styles.title, { color: c.text }]}>Auto Hash Claude</Text>
              <View style={styles.liveBadge}>
                <Text style={styles.liveBadgeText}>REAL-TIME</Text>
              </View>
            </View>
            <Text style={[styles.subtitle, { color: c.muted }]}>
              AI jalan secara real-time memantau link referral Claude Pro. Notifikasi langsung masuk saat link tersedia.
            </Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={[styles.watchText, !autoHashOn && { color: c.muted }]}>
            {autoHashOn ? '● Auto Hash Claude Aktif' : '● Auto Hash Claude Nonaktif'}
          </Text>
          <Pressable
            onPress={() => void toggleAutoHash()}
            disabled={pending}
            style={({ pressed }) => [
              autoHashOn ? styles.dangerBtn : styles.primaryBtn,
              pressed && { opacity: 0.85 },
            ]}>
            {pending ? (
              <ActivityIndicator size="small" color={autoHashOn ? '#FCA5A5' : '#101113'} />
            ) : (
              <Text style={autoHashOn ? styles.dangerBtnText : styles.primaryBtnText}>
                {autoHashOn ? 'Nonaktifkan Auto Hash' : 'Aktifkan Auto Hash'}
              </Text>
            )}
          </Pressable>
          <Text style={[styles.hint, { color: c.muted }]}>
            Ai Xensyisme Akan Jalan Di Latar Belakang Untuk Mencari Link Reff Claude, Usahakan Nyalakan Notifikasi Aplikasi Xensyisme
          </Text>
        </View>

        {err ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{err}</Text>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color="#3DBE9A" />
          </View>
        ) : links.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={[styles.emptyTitle, { color: c.text }]}>Belum ada link masuk</Text>
            <Text style={[styles.emptyDesc, { color: c.muted }]}>
              Sistem terus memantau otomatis. Begitu ada link Claude baru, otomatis muncul di sini dan masuk notifikasi HP.
            </Text>
          </View>
        ) : (
          links.map((item, idx) => (
            <View
              key={item.id}
              style={[styles.linkCard, { backgroundColor: c.surface, borderColor: c.border }]}>
              <View style={styles.linkHeader}>
                <View style={styles.sourceRow}>
                  {idx === 0 ? (
                    <View style={styles.newBadge}>
                      <Text style={styles.newBadgeText}>TERBARU</Text>
                    </View>
                  ) : null}
                  <Text style={[styles.sourceText, { color: c.text }]}>{item.source || 'Public'}</Text>
                </View>
                <Text style={[styles.timeText, { color: c.muted }]}>
                  {formatTimeWib(item.found_at || item.created_at)}
                </Text>
              </View>
              <View style={[styles.urlBox, { backgroundColor: c.bg, borderColor: c.border }]}>
                <Text selectable style={[styles.urlText, { color: c.text }]}>
                  {item.url}
                </Text>
              </View>
              {item.note ? <Text style={[styles.noteText, { color: c.muted }]}>{item.note}</Text> : null}
              <View style={styles.actions}>
                <Pressable
                  onPress={() => void openUrl(item.url)}
                  style={({ pressed }) => [styles.claimBtn, pressed && { opacity: 0.85 }]}>
                  <Text style={styles.claimBtnText}>Buka &amp; Klaim</Text>
                </Pressable>
                <Pressable
                  onPress={() => void copy(item.url)}
                  style={({ pressed }) => [
                    styles.copyBtn,
                    { borderColor: c.border },
                    pressed && { opacity: 0.85 },
                  ]}>
                  <Text style={[styles.copyBtnText, { color: c.text }]}>Salin</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  title: { fontSize: 16, fontWeight: '800' },
  liveBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(61,190,154,0.16)',
  },
  liveBadgeText: { color: '#3DBE9A', fontSize: 10, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 4, lineHeight: 17 },
  card: { padding: 16, borderRadius: 20, borderWidth: 1, gap: 12 },
  watchText: { color: '#3DBE9A', fontSize: 12, fontWeight: '700' },
  primaryBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#101113', fontSize: 13, fontWeight: '800' },
  dangerBtn: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.4)',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtnText: { color: '#FCA5A5', fontSize: 13, fontWeight: '800' },
  hint: { fontSize: 11, lineHeight: 16 },
  errorBox: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.3)',
  },
  errorText: { color: '#FCA5A5', fontSize: 12 },
  center: { paddingVertical: 32, alignItems: 'center' },
  emptyCard: { padding: 24, borderRadius: 20, borderWidth: 1, alignItems: 'center', gap: 6 },
  emptyTitle: { fontSize: 14, fontWeight: '700' },
  emptyDesc: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  linkCard: { padding: 14, borderRadius: 18, borderWidth: 1, gap: 10 },
  linkHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  newBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(217,119,87,0.2)',
  },
  newBadgeText: { color: '#F3A88B', fontSize: 10, fontWeight: '800' },
  sourceText: { fontSize: 12, fontWeight: '700' },
  timeText: { fontSize: 11 },
  urlBox: { padding: 10, borderRadius: 12, borderWidth: 1 },
  urlText: { fontSize: 12 },
  noteText: { fontSize: 11 },
  actions: { flexDirection: 'row', gap: 8 },
  claimBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  claimBtnText: { color: '#101113', fontSize: 12, fontWeight: '800' },
  copyBtn: {
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyBtnText: { fontSize: 12, fontWeight: '700' },
});
