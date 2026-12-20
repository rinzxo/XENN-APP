import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/lib/auth';
import { API_BASE_URL, HAS_SUPABASE_CONFIG } from '@/lib/config';
import { useI18n } from '@/lib/i18n';
import { useThemeColors } from '@/lib/theme';

type Mode = 'signin' | 'signup' | 'guest' | 'recover';
const logoImg = require('../assets/images/xensyisme-logo.png');

export default function AuthScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const router = useRouter();
  const { createGuest, recoverAccount, signInEmail, signUpEmail, verifyEmailOtp } = useAuth();

  const [mode, setMode] = useState<Mode>(HAS_SUPABASE_CONFIG ? 'signin' : 'guest');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [otp, setOtp] = useState('');
  const [refCode, setRefCode] = useState('');
  const [awaitingOtp, setAwaitingOtp] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [recoveryModal, setRecoveryModal] = useState<{ title: string; code: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const tabs: { id: Mode; label: string }[] = [
    { id: 'signin', label: t('signIn') },
    { id: 'signup', label: t('signUp') },
    { id: 'guest', label: t('guest') },
    { id: 'recover', label: t('recover') },
  ];

  const [navW, setNavW] = useState(0);
  const activeIdx = tabs.findIndex((x) => x.id === mode);
  const slotW = navW > 0 ? (navW - 8) / tabs.length : 0;
  const pillX = useSharedValue(4);

  useEffect(() => {
    if (slotW <= 0) return;
    pillX.value = withTiming(4 + activeIdx * slotW, {
      duration: 180,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
  }, [activeIdx, slotW, pillX]);

  const pillAnim = useAnimatedStyle(() => ({ transform: [{ translateX: pillX.value }] }));

  function onNavLayout(e: LayoutChangeEvent) {
    setNavW(e.nativeEvent.layout.width);
  }

  async function submit() {
    setErr('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'guest') {
        if (!displayName.trim()) throw new Error('Masukkan nama tampilan.');
        const res = await createGuest(displayName.trim());
        setCopied(false);
        setRecoveryModal({ title: 'Profil Dibuat', code: res.recoveryCode });
        return;
      }

      if (mode === 'recover') {
        if (!recoveryCode.trim()) throw new Error('Masukkan kode pemulihan.');
        const res = await recoverAccount(recoveryCode.trim());
        setCopied(false);
        setRecoveryModal({ title: 'Akun Dipulihkan', code: res.recoveryCode });
        return;
      }

      if (mode === 'signin') {
        await signInEmail(email, password);
        router.back();
        return;
      }

      if (mode === 'signup') {
        if (awaitingOtp) {
          await verifyEmailOtp(email, otp, refCode);
          router.back();
        } else {
          if (password.length < 8) throw new Error('Kata sandi minimal 8 karakter.');
          if (password !== password2) throw new Error('Konfirmasi kata sandi tidak sama.');
          const cleanRef = refCode.trim().toUpperCase();
          if (cleanRef && !/^XEN[A-F0-9]{8}$/i.test(cleanRef)) {
            throw new Error('Format kode undangan tidak valid (contoh: XEN1234ABCD).');
          }
          const res = await signUpEmail(email, password, cleanRef || undefined);
          if (res.needsVerification) {
            setAwaitingOtp(true);
            setInfo(`Kode verifikasi dikirim ke ${email.trim().toLowerCase()}. Cek Inbox atau folder Spam.`);
          } else {
            router.back();
          }
        }
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Terjadi kesalahan.');
    } finally {
      setBusy(false);
    }
  }

  const cardTitle = awaitingOtp
    ? 'Verifikasi Email'
    : mode === 'signin'
      ? 'Selamat Datang Kembali'
      : mode === 'signup'
        ? 'Buat Akun Baru'
        : mode === 'guest'
          ? 'Masuk sebagai Tamu'
          : 'Pulihkan Akun';

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(32, insets.bottom + 24) }]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.brandHeader}>
          <Image source={logoImg} style={styles.logo} />
          <Text style={styles.brandTitle}>XENSYISME</Text>
        </View>

        <View onLayout={onNavLayout} style={styles.tabRow}>
          {slotW > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[styles.tabPill, { width: slotW }, pillAnim]}
            />
          ) : null}
          {tabs.map((tab) => {
            const active = mode === tab.id;
            return (
              <Pressable
                key={tab.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setMode(tab.id);
                  setErr('');
                  setAwaitingOtp(false);
                }}
                style={styles.tabBtn}>
                <Text style={[styles.tabLabel, active && { color: '#101113' }]}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{cardTitle}</Text>

          {(mode === 'signin' || mode === 'signup') && !HAS_SUPABASE_CONFIG ? (
            <View style={{ gap: 12 }}>
              <Text style={{ color: c.muted, fontSize: 12, lineHeight: 18 }}>
                Isi EXPO_PUBLIC_SUPABASE_URL dan EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY di mobile/.env
                untuk login email langsung di app, atau gunakan tab Tamu / Pulihkan.
              </Text>
              <Pressable
                onPress={() => void WebBrowser.openBrowserAsync(`${API_BASE_URL}/masuk`)}
                style={styles.outlineBtn}>
                <Text style={{ color: c.text, fontWeight: '600', fontSize: 13 }}>
                  Buka Halaman Masuk di Browser
                </Text>
              </Pressable>
            </View>
          ) : null}

          {(mode === 'signin' || mode === 'signup') && HAS_SUPABASE_CONFIG ? (
            <View style={{ gap: 12 }}>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="Email"
                placeholderTextColor={c.muted}
                style={styles.input}
              />
              {!awaitingOtp ? (
                <>
                  <View style={styles.passWrap}>
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPass}
                      placeholder="Kata sandi"
                      placeholderTextColor={c.muted}
                      style={[styles.input, { paddingRight: 72 }]}
                    />
                    <Pressable onPress={() => setShowPass((v) => !v)} style={styles.showPassBtn}>
                      <Text style={{ color: c.primary, fontSize: 12, fontWeight: '600' }}>
                        {showPass ? 'Sembunyi' : 'Lihat'}
                      </Text>
                    </Pressable>
                  </View>
                  {mode === 'signup' ? (
                    <TextInput
                      value={password2}
                      onChangeText={setPassword2}
                      secureTextEntry={!showPass}
                      placeholder="Ulangi kata sandi"
                      placeholderTextColor={c.muted}
                      style={styles.input}
                    />
                  ) : null}
                </>
              ) : (
                <TextInput
                  value={otp}
                  onChangeText={(v) => setOtp(v.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  maxLength={8}
                  placeholder="Kode verifikasi email"
                  placeholderTextColor={c.muted}
                  style={[styles.input, { textAlign: 'center', letterSpacing: 6, fontWeight: '700' }]}
                />
              )}
              {mode === 'signup' ? (
                <View style={{ gap: 4 }}>
                  <TextInput
                    value={refCode}
                    onChangeText={(v) => setRefCode(v.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    autoCapitalize="characters"
                    maxLength={11}
                    placeholder="Kode undangan (opsional)"
                    placeholderTextColor={c.muted}
                    style={[styles.input, { fontFamily: 'SpaceMono' }]}
                  />
                  <Text style={{ color: c.muted, fontSize: 11, paddingHorizontal: 4 }}>
                    Masukkan kode referral saat daftar untuk langsung dapat Saldo Xensyisme Rp800.
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {mode === 'guest' ? (
            <View style={{ gap: 10 }}>
              <Text style={{ color: c.silverLight, fontSize: 12, lineHeight: 18 }}>
                Buat profil instan tanpa email. Kamu akan mendapat kode pemulihan untuk pindah
                perangkat.
              </Text>
              <TextInput
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Nama tampilan (contoh: Budi)"
                placeholderTextColor={c.muted}
                style={styles.input}
              />
            </View>
          ) : null}

          {mode === 'recover' ? (
            <View style={{ gap: 10 }}>
              <Text style={{ color: c.silverLight, fontSize: 12, lineHeight: 18 }}>
                Masukkan kode pemulihan dari perangkat lama kamu.
              </Text>
              <TextInput
                value={recoveryCode}
                onChangeText={setRecoveryCode}
                autoCapitalize="characters"
                placeholder="Kode pemulihan"
                placeholderTextColor={c.muted}
                style={styles.input}
              />
            </View>
          ) : null}

          {info ? (
            <View style={styles.infoBox}>
              <Text style={{ color: '#3DBE9A', fontSize: 12 }}>{info}</Text>
            </View>
          ) : null}

          {err ? (
            <View style={[styles.errBox, { backgroundColor: c.dangerBg }]}>
              <Text style={{ color: c.danger, fontSize: 12 }}>{err}</Text>
            </View>
          ) : null}

          {!((mode === 'signin' || mode === 'signup') && !HAS_SUPABASE_CONFIG) ? (
            <Pressable
              disabled={busy}
              onPress={submit}
              style={({ pressed }) => [
                styles.mintBtn,
                pressed && { transform: [{ scale: 0.98 }] },
              ]}>
              {busy ? (
                <ActivityIndicator color="#101113" />
              ) : (
                <Text style={styles.mintBtnText}>
                  {awaitingOtp
                    ? 'Verifikasi Kode'
                    : mode === 'signin'
                      ? 'Masuk'
                      : mode === 'signup'
                        ? 'Daftar Sekarang'
                        : 'Lanjutkan'}
                </Text>
              )}
            </Pressable>
          ) : null}
        </View>

        <Pressable onPress={() => router.back()} style={{ alignItems: 'center', paddingVertical: 8 }}>
          <Text style={{ color: c.muted, fontSize: 12 }}>Kembali ke toko</Text>
        </Pressable>
      </ScrollView>

      <Modal
        visible={Boolean(recoveryModal)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setRecoveryModal(null);
          router.back();
        }}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '800' }}>
              {recoveryModal?.title}
            </Text>
            <Text style={{ color: '#9DA2A8', fontSize: 12, lineHeight: 18 }}>
              Simpan kode pemulihan baru ini baik-baik untuk masuk dari perangkat lain:
            </Text>
            <View style={styles.codeBox}>
              <Text selectable style={styles.codeText}>
                {recoveryModal?.code}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                onPress={async () => {
                  if (!recoveryModal?.code) return;
                  await Clipboard.setStringAsync(recoveryModal.code);
                  setCopied(true);
                }}
                style={[styles.outlineBtn, { flex: 1 }]}>
                <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                  {copied ? '✓ Tersalin!' : 'Salin Kode'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setRecoveryModal(null);
                  router.back();
                }}
                style={[styles.mintBtn, { flex: 1, marginTop: 0 }]}>
                <Text style={styles.mintBtnText}>Lanjut</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 18, gap: 16, maxWidth: 448, width: '100%', alignSelf: 'center' },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 8,
  },
  logo: { width: 38, height: 38, borderRadius: 11 },
  brandTitle: { color: '#F1F1F2', fontSize: 18, fontWeight: '900', letterSpacing: 3 },
  tabRow: {
    position: 'relative',
    flexDirection: 'row',
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: '#30383B',
    padding: 4,
    borderRadius: 999,
  },
  tabPill: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 0,
    borderRadius: 999,
    backgroundColor: '#3DBE9A',
  },
  tabBtn: { flex: 1, paddingVertical: 9, borderRadius: 999, alignItems: 'center', zIndex: 2 },
  tabLabel: { color: '#777A80', fontWeight: '700', fontSize: 12 },
  card: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: '#30383B',
    borderRadius: 24,
    padding: 22,
    gap: 12,
  },
  cardTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '700', marginBottom: 2 },
  passWrap: { position: 'relative', justifyContent: 'center' },
  showPassBtn: { position: 'absolute', right: 14 },
  input: {
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: '#30383B',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: '#F1F1F2',
  },
  errBox: { padding: 10, borderRadius: 12 },
  infoBox: {
    padding: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(61, 190, 154, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(61, 190, 154, 0.35)',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.80)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 390,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 22,
    padding: 20,
    gap: 12,
  },
  codeBox: {
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(61, 190, 154, 0.45)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  codeText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', letterSpacing: 1.5 },
  mintBtn: {
    marginTop: 4,
    backgroundColor: '#3DBE9A',
    paddingVertical: 13,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mintBtnText: { color: '#101113', fontWeight: '800', fontSize: 14 },
  outlineBtn: {
    backgroundColor: '#131314',
    borderWidth: 1,
    borderColor: '#8E918F',
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: 'center',
  },
});
