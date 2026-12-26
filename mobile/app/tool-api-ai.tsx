import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Copy,
  KeyRound,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react-native';
import { api, AiApiKeyItem, AiCatalogModel, AiQuotaInfo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';

const BASE_URL = 'https://xensyismesupply.web.id/api/v1';

type SnippetLang = 'curl' | 'python' | 'node';

function buildSnippet(lang: SnippetLang, modelId: string): string {
  if (lang === 'curl') {
    return `curl -X POST ${BASE_URL}/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer xensyi-xxxxxxxx" \\
  -d '{"model":"${modelId}","messages":[{"role":"user","content":"Halo"}],"stream":false}'`;
  }
  if (lang === 'python') {
    return `from openai import OpenAI

client = OpenAI(
    base_url="${BASE_URL}",
    api_key="xensyi-xxxxxxxx",
)

res = client.chat.completions.create(
    model="${modelId}",
    messages=[{"role": "user", "content": "Halo"}],
)
print(res.choices[0].message.content)`;
  }
  return `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${BASE_URL}",
  apiKey: "xensyi-xxxxxxxx",
});

const res = await client.chat.completions.create({
  model: "${modelId}",
  messages: [{ role: "user", content: "Halo" }],
});
console.log(res.choices[0].message.content);`;
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Belum dipakai';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  try {
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export default function ToolApiAiScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { token, bootstrap } = useAuth();

  const canAccess = Boolean(bootstrap?.customer?.reseller?.capabilities?.auto_create);

  const [tab, setTab] = useState<'models' | 'access'>('models');
  const [modelsLoading, setModelsLoading] = useState(true);
  const [modelsError, setModelsError] = useState('');
  const [serviceStatus, setServiceStatus] = useState<'online' | 'degraded'>('online');
  const [defaultModel, setDefaultModel] = useState('deepseek-v4.1-flash');
  const [models, setModels] = useState<AiCatalogModel[]>([]);
  const [search, setSearch] = useState('');

  const [keysLoading, setKeysLoading] = useState(false);
  const [keys, setKeys] = useState<AiApiKeyItem[]>([]);
  const [quota, setQuota] = useState<AiQuotaInfo | null>(null);
  const [keyName, setKeyName] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);
  const [newKeyOnce, setNewKeyOnce] = useState<string | null>(null);
  const [accessLang, setAccessLang] = useState<SnippetLang>('curl');

  // Model detail & test chat state
  const [detailModel, setDetailModel] = useState<AiCatalogModel | null>(null);
  const [detailLang, setDetailLang] = useState<SnippetLang>('curl');
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatReply, setChatReply] = useState('');
  const [chatErr, setChatErr] = useState('');

  const loadModels = useCallback(async (forceRefresh = false) => {
    setModelsLoading(true);
    setModelsError('');
    try {
      const res = await api.aiModels(forceRefresh);
      setModels(Array.isArray(res.data) ? res.data : []);
      setServiceStatus(res.service_status === 'online' ? 'online' : 'degraded');
      if (res.default_model) setDefaultModel(res.default_model);
    } catch (e) {
      setModelsError(e instanceof Error ? e.message : 'Gagal memuat daftar model AI.');
    } finally {
      setModelsLoading(false);
    }
  }, []);

  const loadKeys = useCallback(async () => {
    if (!token || !canAccess) return;
    setKeysLoading(true);
    try {
      const res = await api.aiKeysAction<{ ok: true; keys: AiApiKeyItem[]; quota: AiQuotaInfo }>(
        { action: 'list' },
        token,
      );
      setKeys(Array.isArray(res.keys) ? res.keys : []);
      setQuota(res.quota ?? null);
    } catch {
      // keep existing state
    } finally {
      setKeysLoading(false);
    }
  }, [canAccess, token]);

  useEffect(() => {
    if (canAccess) {
      void loadModels(false);
      void loadKeys();
    } else {
      setModelsLoading(false);
    }
  }, [canAccess, loadModels, loadKeys]);

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) => m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q),
    );
  }, [models, search]);

  async function copy(label: string, val: string) {
    await Clipboard.setStringAsync(val);
    showNotice(label, 'Berhasil disalin!');
  }

  async function createKey() {
    if (!token || keyBusy) return;
    setKeyBusy(true);
    try {
      const res = await api.aiKeysAction<{
        ok: true;
        api_key: string;
        keys: AiApiKeyItem[];
        quota: AiQuotaInfo;
      }>({ action: 'create', ...(keyName.trim() ? { name: keyName.trim() } : {}) }, token);
      setKeys(res.keys);
      setQuota(res.quota);
      setKeyName('');
      setNewKeyOnce(res.api_key);
    } catch (e) {
      showNotice('Gagal', e instanceof Error ? e.message : 'Tidak dapat membuat API key.');
    } finally {
      setKeyBusy(false);
    }
  }

  function confirmRevoke(item: AiApiKeyItem) {
    Alert.alert(
      'Cabut API Key?',
      `Key "${item.name}" (${item.key_prefix}) akan langsung dinonaktifkan dan tidak bisa dipakai lagi.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Cabut',
          style: 'destructive',
          onPress: async () => {
            if (!token) return;
            setKeyBusy(true);
            try {
              const res = await api.aiKeysAction<{ ok: true; keys: AiApiKeyItem[]; quota: AiQuotaInfo }>(
                { action: 'revoke', id: item.id },
                token,
              );
              setKeys(res.keys);
              setQuota(res.quota);
              showNotice('Berhasil', 'API key telah dicabut.');
            } catch (e) {
              showNotice('Gagal', e instanceof Error ? e.message : 'Gagal mencabut API key.');
            } finally {
              setKeyBusy(false);
            }
          },
        },
      ],
    );
  }

  function confirmRegenerate(item: AiApiKeyItem) {
    Alert.alert(
      'Buat Ulang API Key?',
      `Key lama "${item.name}" (${item.key_prefix}) akan langsung mati dan diganti key baru.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Buat Ulang',
          onPress: async () => {
            if (!token) return;
            setKeyBusy(true);
            try {
              const res = await api.aiKeysAction<{
                ok: true;
                api_key: string;
                keys: AiApiKeyItem[];
                quota: AiQuotaInfo;
              }>({ action: 'regenerate', id: item.id }, token);
              setKeys(res.keys);
              setQuota(res.quota);
              setNewKeyOnce(res.api_key);
            } catch (e) {
              showNotice('Gagal', e instanceof Error ? e.message : 'Gagal membuat ulang API key.');
            } finally {
              setKeyBusy(false);
            }
          },
        },
      ],
    );
  }

  async function runTestChat() {
    if (!token || !detailModel || !chatInput.trim() || chatSending) return;
    setChatSending(true);
    setChatErr('');
    setChatReply('');
    try {
      const res = await api.aiKeysAction<{ ok: true; answer: string; quota?: AiQuotaInfo }>(
        { action: 'test_chat', model: detailModel.id, message: chatInput.trim() },
        token,
      );
      setChatReply(res.answer || '(Model tidak mengembalikan teks)');
      if (res.quota) setQuota(res.quota);
    } catch (e) {
      setChatErr(e instanceof Error ? e.message : 'Gagal mengetes model.');
    } finally {
      setChatSending(false);
    }
  }

  if (!canAccess) {
    return (
      <View style={[styles.lockWrap, { backgroundColor: c.bg }]}>
        <Stack.Screen options={{ title: 'API AI' }} />
        <View style={[styles.lockCard, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={[styles.lockTitle, { color: c.text }]}>Langganan Diperlukan</Text>
          <Text style={[styles.lockDesc, { color: c.muted }]}>
            Akses API AI Xensyisme dikunci khusus member berlangganan atau Trial aktif.
          </Text>
          <Pressable
            onPress={() => router.navigate('/(tabs)/langganan' as never)}
            style={styles.whiteBtn}>
            <Text style={styles.whiteBtnText}>Lihat Paket Langganan</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const activeKeyCount = keys.filter((k) => k.is_active).length;

  return (
    <View style={[styles.container, { backgroundColor: c.bg }]}>
      <Stack.Screen options={{ title: 'API AI' }} />

      {/* Top Segmented Tabs */}
      <View style={[styles.tabBar, { borderBottomColor: c.border }]}>
        <Pressable
          onPress={() => setTab('models')}
          style={[styles.tabBtn, tab === 'models' && styles.tabBtnActive]}>
          <Text style={[styles.tabText, tab === 'models' && styles.tabTextActive]}>Model AI</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setTab('access');
            void loadKeys();
          }}
          style={[styles.tabBtn, tab === 'access' && styles.tabBtnActive]}>
          <Text style={[styles.tabText, tab === 'access' && styles.tabTextActive]}>
            Akses &amp; API Key
          </Text>
        </Pressable>
      </View>

      {tab === 'models' ? (
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 24) + 24 }]}
          refreshControl={
            <RefreshControl
              refreshing={modelsLoading}
              onRefresh={() => void loadModels(true)}
              tintColor="#3DBE9A"
            />
          }>
          {/* Header */}
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.h1, { color: c.text }]}>Model AI</Text>
                <Text style={[styles.muted, { color: c.muted }]}>
                  {modelsLoading ? 'Memuat model...' : `${models.length} model tersedia`}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View
                  style={[
                    styles.statusPill,
                    serviceStatus === 'online' ? styles.statusOnline : styles.statusDegraded,
                  ]}>
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: serviceStatus === 'online' ? '#3DBE9A' : '#F59E0B' },
                    ]}
                  />
                  <Text
                    style={{
                      color: serviceStatus === 'online' ? '#3DBE9A' : '#FBBF24',
                      fontSize: 11,
                      fontWeight: '800',
                    }}>
                    {serviceStatus === 'online' ? 'Online' : 'Gangguan'}
                  </Text>
                </View>
                <Pressable
                  onPress={() => void loadModels(true)}
                  disabled={modelsLoading}
                  style={[styles.iconBtn, { borderColor: c.border }]}>
                  <RefreshCw size={15} color={c.text} />
                </Pressable>
              </View>
            </View>

            <View style={[styles.searchBox, { backgroundColor: c.bg, borderColor: c.border }]}>
              <Search size={15} color={c.muted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Cari nama atau ID model..."
                placeholderTextColor="#6E7278"
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.searchInput, { color: c.text }]}
              />
              {search ? (
                <Pressable onPress={() => setSearch('')}>
                  <X size={15} color={c.muted} />
                </Pressable>
              ) : null}
            </View>

            {serviceStatus === 'degraded' && !modelsLoading ? (
              <View style={styles.warnBox}>
                <ShieldAlert size={15} color="#FBBF24" />
                <Text style={styles.warnText}>
                  Layanan AI sedang mengalami gangguan sementara. Menampilkan daftar cadangan dari server Xensyisme.
                </Text>
              </View>
            ) : null}
          </View>

          {/* States: Loading skeleton / Error / Empty / Not found / Cards */}
          {modelsLoading && models.length === 0 ? (
            <View style={{ gap: 10 }}>
              {[1, 2, 3, 4].map((n) => (
                <View
                  key={n}
                  style={[styles.skeletonCard, { backgroundColor: c.surface, borderColor: c.border }]}>
                  <View style={styles.skeletonLineWide} />
                  <View style={styles.skeletonLineMid} />
                  <View style={styles.skeletonBtnRow}>
                    <View style={styles.skeletonBtn} />
                    <View style={styles.skeletonBtn} />
                  </View>
                </View>
              ))}
            </View>
          ) : modelsError && models.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Text style={[styles.emptyTitle, { color: c.text }]}>Gagal memuat daftar model</Text>
              <Text style={[styles.emptyDesc, { color: c.muted }]}>{modelsError}</Text>
              <Pressable onPress={() => void loadModels(true)} style={[styles.whiteBtn, { marginTop: 8, paddingHorizontal: 20 }]}>
                <Text style={styles.whiteBtnText}>Coba lagi</Text>
              </Pressable>
            </View>
          ) : models.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Text style={[styles.emptyTitle, { color: c.text }]}>Belum ada model tersedia</Text>
            </View>
          ) : filteredModels.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Text style={[styles.emptyTitle, { color: c.text }]}>Model tidak ditemukan</Text>
              <Text style={[styles.emptyDesc, { color: c.muted }]}>
                Coba kata kunci pencarian yang lain.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {filteredModels.map((m) => (
                <Pressable
                  key={m.id}
                  onPress={() => {
                    setDetailModel(m);
                    setChatReply('');
                    setChatErr('');
                    setChatInput('');
                  }}
                  style={({ pressed }) => [
                    styles.modelCard,
                    { backgroundColor: c.surface, borderColor: c.border },
                    pressed && { opacity: 0.9 },
                  ]}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text style={[styles.modelName, { color: c.text }]}>{m.name}</Text>
                        {m.is_default ? (
                          <View style={styles.defaultBadge}>
                            <Text style={styles.defaultBadgeText}>Default</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text selectable style={[styles.modelId, { color: c.muted }]}>
                        {m.id}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.availBadge,
                        m.available ? styles.availYes : styles.availNo,
                      ]}>
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: '800',
                          color: m.available ? '#3DBE9A' : '#FCA5A5',
                        }}>
                        {m.available ? 'Tersedia' : 'Tidak tersedia'}
                      </Text>
                    </View>
                  </View>

                  {m.description ? (
                    <Text style={[styles.modelDesc, { color: c.muted }]}>{m.description}</Text>
                  ) : null}

                  <View style={styles.cardActions}>
                    <Pressable
                      onPress={() => void copy('ID Model', m.id)}
                      style={[styles.outlineBtn, { borderColor: c.border }]}>
                      <Copy size={13} color={c.text} />
                      <Text style={[styles.outlineBtnText, { color: c.text }]}>Salin ID</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setDetailModel(m);
                        setChatReply('');
                        setChatErr('');
                        setChatInput('');
                      }}
                      style={styles.testBtn}>
                      <MessageSquare size={13} color="#101113" />
                      <Text style={styles.testBtnText}>Tes</Text>
                    </Pressable>
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 24) + 24 }]}
          refreshControl={
            <RefreshControl refreshing={keysLoading} onRefresh={() => void loadKeys()} tintColor="#3DBE9A" />
          }>
          {/* Intro + Base URL */}
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={[styles.h2, { color: c.text }]}>Cara Pakai API AI Xensyisme</Text>
            <Text style={[styles.muted, { color: c.muted, lineHeight: 18 }]}>
              Buat API key pribadi di bawah, lalu salin Base URL dan key ke terminal, bot Telegram, atau kode Python/Node.js kamu (format kompatibel OpenAI).
            </Text>

            <View style={[styles.codeRow, { backgroundColor: c.bg, borderColor: c.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#3DBE9A', fontSize: 10, fontWeight: '800' }}>BASE URL</Text>
                <Text selectable style={{ color: c.text, fontSize: 12, marginTop: 2 }}>
                  {BASE_URL}
                </Text>
              </View>
              <Pressable onPress={() => void copy('Base URL', BASE_URL)} style={[styles.iconBtn, { borderColor: c.border }]}>
                <Copy size={14} color={c.text} />
              </Pressable>
            </View>

            {quota ? (
              <View style={[styles.quotaBar, { backgroundColor: c.bg, borderColor: c.border }]}>
                <View>
                  <Text style={{ color: c.muted, fontSize: 11 }}>Sisa Kuota Hari Ini (Reset 00:00 WIB)</Text>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '800', marginTop: 2 }}>
                    {quota.remaining_today} / {quota.daily_limit} request
                  </Text>
                </View>
                <Text style={{ color: c.muted, fontSize: 11 }}>
                  Maks {quota.rpm_limit} req/menit
                </Text>
              </View>
            ) : null}
          </View>

          {/* Create API Key */}
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={[styles.h2, { color: c.text }]}>
              API Key Saya ({activeKeyCount}/{quota?.max_keys ?? 5} aktif)
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={keyName}
                onChangeText={setKeyName}
                placeholder="Nama key (opsional, mis. Bot Telegram)"
                placeholderTextColor="#6E7278"
                style={[styles.input, { flex: 1, backgroundColor: c.bg, borderColor: c.border, color: c.text }]}
              />
              <Pressable
                onPress={() => void createKey()}
                disabled={keyBusy}
                style={[styles.whiteBtn, { paddingHorizontal: 14 }, keyBusy && { opacity: 0.5 }]}>
                {keyBusy ? (
                  <ActivityIndicator size="small" color="#101113" />
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Plus size={15} color="#101113" />
                    <Text style={styles.whiteBtnText}>Buat</Text>
                  </View>
                )}
              </Pressable>
            </View>

            {keys.length === 0 ? (
              <Text style={[styles.muted, { color: c.muted, marginTop: 4 }]}>
                Belum ada API key. Tekan tombol Buat untuk membuat key pertama kamu.
              </Text>
            ) : (
              <View style={{ gap: 8, marginTop: 4 }}>
                {keys.map((k) => (
                  <View
                    key={k.id}
                    style={[
                      styles.keyRow,
                      { backgroundColor: c.bg, borderColor: c.border, opacity: k.is_active ? 1 : 0.55 },
                    ]}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <KeyRound size={13} color={k.is_active ? '#3DBE9A' : c.muted} />
                        <Text style={{ color: c.text, fontSize: 13, fontWeight: '700' }}>{k.name}</Text>
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: '800',
                            color: k.is_active ? '#3DBE9A' : '#FCA5A5',
                          }}>
                          {k.is_active ? 'AKTIF' : 'DICABUT'}
                        </Text>
                      </View>
                      <Text style={{ color: c.muted, fontSize: 11 }}>{k.key_prefix}</Text>
                      <Text style={{ color: '#6E7278', fontSize: 10 }}>
                        Hari ini: {k.used_today}x · Terakhir: {formatDate(k.last_used_at)}
                      </Text>
                    </View>
                    {k.is_active ? (
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <Pressable
                          onPress={() => confirmRegenerate(k)}
                          disabled={keyBusy}
                          style={[styles.iconBtn, { borderColor: c.border }]}>
                          <RefreshCw size={14} color={c.text} />
                        </Pressable>
                        <Pressable
                          onPress={() => confirmRevoke(k)}
                          disabled={keyBusy}
                          style={[styles.iconBtn, { borderColor: 'rgba(239,68,68,0.35)' }]}>
                          <Trash2 size={14} color="#FCA5A5" />
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Code Examples */}
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.h2, { color: c.text }]}>Contoh Kode</Text>
              <Pressable
                onPress={() => void copy('Contoh Kode', buildSnippet(accessLang, defaultModel))}
                style={[styles.outlineBtn, { borderColor: c.border, flex: 0, paddingHorizontal: 10 }]}>
                <Copy size={12} color={c.text} />
                <Text style={[styles.outlineBtnText, { color: c.text }]}>Salin</Text>
              </Pressable>
            </View>
            <View style={styles.langRow}>
              {(['curl', 'python', 'node'] as const).map((l) => (
                <Pressable
                  key={l}
                  onPress={() => setAccessLang(l)}
                  style={[styles.langChip, accessLang === l && styles.langChipActive]}>
                  <Text style={[styles.langText, accessLang === l && styles.langTextActive]}>
                    {l === 'curl' ? 'cURL' : l === 'python' ? 'Python' : 'Node.js'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <ScrollView horizontal style={[styles.codeBox, { backgroundColor: c.bg, borderColor: c.border }]}>
              <Text selectable style={styles.codeText}>
                {buildSnippet(accessLang, defaultModel)}
              </Text>
            </ScrollView>
          </View>
        </ScrollView>
      )}

      {/* One-time API Key Reveal Modal */}
      <Modal visible={Boolean(newKeyOnce)} transparent animationType="fade" onRequestClose={() => setNewKeyOnce(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={[styles.h2, { color: c.text }]}>Simpan API Key Kamu Sekarang</Text>
            <Text style={{ color: '#FBBF24', fontSize: 12, lineHeight: 18 }}>
              API key ini hanya ditampilkan SATU KALI. Setelah jendela ini ditutup, key utuh tidak bisa dilihat lagi.
            </Text>
            <View style={[styles.codeRow, { backgroundColor: c.bg, borderColor: c.border }]}>
              <Text selectable style={{ color: '#3DBE9A', fontSize: 12, flex: 1 }}>
                {newKeyOnce}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                onPress={() => {
                  if (newKeyOnce) void copy('API Key', newKeyOnce);
                }}
                style={[styles.whiteBtn, { flex: 1 }]}>
                <Text style={styles.whiteBtnText}>Salin API Key</Text>
              </Pressable>
              <Pressable
                onPress={() => setNewKeyOnce(null)}
                style={[styles.outlineBtn, { borderColor: c.border, flex: 0, paddingHorizontal: 16 }]}>
                <Text style={[styles.outlineBtnText, { color: c.text }]}>Tutup</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Model Detail & Test Chat Modal */}
      <Modal
        visible={Boolean(detailModel)}
        animationType="slide"
        onRequestClose={() => setDetailModel(null)}>
        <View style={[styles.container, { backgroundColor: c.bg, paddingTop: insets.top }]}>
          <View style={[styles.detailHeader, { borderBottomColor: c.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.h2, { color: c.text }]} numberOfLines={1}>
                {detailModel?.name}
              </Text>
              <Text selectable style={{ color: c.muted, fontSize: 11 }}>
                {detailModel?.id}
              </Text>
            </View>
            <Pressable
              onPress={() => setDetailModel(null)}
              style={[styles.iconBtn, { borderColor: c.border }]}>
              <X size={16} color={c.text} />
            </Pressable>
          </View>

          {detailModel ? (
            <ScrollView
              contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 24) + 24 }]}>
              {/* Base URL & ID */}
              <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#3DBE9A', fontSize: 10, fontWeight: '800' }}>BASE URL</Text>
                    <Text selectable style={{ color: c.text, fontSize: 12, marginTop: 2 }}>
                      {BASE_URL}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => void copy('Base URL', BASE_URL)}
                    style={[styles.iconBtn, { borderColor: c.border }]}>
                    <Copy size={14} color={c.text} />
                  </Pressable>
                </View>
                <Pressable
                  onPress={() => void copy('ID Model', detailModel.id)}
                  style={[styles.outlineBtn, { borderColor: c.border }]}>
                  <Copy size={13} color={c.text} />
                  <Text style={[styles.outlineBtnText, { color: c.text }]}>Salin ID: {detailModel.id}</Text>
                </Pressable>
              </View>

              {/* Test Chat Box */}
              <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
                <Text style={[styles.h2, { color: c.text }]}>Tes Chat Langsung</Text>
                {activeKeyCount === 0 ? (
                  <View style={{ gap: 8 }}>
                    <Text style={{ color: c.muted, fontSize: 12 }}>
                      Buat API key dulu di tab Akses &amp; API Key agar bisa mengetes model ini.
                    </Text>
                    <Pressable
                      onPress={() => {
                        setDetailModel(null);
                        setTab('access');
                      }}
                      style={styles.whiteBtn}>
                      <Text style={styles.whiteBtnText}>Buat API Key Sekarang</Text>
                    </Pressable>
                  </View>
                ) : (
                  <>
                    <TextInput
                      value={chatInput}
                      onChangeText={setChatInput}
                      placeholder="Ketik pesan tes untuk model ini..."
                      placeholderTextColor="#6E7278"
                      multiline
                      style={[
                        styles.input,
                        { minHeight: 74, textAlignVertical: 'top', backgroundColor: c.bg, borderColor: c.border, color: c.text },
                      ]}
                    />
                    <Pressable
                      onPress={() => void runTestChat()}
                      disabled={chatSending || !chatInput.trim()}
                      style={[styles.whiteBtn, (chatSending || !chatInput.trim()) && { opacity: 0.5 }]}>
                      {chatSending ? (
                        <ActivityIndicator size="small" color="#101113" />
                      ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Send size={14} color="#101113" />
                          <Text style={styles.whiteBtnText}>Kirim Pesan Tes</Text>
                        </View>
                      )}
                    </Pressable>
                    {chatErr ? <Text style={{ color: '#FCA5A5', fontSize: 12 }}>{chatErr}</Text> : null}
                    {chatReply ? (
                      <View style={[styles.replyBox, { backgroundColor: c.bg, borderColor: c.border }]}>
                        <Text style={{ color: '#3DBE9A', fontSize: 10, fontWeight: '800', marginBottom: 4 }}>
                          JAWABAN MODEL
                        </Text>
                        <Text selectable style={{ color: c.text, fontSize: 13, lineHeight: 20 }}>
                          {chatReply}
                        </Text>
                      </View>
                    ) : null}
                  </>
                )}
              </View>

              {/* Code Snippets for this model */}
              <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.h2, { color: c.text }]}>Contoh Kode</Text>
                  <Pressable
                    onPress={() => void copy('Contoh Kode', buildSnippet(detailLang, detailModel.id))}
                    style={[styles.outlineBtn, { borderColor: c.border, flex: 0, paddingHorizontal: 10 }]}>
                    <Copy size={12} color={c.text} />
                    <Text style={[styles.outlineBtnText, { color: c.text }]}>Salin</Text>
                  </Pressable>
                </View>
                <View style={styles.langRow}>
                  {(['curl', 'python', 'node'] as const).map((l) => (
                    <Pressable
                      key={l}
                      onPress={() => setDetailLang(l)}
                      style={[styles.langChip, detailLang === l && styles.langChipActive]}>
                      <Text style={[styles.langText, detailLang === l && styles.langTextActive]}>
                        {l === 'curl' ? 'cURL' : l === 'python' ? 'Python' : 'Node.js'}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <ScrollView horizontal style={[styles.codeBox, { backgroundColor: c.bg, borderColor: c.border }]}>
                  <Text selectable style={styles.codeText}>
                    {buildSnippet(detailLang, detailModel.id)}
                  </Text>
                </ScrollView>
              </View>
            </ScrollView>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16, gap: 12 },
  tabBar: { flexDirection: 'row', borderBottomWidth: 1, paddingHorizontal: 16, gap: 8, paddingVertical: 10 },
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center', backgroundColor: '#17181B' },
  tabBtnActive: { backgroundColor: '#FFFFFF' },
  tabText: { color: '#9AA0A6', fontSize: 13, fontWeight: '700' },
  tabTextActive: { color: '#101113', fontWeight: '800' },
  card: { padding: 16, borderRadius: 20, borderWidth: 1, gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  h1: { fontSize: 18, fontWeight: '800' },
  h2: { fontSize: 15, fontWeight: '800' },
  muted: { fontSize: 12 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  statusOnline: { backgroundColor: 'rgba(61,190,154,0.16)' },
  statusDegraded: { backgroundColor: 'rgba(245,158,11,0.16)' },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  iconBtn: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 42 },
  searchInput: { flex: 1, fontSize: 13 },
  warnBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12, backgroundColor: 'rgba(245,158,11,0.12)' },
  warnText: { color: '#FDE68A', fontSize: 11, flex: 1, lineHeight: 16 },
  modelCard: { padding: 14, borderRadius: 18, borderWidth: 1, gap: 10 },
  modelName: { fontSize: 14, fontWeight: '800' },
  modelId: { fontSize: 11 },
  modelDesc: { fontSize: 12, lineHeight: 17 },
  defaultBadge: { backgroundColor: 'rgba(61,190,154,0.18)', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  defaultBadgeText: { color: '#3DBE9A', fontSize: 10, fontWeight: '800' },
  availBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  availYes: { backgroundColor: 'rgba(61,190,154,0.14)' },
  availNo: { backgroundColor: 'rgba(239,68,68,0.14)' },
  cardActions: { flexDirection: 'row', gap: 8 },
  outlineBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderRadius: 10, paddingVertical: 9 },
  outlineBtnText: { fontSize: 12, fontWeight: '700' },
  testBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#FFFFFF', borderRadius: 10, paddingVertical: 9 },
  testBtnText: { color: '#101113', fontSize: 12, fontWeight: '800' },
  skeletonCard: { padding: 16, borderRadius: 18, borderWidth: 1, gap: 10 },
  skeletonLineWide: { height: 14, width: '60%', borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.08)' },
  skeletonLineMid: { height: 11, width: '85%', borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.05)' },
  skeletonBtnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  skeletonBtn: { flex: 1, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.06)' },
  emptyCard: { padding: 24, borderRadius: 20, borderWidth: 1, alignItems: 'center', gap: 6 },
  emptyTitle: { fontSize: 14, fontWeight: '800' },
  emptyDesc: { fontSize: 12, textAlign: 'center' },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, borderWidth: 1 },
  quotaBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 12, borderWidth: 1 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 },
  whiteBtn: { backgroundColor: '#FFFFFF', borderRadius: 12, paddingVertical: 11, alignItems: 'center', justifyContent: 'center' },
  whiteBtnText: { color: '#101113', fontSize: 13, fontWeight: '800' },
  keyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, borderWidth: 1 },
  langRow: { flexDirection: 'row', gap: 8 },
  langChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#202125' },
  langChipActive: { backgroundColor: '#FFFFFF' },
  langText: { color: '#9AA0A6', fontSize: 11, fontWeight: '700' },
  langTextActive: { color: '#101113', fontWeight: '800' },
  codeBox: { borderWidth: 1, borderRadius: 12, padding: 12 },
  codeText: { color: '#E2E4E8', fontSize: 11, lineHeight: 17 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.78)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 360, borderRadius: 22, borderWidth: 1, padding: 20, gap: 12 },
  detailHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1 },
  replyBox: { padding: 12, borderRadius: 12, borderWidth: 1 },
  lockWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  lockCard: { width: '100%', padding: 20, borderRadius: 20, borderWidth: 1, gap: 12 },
  lockTitle: { fontSize: 16, fontWeight: '800' },
  lockDesc: { fontSize: 13, lineHeight: 19 },
});
