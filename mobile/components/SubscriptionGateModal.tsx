import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { closeSubscriptionGate, GatePayload, subscribeGate } from '@/lib/gate-store';
import { WarningTriangleIcon } from './StoreIcons';
import { showNotice } from '@/lib/notify';

const EASE_OUT = Easing.out(Easing.cubic);

/** 1:1 native replica of #resellerWarningModal ("Langganan Diperlukan") with frosted glass */
export function SubscriptionGateModal() {
  const router = useRouter();
  const { token, bootstrap, refresh } = useAuth();
  const customer = bootstrap?.customer ?? null;

  const [payload, setPayload] = useState<GatePayload | null>(null);
  const [claiming, setClaiming] = useState(false);

  const scale = useSharedValue(0.96);
  const opacity = useSharedValue(0);

  useEffect(() => subscribeGate(setPayload), []);

  useEffect(() => {
    if (!payload) return;
    scale.value = 0.96;
    opacity.value = 0;
    scale.value = withTiming(1, { duration: 180, easing: EASE_OUT });
    opacity.value = withTiming(1, { duration: 180, easing: EASE_OUT });
  }, [payload, scale, opacity]);

  const cardAnim = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  if (!payload) return null;

  const resellerStatus = customer?.reseller.status;
  const hasTrial = Boolean(customer?.reseller.trial);
  const trialClaimed = Boolean(customer?.reseller.trial_claimed);
  const trialOffer = bootstrap?.trial_offer ?? null;
  const trialLabel =
    trialOffer?.label ||
    (trialOffer?.hours ? `${trialOffer.hours} Jam` : trialOffer?.days ? `${trialOffer.days} Hari` : '');

  const defaultTitle =
    resellerStatus === 'expired' || resellerStatus === 'revoked'
      ? 'Masa Akses Habis'
      : 'Akses Terkunci';

  const defaultMsg =
    resellerStatus === 'expired' || resellerStatus === 'revoked'
      ? 'Masa akses kamu habis. Silakan berlangganan untuk melanjutkan buat app prem sepuasnya.'
      : trialOffer && !trialClaimed
        ? `Semua fitur terkunci. Klaim Trial ${trialLabel} gratis untuk akses semua fitur, atau langsung berlangganan Lifetime.`
        : 'Semua fitur terkunci. Mulai berlangganan Lifetime untuk buat app prem sepuasnya.';

  const showTrialBtn = !payload.hideTrial && !hasTrial && !trialClaimed && Boolean(trialOffer);

  function goSubscribe() {
    closeSubscriptionGate();
    router.navigate('/(tabs)/langganan' as never);
  }

  async function handleTryTrial() {
    if (!token || !customer) {
      closeSubscriptionGate();
      router.push('/auth');
      return;
    }
    setClaiming(true);
    try {
      const res = await api.claimTrial(token);
      await refresh();
      closeSubscriptionGate();
      const lbl = res.label || (res.hours ? `${res.hours} Jam` : `${res.days} Hari`);
      showNotice('Trial Aktif', `Trial ${lbl} berhasil diklaim! Semua fitur Auto Create sekarang terbuka.`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'EMAIL_NOT_VERIFIED') {
        closeSubscriptionGate();
        showNotice(
          'Verifikasi Email Diperlukan',
          'Verifikasi email kamu di menu Profil terlebih dahulu sebelum klaim Trial.',
          {
            tone: 'error',
            actionLabel: 'Ke Profil',
            onAction: () => router.navigate('/(tabs)/profile' as never),
          },
        );
      } else {
        closeSubscriptionGate();
        router.navigate('/(tabs)/langganan' as never);
      }
    } finally {
      setClaiming(false);
    }
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={closeSubscriptionGate}>
      <Pressable style={styles.backdrop} onPress={closeSubscriptionGate}>
        <Pressable onPress={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 384 }}>
          <Animated.View style={[styles.card, cardAnim]}>
            <LinearGradient
              colors={['rgba(34, 37, 44, 0.92)', 'rgba(21, 22, 26, 0.96)']}
              start={{ x: 0.2, y: 0 }}
              end={{ x: 0.8, y: 1 }}
              style={styles.fill}
            />

            <View style={styles.iconWrap}>
              <WarningTriangleIcon size={22} color="#FBBF24" strokeWidth={2} />
            </View>

            <View style={{ gap: 6, alignItems: 'center' }}>
              <Text style={styles.title}>{payload.title || defaultTitle}</Text>
              <Text style={styles.desc}>{payload.message || defaultMsg}</Text>
            </View>

            <View style={styles.actions}>
              <Pressable
                onPress={goSubscribe}
                style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.88 }]}>
                <Text style={styles.primaryTxt}>Mulai Berlangganan</Text>
              </Pressable>

              {showTrialBtn ? (
                <Pressable
                  disabled={claiming}
                  onPress={handleTryTrial}
                  style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.82 }]}>
                  {claiming ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.secondaryTxt}>
                      {trialLabel ? `Klaim Trial ${trialLabel}` : 'Klaim Trial Gratis'}
                    </Text>
                  )}
                </Pressable>
              ) : null}

              <Pressable onPress={closeSubscriptionGate} style={styles.closeBtn}>
                <Text style={styles.closeTxt}>Tutup</Text>
              </Pressable>
            </View>
          </Animated.View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  card: {
    width: '100%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingVertical: 26,
    alignItems: 'center',
    gap: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowRadius: 32,
    shadowOffset: { width: 0, height: 18 },
    elevation: 20,
  },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: 'rgba(245, 158, 11, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  desc: {
    color: '#8A8D93',
    fontSize: 12.5,
    lineHeight: 19,
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  actions: {
    width: '100%',
    gap: 9,
    marginTop: 4,
  },
  primaryBtn: {
    width: '100%',
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryTxt: {
    color: '#101113',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryBtn: {
    width: '100%',
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryTxt: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  closeBtn: {
    width: '100%',
    paddingVertical: 8,
    alignItems: 'center',
  },
  closeTxt: {
    color: '#8A8D93',
    fontSize: 12.5,
    fontWeight: '500',
  },
});
