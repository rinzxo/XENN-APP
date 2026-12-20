import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useThemeColors } from '@/lib/theme';

type NokosCountry = { id: string; name: string };
type NokosMsg = { id: string; from?: string; text?: string; time?: string; codes?: string[] };

export default function ToolFreeNokosScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const { token } = useAuth();

  const [countries, setCountries] = useState<NokosCountry[]>([]);
  const [selectedCountry, setSelectedCountry] = useState<NokosCountry | null>(null);
  const [numbers, setNumbers] = useState<string[]>([]);
  const [selectedNumber, setSelectedNumber] = useState<string>('');
  const [messages, setMessages] = useState<NokosMsg[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadCountries = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.freeNokos<{ countries?: NokosCountry[] }>(
        { action: 'countries' },
        token,
      );
      setCountries(res.countries ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat daftar negara.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadCountries();
  }, [loadCountries]);

  async function pickCountry(country: NokosCountry) {
    if (!token) return;
    setSelectedCountry(country);
    setSelectedNumber('');
    setMessages([]);
    setLoading(true);
    setError('');
    try {
      const res = await api.freeNokos<{ numbers?: string[] }>(
        { action: 'numbers', country: country.id },
        token,
      );
      setNumbers(res.numbers ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat nomor negara ini.');
    } finally {
      setLoading(false);
    }
  }

  async function loadMessages(num: string) {
    if (!token || !selectedCountry) return;
    setSelectedNumber(num);
    setLoading(true);
    setError('');
    try {
      const res = await api.freeNokos<{ messages?: NokosMsg[] }>(
        { action: 'messages', country: selectedCountry.id, number: num },
        token,
      );
      setMessages(res.messages ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat SMS masuk.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={[styles.content, { paddingBottom: Math.max(32, insets.bottom + 24) }]}>
      <Text style={styles.desc}>
        Pilih negara → pilih nomor publik → ketuk Refresh SMS untuk melihat OTP masuk secara
        real-time. Nomor bersifat publik, jangan gunakan untuk akun pribadi/penting.
      </Text>

      {error ? (
        <View style={styles.errBox}>
          <Text style={{ color: '#F87171', fontSize: 12 }}>{error}</Text>
          <Pressable onPress={() => void loadCountries()} style={[styles.darkBtn, { marginTop: 8 }]}>
            <Text style={styles.darkBtnText}>Muat Ulang</Text>
          </Pressable>
        </View>
      ) : null}

      {selectedNumber ? (
        <View style={{ gap: 12 }}>
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={{ color: '#3DBE9A', fontSize: 16, fontWeight: '900' }}>
                +{selectedNumber}
              </Text>
              <Pressable onPress={() => setSelectedNumber('')}>
                <Text style={{ color: '#A7A9AE', fontSize: 12 }}>Ganti Nomor</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={() => {
                  void Clipboard.setStringAsync(`+${selectedNumber}`);
                  Alert.alert('Disalin', 'Nomor disalin ke clipboard.');
                }}
                style={styles.whiteBtn}>
                <Text style={styles.whiteBtnText}>Salin Nomor</Text>
              </Pressable>
              <Pressable onPress={() => void loadMessages(selectedNumber)} style={styles.darkBtn}>
                <Text style={styles.darkBtnText}>Refresh SMS</Text>
              </Pressable>
            </View>
          </View>

          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : messages.length === 0 ? (
            <View style={styles.card}>
              <Text style={{ color: '#8A9395', textAlign: 'center', fontSize: 13 }}>
                Belum ada SMS masuk. Ketuk Refresh SMS beberapa detik lagi.
              </Text>
            </View>
          ) : (
            messages.map((m) => (
              <View key={m.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                    {m.from || 'SMS'}
                  </Text>
                  {m.time ? <Text style={{ color: '#777A80', fontSize: 11 }}>{m.time}</Text> : null}
                </View>
                <Text selectable style={{ color: '#C4C7CC', fontSize: 13, lineHeight: 19 }}>
                  {m.text || ''}
                </Text>
                {m.codes && m.codes.length > 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {m.codes.map((code) => (
                      <Pressable
                        key={code}
                        onPress={() => {
                          void Clipboard.setStringAsync(code);
                          Alert.alert('Disalin', `Kode OTP ${code} disalin.`);
                        }}
                        style={styles.otpPill}>
                        <Text style={{ color: '#3DBE9A', fontSize: 12, fontWeight: '800' }}>
                          OTP: {code} (Salin)
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            ))
          )}
        </View>
      ) : selectedCountry ? (
        <View style={{ gap: 10 }}>
          <View style={styles.rowBetween}>
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>
              Nomor ({selectedCountry.name})
            </Text>
            <Pressable onPress={() => setSelectedCountry(null)}>
              <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>
                ← Ganti Negara
              </Text>
            </Pressable>
          </View>
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : numbers.length === 0 ? (
            <View style={styles.card}>
              <Text style={{ color: '#8A9395', textAlign: 'center', fontSize: 13 }}>
                Tidak ada nomor tersedia untuk negara ini.
              </Text>
            </View>
          ) : (
            numbers.map((numVal) => (
              <Pressable
                key={numVal}
                onPress={() => void loadMessages(numVal)}
                style={styles.card}>
                <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>+{numVal}</Text>
                <Text style={{ color: '#3DBE9A', fontSize: 11 }}>Lihat Inbox SMS →</Text>
              </Pressable>
            ))
          )}
        </View>
      ) : loading ? (
        <ActivityIndicator color="#FFFFFF" style={{ marginTop: 24 }} />
      ) : countries.length === 0 ? (
        <View style={styles.card}>
          <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14, textAlign: 'center' }}>
            Belum ada nomor publik aktif
          </Text>
          <Text style={{ color: '#8A9395', fontSize: 12, textAlign: 'center', lineHeight: 18 }}>
            Penyedia nomor gratis (FreeNumber) saat ini sedang kosong atau belum merilis nomor valid
            baru. Coba muat ulang beberapa saat lagi.
          </Text>
          <Pressable onPress={() => void loadCountries()} style={[styles.darkBtn, { marginTop: 4 }]}>
            <Text style={styles.darkBtnText}>Muat Ulang Daftar Negara</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.grid}>
          {countries.map((ct) => (
            <Pressable key={ct.id} onPress={() => void pickCountry(ct)} style={styles.tile}>
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }} numberOfLines={2}>
                {ct.name}
              </Text>
              <Text style={{ color: '#777A80', fontSize: 11, marginTop: 3 }}>+{ct.id}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, width: '100%', maxWidth: 760, alignSelf: 'center' },
  desc: { color: '#8A9395', fontSize: 13, lineHeight: 19 },
  errBox: { backgroundColor: 'rgba(248,113,113,0.12)', padding: 12, borderRadius: 12 },
  card: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '48%',
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 14,
    padding: 14,
  },
  otpPill: {
    backgroundColor: 'rgba(61,190,154,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(61,190,154,0.35)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  whiteBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  whiteBtnText: { color: '#101113', fontWeight: '800', fontSize: 12 },
  darkBtn: {
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  darkBtnText: { color: '#F1F1F2', fontWeight: '700', fontSize: 12 },
});
