import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, RefreshCw, Send, X } from 'lucide-react-native';
import { useAuth } from '@/lib/auth';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';

const SMM_ORIGIN = 'https://nftoken.comdev.cyou';

type SmmService = {
  id: number;
  label: string;
  category: string;
  available: boolean;
};

type SmmResult = {
  success: boolean;
  message: string;
  steps: string[];
};

type HistoryItem = {
  id: string;
  serviceLabel: string;
  serviceId: number;
  link: string;
  success: boolean;
  message: string;
};

const clip = (v: unknown, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function validSmmLink(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' && Boolean(u.hostname);
  } catch {
    return false;
  }
}

function readSmmServices(value: unknown): SmmService[] {
  const found = new Map<number, SmmService>();
  function visit(node: unknown, category: string, depth: number) {
    if (!node || typeof node !== 'object' || depth > 5 || found.size >= 300) return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item, category, depth + 1);
      return;
    }
    const row = node as Record<string, unknown>;
    const cat = clip(row.category) || clip(row.platform) || clip(row.categoryName) || category;
    const rawId = row.serviceId ?? row.service_id ?? row.id;
    const id =
      typeof rawId === 'number'
        ? rawId
        : typeof rawId === 'string' && /^\d{1,9}$/.test(rawId)
          ? Number(rawId)
          : NaN;
    const name = clip(row.name) || clip(row.title) || clip(row.serviceName);
    if (Number.isInteger(id) && id > 0 && name && !Array.isArray(row.services)) {
      const status = row.available ?? row.status ?? row.enabled;
      const available =
        status === undefined ||
        status === true ||
        (typeof status === 'string' && /^(available|active|tersedia|on|ok)$/i.test(status));
      const extra = [
        clip(row.quantity !== undefined ? String(row.quantity) : '', 20),
        clip(row.interval ?? row.cooldown ?? row.delay, 30),
      ].filter(Boolean);
      const label = name.toLowerCase().includes(cat.toLowerCase()) || !cat ? name : `${cat} · ${name}`;
      found.set(id, {
        id,
        label:
          extra.length && !name.includes(extra[extra.length - 1]!)
            ? `${label} (${extra.join(' · ')})`
            : label,
        category: cat || 'Lainnya',
        available,
      });
      return;
    }
    const nextCat = clip(row.name) && Array.isArray(row.services) ? clip(row.name) : cat;
    for (const key of ['services', 'data', 'categories', 'items', 'list', 'result']) {
      visit(row[key], nextCat, depth + 1);
    }
  }
  visit(value, '', 0);
  return [...found.values()];
}

function readSmmOrder(body: string): SmmResult {
  const events: Record<string, unknown>[] = [];
  const push = (v: unknown) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) events.push(v as Record<string, unknown>);
  };
  try {
    push(JSON.parse(body));
  } catch {
    for (const block of body.split(/\r?\n\r?\n/)) {
      const payload = block
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n');
      if (!payload || payload === '[DONE]') continue;
      try {
        push(JSON.parse(payload));
      } catch {
        // ignore partial SSE event
      }
    }
  }
  const steps: string[] = [];
  let success: boolean | null = null;
  let message = '';
  for (const e of events) {
    const msg = clip(e.message, 300) || clip(e.error, 300);
    const type = clip(e.type, 30).toLowerCase();
    if (msg && type === 'progress') {
      if (steps[steps.length - 1] !== msg) steps.push(msg);
      continue;
    }
    if (type === 'error' || e.success === false || e.status === false) {
      success = false;
      message = msg || 'Pesanan ditolak layanan.';
    } else if (
      ['success', 'done', 'complete', 'completed', 'result', 'finish'].includes(type) ||
      e.success === true ||
      e.status === true
    ) {
      const inner =
        e.data && typeof e.data === 'object' ? (e.data as Record<string, unknown>) : null;
      if (inner && inner.success === false) {
        success = false;
        message = clip(inner.message, 300) || msg || 'Pesanan ditolak layanan.';
      } else {
        success = true;
        message = msg || clip(inner?.message, 300) || 'Pesanan berhasil dikirim.';
      }
    }
  }
  if (success === null) {
    return {
      success: false,
      message: steps[steps.length - 1]
        ? `Status terakhir: ${steps[steps.length - 1]}`
        : 'Layanan tidak mengembalikan status pesanan.',
      steps: steps.slice(-12),
    };
  }
  return { success, message, steps: steps.slice(-12) };
}

/**
 * SMM V2 — Direct device-to-provider requests so every user uses their own mobile/Wi-Fi IP & cooldown.
 * Never attaches Xensyisme session tokens or cookies to external provider requests.
 */
export default function ToolSmmV2Screen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { bootstrap } = useAuth();

  const canAccess = Boolean(bootstrap?.customer?.reseller?.capabilities?.auto_create);

  const [loading, setLoading] = useState(true);
  const [services, setServices] = useState<SmmService[]>([]);
  const [category, setCategory] = useState('');
  const [serviceId, setServiceId] = useState(0);
  const [link, setLink] = useState('');
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState('');
  const [result, setResult] = useState<SmmResult | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  const loadServices = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 18_000);
      const res = await fetch(`${SMM_ORIGIN}/api/smm/services`, {
        method: 'GET',
        credentials: 'omit',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (res.status === 429) {
        throw new Error('Perangkat kamu sedang kena jeda rate-limit (429). Tunggu sebentar lalu muat ulang.');
      }
      if (!res.ok) {
        throw new Error(`Layanan belum merespons (${res.status}). Coba muat ulang.`);
      }
      const data = await res.json().catch(() => null);
      const list = readSmmServices(data);
      if (!list.length) throw new Error('Daftar layanan sedang kosong.');
      setServices(list);
      const first = list.find((s) => s.available) ?? list[0]!;
      setCategory((prev) => (prev && list.some((s) => s.category === prev) ? prev : first.category));
      setServiceId((prev) => (prev && list.some((s) => s.id === prev) ? prev : first.id));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal memuat layanan SMM V2.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (canAccess) void loadServices();
    else setLoading(false);
  }, [canAccess, loadServices]);

  const categories = useMemo(
    () => [...new Set(services.map((s) => s.category).filter(Boolean))],
    [services],
  );
  const shown = useMemo(
    () => services.filter((s) => !category || s.category === category),
    [services, category],
  );
  const selected = services.find((s) => s.id === serviceId);

  async function submitOrder() {
    if (pending || !selected) return;
    const cleanLink = link.trim();
    if (!validSmmLink(cleanLink)) {
      setErr('Isi link target https:// yang valid.');
      return;
    }
    setPending(true);
    setErr('');
    setResult(null);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 90_000);
      const res = await fetch(`${SMM_ORIGIN}/api/smm/order`, {
        method: 'POST',
        credentials: 'omit',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
        },
        body: JSON.stringify({ serviceId: selected.id, link: cleanLink, stream: true }),
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      const raw = await res.text();
      if (res.status === 429) {
        throw new Error('Sedang cooldown / rate-limit di perangkat kamu (429). Coba lagi beberapa menit lagi.');
      }
      const parsed = readSmmOrder(raw);
      setResult(parsed);
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          serviceLabel: selected.label,
          serviceId: selected.id,
          link: cleanLink,
          success: parsed.success,
          message: parsed.message,
        },
        ...prev.slice(0, 9),
      ]);
      if (parsed.success) {
        showNotice('SMM V2', parsed.message);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal mengirim pesanan SMM V2.');
    } finally {
      setPending(false);
    }
  }

  if (!canAccess) {
    return (
      <View style={[styles.lockWrap, { backgroundColor: c.bg }]}>
        <Stack.Screen options={{ title: 'SMM V2' }} />
        <View style={[styles.lockCard, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={[styles.lockTitle, { color: c.text }]}>Langganan Diperlukan</Text>
          <Text style={[styles.lockDesc, { color: c.muted }]}>
            Fitur SMM V2 hanya tersedia untuk member berlangganan atau Trial aktif.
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

  return (
    <View style={[styles.container, { backgroundColor: c.bg }]}>
      <Stack.Screen options={{ title: 'SMM V2' }} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 24) + 20 }]}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={() => void loadServices()} tintColor="#3DBE9A" />
        }>
        <View style={[styles.hero, { backgroundColor: c.surface, borderColor: c.border }]}>
          <View style={{ flex: 1 }}>
            <View style={styles.titleRow}>
              <Text style={[styles.title, { color: c.text }]}>SMM V2</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>IP PERANGKAT</Text>
              </View>
            </View>
            <Text style={[styles.subtitle, { color: c.muted }]}>
              Suntik gratis TikTok, Instagram, dll. langsung dari perangkat kamu (limit &amp; cooldown masing-masing).
            </Text>
          </View>
          <Pressable
            onPress={() => void loadServices()}
            disabled={loading}
            style={[styles.refreshBtn, { borderColor: c.border }]}>
            <RefreshCw size={15} color={c.text} />
          </Pressable>
        </View>

        {err ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{err}</Text>
          </View>
        ) : null}

        {loading && services.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator color="#3DBE9A" />
            <Text style={[styles.loadingText, { color: c.muted }]}>Memuat daftar layanan...</Text>
          </View>
        ) : services.length > 0 ? (
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            {categories.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
                {categories.map((cat) => {
                  const active = cat === category;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => {
                        setCategory(cat);
                        const next =
                          services.find((s) => s.category === cat && s.available) ??
                          services.find((s) => s.category === cat);
                        if (next) setServiceId(next.id);
                      }}
                      style={[
                        styles.catChip,
                        active
                          ? { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' }
                          : { backgroundColor: c.bg, borderColor: c.border },
                      ]}>
                      <Text style={{ color: active ? '#101113' : c.text, fontSize: 12, fontWeight: '700' }}>
                        {cat}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            <Text style={[styles.label, { color: c.text }]}>Pilih Layanan ({shown.length})</Text>
            <View style={{ gap: 8 }}>
              {shown.map((svc) => {
                const isSelected = svc.id === serviceId;
                return (
                  <Pressable
                    key={svc.id}
                    disabled={!svc.available || pending}
                    onPress={() => setServiceId(svc.id)}
                    style={[
                      styles.svcItem,
                      {
                        backgroundColor: c.bg,
                        borderColor: isSelected ? '#3DBE9A' : c.border,
                        opacity: svc.available ? 1 : 0.45,
                      },
                    ]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.svcLabel, { color: c.text }]}>{svc.label}</Text>
                      <Text style={{ color: svc.available ? '#3DBE9A' : '#9AA0A6', fontSize: 11, marginTop: 2 }}>
                        {svc.available ? `Tersedia · ID ${svc.id}` : `Tidak tersedia · ID ${svc.id}`}
                      </Text>
                    </View>
                    {isSelected ? <Check size={16} color="#3DBE9A" /> : null}
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.label, { color: c.text, marginTop: 6 }]}>Link Target</Text>
            <TextInput
              value={link}
              onChangeText={setLink}
              placeholder="https://www.tiktok.com/@username/video/..."
              placeholderTextColor="#6E7278"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={[styles.input, { backgroundColor: c.bg, borderColor: c.border, color: c.text }]}
            />

            <Pressable
              onPress={() => void submitOrder()}
              disabled={pending || !selected?.available || !link.trim()}
              style={({ pressed }) => [
                styles.whiteBtn,
                (pending || !selected?.available || !link.trim()) && { opacity: 0.45 },
                pressed && { opacity: 0.85 },
              ]}>
              {pending ? (
                <ActivityIndicator size="small" color="#101113" />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Send size={15} color="#101113" />
                  <Text style={styles.whiteBtnText}>Kirim Pesanan</Text>
                </View>
              )}
            </Pressable>
          </View>
        ) : null}

        {result ? (
          <View
            style={[
              styles.card,
              {
                backgroundColor: c.surface,
                borderColor: result.success ? 'rgba(61,190,154,0.45)' : 'rgba(239,68,68,0.45)',
              },
            ]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {result.success ? <Check size={16} color="#3DBE9A" /> : <X size={16} color="#F87171" />}
              <Text style={{ color: result.success ? '#3DBE9A' : '#FCA5A5', fontSize: 13, fontWeight: '800', flex: 1 }}>
                {result.message}
              </Text>
            </View>
            {result.steps.map((s, idx) => (
              <Text key={idx} style={{ color: c.muted, fontSize: 11 }}>
                • {s}
              </Text>
            ))}
          </View>
        ) : null}

        {history.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text style={[styles.label, { color: c.text }]}>Riwayat Sesi Ini</Text>
            {history.map((h) => (
              <View key={h.id} style={[styles.histCard, { backgroundColor: c.surface, borderColor: c.border }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Text style={{ color: c.text, fontSize: 12, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                    {h.serviceLabel}
                  </Text>
                  <Pressable
                    onPress={() => {
                      setServiceId(h.serviceId);
                      setLink(h.link);
                    }}>
                    <Text style={{ color: '#3DBE9A', fontSize: 11, fontWeight: '700' }}>Pakai Lagi</Text>
                  </Pressable>
                </View>
                <Text style={{ color: c.muted, fontSize: 11 }} numberOfLines={1}>
                  {h.link}
                </Text>
                <Text style={{ color: h.success ? '#3DBE9A' : '#FCA5A5', fontSize: 11 }}>
                  {h.message}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  lockWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  lockCard: { width: '100%', padding: 20, borderRadius: 20, borderWidth: 1, gap: 12 },
  lockTitle: { fontSize: 16, fontWeight: '800' },
  lockDesc: { fontSize: 13, lineHeight: 19 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, borderWidth: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '800' },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(61,190,154,0.16)' },
  badgeText: { color: '#3DBE9A', fontSize: 10, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 4, lineHeight: 17 },
  refreshBtn: { width: 38, height: 38, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  card: { padding: 16, borderRadius: 20, borderWidth: 1, gap: 10 },
  catRow: { gap: 8, paddingBottom: 4 },
  catChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  label: { fontSize: 13, fontWeight: '700' },
  svcItem: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1 },
  svcLabel: { fontSize: 12, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 13 },
  whiteBtn: { backgroundColor: '#FFFFFF', borderRadius: 14, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  whiteBtnText: { color: '#101113', fontSize: 13, fontWeight: '800' },
  errorBox: { padding: 12, borderRadius: 14, backgroundColor: 'rgba(239,68,68,0.12)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.3)' },
  errorText: { color: '#FCA5A5', fontSize: 12 },
  center: { paddingVertical: 32, alignItems: 'center', gap: 10 },
  loadingText: { fontSize: 12 },
  histCard: { padding: 12, borderRadius: 14, borderWidth: 1, gap: 4 },
});
