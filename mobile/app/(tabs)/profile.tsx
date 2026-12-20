import { ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import * as ImagePicker from 'expo-image-picker';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { API_BASE_URL, resolveMediaUrl } from '@/lib/config';
import { formatIdr, formatShortDate } from '@/lib/format';
import { openSubscriptionGate } from '@/lib/gate-store';
import { useI18n } from '@/lib/i18n';
import { registerDevicePushToken } from '@/lib/push';
import { useThemeColors } from '@/lib/theme';
import { OnboardingGate } from '@/components/OnboardingGate';
import {
  BellIcon,
  CardIcon,
  CrownIcon,
  GlobeIcon,
  KeyIcon,
  LockIcon,
  LogoutIcon,
  MailIcon,
  PencilIcon,
  PlayRectIcon,
  ReceiptIcon,
  ShieldIcon,
  UsersIcon,
} from '@/components/StoreIcons';

const rinzLogoImg = require('../../assets/images/rinz-group-logo.png');

export default function ProfileScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const { t, lang, setLang } = useI18n();
  const router = useRouter();
  const { token, bootstrap, refresh, logout, sendVerifyEmailOtp, confirmVerifyEmailOtp } = useAuth();
  const customer = bootstrap?.customer ?? null;

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [avatarSheet, setAvatarSheet] = useState(false);
  const [avatarUrlDraft, setAvatarUrlDraft] = useState('');
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [verifyMsg, setVerifyMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [recoveryModal, setRecoveryModal] = useState<string | null>(null);
  const [recoveryCopied, setRecoveryCopied] = useState(false);
  const [logoutModal, setLogoutModal] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pushDone, setPushDone] = useState(false);

  function showNotice(text: string, error = false) {
    setNotice({ text, error });
  }

  if (!customer) {
    return <OnboardingGate />;
  }

  async function saveName() {
    if (!token || !nameDraft.trim()) return;
    setBusy(true);
    try {
      await api.updateProfile(nameDraft.trim(), token);
      await refresh();
      setEditingName(false);
      showNotice('Nama tampilan diperbarui.');
    } catch (e) {
      showNotice(e instanceof Error ? e.message : 'Gagal memperbarui nama.', true);
    } finally {
      setBusy(false);
    }
  }

  async function pickGalleryAvatar() {
    if (!token) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showNotice('Izinkan akses galeri untuk memilih foto profil.', true);
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.72,
      base64: true,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    if (!asset.base64) {
      showNotice('Foto tidak dapat dibaca. Coba pilih foto lain.', true);
      return;
    }
    const mime = asset.mimeType || 'image/jpeg';
    const dataUrl = `data:${mime};base64,${asset.base64}`;
    if (dataUrl.length > 2_750_000) {
      showNotice('Ukuran foto maksimal 2MB.', true);
      return;
    }
    setBusy(true);
    try {
      await api.updateAvatar({ image: dataUrl }, token);
      await refresh();
      setAvatarSheet(false);
      showNotice('Foto profil diperbarui.');
    } catch (e) {
      showNotice(e instanceof Error ? e.message : 'Gagal mengunggah foto profil.', true);
    } finally {
      setBusy(false);
    }
  }

  async function saveAvatarUrl() {
    if (!token) return;
    const url = avatarUrlDraft.trim();
    if (!url.startsWith('https://')) {
      showNotice('Masukkan URL gambar yang diawali https://', true);
      return;
    }
    setBusy(true);
    try {
      await api.updateAvatar({ url }, token);
      await refresh();
      setAvatarSheet(false);
      setAvatarUrlDraft('');
      showNotice('Foto profil diperbarui.');
    } catch (e) {
      showNotice(e instanceof Error ? e.message : 'Gagal memperbarui foto.', true);
    } finally {
      setBusy(false);
    }
  }

  async function handleNewRecovery() {
    if (!token) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.newRecovery(token);
      setRecoveryCopied(false);
      setRecoveryModal(res.recovery_code);
    } catch (e) {
      showNotice(e instanceof Error ? e.message : 'Gagal membuat kode pemulihan.', true);
    } finally {
      setBusy(false);
    }
  }

  async function handleEnablePush() {
    setBusy(true);
    try {
      await registerDevicePushToken(token);
      setPushDone(true);
      showNotice(t('pushEnabled'));
    } catch (e) {
      showNotice(e instanceof Error ? e.message : 'Gagal mendaftarkan notifikasi.', true);
    } finally {
      setBusy(false);
    }
  }

  function confirmLogout() {
    setLogoutModal(true);
  }

  const avatar = resolveMediaUrl(customer.icon_url);
  const subSummary = customer.reseller.active
    ? `${customer.reseller.plan || t('active')}${customer.reseller.expires_at ? ` · s/d ${formatShortDate(customer.reseller.expires_at, lang)}` : ''}`
    : customer.reseller.trial
      ? `${t('trialActive')} (${customer.reseller.trial.remaining}/${customer.reseller.trial.limit})`
      : 'Kelola Langganan & Harga';

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ paddingBottom: 155 }}>
      {/* Cover Banner matching .store-profile-cover */}
      <View style={styles.cover}>
        <Pressable
          onPress={() => {
            setNameDraft(customer.display_name);
            setEditingName((v) => !v);
          }}
          style={styles.editTopBtn}>
          <PencilIcon size={20} color="#F1F1F2" strokeWidth={1.8} />
        </Pressable>
        <View style={styles.notePill}>
          <Text style={styles.noteText}>Xensyisme</Text>
        </View>
      </View>

      {/* Overlapping Avatar & Identity matching .store-profile-identity */}
      <View style={styles.identity}>
        <View style={styles.avatarWrap}>
          {avatar ? (
            <Image source={{ uri: avatar }} style={styles.avatarImg} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={{ color: '#F1F1F2', fontSize: 38, fontWeight: '800' }}>
                {customer.display_name.slice(0, 1).toUpperCase()}
              </Text>
            </View>
          )}
          <Pressable
            onPress={() => {
              setAvatarUrlDraft(customer.icon_url?.startsWith('https://') ? customer.icon_url : '');
              setAvatarSheet(true);
            }}
            style={styles.avatarPlus}>
            <Text style={{ color: '#101113', fontSize: 20, fontWeight: '700', lineHeight: 22 }}>
              +
            </Text>
          </Pressable>
        </View>

        <View style={styles.nameRow}>
          <Text style={styles.nameText}>{customer.display_name}</Text>
          <View style={styles.onlineDot} />
        </View>
        {customer.email ? (
          <View style={{ alignItems: 'center', gap: 6, marginTop: 4 }}>
            <Text style={[styles.emailText, { marginTop: 0 }]}>{customer.email}</Text>
            {customer.email_verified ? (
              <View style={styles.verifiedPill}>
                <Text style={styles.verifiedPillText}>✓ Email Terverifikasi</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {notice ? (
          <Pressable
            onPress={() => setNotice(null)}
            style={[styles.noticeBanner, notice.error && styles.noticeBannerErr]}>
            <Text style={[styles.noticeText, notice.error && { color: '#F87171' }]}>
              {notice.text}
            </Text>
          </Pressable>
        ) : null}

        {editingName ? (
          <View style={styles.editRow}>
            <TextInput
              value={nameDraft}
              onChangeText={setNameDraft}
              style={styles.input}
              placeholder="Nama tampilan"
              placeholderTextColor="#777A80"
            />
            <Pressable disabled={busy} onPress={saveName} style={styles.saveBtn}>
              {busy ? (
                <ActivityIndicator size="small" color="#101113" />
              ) : (
                <Text style={{ color: '#101113', fontWeight: '800', fontSize: 12 }}>Simpan</Text>
              )}
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Clean Flat Menu matching .store-profile-menu */}
      <View style={styles.menu}>
        <MenuRow
          icon={<CrownIcon size={22} color="#8A9395" />}
          title="Langganan"
          subtitle={subSummary}
          onPress={() => router.navigate('/(tabs)/langganan' as never)}
        />
        <MenuRow
          icon={<PlayRectIcon size={22} color="#8A9395" strokeWidth={1.7} />}
          title="Method Eksklusif"
          subtitle={
            customer.reseller.capabilities?.methods
              ? 'Foto & Video Method (Aktif)'
              : 'Khusus langganan 1 Tahun / Lifetime'
          }
          onPress={() => {
            if (!customer.reseller.capabilities?.methods) {
              openSubscriptionGate({
                title: 'Langganan 1 Tahun Diperlukan',
                message:
                  'Fitur Method Eksklusif (Foto & Video) hanya untuk langganan 1 Tahun atau Lifetime. Upgrade sekarang untuk membuka akses.',
                hideTrial: true,
              });
              return;
            }
            router.navigate('/(tabs)/methods' as never);
          }}
        />
        {customer.email && !customer.email_verified ? (
          <>
            <MenuRow
              icon={<MailIcon size={22} color="#8A9395" />}
              title="Verifikasi Email"
              subtitle={
                verifyingEmail
                  ? 'Ketuk lagi untuk kirim ulang kode OTP'
                  : 'Wajib untuk klaim trial, tarik komisi & API Key'
              }
              onPress={async () => {
                setBusy(true);
                setVerifyMsg(null);
                try {
                  await sendVerifyEmailOtp(customer.email!);
                  setVerifyingEmail(true);
                  setVerifyMsg({
                    text: `Kode OTP dikirim ke ${customer.email}. Cek Inbox atau folder Spam.`,
                  });
                } catch (e) {
                  setVerifyingEmail(true);
                  setVerifyMsg({
                    text: e instanceof Error ? e.message : 'Gagal mengirim kode OTP.',
                    error: true,
                  });
                } finally {
                  setBusy(false);
                }
              }}
            />
            {verifyingEmail ? (
              <View style={styles.verifyBox}>
                {verifyMsg ? (
                  <Text
                    style={{
                      color: verifyMsg.error ? '#F87171' : '#3DBE9A',
                      fontSize: 12,
                      lineHeight: 17,
                    }}>
                    {verifyMsg.text}
                  </Text>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    value={otpCode}
                    onChangeText={(v) => setOtpCode(v.replace(/\D/g, ''))}
                    keyboardType="number-pad"
                    maxLength={8}
                    style={styles.input}
                    placeholder="Masukkan kode OTP"
                    placeholderTextColor="#777A80"
                  />
                  <Pressable
                    disabled={busy || !otpCode.trim()}
                    onPress={async () => {
                      if (!otpCode.trim()) return;
                      setBusy(true);
                      setVerifyMsg(null);
                      try {
                        await confirmVerifyEmailOtp(customer.email!, otpCode.trim());
                        setVerifyingEmail(false);
                        setOtpCode('');
                        showNotice('✓ Email kamu sekarang terverifikasi!');
                      } catch (e) {
                        setVerifyMsg({
                          text:
                            e instanceof Error
                              ? e.message
                              : 'Kode verifikasi salah atau kedaluwarsa.',
                          error: true,
                        });
                      } finally {
                        setBusy(false);
                      }
                    }}
                    style={[styles.saveBtn, (busy || !otpCode.trim()) && { opacity: 0.6 }]}>
                    {busy ? (
                      <ActivityIndicator size="small" color="#101113" />
                    ) : (
                      <Text style={{ color: '#101113', fontWeight: '800', fontSize: 12 }}>
                        Verifikasi
                      </Text>
                    )}
                  </Pressable>
                </View>
              </View>
            ) : null}
          </>
        ) : null}
        <MenuRow
          icon={<CardIcon size={22} color="#8A9395" strokeWidth={1.7} />}
          title="Saldo Anda"
          subtitle={`${formatIdr(customer.balance)} · Isi Saldo QRIS`}
          onPress={() => router.navigate('/(tabs)/wallet' as never)}
        />
        <MenuRow
          icon={<ReceiptIcon size={22} color="#8A9395" />}
          title="Riwayat Transaksi"
          subtitle="Riwayat top up pulsa, game, PPOB & Jaspay"
          onPress={() =>
            router.navigate({ pathname: '/(tabs)/ppob', params: { tab: 'history' } } as never)
          }
        />
        <MenuRow
          icon={<UsersIcon size={22} color="#8A9395" />}
          title="Referral"
          subtitle="Undang teman, komisi & penarikan"
          onPress={() => router.navigate('/(tabs)/referral' as never)}
        />
        <MenuRow
          icon={<GlobeIcon size={22} color="#8A9395" />}
          title="Bahasa / Language"
          subtitle={lang === 'id' ? 'Indonesia (tap untuk English)' : 'English (tap for Indonesia)'}
          onPress={() => setLang(lang === 'id' ? 'en' : 'id')}
        />
        <MenuRow
          icon={<BellIcon size={22} color="#8A9395" />}
          title="Notifikasi HP"
          subtitle={pushDone ? t('pushEnabled') : 'Dapat notifikasi restock di HP'}
          onPress={() => void handleEnablePush()}
        />
        <MenuRow
          icon={<KeyIcon size={22} color="#8A9395" />}
          title="Kode Pemulihan"
          subtitle="Buat kode untuk pindah perangkat"
          onPress={() => void handleNewRecovery()}
        />
        <MenuRow
          icon={<LockIcon size={22} color="#8A9395" />}
          title="Privasi & Akun"
          subtitle="Informasi dan keamanan akun"
          onPress={() => setShowInfo((v) => !v)}
        />

        {showInfo ? (
          <View style={styles.infoBox}>
            <InfoLine label="Status" value={customer.reseller.active ? 'Aktif' : 'Free'} />
            <InfoLine label="Login" value={customer.email ? 'Email' : 'Tamu'} />
            <InfoLine label="Library" value={`${customer.library.length} item`} />
            <InfoLine label="Bergabung" value={formatShortDate(customer.joined_at, lang)} />
            <Pressable
              onPress={() => {
                void Clipboard.setStringAsync(customer.customer_id);
                showNotice('ID User disalin ke clipboard.');
              }}>
              <InfoLine label="ID User" value={customer.customer_id} />
            </Pressable>
          </View>
        ) : null}

        <MenuRow
          icon={<ShieldIcon size={22} color="#8A9395" />}
          title="Kebijakan Privasi & Ketentuan"
          subtitle="Privasi data & penghapusan akun"
          onPress={() => void WebBrowser.openBrowserAsync(`${API_BASE_URL}/privacy`)}
        />
        <MenuRow
          icon={<PlayRectIcon size={22} color="#8A9395" />}
          title="Tentang Aplikasi"
          subtitle={`Versi ${Constants.expoConfig?.version ?? '1.0.0'} · RINZ GROUP`}
          onPress={() => setShowAbout((v) => !v)}
        />

        {showAbout ? (
          <View style={styles.aboutCard}>
            <InfoLine label="Aplikasi" value="Xensyisme" />
            <InfoLine label="Versi" value={Constants.expoConfig?.version ?? '1.0.0'} />
            <View style={styles.aboutDevRow}>
              <View style={styles.aboutRinzBadge}>
                <Image source={rinzLogoImg} style={styles.aboutRinzLogo} resizeMode="contain" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.aboutRinzName}>RINZ GROUP</Text>
                <Text style={styles.aboutRinzRole}>Developer Aplikasi</Text>
              </View>
            </View>
          </View>
        ) : null}

        <MenuRow
          icon={<LogoutIcon size={22} color="#F87171" />}
          title={t('logout')}
          danger
          onPress={confirmLogout}
        />
      </View>

      {busy ? <ActivityIndicator color="#FFFFFF" style={{ marginTop: 12 }} /> : null}
      <Text style={styles.footer}>Xensyisme · Developed by RINZ GROUP</Text>

      {/* Recovery Code Modal (cross-platform: Web, Android, iOS) */}
      <Modal
        visible={Boolean(recoveryModal)}
        transparent
        animationType="fade"
        onRequestClose={() => setRecoveryModal(null)}>
        <View style={styles.centerBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '800' }}>
              Kode Pemulihan Baru
            </Text>
            <Text style={{ color: '#9DA2A8', fontSize: 12, lineHeight: 18 }}>
              Simpan kode ini baik-baik untuk memulihkan akun di perangkat lain. Kode lama otomatis
              tidak berlaku lagi.
            </Text>
            <View style={styles.codeBox}>
              <Text selectable style={styles.codeBoxText}>
                {recoveryModal}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                onPress={async () => {
                  if (!recoveryModal) return;
                  await Clipboard.setStringAsync(recoveryModal);
                  setRecoveryCopied(true);
                }}
                style={[styles.accentBtn, { flex: 1, marginTop: 0 }]}>
                <Text style={styles.accentBtnText}>
                  {recoveryCopied ? '✓ Tersalin!' : 'Salin Kode'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setRecoveryModal(null)}
                style={styles.cancelDialogBtn}>
                <Text style={{ color: '#E6E7EA', fontWeight: '700', fontSize: 13 }}>Tutup</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Logout Confirmation Modal (cross-platform: Web, Android, iOS) */}
      <Modal
        visible={logoutModal}
        transparent
        animationType="fade"
        onRequestClose={() => setLogoutModal(false)}>
        <View style={styles.centerBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '800' }}>
              {t('logout')}
            </Text>
            <Text style={{ color: '#9DA2A8', fontSize: 13 }}>
              Keluar dari sesi perangkat ini?
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
              <Pressable
                onPress={() => setLogoutModal(false)}
                style={[styles.cancelDialogBtn, { flex: 1 }]}>
                <Text style={{ color: '#E6E7EA', fontWeight: '700', fontSize: 13 }}>Batal</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setLogoutModal(false);
                  void logout();
                }}
                style={styles.dangerDialogBtn}>
                <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>
                  {t('logout')}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Avatar Picker Sheet matching #avatarSheet */}
      <Modal
        visible={avatarSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setAvatarSheet(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setAvatarSheet(false)} />
          <View style={[styles.modalSheet, { paddingBottom: Math.max(28, insets.bottom + 20) }]}>
            <View style={styles.sheetHandle} />
            <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>Foto Profil</Text>
            <Text style={{ color: '#8A9395', fontSize: 12, marginTop: 4 }}>
              Pakai gambar apa saja dari galeri (maks 2MB) atau tempel link gambar.
            </Text>

            <Pressable
              disabled={busy}
              onPress={() => void pickGalleryAvatar()}
              style={[styles.accentBtn, busy && { opacity: 0.7 }]}>
              {busy ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <ActivityIndicator size="small" color="#101113" />
                  <Text style={styles.accentBtnText}>Mengunggah foto profil...</Text>
                </View>
              ) : (
                <Text style={styles.accentBtnText}>Pilih dari Galeri</Text>
              )}
            </Pressable>

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <TextInput
                value={avatarUrlDraft}
                onChangeText={setAvatarUrlDraft}
                placeholder="https://link-gambar.jpg"
                placeholderTextColor="#777A80"
                autoCapitalize="none"
                editable={!busy}
                style={styles.input}
              />
              <Pressable disabled={busy} onPress={() => void saveAvatarUrl()} style={styles.saveBtn}>
                {busy ? (
                  <ActivityIndicator size="small" color="#101113" />
                ) : (
                  <Text style={{ color: '#101113', fontWeight: '800', fontSize: 12 }}>Pakai</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function MenuRow({
  icon,
  title,
  subtitle,
  danger,
  onPress,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: '#17181B' }]}>
      {icon}
      <View style={{ flex: 1 }}>
        <Text style={[styles.menuTitle, danger && { color: '#F87171' }]}>{title}</Text>
        {subtitle ? <Text style={styles.menuSub}>{subtitle}</Text> : null}
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={{ color: '#F1F1F2', fontSize: 12, fontWeight: '600' }}>{label}</Text>
      <Text style={{ color: '#8A8D93', fontSize: 12 }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    height: 150,
    backgroundColor: '#0B1013',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  editTopBtn: {
    position: 'absolute',
    right: 18,
    top: 16,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notePill: {
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: '#30383B',
    borderRadius: 24,
    paddingHorizontal: 26,
    paddingVertical: 8,
    marginBottom: 18,
  },
  noteText: { color: '#F1F1F2', fontSize: 13, fontWeight: '600' },
  identity: {
    alignItems: 'center',
    marginTop: -56,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  avatarWrap: {
    width: 116,
    height: 116,
    borderRadius: 58,
    borderWidth: 4,
    borderColor: '#465155',
    backgroundColor: '#202125',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: '100%', height: '100%', borderRadius: 54 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarPlus: {
    position: 'absolute',
    right: -2,
    bottom: 0,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F1F2',
    borderWidth: 3,
    borderColor: '#101113',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  nameText: { color: '#F1F1F2', fontSize: 24, fontWeight: '700' },
  onlineDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#3DBE9A' },
  emailText: { color: '#8A9395', fontSize: 13, marginTop: 4 },
  editRow: { flexDirection: 'row', gap: 8, marginTop: 14, width: '100%', maxWidth: 320 },
  input: {
    flex: 1,
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: '#F1F1F2',
    fontSize: 13,
  },
  saveBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    borderRadius: 12,
    justifyContent: 'center',
  },
  accentBtn: {
    backgroundColor: '#3DBE9A',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  accentBtnText: { color: '#101113', fontWeight: '800', fontSize: 13 },
  menu: { paddingHorizontal: 18, maxWidth: 620, width: '100%', alignSelf: 'center' },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    paddingVertical: 16,
    paddingHorizontal: 6,
    borderRadius: 12,
  },
  menuTitle: { color: '#F1F1F2', fontSize: 15, fontWeight: '500' },
  menuSub: { color: '#8A9395', fontSize: 12, marginTop: 3 },
  chevron: { color: '#8A9395', fontSize: 22, lineHeight: 22 },
  infoBox: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 16,
    marginVertical: 6,
    overflow: 'hidden',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  footer: { textAlign: 'center', color: '#777A80', fontSize: 11, marginTop: 20 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: '#17181B',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    padding: 20,
    paddingBottom: 32,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignSelf: 'center',
    marginBottom: 14,
  },
  verifiedPill: {
    backgroundColor: 'rgba(61, 190, 154, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(61, 190, 154, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  verifiedPillText: { color: '#3DBE9A', fontSize: 11, fontWeight: '700' },
  noticeBanner: {
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(61, 190, 154, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(61, 190, 154, 0.32)',
    maxWidth: 360,
    width: '100%',
  },
  noticeBannerErr: {
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    borderColor: 'rgba(248, 113, 113, 0.35)',
  },
  noticeText: { color: '#3DBE9A', fontSize: 12, fontWeight: '600', textAlign: 'center' },
  verifyBox: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 14,
    padding: 12,
    gap: 10,
    marginBottom: 8,
  },
  centerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  dialogCard: {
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
  codeBoxText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  cancelDialogBtn: {
    backgroundColor: '#24262B',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerDialogBtn: {
    flex: 1,
    backgroundColor: '#EF4444',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aboutCard: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 14,
    gap: 10,
    marginBottom: 8,
  },
  aboutDevRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  aboutRinzBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  aboutRinzLogo: {
    width: '100%',
    height: '100%',
  },
  aboutRinzName: {
    color: '#F1F1F2',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  aboutRinzRole: {
    color: '#8A9395',
    fontSize: 11.5,
    marginTop: 2,
  },
});
