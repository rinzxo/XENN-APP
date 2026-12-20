import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CANONICAL_SITE_URL } from '@/lib/config';
import { formatIdr } from '@/lib/format';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';
import { OnboardingGate } from '@/components/OnboardingGate';

type ReferralDashboard = {
  account: {
    code: string;
    balance: number;
    total_earned: number;
    mode?: 'member' | 'creator' | null;
    creator_status?: 'none' | 'pending' | 'approved' | 'rejected';
    referred_by?: string | null;
  };
  rate: number;
  invitees: { id: string; name: string; joined_at: string; payments: number; earned: number }[];
  withdrawals: {
    id: string;
    amount: number;
    method: string;
    destination_name: string;
    destination_number: string;
    status: string;
    created_at: string;
  }[];
};

const WITHDRAW_METHODS = ['dana', 'gopay', 'ovo', 'shopeepay', 'bank'] as const;

export default function ReferralScreen() {
  const c = useThemeColors();
  const router = useRouter();
  const { token, bootstrap } = useAuth();
  const customer = bootstrap?.customer;

  const [data, setData] = useState<ReferralDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const busy = Boolean(busyAction);

  const [bindCode, setBindCode] = useState('');
  const [wdAmount, setWdAmount] = useState('10000');
  const [wdMethod, setWdMethod] = useState<(typeof WITHDRAW_METHODS)[number]>('dana');
  const [wdName, setWdName] = useState('');
  const [wdNumber, setWdNumber] = useState('');
  const [wdBank, setWdBank] = useState('');

  // Creator Preset form
  const [showCreatorForm, setShowCreatorForm] = useState(false);
  const [crFullName, setCrFullName] = useState('');
  const [crTiktokName, setCrTiktokName] = useState('');
  const [crTiktokUrl, setCrTiktokUrl] = useState('');
  const [crIgUrl, setCrIgUrl] = useState('');
  const [crYtUrl, setCrYtUrl] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.referral<ReferralDashboard>('state', {}, token);
      setData(res);
    } catch (e) {
      showNotice('Gagal', e instanceof Error ? e.message : 'Gagal memuat referral.', { tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!customer || !token) return <OnboardingGate />;

  async function runAction(action: string, payload: Record<string, unknown>, okMsg: string, tag = action) {
    if (!token) return;
    setBusyAction(tag);
    try {
      const res = await api.referral<ReferralDashboard>(action, payload, token);
      setData(res);
      showNotice('Berhasil', okMsg);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'EMAIL_NOT_VERIFIED') {
        showNotice(
          'Verifikasi Email Diperlukan',
          'Verifikasi email terlebih dahulu di menu Profil sebelum menarik komisi.',
          {
            tone: 'error',
            actionLabel: 'Ke Profil',
            onAction: () => router.navigate('/(tabs)/profile' as never),
          },
        );
      } else {
        showNotice('Gagal', e instanceof Error ? e.message : 'Permintaan referral gagal.', { tone: 'error' });
      }
    } finally {
      setBusyAction(null);
    }
  }

  const acc = data?.account;
  const inviteLink = acc?.code ? `${CANONICAL_SITE_URL}/?ref=${acc.code}` : '';

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={c.primary} />}>
      <Pressable onPress={() => router.navigate('/(tabs)/profile' as never)} style={styles.backBtn}>
        <Text style={{ color: '#A7A9AE', fontSize: 12, fontWeight: '700' }}>← Profil</Text>
      </Pressable>

      <Text style={styles.title}>REFERRAL</Text>
      <Text style={styles.sub}>
        Undang teman &amp; dapatkan komisi {formatIdr(data?.rate ?? 0)} per langganan aktif.
      </Text>

      {loading && !data ? (
        <ActivityIndicator color={c.primary} style={{ marginTop: 28 }} />
      ) : acc ? (
        <>
          {/* Code & Stats */}
          <View style={styles.card}>
            <Text style={{ color: '#8A9395', fontSize: 12 }}>Kode Referral Kamu</Text>
            <Text style={{ color: '#FFFFFF', fontSize: 24, fontWeight: '900', letterSpacing: 2 }}>
              {acc.code}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={() => {
                  void Clipboard.setStringAsync(acc.code);
                  showNotice('Disalin', 'Kode referral disalin.');
                }}
                style={styles.whiteBtn}>
                <Text style={styles.whiteBtnText}>Salin Kode</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void Clipboard.setStringAsync(inviteLink);
                  showNotice('Disalin', 'Link undangan disalin.');
                }}
                style={styles.darkBtn}>
                <Text style={styles.darkBtnText}>Salin Link</Text>
              </Pressable>
            </View>
            <View style={styles.statGrid}>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Saldo Komisi</Text>
                <Text style={[styles.statVal, { color: '#3DBE9A' }]}>{formatIdr(acc.balance)}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Total Pendapatan</Text>
                <Text style={styles.statVal}>{formatIdr(acc.total_earned)}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Diundang</Text>
                <Text style={styles.statVal}>{data?.invitees.length ?? 0}</Text>
              </View>
            </View>
          </View>

          {/* Mode Member vs Kreator Preset */}
          <View style={styles.card}>
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }}>
              Jenis Program Referral
            </Text>
            <Text style={{ color: '#8A9395', fontSize: 12 }}>
              Mode aktif: {(acc.mode || 'member').toUpperCase()} · Status Kreator:{' '}
              {(acc.creator_status || 'none').toUpperCase()}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                disabled={busy || acc.mode === 'creator'}
                onPress={() => void runAction('set_mode', { mode: 'member' }, 'Mode Member dipilih.')}
                style={[styles.chipBtn, acc.mode !== 'creator' && styles.chipBtnOn]}>
                <Text style={{ color: '#F1F1F2', fontSize: 12, fontWeight: '700' }}>
                  Member Biasa
                </Text>
              </Pressable>
              <Pressable
                disabled={busy}
                onPress={() => setShowCreatorForm((v) => !v)}
                style={[styles.chipBtn, acc.mode === 'creator' && styles.chipBtnOn]}>
                <Text style={{ color: '#F1F1F2', fontSize: 12, fontWeight: '700' }}>
                  Kreator Preset
                </Text>
              </Pressable>
            </View>

            {showCreatorForm && acc.creator_status !== 'approved' && acc.creator_status !== 'pending' ? (
              <View style={{ gap: 8, marginTop: 6 }}>
                <TextInput
                  value={crFullName}
                  onChangeText={setCrFullName}
                  placeholder="Nama lengkap"
                  placeholderTextColor="#777A80"
                  style={styles.input}
                />
                <TextInput
                  value={crTiktokName}
                  onChangeText={setCrTiktokName}
                  placeholder="Username TikTok (@...)"
                  placeholderTextColor="#777A80"
                  style={styles.input}
                />
                <TextInput
                  value={crTiktokUrl}
                  onChangeText={setCrTiktokUrl}
                  placeholder="Link profil TikTok (https://...)"
                  placeholderTextColor="#777A80"
                  autoCapitalize="none"
                  style={styles.input}
                />
                <TextInput
                  value={crIgUrl}
                  onChangeText={setCrIgUrl}
                  placeholder="Link Instagram (opsional)"
                  placeholderTextColor="#777A80"
                  autoCapitalize="none"
                  style={styles.input}
                />
                <TextInput
                  value={crYtUrl}
                  onChangeText={setCrYtUrl}
                  placeholder="Link YouTube (opsional)"
                  placeholderTextColor="#777A80"
                  autoCapitalize="none"
                  style={styles.input}
                />
                <Pressable
                  disabled={busy}
                  onPress={() =>
                    void runAction(
                      'apply_creator',
                      {
                        full_name: crFullName.trim(),
                        tiktok_name: crTiktokName.trim(),
                        tiktok_url: crTiktokUrl.trim(),
                        instagram_url: crIgUrl.trim(),
                        youtube_url: crYtUrl.trim(),
                      },
                      'Pengajuan Kreator Preset terkirim!',
                    )
                  }
                  style={styles.whiteBtn}>
                  {busyAction === 'apply_creator' ? (
                    <ActivityIndicator size="small" color="#101113" />
                  ) : (
                    <Text style={styles.whiteBtnText}>Kirim Pengajuan Kreator</Text>
                  )}
                </Pressable>
              </View>
            ) : null}
          </View>

          {/* Bind Referral Code */}
          {!acc.referred_by ? (
            <View style={styles.card}>
              <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }}>
                Pakai Kode Undangan Teman
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={bindCode}
                  onChangeText={setBindCode}
                  placeholder="Masukkan kode referral"
                  placeholderTextColor="#777A80"
                  autoCapitalize="characters"
                  style={[styles.input, { flex: 1 }]}
                />
                <Pressable
                  disabled={busy || !bindCode.trim()}
                  onPress={() =>
                    void runAction('bind', { code: bindCode.trim() }, 'Kode referral berhasil dikaitkan.')
                  }
                  style={styles.whiteBtn}>
                  {busyAction === 'bind' ? (
                    <ActivityIndicator size="small" color="#101113" />
                  ) : (
                    <Text style={styles.whiteBtnText}>Kaitkan</Text>
                  )}
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Withdraw Form */}
          <View style={styles.card}>
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }}>
              Tarik Komisi (Min Rp10.000)
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {WITHDRAW_METHODS.map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setWdMethod(m)}
                  style={[styles.smallChip, wdMethod === m && styles.chipBtnOn]}>
                  <Text style={{ color: '#F1F1F2', fontSize: 11, fontWeight: '700' }}>
                    {m.toUpperCase()}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={wdAmount}
              onChangeText={(v) => setWdAmount(v.replace(/\D/g, ''))}
              keyboardType="number-pad"
              placeholder="Nominal penarikan (min 10000)"
              placeholderTextColor="#777A80"
              style={styles.input}
            />
            <TextInput
              value={wdName}
              onChangeText={setWdName}
              placeholder="Nama penerima"
              placeholderTextColor="#777A80"
              style={styles.input}
            />
            <TextInput
              value={wdNumber}
              onChangeText={setWdNumber}
              placeholder="Nomor e-wallet / rekening"
              placeholderTextColor="#777A80"
              style={styles.input}
            />
            {wdMethod === 'bank' ? (
              <TextInput
                value={wdBank}
                onChangeText={setWdBank}
                placeholder="Nama bank (BCA, BRI, Mandiri, dll)"
                placeholderTextColor="#777A80"
                style={styles.input}
              />
            ) : null}
            <Pressable
              disabled={busy}
              onPress={() =>
                void runAction(
                  'withdraw',
                  {
                    amount: parseInt(wdAmount || '0', 10),
                    method: wdMethod,
                    destination_name: wdName.trim(),
                    destination_number: wdNumber.trim(),
                    bank_name: wdMethod === 'bank' ? wdBank.trim() : '',
                  },
                  'Permintaan penarikan dikirim!',
                )
              }
              style={styles.whiteBtn}>
              {busyAction === 'withdraw' ? (
                <ActivityIndicator size="small" color="#101113" />
              ) : (
                <Text style={styles.whiteBtnText}>Ajukan Penarikan</Text>
              )}
            </Pressable>
          </View>

          {/* Withdrawals History */}
          {data?.withdrawals.length ? (
            <View style={styles.card}>
              <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }}>
                Riwayat Penarikan
              </Text>
              {data.withdrawals.map((w) => (
                <View key={w.id} style={styles.wdRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                      {formatIdr(w.amount)} · {w.method.toUpperCase()}
                    </Text>
                    <Text style={{ color: '#8A9395', fontSize: 11 }}>
                      {w.destination_name} ({w.destination_number}) · {w.status.toUpperCase()}
                    </Text>
                  </View>
                  {w.status === 'pending' ? (
                    <Pressable
                      disabled={busy}
                      onPress={() =>
                        void runAction(
                          'cancel_withdrawal',
                          { withdrawal_id: w.id },
                          'Penarikan dibatalkan dan saldo dikembalikan.',
                          `cancel:${w.id}`,
                        )
                      }
                      style={styles.cancelBtn}>
                      {busyAction === `cancel:${w.id}` ? (
                        <ActivityIndicator size="small" color="#F87171" />
                      ) : (
                        <Text style={{ color: '#F87171', fontSize: 11, fontWeight: '700' }}>
                          Batal
                        </Text>
                      )}
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 155,
    gap: 14,
    width: '100%',
    maxWidth: 820,
    alignSelf: 'center',
  },
  backBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', letterSpacing: 0.5 },
  sub: { color: '#8A9395', fontSize: 13 },
  card: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  statGrid: { flexDirection: 'row', gap: 8, marginTop: 4 },
  statBox: {
    flex: 1,
    backgroundColor: '#101113',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  statLabel: { color: '#777A80', fontSize: 10 },
  statVal: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', marginTop: 3 },
  input: {
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    color: '#F1F1F2',
    fontSize: 13,
  },
  whiteBtn: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whiteBtnText: { color: '#101113', fontWeight: '800', fontSize: 12 },
  darkBtn: {
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  darkBtnText: { color: '#F1F1F2', fontWeight: '700', fontSize: 12 },
  chipBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
  },
  smallChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  chipBtnOn: { borderColor: '#3DBE9A', backgroundColor: 'rgba(61,190,154,0.12)' },
  wdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  cancelBtn: {
    backgroundColor: 'rgba(248,113,113,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
});
