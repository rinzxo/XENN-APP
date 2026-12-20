import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/lib/auth';
import { resolveMediaUrl } from '@/lib/config';
import { formatShortDate } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useThemeColors } from '@/lib/theme';
import { OnboardingGate } from '@/components/OnboardingGate';

export default function LibraryScreen() {
  const c = useThemeColors();
  const { lang } = useI18n();
  const router = useRouter();
  const { bootstrap, isLoading, isRefetching, refresh } = useAuth();

  const customer = bootstrap?.customer ?? null;
  const items = customer?.library ?? [];

  if (isLoading && !bootstrap) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <ActivityIndicator size="large" color={c.primary} />
      </View>
    );
  }

  if (!customer) {
    return <OnboardingGate />;
  }

  return (
    <View style={[styles.container, { backgroundColor: c.bg }]}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={refresh} tintColor={c.primary} />
        }
        ListHeaderComponent={
          <View style={{ marginBottom: 14 }}>
            <Text style={styles.title}>MY LIBRARY</Text>
            <Text style={styles.subtitle}>
              Kumpulan aplikasi premium yang sudah kamu beli.
            </Text>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>Library masih kosong</Text>
            <Text style={styles.emptySub}>
              Kamu belum membeli lisensi aplikasi. Jelajahi katalog Home untuk memulai transaksi.
            </Text>
            <Pressable
              onPress={() => router.push('/(tabs)')}
              style={({ pressed }) => [styles.whiteBtn, pressed && { transform: [{ scale: 0.96 }] }]}>
              <Text style={styles.whiteBtnText}>Lihat Katalog</Text>
            </Pressable>
          </View>
        }
        renderItem={({ item }) => {
          const logo = resolveMediaUrl(item.logo);
          const paid = item.status === 'paid';
          return (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/library/[id]',
                  params: {
                    id: item.id,
                    name: item.name,
                    quantity: String(item.quantity),
                    orderCode: item.order_code,
                  },
                })
              }
              style={({ pressed }) => [
                styles.card,
                pressed && { transform: [{ scale: 0.98 }] },
              ]}>
              {logo ? (
                <Image source={{ uri: logo }} style={styles.logo} />
              ) : (
                <View style={styles.logoFallback}>
                  <Text style={{ color: c.silverLight, fontWeight: '800' }}>
                    {item.name.slice(0, 2).toUpperCase()}
                  </Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                  {item.quantity > 1 ? ` ×${item.quantity}` : ''}
                </Text>
                <Text style={styles.meta}>
                  {item.order_code} · {formatShortDate(item.date, lang)}
                </Text>
              </View>
              <View style={[styles.pill, { backgroundColor: paid ? c.successBg : c.warnBg }]}>
                <Text
                  style={{
                    color: paid ? c.success : c.warn,
                    fontSize: 10,
                    fontWeight: '800',
                  }}>
                  {item.status.toUpperCase()}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: {
    padding: 16,
    paddingBottom: 155,
    gap: 10,
    width: '100%',
    maxWidth: 820,
    alignSelf: 'center',
  },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', letterSpacing: 0.3 },
  subtitle: { color: '#777A80', fontSize: 12, marginTop: 3 },
  emptyBox: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  emptySub: { color: '#777A80', fontSize: 12, textAlign: 'center', lineHeight: 18 },
  whiteBtn: {
    marginTop: 10,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  whiteBtnText: { color: '#101113', fontWeight: '800', fontSize: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    gap: 12,
  },
  logo: { width: 44, height: 44, borderRadius: 10 },
  logoFallback: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#202125',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { color: '#F1F1F2', fontSize: 14, fontWeight: '700' },
  meta: { color: '#777A80', fontSize: 11, marginTop: 3 },
  pill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
});
