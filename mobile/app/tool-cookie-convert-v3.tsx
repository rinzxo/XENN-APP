import { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRightLeft, Copy, ExternalLink, FileCode2 } from 'lucide-react-native';
import { api, NfConvertV3Response } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';

export default function ToolCookieConvertV3Screen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { token, bootstrap } = useAuth();

  const canAccess = Boolean(bootstrap?.customer?.reseller?.capabilities?.auto_create);

  const [tab, setTab] = useState<'convert' | 'netscape'>('convert');
  const [cookieInput, setCookieInput] = useState('');
  const [netscapeInput, setNetscapeInput] = useState('');
  const [parsedRaw, setParsedRaw] = useState('');
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState('');
  const [result, setResult] = useState<NfConvertV3Response | null>(null);

  async function copy(label: string, val: string) {
    await Clipboard.setStringAsync(val);
    showNotice(label, 'Berhasil disalin!');
  }

  async function runConvert() {
    if (!token || !cookieInput.trim() || pending) return;
    setPending(true);
    setErr('');
    setResult(null);
    try {
      const res = await api.nfConvertV3({ mode: 'convert', cookie: cookieInput.trim() }, token);
      setResult(res);
      showNotice('Berhasil', 'NFToken berhasil dibuat!');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Konversi gagal. Pastikan cookie masih aktif.');
    } finally {
      setPending(false);
    }
  }

  async function runParseOnly() {
    if (!token || !netscapeInput.trim() || pending) return;
    setPending(true);
    setErr('');
    setParsedRaw('');
    setResult(null);
    try {
      const res = await api.nfConvertV3({ mode: 'netscape', netscape: netscapeInput.trim() }, token);
      if (res.rawCookie) {
        setParsedRaw(res.rawCookie);
        showNotice('Berhasil', 'Netscape berhasil di-parse ke Raw Cookie.');
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Format Netscape tidak valid.');
    } finally {
      setPending(false);
    }
  }

  async function runNetscapeConvert() {
    if (!token || !netscapeInput.trim() || pending) return;
    setPending(true);
    setErr('');
    setResult(null);
    try {
      const res = await api.nfConvertV3({ mode: 'netscape_convert', netscape: netscapeInput.trim() }, token);
      if (res.rawCookie) setParsedRaw(res.rawCookie);
      setResult(res);
      showNotice('Berhasil', 'Netscape berhasil di-parse & dikonversi!');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal parse & convert Netscape.');
    } finally {
      setPending(false);
    }
  }

  if (!canAccess) {
    return (
      <View style={[styles.lockWrap, { backgroundColor: c.bg }]}>
        <Stack.Screen options={{ title: 'Cookie Convert V3' }} />
        <View style={[styles.lockCard, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={[styles.lockTitle, { color: c.text }]}>Langganan Diperlukan</Text>
          <Text style={[styles.lockDesc, { color: c.muted }]}>
            Cookie Convert V3 hanya tersedia untuk member berlangganan atau Trial aktif.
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

  const linkItems = result?.links
    ? [
        { key: 'pc', label: 'Link PC / Web', url: result.links.pc },
        { key: 'android', label: 'Link Android / HP', url: result.links.android },
        { key: 'tv', label: 'Link TV', url: result.links.tv },
      ].filter((x): x is { key: string; label: string; url: string } => Boolean(x.url))
    : [];

  return (
    <View style={[styles.container, { backgroundColor: c.bg }]}>
      <Stack.Screen options={{ title: 'Cookie Convert V3' }} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 24) + 24 }]}>
        <View style={[styles.hero, { backgroundColor: c.surface, borderColor: c.border }]}>
          <View style={[styles.heroIcon, { backgroundColor: c.bg, borderColor: c.border }]}>
            <ArrowRightLeft size={20} color="#3DBE9A" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: c.text }]}>Cookie Convert V3</Text>
            <Text style={[styles.subtitle, { color: c.muted }]}>
              Parse Netscape &amp; Convert cookie Netflix ke NFToken (PC, Android, TV). Cookie tidak disimpan.
            </Text>
          </View>
        </View>

        {/* Segmented Tabs */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            onPress={() => {
              setTab('convert');
              setErr('');
            }}
            style={[styles.tabBtn, tab === 'convert' ? styles.tabActive : { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 }]}>
            <ArrowRightLeft size={14} color={tab === 'convert' ? '#101113' : c.muted} />
            <Text style={[styles.tabText, tab === 'convert' && styles.tabTextActive]}>Converter</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setTab('netscape');
              setErr('');
            }}
            style={[styles.tabBtn, tab === 'netscape' ? styles.tabActive : { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 }]}>
            <FileCode2 size={14} color={tab === 'netscape' ? '#101113' : c.muted} />
            <Text style={[styles.tabText, tab === 'netscape' && styles.tabTextActive]}>
              Netscape + Convert
            </Text>
          </Pressable>
        </View>

        {err ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{err}</Text>
          </View>
        ) : null}

        {tab === 'convert' ? (
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={[styles.label, { color: c.text }]}>Cookie Netflix (Raw)</Text>
            <TextInput
              value={cookieInput}
              onChangeText={setCookieInput}
              placeholder="Tempel cookie Netflix (NetflixId=...; SecureNetflixId=...)..."
              placeholderTextColor="#6E7278"
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.textarea, { backgroundColor: c.bg, borderColor: c.border, color: c.text }]}
            />
            <Pressable
              disabled={pending || !cookieInput.trim()}
              onPress={() => void runConvert()}
              style={[styles.whiteBtn, (pending || !cookieInput.trim()) && { opacity: 0.45 }]}>
              {pending ? (
                <ActivityIndicator size="small" color="#101113" />
              ) : (
                <Text style={styles.whiteBtnText}>Convert ke NFToken</Text>
              )}
            </Pressable>
          </View>
        ) : (
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={[styles.label, { color: c.text }]}>Cookie Format Netscape (.txt)</Text>
            <TextInput
              value={netscapeInput}
              onChangeText={setNetscapeInput}
              placeholder={'# Netscape HTTP Cookie File\n.netflix.com\tTRUE\t/\tTRUE\t...'}
              placeholderTextColor="#6E7278"
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.textarea, { backgroundColor: c.bg, borderColor: c.border, color: c.text }]}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                disabled={pending || !netscapeInput.trim()}
                onPress={() => void runParseOnly()}
                style={[styles.outlineBtn, { borderColor: c.border, flex: 1 }, (pending || !netscapeInput.trim()) && { opacity: 0.45 }]}>
                <Text style={{ color: c.text, fontSize: 12, fontWeight: '700' }}>Parse ke Raw</Text>
              </Pressable>
              <Pressable
                disabled={pending || !netscapeInput.trim()}
                onPress={() => void runNetscapeConvert()}
                style={[styles.whiteBtn, { flex: 1 }, (pending || !netscapeInput.trim()) && { opacity: 0.45 }]}>
                {pending ? (
                  <ActivityIndicator size="small" color="#101113" />
                ) : (
                  <Text style={styles.whiteBtnText}>Parse &amp; Convert</Text>
                )}
              </Pressable>
            </View>

            {parsedRaw ? (
              <View style={{ gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.border }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ color: '#3DBE9A', fontSize: 11, fontWeight: '800' }}>Hasil Raw Cookie</Text>
                  <Pressable onPress={() => void copy('Raw Cookie', parsedRaw)}>
                    <Text style={{ color: c.text, fontSize: 11, fontWeight: '700' }}>Salin Raw</Text>
                  </Pressable>
                </View>
                <View style={[styles.codeBox, { backgroundColor: c.bg, borderColor: c.border }]}>
                  <Text selectable numberOfLines={5} style={{ color: c.text, fontSize: 11 }}>
                    {parsedRaw}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>
        )}

        {linkItems.length > 0 ? (
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: 'rgba(61,190,154,0.45)' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: '#3DBE9A', fontSize: 14, fontWeight: '800' }}>✓ NFToken Berhasil</Text>
              {result?.token ? (
                <Pressable
                  onPress={() => void copy('Token', result.token!)}
                  style={[styles.smallBtn, { borderColor: c.border }]}>
                  <Text style={{ color: c.text, fontSize: 11, fontWeight: '700' }}>Salin Token</Text>
                </Pressable>
              ) : null}
            </View>

            {linkItems.map((item) => (
              <View key={item.key} style={[styles.codeBox, { backgroundColor: c.bg, borderColor: c.border, gap: 8 }]}>
                <Text style={{ color: '#3DBE9A', fontSize: 11, fontWeight: '800' }}>{item.label}</Text>
                <Text selectable numberOfLines={2} style={{ color: c.text, fontSize: 11 }}>
                  {item.url}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable
                    onPress={() =>
                      void Linking.openURL(item.url).catch(() =>
                        showNotice('Gagal', 'Tidak dapat membuka browser.'),
                      )
                    }
                    style={[styles.whiteBtn, { flex: 1, paddingVertical: 9 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <ExternalLink size={13} color="#101113" />
                      <Text style={{ color: '#101113', fontSize: 12, fontWeight: '800' }}>Buka</Text>
                    </View>
                  </Pressable>
                  <Pressable
                    onPress={() => void copy(item.label, item.url)}
                    style={[styles.outlineBtn, { borderColor: c.border, paddingHorizontal: 14 }]}>
                    <Copy size={13} color={c.text} />
                    <Text style={{ color: c.text, fontSize: 12, fontWeight: '700' }}>Salin</Text>
                  </Pressable>
                </View>
              </View>
            ))}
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
  heroIcon: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 3, lineHeight: 17 },
  tabBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 14 },
  tabActive: { backgroundColor: '#FFFFFF' },
  tabText: { color: '#9AA0A6', fontSize: 12, fontWeight: '700' },
  tabTextActive: { color: '#101113', fontWeight: '800' },
  card: { padding: 16, borderRadius: 20, borderWidth: 1, gap: 12 },
  label: { fontSize: 13, fontWeight: '700' },
  textarea: { borderWidth: 1, borderRadius: 14, padding: 12, minHeight: 130, textAlignVertical: 'top', fontSize: 12 },
  whiteBtn: { backgroundColor: '#FFFFFF', borderRadius: 14, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  whiteBtnText: { color: '#101113', fontSize: 13, fontWeight: '800' },
  outlineBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 14, borderWidth: 1, paddingVertical: 11 },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1 },
  codeBox: { padding: 12, borderRadius: 14, borderWidth: 1 },
  errorBox: { padding: 12, borderRadius: 14, backgroundColor: 'rgba(239,68,68,0.12)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.3)' },
  errorText: { color: '#FCA5A5', fontSize: 12 },
  lockWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  lockCard: { width: '100%', padding: 20, borderRadius: 20, borderWidth: 1, gap: 12 },
  lockTitle: { fontSize: 16, fontWeight: '800' },
  lockDesc: { fontSize: 13, lineHeight: 19 },
});
