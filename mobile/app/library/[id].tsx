import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, LibraryDetail } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';

export default function LibraryDetailScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { token } = useAuth();
  const params = useLocalSearchParams<{
    id: string;
    name?: string;
    quantity?: string;
    orderCode?: string;
  }>();

  const [detail, setDetail] = useState<LibraryDetail | null>(null);
  const [bulkTxt, setBulkTxt] = useState<{ filename: string; content: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  const quantity = Number(params.quantity || '1');

  useEffect(() => {
    if (!token || !params.id) return;
    let active = true;
    setLoading(true);
    setErr('');

    (async () => {
      try {
        if (quantity > 1) {
          const dl = await api.libraryDownload(params.id, token);
          if (active) setBulkTxt({ filename: dl.filename, content: dl.content });
        } else {
          const res = await api.libraryDetail(params.id, token);
          if (active) setDetail(res.detail);
        }
      } catch (e) {
        if (active) setErr(e instanceof Error ? e.message : 'Gagal memuat detail.');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [params.id, quantity, token]);

  async function copy(label: string, value: string) {
    await Clipboard.setStringAsync(value);
    showNotice(label, t('copied'));
  }

  async function shareContent(title: string, content: string) {
    await Share.share({ title, message: content });
  }

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <ActivityIndicator size="large" color={c.primary} />
      </View>
    );
  }

  if (err) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg, padding: 24 }]}>
        <Text style={{ color: c.danger, textAlign: 'center' }}>{err}</Text>
      </View>
    );
  }

  const fields: { label: string; value: string }[] = [];
  if (detail?.kind === 'code' && detail.code) {
    fields.push({ label: 'Kode Akses', value: detail.code });
  } else if (detail?.kind === 'stock') {
    if (detail.email) fields.push({ label: 'Email / Username', value: detail.email });
    if (detail.password) fields.push({ label: 'Password', value: detail.password });
    if (detail.link) fields.push({ label: 'Link', value: detail.link });
    if (detail.cookies) fields.push({ label: 'Cookies', value: detail.cookies });
    if (detail.notes) fields.push({ label: 'Catatan', value: detail.notes });
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={[styles.content, { paddingBottom: Math.max(32, insets.bottom + 24) }]}>
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
        <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>{params.name || 'Detail'}</Text>
        <Text style={{ color: c.muted, fontSize: 12, marginTop: 2 }}>
          {params.orderCode || '-'} {quantity > 1 ? `• ${quantity} item` : ''}
        </Text>
      </View>

      {bulkTxt ? (
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border, gap: 12 }]}>
          <Text style={{ color: c.muted, fontSize: 12 }}>{bulkTxt.filename}</Text>
          <Text selectable style={[styles.mono, { color: c.text, backgroundColor: c.bg }]}>
            {bulkTxt.content}
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              onPress={() => void copy('Semua Akun', bulkTxt.content)}
              style={[styles.btn, { backgroundColor: c.cardAlt, flex: 1 }]}>
              <Text style={{ color: c.text, fontWeight: '700' }}>Salin Semua</Text>
            </Pressable>
            <Pressable
              onPress={() => void shareContent(bulkTxt.filename, bulkTxt.content)}
              style={[styles.btn, { backgroundColor: c.primary, flex: 1 }]}>
              <Text style={{ color: '#fff', fontWeight: '700' }}>{t('shareTxt')}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        fields.map((f) => (
          <View key={f.label} style={[styles.card, { backgroundColor: c.card, borderColor: c.border, gap: 8 }]}>
            <View style={styles.rowBetween}>
              <Text style={{ color: c.muted, fontSize: 12, fontWeight: '700' }}>{f.label}</Text>
              <Pressable onPress={() => void copy(f.label, f.value)}>
                <Text style={{ color: c.primary, fontWeight: '700', fontSize: 12 }}>Salin</Text>
              </Pressable>
            </View>
            <Text selectable style={{ color: c.text, fontSize: 14 }}>
              {f.value}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 14, gap: 12, paddingBottom: 32 },
  card: { padding: 14, borderRadius: 14, borderWidth: 1 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mono: { padding: 12, borderRadius: 10, fontFamily: 'SpaceMono', fontSize: 12 },
  btn: { paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
});

