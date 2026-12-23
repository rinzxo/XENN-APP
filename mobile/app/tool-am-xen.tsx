import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { resolveMediaUrl } from '@/lib/config';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';

type Quota = { used: number; limit: number | null; remaining: number | null };

export default function ToolAmXenScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { token, bootstrap } = useAuth();
  const customer = bootstrap?.customer ?? null;

  const [loading, setLoading] = useState(true);
  const [subscribed, setSubscribed] = useState(Boolean(customer?.reseller.active));
  const [quota, setQuota] = useState<Quota | null>(
    customer?.reseller.active
      ? { used: 0, limit: null, remaining: null }
      : { used: 0, limit: 10, remaining: 10 },
  );
  const [tab, setTab] = useState<'auto' | 'manual'>('auto');
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [account, setAccount] = useState<Record<string, unknown> | null>(null);
  const [email, setEmail] = useState('');
  const [link, setLink] = useState('');
  const [sent, setSent] = useState(false);
  const [verifyResult, setVerifyResult] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await api.amXenStatus(token);
        if (!active) return;
        setSubscribed(Boolean(res.subscribed));
        setQuota(res.quota);
      } catch {
        // Keep local fallback status so UI still renders cleanly.
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  async function copy(label: string, val: string) {
    await Clipboard.setStringAsync(val);
    showNotice(label, 'Berhasil disalin!');
  }

  async function runAutoCreate() {
    if (!token) {
      router.push('/auth');
      return;
    }
    setPending(true);
    setErr('');
    setInfo('');
    setAccount(null);
    try {
      const res = await api.amXenAction<{
        ok: true;
        account?: Record<string, unknown>;
        quota?: Quota;
      }>({ mode: 'auto' }, token);
      if (res.quota) setQuota(res.quota);
      setAccount(res.account || {});
      showNotice('Berhasil', 'Akun Alight Motion Pro berhasil dibuat!');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal membuat akun Alight Motion.');
    } finally {
      setPending(false);
    }
  }

  async function runSendLink() {
    if (!token) {
      router.push('/auth');
      return;
    }
    if (!email.trim()) return;
    setPending(true);
    setErr('');
    setInfo('');
    setVerifyResult(null);
    try {
      const res = await api.amXenAction<{ ok: true; message?: string; quota?: Quota }>(
        { mode: 'send', email: email.trim() },
        token,
      );
      if (res.quota) setQuota(res.quota);
      setSent(true);
      setInfo(res.message || 'Link verifikasi terkirim ke email kamu.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal mengirim link verifikasi.');
    } finally {
      setPending(false);
    }
  }

  async function runVerify() {
    if (!token || !email.trim() || !link.trim()) return;
    setPending(true);
    setErr('');
    setInfo('');
    setVerifyResult(null);
    try {
      const res = await api.amXenAction<{
        ok: true;
        result?: Record<string, unknown>;
        quota?: Quota;
      }>({ mode: 'verify', email: email.trim(), link: link.trim() }, token);
      if (res.quota) setQuota(res.quota);
      setVerifyResult(res.result || {});
      showNotice('Berhasil', 'Alight Motion Pro berhasil diaktifkan!');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Verifikasi atau aktivasi gagal.');
    } finally {
      setPending(false);
    }
  }

  const quotaExhausted = !subscribed && quota !== null && quota.remaining === 0;
  const fields = account
    ? Object.entries(account).filter(
        ([k, v]) => v !== null && v !== undefined && v !== '' && !['status', 'success', 'ok'].includes(k),
      )
    : [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={[styles.content, { paddingBottom: Math.max(36, insets.bottom + 24) }]}>
      <Stack.Screen options={{ title: 'Alight Motion (AM XEN)' }} />

      <View style={styles.headerCard}>
        <Image
          source={{ uri: resolveMediaUrl('/logos/apps/alight-motion.svg')! }}
          style={{ width: 46, height: 46, borderRadius: 12 }}
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Alight Motion (AM XEN)</Text>
          <Text style={styles.sub}>Auto Create akun Alight Motion Pro instan</Text>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color="#FFFFFF" style={{ marginVertical: 20 }} />
      ) : (
        <>
          {quota ? (
            <View style={styles.quotaBar}>
              <Text style={{ color: '#A7A9AE', fontSize: 12 }}>
                {subscribed ? 'Status Langganan Aktif' : 'Kuota Free User hari ini'}
              </Text>
              <Text
                style={{
                  color: quotaExhausted ? '#F87171' : '#3DBE9A',
                  fontSize: 12,
                  fontWeight: '800',
                }}>
                {quota.limit === null ? 'Tanpa Batas' : `${quota.remaining} / ${quota.limit} tersisa`}
              </Text>
            </View>
          ) : null}

          <View style={styles.tabRow}>
            <Pressable
              onPress={() => {
                setTab('auto');
                setErr('');
              }}
              style={[styles.tabBtn, tab === 'auto' && styles.tabBtnActive]}>
              <Text style={[styles.tabText, tab === 'auto' && { color: '#101113' }]}>
                Buat Otomatis
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setTab('manual');
                setErr('');
              }}
              style={[styles.tabBtn, tab === 'manual' && styles.tabBtnActive]}>
              <Text style={[styles.tabText, tab === 'manual' && { color: '#101113' }]}>
                Email Sendiri
              </Text>
            </Pressable>
          </View>

          {tab === 'auto' ? (
            <View style={styles.card}>
              <Text style={styles.desc}>
                Tekan tombol di bawah untuk membuat akun Alight Motion Pro secara otomatis. Hasil langsung muncul di layar.
              </Text>
              <Pressable
                disabled={pending || quotaExhausted}
                onPress={runAutoCreate}
                style={[styles.whiteBtn, (pending || quotaExhausted) && { opacity: 0.6 }]}>
                {pending ? (
                  <ActivityIndicator color="#101113" />
                ) : (
                  <Text style={styles.whiteBtnText}>
                    {quotaExhausted
                      ? 'Kuota Hari Ini Habis (Reset 00:00 WIB)'
                      : 'Buat Akun Alight Motion Gratis'}
                  </Text>
                )}
              </Pressable>
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.label}>1. Masukkan Email Kamu</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="nama@email.com"
                  placeholderTextColor="#777A80"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={[styles.input, { flex: 1 }]}
                />
                <Pressable
                  disabled={pending || !email.trim() || quotaExhausted}
                  onPress={runSendLink}
                  style={[styles.whiteBtn, { paddingHorizontal: 14 }]}>
                  <Text style={styles.whiteBtnText}>Kirim Link</Text>
                </Pressable>
              </View>

              {sent || link ? (
                <View style={{ gap: 8, marginTop: 10 }}>
                  <Text style={styles.label}>2. Tempel Magic Link dari Inbox Email</Text>
                  <TextInput
                    value={link}
                    onChangeText={setLink}
                    placeholder="https://..."
                    placeholderTextColor="#777A80"
                    autoCapitalize="none"
                    style={styles.input}
                  />
                  <Pressable
                    disabled={pending || !link.trim() || quotaExhausted}
                    onPress={runVerify}
                    style={[styles.whiteBtn, (pending || !link.trim()) && { opacity: 0.6 }]}>
                    {pending ? (
                      <ActivityIndicator color="#101113" />
                    ) : (
                      <Text style={styles.whiteBtnText}>Verifikasi &amp; Aktifkan Pro</Text>
                    )}
                  </Pressable>
                </View>
              ) : null}
            </View>
          )}
        </>
      )}

      {info ? (
        <View style={styles.infoBox}>
          <Text style={{ color: '#A7A9AE', fontSize: 12, lineHeight: 18 }}>{info}</Text>
        </View>
      ) : null}

      {err ? (
        <View style={styles.errBox}>
          <Text style={{ color: '#F87171', fontSize: 12, lineHeight: 18 }}>{err}</Text>
        </View>
      ) : null}

      {account ? (
        <View style={styles.card}>
          <Text style={{ color: '#3DBE9A', fontWeight: '800', fontSize: 14 }}>
            ✓ Akun Alight Motion Berhasil Dibuat
          </Text>
          {fields.map(([k, v]) => {
            const val = typeof v === 'string' ? v : JSON.stringify(v);
            return (
              <View key={k} style={styles.resultRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#8A9395', fontSize: 10, fontWeight: '700', textTransform: 'uppercase' }}>
                    {k}
                  </Text>
                  <Text selectable style={{ color: '#FFFFFF', fontSize: 12.5, fontFamily: 'monospace', marginTop: 2 }}>
                    {val}
                  </Text>
                </View>
                <Pressable onPress={() => copy(k, val)} style={styles.copyBtn}>
                  <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>Salin</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      {verifyResult ? (
        <View style={styles.card}>
          <Text style={{ color: '#3DBE9A', fontWeight: '800', fontSize: 14 }}>
            ✓ Alight Motion Pro Aktif!
          </Text>
          <Text style={{ color: '#F1F1F2', fontSize: 12.5 }}>
            Email: {String(verifyResult.email || email)}
          </Text>
          <Text style={{ color: '#A7A9AE', fontSize: 12 }}>
            Paket: {String(verifyResult.planName || 'Alight Motion Pro')}
          </Text>
          {verifyResult.validUntil ? (
            <Text style={{ color: '#A7A9AE', fontSize: 12 }}>
              Berlaku sampai: {String(verifyResult.validUntil)}
            </Text>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 12,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  headerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 20,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  title: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  sub: { color: '#8A9395', fontSize: 12, marginTop: 2 },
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
  },
  tabRow: { flexDirection: 'row', gap: 8 },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  tabBtnActive: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  tabText: { color: '#F1F1F2', fontSize: 12.5, fontWeight: '700' },
  card: {
    padding: 16,
    borderRadius: 18,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    gap: 12,
  },
  desc: { color: '#A7A9AE', fontSize: 12.5, lineHeight: 19 },
  label: { color: '#A7A9AE', fontSize: 12, fontWeight: '600' },
  input: {
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#FFFFFF',
    fontSize: 13,
  },
  whiteBtn: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whiteBtnText: { color: '#101113', fontSize: 12.5, fontWeight: '800' },
  infoBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  errBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.30)',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  copyBtn: {
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
});
