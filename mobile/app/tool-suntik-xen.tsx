import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { showNotice } from '@/lib/notify';
import { useThemeColors } from '@/lib/theme';

const SUNTIK_ORIGIN = 'https://nftoken.comdev.cyou/';
const SUNTIK_API_ORDER = 'https://nftoken.comdev.cyou/api/smm/order';

function parseSmmOrderBody(body: string): { success: boolean; message: string; steps: string[] } {
  const txt = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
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
        // ignore partial chunk
      }
    }
  }
  const steps: string[] = [];
  let success: boolean | null = null;
  let message = '';
  for (const e of events) {
    const msg = txt(e.message) || txt(e.error);
    const type = txt(e.type, 30).toLowerCase();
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
        message = txt(inner.message) || msg || 'Pesanan ditolak layanan.';
      } else {
        success = true;
        message = msg || txt(inner?.message) || 'Pesanan berhasil dikirim.';
      }
    }
  }
  if (success === null) {
    return {
      success: false,
      message: steps.length ? `Status terakhir: ${steps[steps.length - 1]}` : 'Layanan tidak mengembalikan status pesanan.',
      steps: steps.slice(-12),
    };
  }
  return { success, message, steps: steps.slice(-12) };
}

/**
 * On native Android/iOS, send the SMM order directly from the user's device IP (no Xensyisme
 * auth headers or cookies) so users never share a single server IP cooldown limit.
 */
async function submitDirectNativeSmmOrder(serviceId: number, link: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);
  try {
    const res = await fetch(SUNTIK_API_ORDER, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({ serviceId, link, stream: true }),
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      const parsed = parseSmmOrderBody(text);
      return {
        success: false,
        message: parsed.message || `Layanan menolak permintaan (HTTP ${res.status}).`,
        steps: parsed.steps,
      };
    }
    return parseSmmOrderBody(text);
  } finally {
    clearTimeout(timer);
  }
}

// Same crop coordinates as src/components/owner-site-frame.tsx so web iframe hides header & other tabs.
const SITE_W = 380;
const TAB_TOP = 86;
const TAB_H = 48;
const SMM_LEFT = 249;
const SMM_W = 119;
const CONTENT_TOP = 146;
const FRAME_H = 980;

// On Android/iOS WebView, automatically click "SMM Gratis" and hide the brand header + tab bar so user can only use SMM.
const NATIVE_LOCK_SMM_JS = `
(function() {
  function lockToSmm() {
    try {
      var btns = Array.prototype.slice.call(document.querySelectorAll('button, [role="tab"]'));
      var smmBtn = btns.find(function(b) { return /smm/i.test(b.textContent || ''); });
      if (smmBtn && !window.__xensySmmClicked) {
        smmBtn.click();
        window.__xensySmmClicked = true;
      }
      var style = document.getElementById('xensy-smm-only');
      if (!style) {
        style = document.createElement('style');
        style.id = 'xensy-smm-only';
        style.textContent = 'header, nav { display: none !important; } body { background: #101113 !important; }';
        document.head.appendChild(style);
      }
      if (smmBtn && smmBtn.parentElement) {
        smmBtn.parentElement.style.display = 'none';
      }
      var headings = Array.prototype.slice.call(document.querySelectorAll('h1, h2'));
      headings.forEach(function(h) {
        if (/netflix\\s*token/i.test(h.textContent || '') && h.parentElement && h.parentElement.parentElement) {
          h.parentElement.parentElement.style.display = 'none';
        }
      });
    } catch (e) {}
  }
  lockToSmm();
  var tries = 0;
  var t = setInterval(function() {
    lockToSmm();
    if (++tries > 20) clearInterval(t);
  }, 250);
})();
true;
`;

type ServiceItem = { id: number; label: string; category?: string; available?: boolean };

function WebCroppedSmmFrame() {
  const { width } = useWindowDimensions();
  const [ready, setReady] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    if (ready || typeof window === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onBlur = () => {
      timer = setTimeout(() => {
        if (document.activeElement === iframeRef.current) setReady(true);
      }, 250);
    };
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('blur', onBlur);
      if (timer) clearTimeout(timer);
    };
  }, [ready, frameKey]);

  const avail = Math.min(460, Math.max(300, width - 32));
  const scale = Math.min(1.18, avail / SITE_W);
  const vp = ready
    ? { w: SITE_W, h: FRAME_H - CONTENT_TOP - 40, x: 0, y: CONTENT_TOP }
    : { w: SMM_W, h: TAB_H, x: SMM_LEFT, y: TAB_TOP };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: '#101113' }}
      contentContainerStyle={styles.cropWrap}>
      {!ready ? (
        <View style={styles.cropHint}>
          <Text style={{ color: '#F1F1F2', fontSize: 12, textAlign: 'center', lineHeight: 18 }}>
            Ketuk tombol <Text style={{ fontWeight: '800', color: '#3DBE9A' }}>SMM Gratis</Text> di
            bawah sekali untuk membuka form Suntik Xen.
          </Text>
        </View>
      ) : null}

      <View
        style={[
          styles.cropViewport,
          { width: vp.w * scale, height: vp.h * scale },
          !ready && styles.cropViewportPrompt,
        ]}>
        <iframe
          key={frameKey}
          ref={iframeRef}
          title="Suntik Xen"
          src={SUNTIK_ORIGIN}
          scrolling={ready ? 'yes' : 'no'}
          referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
          style={{
            position: 'absolute',
            left: -vp.x * scale,
            top: -vp.y * scale,
            width: SITE_W,
            height: FRAME_H,
            transform: `scale(${scale})`,
            transformOrigin: '0 0',
            border: 0,
            filter: 'hue-rotate(163deg) saturate(0.85)',
            backgroundColor: 'transparent',
          }}
        />
      </View>

      {ready ? (
        <Pressable
          onPress={() => {
            setReady(false);
            setFrameKey((k) => k + 1);
          }}
          style={styles.reloadBtn}>
          <Text style={styles.darkBtnText}>Muat Ulang Suntik Xen</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

export default function ToolSuntikXenScreen() {
  const c = useThemeColors();
  const { token } = useAuth();

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [selected, setSelected] = useState<ServiceItem | null>(null);
  const [link, setLink] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [siteMode, setSiteMode] = useState(false);
  const [result, setResult] = useState<{
    success?: boolean;
    message?: string;
    steps?: string[];
  } | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token) {
      setLoading(false);
      setError('Masuk ke akun terlebih dahulu.');
      return;
    }
    setLoading(true);
    setError('');
    setSiteMode(false);
    try {
      const res = await api.suntikXenServices(token);
      if (res.services?.length) {
        setServices(res.services);
      } else {
        setSiteMode(true);
      }
    } catch (e) {
      // Only switch to credential-free direct frame when server adapter returns 502 (upstream 429/block).
      if (e instanceof ApiError && e.status === 502) {
        setSiteMode(true);
      } else {
        setError(e instanceof Error ? e.message : 'Gagal memuat layanan Suntik Xen.');
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit() {
    if (!token || !selected) return;
    const clean = link.trim();
    if (!clean.startsWith('https://')) {
      showNotice('Link Tidak Valid', 'Masukkan link target yang diawali https://', { tone: 'error' });
      return;
    }
    setSubmitting(true);
    setResult(null);
    try {
      if (Platform.OS !== 'web') {
        const directRes = await submitDirectNativeSmmOrder(selected.id, clean);
        setResult(directRes);
      } else {
        const res = await api.suntikXenOrder(selected.id, clean, token);
        setResult(res.result ?? { success: true, message: 'Permintaan diproses.' });
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 502) {
        setSiteMode(true);
      } else {
        showNotice('Gagal', e instanceof Error ? e.message : 'Gagal memproses Suntik Xen.', { tone: 'error' });
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (siteMode) {
    if (Platform.OS === 'web') {
      return <WebCroppedSmmFrame />;
    }
    return (
      <View style={[styles.frameContainer, { backgroundColor: c.bg }]}>
        <WebView
          source={{ uri: SUNTIK_ORIGIN }}
          injectedJavaScript={NATIVE_LOCK_SMM_JS}
          javaScriptEnabled
          domStorageEnabled
          startInLoadingState
          renderLoading={() => (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color="#FFFFFF" />
            </View>
          )}
          style={{ flex: 1, backgroundColor: '#101113' }}
        />
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={styles.content}>
      <Text style={styles.desc}>
        Pilih layanan SMM gratis lalu masukkan link target HTTPS (TikTok, Instagram, dll.).
      </Text>

      {error ? (
        <View style={styles.errBox}>
          <Text style={{ color: '#F87171', fontSize: 12, lineHeight: 18 }}>{error}</Text>
          <Pressable onPress={() => void load()} style={[styles.darkBtn, { marginTop: 10 }]}>
            <Text style={styles.darkBtnText}>Coba Muat Ulang</Text>
          </Pressable>
        </View>
      ) : null}

      {loading ? (
        <ActivityIndicator color="#FFFFFF" style={{ marginTop: 24 }} />
      ) : (
        <>
          {services.length > 0 ? (
            <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>Pilih Layanan</Text>
          ) : null}
          {services.map((svc) => {
            const on = selected?.id === svc.id;
            return (
              <Pressable
                key={svc.id}
                disabled={svc.available === false}
                onPress={() => setSelected(svc)}
                style={[
                  styles.card,
                  on && styles.cardOn,
                  svc.available === false && { opacity: 0.45 },
                ]}>
                <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                  {svc.label}
                </Text>
                {svc.category ? (
                  <Text style={{ color: '#8A9395', fontSize: 11 }}>{svc.category}</Text>
                ) : null}
              </Pressable>
            );
          })}

          {selected ? (
            <View style={styles.card}>
              <Text style={{ color: '#A7A9AE', fontSize: 12, fontWeight: '600' }}>
                Link Target ({selected.label})
              </Text>
              <TextInput
                value={link}
                onChangeText={setLink}
                placeholder="https://www.tiktok.com/..."
                placeholderTextColor="#777A80"
                autoCapitalize="none"
                style={styles.input}
              />
              <Pressable disabled={submitting} onPress={submit} style={styles.whiteBtn}>
                {submitting ? (
                  <ActivityIndicator color="#101113" />
                ) : (
                  <Text style={styles.whiteBtnText}>Kirim Suntik</Text>
                )}
              </Pressable>
            </View>
          ) : null}

          {result ? (
            <View style={styles.card}>
              <Text
                style={{
                  color: result.success ? '#3DBE9A' : '#F87171',
                  fontSize: 13,
                  fontWeight: '700',
                }}>
                {result.message || (result.success ? 'Berhasil dikirim' : 'Permintaan ditolak')}
              </Text>
              {result.steps?.map((st, idx) => (
                <Text key={idx} style={{ color: '#8A9395', fontSize: 11 }}>
                  • {st}
                </Text>
              ))}
            </View>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  frameContainer: { flex: 1 },
  cropWrap: {
    padding: 16,
    paddingBottom: 40,
    alignItems: 'center',
    gap: 14,
  },
  cropHint: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: 'rgba(61, 190, 154, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(61, 190, 154, 0.30)',
    borderRadius: 12,
    padding: 12,
  },
  cropViewport: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#101113',
  },
  cropViewportPrompt: {
    borderWidth: 2,
    borderColor: 'rgba(61, 190, 154, 0.65)',
  },
  reloadBtn: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#101113',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 16, gap: 10, width: '100%', maxWidth: 760, alignSelf: 'center' },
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
  cardOn: { borderColor: '#FFFFFF', backgroundColor: '#202125' },
  input: {
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    color: '#F1F1F2',
    fontSize: 13,
  },
  whiteBtn: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  whiteBtnText: { color: '#101113', fontWeight: '800', fontSize: 13 },
  darkBtn: {
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  darkBtnText: { color: '#F1F1F2', fontWeight: '700', fontSize: 12 },
});
