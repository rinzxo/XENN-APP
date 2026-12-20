import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useThemeColors } from '@/lib/theme';

const RATIOS = [
  { id: 'square', label: '1:1 Persegi' },
  { id: 'portrait', label: '3:4 Potret' },
  { id: 'landscape', label: '4:3 Lanskap' },
] as const;

export default function ToolAiImageScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const [prompt, setPrompt] = useState('');
  const [ratio, setRatio] = useState<'square' | 'portrait' | 'landscape'>('square');
  const [loading, setLoading] = useState(false);
  const [imageUri, setImageUri] = useState<string | null>(null);

  async function generate() {
    if (!token) {
      Alert.alert('Masuk Diperlukan', 'Silakan masuk ke akun terlebih dahulu.');
      return;
    }
    if (!prompt.trim()) {
      Alert.alert('Prompt Kosong', 'Tulis deskripsi gambar yang ingin dibuat.');
      return;
    }
    setLoading(true);
    setImageUri(null);
    try {
      const dataUri = await api.aiImage(prompt.trim(), ratio, token);
      setImageUri(dataUri);
    } catch (e) {
      Alert.alert('Gagal', e instanceof Error ? e.message : 'Gagal membuat gambar AI.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={[styles.content, { paddingBottom: Math.max(32, insets.bottom + 24) }]}>
      <Text style={styles.desc}>
        Masukkan deskripsi gambar yang kamu inginkan. Hasil gambar tidak disimpan di server.
      </Text>

      <TextInput
        value={prompt}
        onChangeText={setPrompt}
        placeholder="Contoh: Poster promo aplikasi premium bergaya cyberpunk gelap neon hijau..."
        placeholderTextColor="#777A80"
        multiline
        style={styles.textarea}
      />

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {RATIOS.map((r) => (
          <Pressable
            key={r.id}
            onPress={() => setRatio(r.id)}
            style={[styles.chip, ratio === r.id && styles.chipOn]}>
            <Text style={{ color: '#F1F1F2', fontSize: 12, fontWeight: '700' }}>{r.label}</Text>
          </Pressable>
        ))}
      </View>

      <Pressable disabled={loading} onPress={generate} style={styles.whiteBtn}>
        {loading ? (
          <ActivityIndicator color="#101113" />
        ) : (
          <Text style={styles.whiteBtnText}>Generate Gambar</Text>
        )}
      </Pressable>

      {imageUri ? (
        <View style={styles.resultBox}>
          <Image
            source={{ uri: imageUri }}
            style={styles.resultImg}
            resizeMode="contain"
          />
          <Text style={{ color: '#8A9395', fontSize: 11, textAlign: 'center' }}>
            Ambil screenshot atau simpan gambar sebelum menutup halaman ini.
          </Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14, width: '100%', maxWidth: 720, alignSelf: 'center' },
  desc: { color: '#8A9395', fontSize: 13, lineHeight: 19 },
  textarea: {
    minHeight: 110,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 14,
    padding: 13,
    color: '#F1F1F2',
    fontSize: 13,
    textAlignVertical: 'top',
  },
  chip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
  },
  chipOn: { borderColor: '#3DBE9A', backgroundColor: 'rgba(61,190,154,0.12)' },
  whiteBtn: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  whiteBtnText: { color: '#101113', fontWeight: '800', fontSize: 14 },
  resultBox: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 16,
    padding: 12,
    gap: 8,
  },
  resultImg: { width: '100%', height: 340, borderRadius: 10, backgroundColor: '#101113' },
});
