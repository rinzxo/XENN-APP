import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeColors } from '@/lib/theme';

const NF_CONVERTER_URL = 'https://cknetflix.vercel.app/api/check';

function netflixLoginUrl(token: string): string | undefined {
  try {
    const url = new URL(token);
    if (
      url.protocol === 'https:' &&
      (url.hostname === 'netflix.com' || url.hostname.endsWith('.netflix.com'))
    ) {
      return url.href;
    }
  } catch {
    // Plain token stays copy-only.
  }
  return undefined;
}

export default function ToolNfConverterScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const [cookie, setCookie] = useState('');
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState(false);
  const [resultToken, setResultToken] = useState('');
  const [error, setError] = useState('');

  async function handleConvert() {
    if (!cookie.trim() || !consent || pending) return;
    setPending(true);
    setError('');
    setResultToken('');
    try {
      // Direct client-to-converter call with explicit user consent; never sends Xensyisme credentials.
      const res = await fetch(NF_CONVERTER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: cookie.trim(), mode: 'tokenonly' }),
      });
      if (!res.ok) throw new Error('Layanan converter sedang tidak tersedia. Coba lagi nanti.');
      const data = (await res.json()) as { status?: string; token?: string };
      if (data.status !== 'success' || !data.token?.trim()) {
        throw new Error('Konversi gagal. Cookie mungkin tidak valid atau sudah kedaluwarsa.');
      }
      setResultToken(data.token.trim());
      setCookie('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Konversi gagal.');
    } finally {
      setPending(false);
    }
  }

  const loginUrl = netflixLoginUrl(resultToken);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={[styles.content, { paddingBottom: Math.max(32, insets.bottom + 24) }]}>
      <Text style={styles.desc}>
        Konversi cookie Netflix milikmu ke NFToken. Xensyisme tidak menyimpan cookie atau token;
        proses dilakukan langsung oleh cknetflix.vercel.app.
      </Text>

      <TextInput
        value={cookie}
        onChangeText={(v) => {
          setCookie(v);
          setError('');
          setResultToken('');
        }}
        placeholder="Tempel cookie Netflix di sini..."
        placeholderTextColor="#777A80"
        multiline
        autoCapitalize="none"
        style={styles.textarea}
      />

      <Pressable onPress={() => setConsent((v) => !v)} style={styles.consentRow}>
        <View style={[styles.checkbox, consent && styles.checkboxOn]}>
          {consent ? <Text style={{ color: '#101113', fontWeight: '900', fontSize: 12 }}>✓</Text> : null}
        </View>
        <Text style={{ color: '#C4C7CC', fontSize: 12, flex: 1, lineHeight: 18 }}>
          Saya pemilik akun atau mendapat izin, dan setuju cookie dikirim langsung ke layanan
          cknetflix.vercel.app.
        </Text>
      </Pressable>

      <Pressable
        disabled={!cookie.trim() || !consent || pending}
        onPress={handleConvert}
        style={[styles.whiteBtn, (!cookie.trim() || !consent || pending) && { opacity: 0.45 }]}>
        {pending ? (
          <ActivityIndicator color="#101113" />
        ) : (
          <Text style={styles.whiteBtnText}>Konversi ke Token</Text>
        )}
      </Pressable>

      {error ? (
        <View style={styles.errBox}>
          <Text style={{ color: '#F87171', fontSize: 12 }}>{error}</Text>
        </View>
      ) : null}

      {resultToken ? (
        <View style={styles.card}>
          <Text style={{ color: '#3DBE9A', fontWeight: '800', fontSize: 13 }}>
            ✓ Token Berhasil Dibuat
          </Text>
          <Text selectable style={styles.tokenBox}>
            {resultToken}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={() => {
                void Clipboard.setStringAsync(resultToken);
                Alert.alert('Disalin', 'Token disalin ke clipboard.');
              }}
              style={styles.whiteBtn}>
              <Text style={styles.whiteBtnText}>Salin Token</Text>
            </Pressable>
            {loginUrl ? (
              <Pressable onPress={() => void Linking.openURL(loginUrl)} style={styles.darkBtn}>
                <Text style={styles.darkBtnText}>Buka Netflix</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14, width: '100%', maxWidth: 720, alignSelf: 'center' },
  desc: { color: '#8A9395', fontSize: 13, lineHeight: 19 },
  textarea: {
    minHeight: 140,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 14,
    padding: 13,
    color: '#F1F1F2',
    fontSize: 12,
    fontFamily: 'SpaceMono',
    textAlignVertical: 'top',
  },
  consentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxOn: { backgroundColor: '#3DBE9A', borderColor: '#3DBE9A' },
  whiteBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  whiteBtnText: { color: '#101113', fontWeight: '800', fontSize: 13 },
  darkBtn: {
    flex: 1,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  darkBtnText: { color: '#F1F1F2', fontWeight: '700', fontSize: 13 },
  errBox: { backgroundColor: 'rgba(248,113,113,0.12)', padding: 12, borderRadius: 12 },
  card: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(61,190,154,0.35)',
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  tokenBox: {
    backgroundColor: '#101113',
    borderRadius: 10,
    padding: 10,
    color: '#F1F1F2',
    fontSize: 11,
    fontFamily: 'SpaceMono',
  },
});
