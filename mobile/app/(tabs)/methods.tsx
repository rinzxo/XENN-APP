import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { Copy, ExternalLink, Link2 } from 'lucide-react-native';
import { api, ApiError, MethodItem } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';

const isSafeHttpsUrl = (url: string | undefined) => Boolean(url && /^https:\/\//i.test(url.trim()));

export default function MethodsScreen() {
  const c = useThemeColors();
  const router = useRouter();
  const { token, bootstrap } = useAuth();
  const customer = bootstrap?.customer;

  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  const [methods, setMethods] = useState<MethodItem[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.methods(token);
      setLocked(false);
      setMethods(res.methods ?? []);
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        setLocked(true);
      } else {
        setError(e instanceof Error ? e.message : 'Gagal memuat Method.');
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openMethodLink(item: MethodItem) {
    const url = item.link_url?.trim() || '';
    if (!isSafeHttpsUrl(url)) {
      showNotice('Link Belum Tersedia', 'Admin belum menambahkan link untuk Method ini.', { tone: 'error' });
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      showNotice('Gagal Membuka Link', 'Coba salin link dan buka lewat browser.', { tone: 'error' });
    }
  }

  async function copyMethodLink(item: MethodItem) {
    const url = item.link_url?.trim() || '';
    if (!isSafeHttpsUrl(url)) return;
    await Clipboard.setStringAsync(url);
    showNotice('Link Disalin', `Link "${item.title}" berhasil disalin.`);
  }

  const canAccess = Boolean(customer?.reseller?.capabilities?.methods);

  if (!canAccess || locked) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={styles.content}>
        <Pressable onPress={() => router.navigate('/(tabs)' as never)} style={styles.backBtn}>
          <Text style={{ color: '#A7A9AE', fontSize: 12, fontWeight: '700' }}>← Beranda</Text>
        </Pressable>
        <View style={styles.lockCard}>
          <View style={styles.lockBadge}>
            <Text style={styles.lockBadgeText}>KHUSUS 1 TAHUN / LIFETIME / GIFT</Text>
          </View>
          <Text style={styles.lockTitle}>Method Eksklusif Terkunci</Text>
          <Text style={styles.lockDesc}>
            Fitur Method Eksklusif tersedia untuk member paket 1 Tahun, Lifetime, Gift 7 Hari, atau Gift Admin.
          </Text>
          <Pressable
            onPress={() => router.navigate('/(tabs)/langganan' as never)}
            style={styles.whiteBtn}>
            <Text style={styles.whiteBtnText}>Lihat Paket Langganan</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={c.primary} />}>
      <Pressable onPress={() => router.navigate('/(tabs)' as never)} style={styles.backBtn}>
        <Text style={{ color: '#A7A9AE', fontSize: 12, fontWeight: '700' }}>← Beranda</Text>
      </Pressable>

      <Text style={styles.title}>METHOD EKSKLUSIF</Text>
      <Text style={styles.sub}>
        Kumpulan link panduan &amp; method khusus member Full Akses.
      </Text>

      {error ? (
        <View style={styles.errBox}>
          <Text style={{ color: '#F87171', fontSize: 12 }}>{error}</Text>
        </View>
      ) : null}

      {loading && methods.length === 0 ? (
        <ActivityIndicator color={c.primary} style={{ marginTop: 28 }} />
      ) : methods.length === 0 ? (
        <View style={styles.card}>
          <Text style={{ color: '#8E939A', textAlign: 'center', fontSize: 13 }}>
            Belum ada link Method yang dipublikasikan.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {methods.map((m) => {
            const hasLink = isSafeHttpsUrl(m.link_url);
            return (
              <View key={m.id} style={styles.card}>
                <View style={styles.cardHead}>
                  <View style={styles.iconBox}>
                    <Link2 size={18} color="#3DBE9A" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.methodTitle}>{m.title}</Text>
                    {hasLink ? (
                      <Text style={styles.linkPreview} numberOfLines={1}>
                        {m.link_url}
                      </Text>
                    ) : (
                      <Text style={{ color: '#8E939A', fontSize: 11.5 }}>Link belum diatur</Text>
                    )}
                  </View>
                </View>

                {m.description ? <Text style={styles.methodDesc}>{m.description}</Text> : null}

                {hasLink ? (
                  <View style={styles.btnRow}>
                    <Pressable
                      onPress={() => void openMethodLink(m)}
                      style={({ pressed }) => [styles.openBtn, pressed && { opacity: 0.85 }]}>
                      <ExternalLink size={14} color="#101113" />
                      <Text style={styles.openBtnText}>Buka Link Method</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void copyMethodLink(m)}
                      style={({ pressed }) => [styles.copyBtn, pressed && { opacity: 0.8 }]}>
                      <Copy size={14} color="#F1F1F2" />
                      <Text style={styles.copyBtnText}>Salin</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 155, gap: 12 },
  backBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', letterSpacing: 0.3 },
  sub: { color: '#8E939A', fontSize: 12.5, lineHeight: 18 },
  errBox: { backgroundColor: 'rgba(248,113,113,0.12)', padding: 12, borderRadius: 12 },
  card: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 16,
    padding: 15,
    gap: 11,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(61,190,154,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(61,190,154,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  linkPreview: { color: '#3DBE9A', fontSize: 11.5, marginTop: 2 },
  methodDesc: { color: '#C2C6CC', fontSize: 13, lineHeight: 19 },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  openBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 11,
    paddingVertical: 11,
  },
  openBtnText: { color: '#101113', fontSize: 13, fontWeight: '800' },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  copyBtnText: { color: '#F1F1F2', fontSize: 12.5, fontWeight: '700' },
  lockCard: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 18,
    padding: 20,
    gap: 10,
    marginTop: 8,
  },
  lockBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(61,190,154,0.15)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  lockBadgeText: { color: '#3DBE9A', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4 },
  lockTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  lockDesc: { color: '#A7A9AE', fontSize: 13, lineHeight: 19 },
  whiteBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  whiteBtnText: { color: '#101113', fontWeight: '800', fontSize: 13 },
});
