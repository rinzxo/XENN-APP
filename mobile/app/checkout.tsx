import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, OrderPayload } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { getActiveOrder, setActiveOrder } from '@/lib/checkout-store';
import { formatCountdown, formatIdr } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useThemeColors } from '@/lib/theme';

export default function CheckoutScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const router = useRouter();
  const { token, refresh } = useAuth();

  const [order, setOrder] = useState<OrderPayload | null>(() => getActiveOrder());
  const [checking, setChecking] = useState(false);
  const [tick, setTick] = useState(Date.now());
  const handled = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  async function checkStatus(silent = false) {
    if (!order || !token || handled.current) return;
    if (!silent) setChecking(true);
    try {
      const res = await api.checkOrder(order.order_code, token);
      if (res.order) {
        setOrder(res.order);
        setActiveOrder(res.order);
      }
      if (res.status === 'paid') {
        handled.current = true;
        setActiveOrder(null);
        await refresh();
        Alert.alert('Berhasil', t('paidSuccess'), [
          { text: 'Buka Library', onPress: () => router.replace('/(tabs)/library') },
        ]);
      } else if (res.status === 'paid_no_stock') {
        handled.current = true;
        Alert.alert(
          'Lagi Diproses',
          'Pesanan kamu sudah masuk dan akun sedang diproses oleh sistem. Silakan cek Library beberapa saat lagi.',
          [{ text: 'Oke', onPress: () => router.replace('/(tabs)/library') }],
        );
      } else if (res.status === 'expired' || res.status === 'failed' || res.status === 'cancelled') {
        handled.current = true;
        Alert.alert('Kedaluwarsa', t('orderExpired'), [
          { text: 'Tutup', onPress: () => router.back() },
        ]);
      } else if (!silent) {
        Alert.alert('Menunggu Pembayaran', 'Pembayaran belum diterima. Scan QRIS lalu coba cek lagi.');
      }
    } catch (e) {
      if (!silent) {
        Alert.alert('Gagal', e instanceof Error ? e.message : 'Gagal mengecek status pembayaran.');
      }
    } finally {
      if (!silent) setChecking(false);
    }
  }

  useEffect(() => {
    if (!order || !token) return;
    const id = setInterval(() => {
      void checkStatus(true);
    }, 5_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.order_code, token]);

  if (!order) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg, padding: 24 }]}>
        <Text style={{ color: c.muted }}>Tidak ada pesanan QRIS aktif.</Text>
      </View>
    );
  }

  const amount = order.provider_amount ?? order.price_snapshot;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={[styles.content, { paddingBottom: Math.max(32, insets.bottom + 24) }]}>
      <View style={styles.card}>
        <Text style={{ color: c.muted, fontSize: 12 }}>{order.order_code}</Text>
        <Text style={{ color: c.text, fontSize: 18, fontWeight: '800', marginTop: 4 }}>
          {order.product_name_snapshot}
          {order.quantity > 1 ? ` ×${order.quantity}` : ''}
        </Text>
        <Text style={{ color: c.primary, fontSize: 28, fontWeight: '900', marginTop: 8 }}>
          {formatIdr(amount)}
        </Text>
        <Text style={{ color: c.warn, fontSize: 13, fontWeight: '700', marginTop: 4 }}>
          Sisa waktu: {formatCountdown(order.expires_at, tick)}
        </Text>

        {order.qris_image ? (
          <View style={styles.qrWrap}>
            <Image source={{ uri: order.qris_image }} style={styles.qr} resizeMode="contain" />
          </View>
        ) : (
          <View style={[styles.qrWrap, { justifyContent: 'center', alignItems: 'center' }]}>
            <Text style={{ color: '#475569', textAlign: 'center', fontSize: 13 }}>
              Gambar QRIS tidak tersedia. Gunakan tombol Buka Link QRIS di bawah.
            </Text>
          </View>
        )}

        <Pressable
          disabled={checking}
          onPress={() => void checkStatus(false)}
          style={({ pressed }) => [styles.whiteBtn, pressed && { transform: [{ scale: 0.97 }] }]}>
          {checking ? (
            <ActivityIndicator color="#101113" />
          ) : (
            <Text style={{ color: '#101113', fontWeight: '800', fontSize: 14 }}>
              {t('checkStatus')}
            </Text>
          )}
        </Pressable>

        {order.qris_url ? (
          <Pressable
            onPress={() => void WebBrowser.openBrowserAsync(order.qris_url!)}
            style={styles.darkBtn}>
            <Text style={{ color: c.text, fontWeight: '600', fontSize: 13 }}>
              {t('openQrisLink')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, paddingBottom: 32 },
  card: {
    padding: 20,
    borderRadius: 28,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
  },
  qrWrap: {
    marginVertical: 18,
    width: 260,
    height: 260,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 12,
  },
  qr: { width: '100%', height: '100%' },
  whiteBtn: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    paddingVertical: 13,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  darkBtn: {
    width: '100%',
    marginTop: 10,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: 'center',
  },
});
