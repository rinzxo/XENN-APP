import { useEffect } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { MailIcon } from './StoreIcons';
import { API_BASE_URL } from '@/lib/config';
import { XENSY_COLORS } from '@/lib/theme';

const logoImg = require('../assets/images/xensyisme-logo.png');

export function OnboardingGate({ onSkip }: { onSkip?: () => void }) {
  const router = useRouter();
  const cardScale = useSharedValue(0.92);
  const cardY = useSharedValue(22);
  const cardOpacity = useSharedValue(0);

  useEffect(() => {
    cardOpacity.value = withTiming(1, { duration: 480, easing: Easing.out(Easing.cubic) });
    cardY.value = withTiming(0, { duration: 480, easing: Easing.out(Easing.cubic) });
    cardScale.value = withSpring(1, { damping: 16, stiffness: 150 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cardAnim = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [{ translateY: cardY.value }, { scale: cardScale.value }],
  }));

  return (
    <View style={styles.root}>
      <Animated.View style={[styles.card, cardAnim]}>
        <View style={styles.brandBlock}>
          <View style={styles.brandRow}>
            <Image source={logoImg} style={styles.logo} />
            <Text style={styles.brandText}>XENSYISME</Text>
            <View style={styles.proBadge}>
              <Text style={styles.proText}>PRO</Text>
            </View>
          </View>
          <Text style={styles.tagline}>Pulsa · Kuota · Top Up Game</Text>
        </View>

        <View style={styles.headingBlock}>
          <Text style={styles.title}>Let&apos;s get started.</Text>
          <Text style={styles.subLight}>Daftar atau masuk pakai email dan kata sandi.</Text>
          <Text style={styles.subMuted}>Riwayat transaksi tersimpan aman di akun kamu.</Text>
        </View>

        <Pressable
          onPress={() => router.push('/auth')}
          style={({ pressed }) => [styles.emailBtn, pressed && { transform: [{ scale: 0.97 }] }]}>
          <MailIcon size={18} color={XENSY_COLORS.primary} strokeWidth={1.9} />
          <Text style={styles.emailBtnText}>Daftar / Masuk dengan Email</Text>
        </Pressable>

        <Text style={styles.hint}>Daftar cepat dengan email dan kata sandi.</Text>

        <Pressable onPress={() => void WebBrowser.openBrowserAsync(`${API_BASE_URL}/privacy`)}>
          <Text style={styles.privacy}>Kebijakan Privasi &amp; Ketentuan Layanan</Text>
        </Pressable>

        {onSkip ? (
          <Pressable onPress={onSkip} style={styles.skipBtn}>
            <Text style={styles.skipText}>Lihat Katalog Dulu →</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: XENSY_COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: XENSY_COLORS.surface,
    borderWidth: 1,
    borderColor: XENSY_COLORS.border,
    borderRadius: 32,
    paddingVertical: 30,
    paddingHorizontal: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.6,
    shadowRadius: 40,
    elevation: 20,
  },
  brandBlock: {
    alignItems: 'center',
    marginBottom: 24,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logo: {
    width: 30,
    height: 30,
    borderRadius: 8,
  },
  brandText: {
    color: XENSY_COLORS.text,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  proBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  proText: {
    color: XENSY_COLORS.silverLight,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  tagline: {
    color: XENSY_COLORS.muted,
    fontSize: 12,
    marginTop: 6,
  },
  headingBlock: {
    marginBottom: 22,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  subLight: {
    color: XENSY_COLORS.silverLight,
    fontSize: 12,
    marginTop: 6,
  },
  subMuted: {
    color: XENSY_COLORS.muted,
    fontSize: 11,
    marginTop: 3,
  },
  emailBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#131314',
    borderWidth: 1,
    borderColor: '#8E918F',
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  emailBtnText: {
    color: '#E3E3E3',
    fontSize: 14,
    fontWeight: '500',
  },
  hint: {
    textAlign: 'center',
    color: XENSY_COLORS.muted,
    fontSize: 11,
    marginBottom: 18,
  },
  privacy: {
    textAlign: 'center',
    color: XENSY_COLORS.muted,
    fontSize: 11,
    textDecorationLine: 'underline',
  },
  skipBtn: {
    marginTop: 18,
    alignItems: 'center',
    paddingVertical: 6,
  },
  skipText: {
    color: XENSY_COLORS.primary,
    fontSize: 12,
    fontWeight: '600',
  },
});

