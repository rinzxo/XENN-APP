import { ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, ChevronRight, Film, Image as ImageIcon, X } from 'lucide-react-native';
import { api, ApiError, MethodItem } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useThemeColors } from '@/lib/theme';

const isSafeMediaUrl = (url: string) => /^https?:\/\//i.test(url);

function MethodFullPhoto({
  uri,
  caption,
  watermark,
  onPress,
}: {
  uri: string;
  caption?: string;
  watermark?: string;
  onPress: () => void;
}) {
  const [ratio, setRatio] = useState<number>(16 / 9);

  useEffect(() => {
    if (Platform.OS === 'web' || !isSafeMediaUrl(uri)) return;
    let active = true;
    Image.getSize(
      uri,
      (w, h) => {
        if (active && w > 0 && h > 0) setRatio(w / h);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [uri]);

  if (!isSafeMediaUrl(uri)) return null;

  return (
    <View style={styles.fullMediaCard}>
      <Pressable onPress={onPress} style={styles.mediaSurface}>
        {Platform.OS === 'web' ? (
          <img
            src={uri}
            alt={caption || 'Method image'}
            style={{ width: '100%', height: 'auto', display: 'block', backgroundColor: '#0A0B0D' }}
          />
        ) : (
          <Image
            source={{ uri }}
            style={[styles.nativeFullPhoto, { aspectRatio: ratio }]}
            resizeMode="contain"
          />
        )}
        {watermark ? (
          <View pointerEvents="none" style={styles.mediaWatermark}>
            <Text style={styles.mediaWatermarkText}>ID {watermark.slice(0, 8)}</Text>
          </View>
        ) : null}
      </Pressable>
      {caption ? <Text style={styles.caption}>{caption}</Text> : null}
    </View>
  );
}

function MethodFullVideo({
  uri,
  caption,
  watermark,
}: {
  uri: string;
  caption?: string;
  watermark?: string;
}) {
  const [ratio, setRatio] = useState<number>(16 / 9);

  if (!isSafeMediaUrl(uri)) return null;

  if (Platform.OS === 'web') {
    return (
      <View style={styles.fullMediaCard}>
        <View style={styles.mediaSurface}>
          <video
            src={uri}
            controls
            playsInline
            preload="metadata"
            controlsList="nodownload"
            style={{ width: '100%', height: 'auto', display: 'block', backgroundColor: '#000' }}
          />
          {watermark ? (
            <View pointerEvents="none" style={styles.mediaWatermark}>
              <Text style={styles.mediaWatermarkText}>ID {watermark.slice(0, 8)}</Text>
            </View>
          ) : null}
        </View>
        {caption ? <Text style={styles.caption}>{caption}</Text> : null}
      </View>
    );
  }

  // Inline HTML5 player via WebView on Android/iOS so videos play inside the page at true natural ratio without native rebuilds
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { WebView } = require('react-native-webview');
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>html,body{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;display:flex;align-items:center;justify-content:center}video{width:100%;height:100%;object-fit:contain;background:#000}</style></head><body><video id="v" controls playsinline webkit-playsinline preload="metadata" controlsList="nodownload"></video><script>const v=document.getElementById('v');v.src=${JSON.stringify(uri)};v.addEventListener('loadedmetadata',()=>{if(v.videoWidth&&v.videoHeight&&window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify({w:v.videoWidth,h:v.videoHeight}));}});</script></body></html>`;

  return (
    <View style={styles.fullMediaCard}>
      <View style={[styles.mediaSurface, { aspectRatio: ratio, backgroundColor: '#000' }]}>
        <WebView
          source={{ html }}
          style={{ flex: 1, backgroundColor: '#000' }}
          allowsFullscreenVideo
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          scrollEnabled={false}
          onMessage={(ev: { nativeEvent: { data: string } }) => {
            try {
              const parsed = JSON.parse(ev.nativeEvent.data);
              if (parsed?.w > 0 && parsed?.h > 0) setRatio(parsed.w / parsed.h);
            } catch {}
          }}
        />
        {watermark ? (
          <View pointerEvents="none" style={styles.mediaWatermark}>
            <Text style={styles.mediaWatermarkText}>ID {watermark.slice(0, 8)}</Text>
          </View>
        ) : null}
      </View>
      {caption ? <Text style={styles.caption}>{caption}</Text> : null}
    </View>
  );
}

export default function MethodsScreen() {
  const c = useThemeColors();
  const router = useRouter();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const { token, bootstrap } = useAuth();
  const customer = bootstrap?.customer;

  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  const [methods, setMethods] = useState<MethodItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [watermark, setWatermark] = useState('');
  const [error, setError] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.methods(token);
      setLocked(false);
      setMethods(res.methods ?? []);
      setWatermark(res.watermark || customer?.customer_id || '');
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        setLocked(true);
      } else {
        setError(e instanceof Error ? e.message : 'Gagal memuat method.');
      }
    } finally {
      setLoading(false);
    }
  }, [token, customer?.customer_id]);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedMethod = selectedId ? methods.find((m) => m.id === selectedId) ?? null : null;

  const openMethod = (id: string) => {
    setSelectedId(id);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const closeMethod = () => {
    setSelectedId(null);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  if (!customer) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '700' }}>Masuk Diperlukan</Text>
        <Text style={{ color: '#8A9395', fontSize: 13, textAlign: 'center' }}>
          Masuk ke akun untuk mengakses Method eksklusif.
        </Text>
        <Pressable onPress={() => router.push('/auth')} style={styles.whiteBtn}>
          <Text style={styles.whiteBtnText}>Masuk / Daftar</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1, backgroundColor: c.bg }}
        contentContainerStyle={selectedMethod ? styles.detailContent : styles.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor="#FFFFFF" />}>
        {selectedMethod ? (
          <>
            <View style={styles.detailHeader}>
              <Pressable onPress={closeMethod} style={styles.backBtn}>
                <ArrowLeft size={14} color="#E6E7EA" />
                <Text style={styles.backBtnText}>Daftar Method</Text>
              </Pressable>
              {watermark ? (
                <Text style={styles.wmTag}>ID {watermark.slice(0, 8)}</Text>
              ) : null}
            </View>

            <View style={styles.detailMeta}>
              <Text style={styles.detailTitle}>{selectedMethod.title}</Text>
              {selectedMethod.description ? (
                <Text style={styles.detailDesc}>{selectedMethod.description}</Text>
              ) : null}
            </View>

            {selectedMethod.media.length === 0 ? (
              <View style={[styles.card, { marginHorizontal: 16 }]}>
                <Text style={{ color: '#8A9395', fontSize: 13, textAlign: 'center' }}>
                  Belum ada foto atau video pada method ini.
                </Text>
              </View>
            ) : (
              <View style={styles.fullMediaStack}>
                {selectedMethod.media.map((item) =>
                  item.media_type === 'image' ? (
                    <MethodFullPhoto
                      key={item.id}
                      uri={item.url}
                      caption={item.caption}
                      watermark={watermark}
                      onPress={() => setLightboxUrl(item.url)}
                    />
                  ) : (
                    <MethodFullVideo
                      key={item.id}
                      uri={item.url}
                      caption={item.caption}
                      watermark={watermark}
                    />
                  ),
                )}
              </View>
            )}
          </>
        ) : (
          <>
            <View style={styles.headerRow}>
              <Pressable onPress={() => router.navigate('/(tabs)' as never)} style={styles.backBtn}>
                <ArrowLeft size={14} color="#A7A9AE" />
                <Text style={styles.backBtnText}>Beranda</Text>
              </Pressable>
              {watermark ? (
                <Text style={{ color: '#777A80', fontSize: 10 }}>ID: {watermark.slice(0, 12)}</Text>
              ) : null}
            </View>

            <Text style={styles.title}>METHOD EKSKLUSIF</Text>
            <Text style={styles.sub}>
              Panduan &amp; materi privat (Foto &amp; Video) khusus langganan 1 Tahun / Lifetime.
            </Text>

            {loading && methods.length === 0 ? (
              <ActivityIndicator color="#FFFFFF" style={{ marginTop: 32 }} />
            ) : error ? (
              <View style={styles.card}>
                <Text style={{ color: '#F87171', fontSize: 13 }}>{error}</Text>
              </View>
            ) : locked ? (
              <View style={styles.card}>
                <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>
                  Khusus Langganan 1 Tahun / Lifetime
                </Text>
                <Text style={{ color: '#8A9395', fontSize: 13, lineHeight: 19 }}>
                  Upgrade paket langganan ke 1 Tahun atau Lifetime untuk membuka seluruh koleksi
                  Method lengkap dengan foto dan video tutorial privat.
                </Text>
                <Pressable
                  onPress={() => router.navigate('/(tabs)/langganan' as never)}
                  style={styles.whiteBtn}>
                  <Text style={styles.whiteBtnText}>Lihat Paket Langganan</Text>
                </Pressable>
              </View>
            ) : methods.length === 0 ? (
              <View style={styles.card}>
                <Text style={{ color: '#8A9395', fontSize: 13, textAlign: 'center' }}>
                  Belum ada method yang dipublikasikan oleh admin.
                </Text>
              </View>
            ) : (
              methods.map((m) => {
                const photoCount = m.media.filter((x) => x.media_type === 'image').length;
                const videoCount = m.media.filter((x) => x.media_type === 'video').length;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => openMethod(m.id)}
                    style={({ pressed }) => [styles.listCard, pressed && { opacity: 0.85 }]}>
                    <View style={styles.listCardBody}>
                      <Text style={styles.listCardTitle}>{m.title}</Text>
                      {m.description ? (
                        <Text style={styles.listCardDesc} numberOfLines={2}>
                          {m.description}
                        </Text>
                      ) : null}
                      <View style={styles.badgeRow}>
                        {photoCount > 0 ? (
                          <View style={styles.countBadge}>
                            <ImageIcon size={12} color="#C4C7CC" />
                            <Text style={styles.countBadgeText}>{photoCount} Foto</Text>
                          </View>
                        ) : null}
                        {videoCount > 0 ? (
                          <View style={styles.countBadge}>
                            <Film size={12} color="#3DBE9A" />
                            <Text style={[styles.countBadgeText, { color: '#3DBE9A' }]}>
                              {videoCount} Video
                            </Text>
                          </View>
                        ) : null}
                        {photoCount === 0 && videoCount === 0 ? (
                          <Text style={styles.emptyMediaTag}>Materi teks</Text>
                        ) : null}
                      </View>
                    </View>
                    <View style={styles.openPill}>
                      <Text style={styles.openPillText}>Buka</Text>
                      <ChevronRight size={14} color="#101113" />
                    </View>
                  </Pressable>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      {/* Full-screen photo zoom modal */}
      <Modal
        visible={Boolean(lightboxUrl)}
        transparent
        animationType="fade"
        onRequestClose={() => setLightboxUrl(null)}>
        <Pressable style={styles.lightboxBackdrop} onPress={() => setLightboxUrl(null)}>
          <Pressable onPress={() => setLightboxUrl(null)} style={styles.lightboxClose}>
            <X size={15} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>Tutup</Text>
          </Pressable>
          {lightboxUrl ? (
            <Image source={{ uri: lightboxUrl }} style={styles.lightboxImg} resizeMode="contain" />
          ) : null}
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  content: {
    padding: 16,
    paddingBottom: 155,
    gap: 14,
    width: '100%',
    maxWidth: 820,
    alignSelf: 'center',
  },
  detailContent: {
    paddingTop: 14,
    paddingBottom: 155,
    gap: 16,
    width: '100%',
    maxWidth: 860,
    alignSelf: 'center',
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  backBtnText: { color: '#E6E7EA', fontSize: 12, fontWeight: '700' },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', letterSpacing: 0.5 },
  sub: { color: '#8A9395', fontSize: 13 },
  card: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  listCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 16,
    padding: 16,
  },
  listCardBody: { flex: 1, gap: 6 },
  listCardTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  listCardDesc: { color: '#9DA2A8', fontSize: 13, lineHeight: 19 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  countBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  countBadgeText: { color: '#C4C7CC', fontSize: 11, fontWeight: '700' },
  emptyMediaTag: { color: '#777A80', fontSize: 11 },
  openPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  openPillText: { color: '#101113', fontSize: 12, fontWeight: '800' },
  detailMeta: { paddingHorizontal: 16, gap: 8 },
  detailTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', letterSpacing: 0.2 },
  detailDesc: { color: '#C4C7CC', fontSize: 14, lineHeight: 22 },
  fullMediaStack: { gap: 14, paddingHorizontal: 10 },
  fullMediaCard: {
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#101113',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  mediaSurface: { position: 'relative', width: '100%' },
  nativeFullPhoto: { width: '100%', backgroundColor: '#0A0B0D' },
  mediaWatermark: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  mediaWatermarkText: { color: 'rgba(255,255,255,0.55)', fontSize: 10, fontWeight: '700' },
  caption: {
    color: '#C4C7CC',
    fontSize: 13,
    lineHeight: 19,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#15161A',
  },
  wmTag: {
    color: 'rgba(255,255,255,0.4)',
    fontSize: 10,
    fontWeight: '700',
    backgroundColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  whiteBtn: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  whiteBtnText: { color: '#101113', fontWeight: '800', fontSize: 13 },
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  lightboxClose: {
    position: 'absolute',
    top: 24,
    right: 20,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  lightboxImg: { width: '100%', height: '88%' },
});
