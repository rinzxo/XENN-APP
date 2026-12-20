import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { setActiveOrder } from '@/lib/checkout-store';
import { formatIdr } from '@/lib/format';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';
import { OnboardingGate } from '@/components/OnboardingGate';

const PRESETS = [10_000, 25_000, 50_000, 100_000, 250_000, 500_000];

export default function WalletScreen() {
  const c = useThemeColors();
  const router = useRouter();
  const { token, bootstrap } = useAuth();
  const customer = bootstrap?.customer;

  const [amountText, setAmountText] = useState('50000');
  const [submitting, setSubmitting] = useState(false);

  if (!customer || !token) return <OnboardingGate />;

  async function handleTopup() {
    if (!token) return;
    const amount = parseInt(amountText.replace(/\D/g, ''), 10);
    if (!amount || amount < 5000) {
      showNotice('Nominal Tidak Valid', 'Minimal isi saldo adalah Rp5.000.', { tone: 'error' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.topup(amount, token);
      setActiveOrder(res.order);
      router.push('/checkout');
    } catch (e) {
      showNotice('Gagal', e instanceof Error ? e.message : 'Gagal membuat tagihan QRIS top up.', { tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={styles.content}>
      <Pressable onPress={() => router.navigate('/(tabs)/profile' as never)} style={styles.backBtn}>
        <Text style={{ color: '#A7A9AE', fontSize: 12, fontWeight: '700' }}>← Profil</Text>
      </Pressable>

      <Text style={styles.title}>SALDO &amp; TOP UP</Text>
      <Text style={styles.sub}>
        Gunakan saldo Xensyisme untuk transaksi instan katalog, PPOB, Jaspay, dan API Reseller.
      </Text>

      <View style={styles.balanceCard}>
        <Text style={{ color: '#8A9395', fontSize: 12, fontWeight: '600' }}>Saldo Aktif Anda</Text>
        <Text style={{ color: '#3DBE9A', fontSize: 32, fontWeight: '900', marginTop: 4 }}>
          {formatIdr(customer.balance)}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }}>Pilih Nominal</Text>
        <View style={styles.presetGrid}>
          {PRESETS.map((v) => {
            const active = amountText === String(v);
            return (
              <Pressable
                key={v}
                onPress={() => setAmountText(String(v))}
                style={[styles.presetBtn, active && styles.presetBtnOn]}>
                <Text style={[styles.presetTxt, active && { color: '#3DBE9A' }]}>
                  {formatIdr(v)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={{ color: '#A7A9AE', fontSize: 12, marginTop: 6 }}>Atau Nominal Lain (Rp)</Text>
        <TextInput
          value={amountText}
          onChangeText={(v) => setAmountText(v.replace(/\D/g, ''))}
          keyboardType="number-pad"
          placeholder="Minimal 5000"
          placeholderTextColor="#777A80"
          style={styles.input}
        />

        <Pressable disabled={submitting} onPress={handleTopup} style={styles.whiteBtn}>
          {submitting ? (
            <ActivityIndicator color="#101113" />
          ) : (
            <Text style={styles.whiteBtnText}>Bayar dengan QRIS</Text>
          )}
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 155,
    gap: 14,
    width: '100%',
    maxWidth: 720,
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
  balanceCard: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(61,190,154,0.30)',
    borderRadius: 18,
    padding: 20,
  },
  card: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetBtn: {
    width: '31%',
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
  },
  presetBtnOn: { borderColor: '#3DBE9A', backgroundColor: 'rgba(61,190,154,0.12)' },
  presetTxt: { color: '#F1F1F2', fontSize: 12, fontWeight: '700' },
  input: {
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  whiteBtn: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  whiteBtnText: { color: '#101113', fontWeight: '800', fontSize: 14 },
});
