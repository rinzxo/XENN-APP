import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { CopyIcon, EyeIcon, PlayIcon } from '@/components/StoreIcons';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { setActiveOrder } from '@/lib/checkout-store';
import { API_BASE_URL } from '@/lib/config';
import { formatIdr } from '@/lib/format';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';

/** 1:1 exact match of #page-developer in src/customer/app.html */
export default function DeveloperScreen() {
  const c = useThemeColors();
  const router = useRouter();
  const { token, bootstrap } = useAuth();
  const hasDeveloperAccess = Boolean(bootstrap?.customer?.reseller?.capabilities?.developer);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [balance, setBalance] = useState(0);
  const [totalTopup, setTotalTopup] = useState(0);
  const [totalSpent, setTotalSpent] = useState(0);
  const [topupText, setTopupText] = useState('');
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [keyPrefix, setKeyPrefix] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    status: number;
    ok: boolean;
    ms: number;
    body: string;
  } | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.wallet(token);
      setBalance(res.balance);
      setTotalTopup(res.total_topup);
      setTotalSpent(res.total_spent);
      setApiKey(res.api_key?.key ?? null);
      setKeyPrefix(res.api_key?.key_prefix ?? null);
    } catch {
      // Wallet endpoint gracefully handles non-reseller state.
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleTopup() {
    if (!token) return;
    const amount = Math.round(Number(topupText.replace(/\D/g, '')));
    if (!amount || amount < 1000 || amount > 1_000_000) {
      showNotice('Nominal tidak valid', 'Nominal top up Rp1.000 sampai Rp1.000.000.', { tone: 'error' });
      return;
    }
    setBusy(true);
    try {
      const res = await api.topup(amount, token);
      setTopupText('');
      setActiveOrder(res.order);
      router.push('/checkout');
    } catch (e) {
      showNotice('Gagal', e instanceof Error ? e.message : 'Gagal membuat QRIS top up.', { tone: 'error' });
    } finally {
      setBusy(false);
    }
  }

  function confirmCreateKey() {
    if (apiKey || keyPrefix) {
      showNotice('Buat Ulang API Key?', 'API Key lama akan langsung tidak berlaku.', {
        tone: 'error',
        actionLabel: 'Buat Ulang',
        onAction: () => void createKey(),
      });
      return;
    }
    void createKey();
  }

  async function createKey() {
    if (!token) return;
    setBusy(true);
    try {
      const res = await api.createApiKey(token);
      setApiKey(res.api_key);
      setKeyPrefix(res.api_key.slice(0, 10) + '…');
      setShowKey(true);
      showNotice('Berhasil', 'API Key baru berhasil dibuat.');
    } catch (e) {
      if (e instanceof ApiError && e.code === 'EMAIL_NOT_VERIFIED') {
        showNotice('Verifikasi Email Diperlukan', e.message, {
          tone: 'error',
          actionLabel: 'Buka Profil',
          onAction: () => router.navigate('/(tabs)/profile' as never),
        });
      } else {
        showNotice('Gagal', e instanceof Error ? e.message : 'Gagal membuat API Key.', { tone: 'error' });
      }
    } finally {
      setBusy(false);
    }
  }

  async function runApiTest() {
    if (!apiKey) return;
    setTesting(true);
    try {
      const res = await api.testResellerApiKey(apiKey);
      setTestResult({
        status: res.status,
        ok: res.ok,
        ms: res.ms,
        body: typeof res.data === 'string' ? res.data : JSON.stringify(res.data, null, 2),
      });
    } catch (e) {
      setTestResult({
        status: 0,
        ok: false,
        ms: 0,
        body: e instanceof Error ? e.message : 'Request gagal.',
      });
    } finally {
      setTesting(false);
    }
  }

  const maskedKey = apiKey
    ? showKey
      ? apiKey
      : `${apiKey.slice(0, 10)}${'•'.repeat(16)}`
    : keyPrefix || '';

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={styles.content}>
      <View style={{ gap: 4 }}>
        <Text style={styles.title}>DEVELOPER</Text>
        <Text selectable style={styles.apiAddr}>
          https://xensyismesupply.web.id/api/public/v1
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />
      ) : (
        <View style={styles.wrap}>
          {/* Saldo API Key Card (exact 3-col grid + inline topup) */}
          <View style={styles.box}>
            <Text style={styles.boxLabel}>Saldo API Key</Text>
            <View style={styles.statGrid}>
              <View style={styles.statItem}>
                <Text style={styles.statTitle}>Sisa Saldo</Text>
                <Text style={styles.statValue} numberOfLines={1}>
                  {formatIdr(balance)}
                </Text>
              </View>
              <View style={styles.statItem}>
                <Text style={styles.statTitle}>Total Top Up</Text>
                <Text style={styles.statValue} numberOfLines={1}>
                  {formatIdr(totalTopup)}
                </Text>
              </View>
              <View style={styles.statItem}>
                <Text style={styles.statTitle}>Terpakai</Text>
                <Text style={styles.statValue} numberOfLines={1}>
                  {formatIdr(totalSpent)}
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={topupText}
                onChangeText={(v) => setTopupText(v.replace(/\D/g, ''))}
                keyboardType="number-pad"
                placeholder="Nominal, min 1000"
                placeholderTextColor={c.muted}
                style={styles.topupInput}
              />
              <Pressable
                disabled={busy}
                onPress={() => void handleTopup()}
                style={({ pressed }) => [styles.whiteBtn, pressed && { transform: [{ scale: 0.97 }] }]}>
                <Text style={styles.whiteBtnText}>Top Up</Text>
              </Pressable>
            </View>
          </View>

          {/* API Key Card (VIP 300k only) */}
          {!hasDeveloperAccess ? (
            <View style={styles.box}>
              <Text style={styles.boxLabel}>API Key · Khusus Lifetime VIP (Rp300.000)</Text>
              <Text style={styles.infoText}>
                Menu Developer &amp; API Reseller (Katalog Auto Create &amp; PPOB) hanya tersedia untuk paket Lifetime VIP Rp300.000. Upgrade untuk membuka API Key dan dokumentasi penuh.
              </Text>
              <Pressable
                onPress={() => router.navigate('/(tabs)/langganan' as never)}
                style={({ pressed }) => [styles.whiteBtn, pressed && { transform: [{ scale: 0.97 }] }]}>
                <Text style={styles.whiteBtnText}>Upgrade ke Lifetime VIP (Rp300.000)</Text>
              </Pressable>
            </View>
          ) : (
          <View style={styles.box}>
            <Text style={styles.boxLabel}>API Key · Khusus Lifetime VIP</Text>
            <Text style={styles.infoText}>
              Gunakan 1 API Key untuk mengakses Katalog Auto Create (Disney+, Crunchyroll, Prime Video, HBO Max, Deezer, Spotify, Manus, PIA VPN, PopVPN — gratis Rp0 untuk VIP) serta Top Up / PPOB.
            </Text>

            {maskedKey ? (
              <View style={styles.keyBox}>
                <Text numberOfLines={1} style={styles.keyVal}>
                  {maskedKey}
                </Text>
                {apiKey ? (
                  <>
                    <Pressable onPress={() => setShowKey((v) => !v)} style={{ padding: 4 }}>
                      <EyeIcon size={17} color="#A7A9AE" off={showKey} />
                    </Pressable>
                    <Pressable
                      onPress={async () => {
                        await Clipboard.setStringAsync(apiKey);
                        showNotice('Disalin', 'API Key disalin ke clipboard.');
                      }}
                      style={{ padding: 4 }}>
                      <CopyIcon size={16} color="#A7A9AE" />
                    </Pressable>
                  </>
                ) : null}
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                disabled={busy}
                onPress={confirmCreateKey}
                style={[styles.darkBtn, { flex: 1 }]}>
                {busy ? (
                  <ActivityIndicator size="small" color="#F1F1F2" />
                ) : (
                  <Text style={styles.darkBtnText}>
                    {apiKey || keyPrefix ? 'Buat Ulang Key' : 'Buat API Key'}
                  </Text>
                )}
              </Pressable>
              <Pressable
                onPress={() => void WebBrowser.openBrowserAsync(`${API_BASE_URL}/docs`)}
                style={[styles.darkBtn, { flex: 1 }]}>
                <Text style={styles.darkBtnText}>Dokumentasi</Text>
              </Pressable>
            </View>

            <Pressable
              disabled={!apiKey || testing}
              onPress={() => void runApiTest()}
              style={[styles.testBtn, (!apiKey || testing) && { opacity: 0.45 }]}>
              {testing ? (
                <ActivityIndicator size="small" color="#F1F1F2" />
              ) : (
                <PlayIcon size={13} color="#F1F1F2" />
              )}
              <Text style={styles.darkBtnText}>
                {testing ? 'Menguji GET /v1/balance...' : 'Uji Request API Key'}
              </Text>
            </Pressable>

            {testResult ? (
              <View style={styles.testOut}>
                <Text
                  style={{
                    color: testResult.ok ? c.primary : c.danger,
                    fontSize: 12,
                    fontWeight: '700',
                  }}>
                  {testResult.ok ? 'Berhasil' : 'Gagal'} · HTTP {testResult.status} ({testResult.ms}{' '}
                  ms)
                </Text>
                <Text style={{ color: '#777A80', fontSize: 10 }}>
                  GET /api/public/v1/balance (read-only, saldo tidak terpotong)
                </Text>
                <Text selectable style={styles.testPre}>
                  {testResult.body}
                </Text>
              </View>
            ) : null}
          </View>
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 145,
    gap: 16,
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
  },
  title: { color: '#F1F1F2', fontSize: 24, fontWeight: '800' },
  apiAddr: { color: '#8A9395', fontSize: 12 },
  wrap: { maxWidth: 680, gap: 16 },
  box: {
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  boxLabel: { color: '#A7A9AE', fontSize: 12, fontWeight: '600' },
  statGrid: { flexDirection: 'row', gap: 8 },
  statItem: {
    flex: 1,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 12,
    padding: 12,
  },
  statTitle: { color: '#777A80', fontSize: 10 },
  statValue: { color: '#FFFFFF', fontSize: 13, fontWeight: '700', marginTop: 4 },
  topupInput: {
    flex: 1,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#FFFFFF',
    fontSize: 12,
  },
  whiteBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  whiteBtnText: { color: '#101113', fontSize: 12, fontWeight: '800' },
  infoText: { color: '#777A80', fontSize: 12, lineHeight: 18 },
  keyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  keyVal: { flex: 1, color: '#FFFFFF', fontFamily: 'SpaceMono', fontSize: 12 },
  darkBtn: {
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  darkBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#292B30',
    borderWidth: 1,
    borderColor: 'rgba(119,122,128,0.28)',
  },
  testOut: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(119,122,128,0.25)',
    paddingTop: 12,
    gap: 4,
  },
  testPre: { color: '#A7A9AE', fontFamily: 'SpaceMono', fontSize: 11, marginTop: 4 },
});
