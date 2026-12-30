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
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Copy, ExternalLink, Globe, RefreshCw } from 'lucide-react-native';
import { api, NfQuotaState, NfXenV2Country, NfXenV2Result } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';
import { AppBrandIcon } from '@/components/AppBrandIcon';

export default function ToolNfXenV2Screen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { token, bootstrap } = useAuth();

  const canAccess = Boolean(bootstrap?.customer?.reseller?.capabilities?.auto_create);

  const [loading, setLoading] = useState(true);
  const [countries, setCountries] = useState<NfXenV2Country[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [quota, setQuota] = useState<NfQuotaState | null>(null);
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [result, setResult] = useState<NfXenV2Result | null>(null);

  const loadCountries = useCallback(async () => {
    if (!token || !canAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErr('');
    try {
      const res = await api.nfXenV2Countries(token);
      const list = Array.isArray(res.countries) ? res.countries : [];
      setCountries(list);
      if (res.quota) setQuota(res.quota);
      setSelectedId((prev) => {
        if (prev && list.some((x) => x.id === prev)) return prev;
        return (list.find((x) => x.in_stock) ?? list[0])?.id || '';
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal memuat daftar negara.');
    } finally {
      setLoading(false);
    }
  }, [canAccess, token]);

  useEffect(() => {
    void loadCountries();
  }, [loadCountries]);

  async function copy(label: string, val: string) {
    await Clipboard.setStringAsync(val);
    showNotice(label, 'Berhasil disalin!');
  }

  async function handleCreate() {
    if (!token || !selectedId || pending) return;
    setPending(true);
    setErr('');
    setInfo('');
    setResult(null);
    try {
      const res = await api.nfXenV2Create(selectedId, token);
      if (!res.ok) {
        if (res.code === 'PROCESSING') {
          setInfo(res.error || 'Akun negara ini sedang diproses. Coba negara lain atau tunggu sebentar.');
        } else {
          setErr(res.error || 'Gagal membuat akun NF XEN V2.');
        }
      } else if (res.result) {
        setResult(res.result);
        if (res.quota) setQuota(res.quota);
        showNotice('Berhasil', `Akun ${res.result.country_name} siap digunakan!`);
        void loadCountries();
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal membuat akun NF XEN V2.');
    } finally {
      setPending(false);
    }
  }

  if (!canAccess) {
    return (
      <View style={[styles.lockWrap, { backgroundColor: c.bg }]}>
        <Stack.Screen options={{ title: 'NF XEN V2' }} />
        <View style={[styles.lockCard, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={[styles.lockTitle, { color: c.text }]}>Langganan Diperlukan</Text>
          <Text style={[styles.lockDesc, { color: c.muted }]}>
            Fitur NF XEN V2 hanya tersedia untuk member berlangganan atau Trial aktif.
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

  const selected = countries.find((x) => x.id === selectedId);

  return (
    <View style={[styles.container, { backgroundColor: c.bg }]}>
      <Stack.Screen options={{ title: 'NF XEN V2' }} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 24) + 24 }]}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={() => void loadCountries()} tintColor="#3DBE9A" />
        }>
        <View style={[styles.hero, { backgroundColor: c.surface, borderColor: c.border }]}>
          <AppBrandIcon name="Netflix" size={46} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: c.text }]}>NF XEN V2</Text>
            <Text style={[styles.subtitle, { color: c.muted }]}>
              Pilih negara yang tersedia lalu buat akun / link Netflix secara instan.
            </Text>
          </View>
          <Pressable
            onPress={() => void loadCountries()}
            disabled={loading}
            style={[styles.iconBtn, { borderColor: c.border }]}>
            <RefreshCw size={15} color={c.text} />
          </Pressable>
        </View>

        {quota ? (
          <View style={[styles.quotaRow, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={{ color: c.muted, fontSize: 12 }}>Status Kuota</Text>
            <Text style={{ color: '#3DBE9A', fontSize: 12, fontWeight: '800' }}>
              {quota.limit === null ? 'Tanpa Batas' : `Sisa ${quota.remaining ?? 0}/${quota.limit} hari ini`}
            </Text>
          </View>
        ) : null}

        {err ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{err}</Text>
          </View>
        ) : null}
        {info ? (
          <View style={styles.warnBox}>
            <Text style={styles.warnText}>{info}</Text>
          </View>
        ) : null}

        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Globe size={16} color="#3DBE9A" />
            <Text style={[styles.h2, { color: c.text }]}>Pilih Negara</Text>
          </View>

          {loading && countries.length === 0 ? (
            <View style={{ paddingVertical: 24, alignItems: 'center' }}>
              <ActivityIndicator color="#3DBE9A" />
            </View>
          ) : countries.length === 0 ? (
            <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center', paddingVertical: 16 }}>
              Belum ada negara yang aktif saat ini. Cek kembali nanti.
            </Text>
          ) : (
            <View style={styles.grid}>
              {countries.map((item) => {
                const active = item.id === selectedId;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setSelectedId(item.id)}
                    style={[
                      styles.countryCard,
                      {
                        backgroundColor: active ? 'rgba(61,190,154,0.12)' : c.bg,
                        borderColor: active ? '#3DBE9A' : c.border,
                      },
                    ]}>
                    <Text style={[styles.countryName, { color: c.text }]} numberOfLines={1}>
                      {item.flag ? `${item.flag} ` : ''}
                      {item.name}
                    </Text>
                    <View style={styles.countryMeta}>
                      <Text style={{ color: c.muted, fontSize: 10 }}>{item.code}</Text>
                      <View
                        style={[
                          styles.badge,
                          {
                            backgroundColor: item.in_stock
                              ? 'rgba(61,190,154,0.16)'
                              : 'rgba(245,158,11,0.16)',
                          },
                        ]}>
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: '800',
                            color: item.in_stock ? '#3DBE9A' : '#FBBF24',
                          }}>
                          {item.in_stock ? `Stok ${item.available_count}` : 'Maintenance'}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          <Pressable
            disabled={pending || !selected}
            onPress={() => void handleCreate()}
            style={({ pressed }) => [
              styles.whiteBtn,
              (pending || !selected) && { opacity: 0.45 },
              pressed && { opacity: 0.85 },
            ]}>
            {pending ? (
              <ActivityIndicator size="small" color="#101113" />
            ) : (
              <Text style={styles.whiteBtnText}>
                {selected
                  ? `Buat Akun ${selected.flag ? `${selected.flag} ` : ''}${selected.name}`
                  : 'Pilih Negara'}
              </Text>
            )}
          </Pressable>
        </View>

        {result ? (
          <View
            style={[
              styles.card,
              { backgroundColor: c.surface, borderColor: 'rgba(61,190,154,0.45)' },
            ]}>
            <Text style={{ color: '#3DBE9A', fontSize: 14, fontWeight: '800' }}>
              ✓ Berhasil — {result.country_flag ? `${result.country_flag} ` : ''}
              {result.country_name}
            </Text>

            {result.link ? (
              <View style={{ gap: 8 }}>
                <View style={[styles.codeBox, { backgroundColor: c.bg, borderColor: c.border }]}>
                  <Text selectable style={{ color: c.text, fontSize: 12 }}>
                    {result.link}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable
                    onPress={() =>
                      void Linking.openURL(result.link!).catch(() =>
                        showNotice('Gagal', 'Tidak dapat membuka link.'),
                      )
                    }
                    style={[styles.whiteBtn, { flex: 1 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <ExternalLink size={14} color="#101113" />
                      <Text style={styles.whiteBtnText}>Buka Link</Text>
                    </View>
                  </Pressable>
                  <Pressable
                    onPress={() => void copy('Link', result.link!)}
                    style={[styles.outlineBtn, { borderColor: c.border }]}>
                    <Copy size={14} color={c.text} />
                    <Text style={{ color: c.text, fontSize: 12, fontWeight: '700' }}>Salin</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {result.email ? (
              <View style={{ gap: 8 }}>
                <View style={[styles.codeBox, { backgroundColor: c.bg, borderColor: c.border }]}>
                  <Text selectable style={{ color: c.text, fontSize: 12 }}>
                    {result.email}
                    {result.password ? ` | ${result.password}` : ''}
                  </Text>
                </View>
                <Pressable
                  onPress={() => void copy('Akun', `${result.email}|${result.password || ''}`)}
                  style={styles.whiteBtn}>
                  <Text style={styles.whiteBtnText}>Salin Email &amp; Password</Text>
                </Pressable>
              </View>
            ) : null}

            {result.cookies ? (
              <View style={{ gap: 8 }}>
                <View style={[styles.codeBox, { backgroundColor: c.bg, borderColor: c.border }]}>
                  <Text selectable numberOfLines={6} style={{ color: c.text, fontSize: 11 }}>
                    {result.cookies}
                  </Text>
                </View>
                <Pressable onPress={() => void copy('Cookies', result.cookies!)} style={styles.whiteBtn}>
                  <Text style={styles.whiteBtnText}>Salin Cookies</Text>
                </Pressable>
              </View>
            ) : null}

            {result.notes ? (
              <Text style={{ color: c.muted, fontSize: 11 }}>Catatan: {result.notes}</Text>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16, gap: 12 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, borderWidth: 1 },
  title: { fontSize: 17, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 3, lineHeight: 17 },
  iconBtn: { width: 36, height: 36, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  quotaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderRadius: 16, borderWidth: 1 },
  card: { padding: 16, borderRadius: 20, borderWidth: 1, gap: 12 },
  h2: { fontSize: 14, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  countryCard: { width: '48%', padding: 12, borderRadius: 14, borderWidth: 1, gap: 6 },
  countryName: { fontSize: 13, fontWeight: '800' },
  countryMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  whiteBtn: { backgroundColor: '#FFFFFF', borderRadius: 14, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  whiteBtnText: { color: '#101113', fontSize: 13, fontWeight: '800' },
  outlineBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1 },
  codeBox: { padding: 12, borderRadius: 12, borderWidth: 1 },
  errorBox: { padding: 12, borderRadius: 14, backgroundColor: 'rgba(239,68,68,0.12)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.3)' },
  errorText: { color: '#FCA5A5', fontSize: 12 },
  warnBox: { padding: 12, borderRadius: 14, backgroundColor: 'rgba(245,158,11,0.12)', borderWidth: 1, borderColor: 'rgba(245,158,11,0.3)' },
  warnText: { color: '#FDE68A', fontSize: 12 },
  lockWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  lockCard: { width: '100%', padding: 20, borderRadius: 20, borderWidth: 1, gap: 12 },
  lockTitle: { fontSize: 16, fontWeight: '800' },
  lockDesc: { fontSize: 13, lineHeight: 19 },
});
