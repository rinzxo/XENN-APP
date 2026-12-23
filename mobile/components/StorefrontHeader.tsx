import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '@/lib/auth';
import { resolveMediaUrl } from '@/lib/config';
import { XENSY_COLORS } from '@/lib/theme';

const logoImg = require('../assets/images/xensyisme-logo.png');

/** Persistent header matching #mainView header with frosted glass blur */
export function StorefrontHeader() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isCompact = width < 430;
  const router = useRouter();
  const { bootstrap } = useAuth();
  const customer = bootstrap?.customer ?? null;
  const avatar = resolveMediaUrl(customer?.icon_url);
  const isPro = Boolean(customer?.reseller.active);

  return (
    <View style={[styles.bar, isCompact && styles.barCompact, { paddingTop: Math.max(12, insets.top + 8) }]}>
      <BlurView intensity={38} tint="dark" style={styles.fill} />
      <LinearGradient
        colors={['rgba(28, 30, 36, 0.78)', 'rgba(16, 17, 19, 0.72)']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.fill}
      />

      <View style={[styles.inner, isCompact && styles.innerCompact]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Beranda Xensyisme"
          hitSlop={6}
          onPress={() => router.navigate('/(tabs)' as never)}
          style={[styles.brandLeft, isCompact && styles.brandLeftCompact]}>
          <View style={[styles.logoFrame, isCompact && styles.logoFrameCompact]}>
            <Image source={logoImg} style={styles.logoImg} />
          </View>
          <View style={styles.brandTextWrap}>
            <View style={styles.brandTitleRow}>
              <Text numberOfLines={1} style={[styles.brandName, isCompact && styles.brandNameCompact]}>
                XENSYISME
              </Text>
              <View style={styles.proBadge}>
                <Text style={styles.proText}>PRO</Text>
              </View>
            </View>
            <Text numberOfLines={1} style={[styles.brandSub, isCompact && styles.brandSubCompact]}>
              Buat App Prem Sepuasnya
            </Text>
          </View>
        </Pressable>

        <View style={styles.rightRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Buka profil akun"
            hitSlop={4}
            onPress={() => router.navigate('/(tabs)/profile' as never)}
            style={({ pressed }) => [
              styles.userPill,
              isCompact && styles.userPillCompact,
              pressed && { opacity: 0.8 },
            ]}>
            {avatar ? (
              <Image source={{ uri: avatar }} style={[styles.avatar, isCompact && styles.avatarCompact]} />
            ) : (
              <View style={[styles.avatarFallback, isCompact && styles.avatarCompact]}>
                <Text style={{ color: XENSY_COLORS.text, fontSize: 10, fontWeight: '800' }}>
                  {(customer?.display_name || 'G').slice(0, 1).toUpperCase()}
                </Text>
              </View>
            )}
            {!isCompact && (
              <Text numberOfLines={1} ellipsizeMode="tail" style={styles.userName}>
                {customer?.display_name || 'Guest'}
              </Text>
            )}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Status langganan"
            hitSlop={4}
            onPress={() => router.navigate('/(tabs)/langganan' as never)}
            style={({ pressed }) => [
              styles.accessBadge,
              isCompact && styles.accessBadgeCompact,
              pressed && { opacity: 0.8 },
            ]}>
            <View
              style={[
                styles.dot,
                { backgroundColor: isPro ? XENSY_COLORS.primary : XENSY_COLORS.muted },
              ]}
            />
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.accessText}>
              {isPro ? (customer?.reseller.plan || 'AKTIF').toUpperCase() : 'TERKUNCI'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.12)',
    overflow: 'hidden',
    zIndex: 30,
  },
  barCompact: { paddingHorizontal: 14 },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  inner: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  innerCompact: { gap: 8 },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1, minWidth: 0 },
  brandLeftCompact: { gap: 8 },
  brandTextWrap: { flexShrink: 1, minWidth: 0 },
  brandTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  logoFrame: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
    flexShrink: 0,
  },
  logoFrameCompact: { width: 34, height: 34, borderRadius: 10 },
  logoImg: { width: '100%', height: '100%' },
  brandName: { color: '#F1F1F2', fontSize: 14, fontWeight: '900', letterSpacing: 1.4, flexShrink: 1 },
  brandNameCompact: { fontSize: 13, letterSpacing: 1.1 },
  proBadge: {
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
    flexShrink: 0,
  },
  proText: { color: '#C4C7CC', fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  brandSub: { color: '#8E939A', fontSize: 11, marginTop: 1 },
  brandSubCompact: { fontSize: 10 },
  rightRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0 },
  userPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    paddingLeft: 6,
    paddingRight: 10,
    minHeight: 36,
    borderRadius: 999,
    maxWidth: 128,
    flexShrink: 1,
    minWidth: 0,
  },
  userPillCompact: {
    width: 36,
    height: 36,
    paddingLeft: 0,
    paddingRight: 0,
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatar: { width: 22, height: 22, borderRadius: 11 },
  avatarCompact: { width: 24, height: 24, borderRadius: 12 },
  avatarFallback: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#202125',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userName: { color: '#F1F1F2', fontSize: 12, fontWeight: '600', maxWidth: 82, flexShrink: 1 },
  accessBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    minHeight: 36,
    maxWidth: 140,
    flexShrink: 1,
    minWidth: 0,
    borderRadius: 999,
  },
  accessBadgeCompact: { paddingHorizontal: 9, maxWidth: 124 },
  dot: { width: 7, height: 7, borderRadius: 4, flexShrink: 0 },
  accessText: { color: '#C4C7CC', fontSize: 10, fontWeight: '700', letterSpacing: 0.4, flexShrink: 1 },
});
