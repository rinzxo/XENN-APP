import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ArrowLeft, ChevronRight, Film, Search } from 'lucide-react-native';
import { WebView } from 'react-native-webview';
import { api, DramaEpisode, DramaItem } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useThemeColors } from '@/lib/theme';

function DramaPlayer({ url }: { url: string }) {
  if (Platform.OS === 'web') {
    return (
      <View style={styles.playerWrap}>
        <video
          key={url}
          src={url}
          controls
          autoPlay
          playsInline
          style={{ width: '100%', height: '100%', backgroundColor: '#000', objectFit: 'contain' }}
        />
      </View>
    );
  }

  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>html,body{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;display:flex;align-items:center;justify-content:center}video{width:100%;height:100%;object-fit:contain;background:#000}</style></head><body><video id="v" controls autoplay playsinline webkit-playsinline preload="metadata"></video><script>document.getElementById('v').src=${JSON.stringify(url)};</script></body></html>`;

  return (
    <View style={styles.playerWrap}>
      <WebView
        key={url}
        source={{ html, baseUrl: 'https://melolo.com/' }}
        style={{ flex: 1, backgroundColor: '#000' }}
        allowsFullscreenVideo
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        javaScriptEnabled
        scrollEnabled={false}
      />
    </View>
  );
}

export default function ToolDramaScreen() {
  const c = useThemeColors();
  const { token } = useAuth();

  const [lang, setLang] = useState<'id' | 'en'>('id');
  const [query, setQuery] = useState('');
  const [dramas, setDramas] = useState<DramaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selected, setSelected] = useState<DramaItem | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [activeEp, setActiveEp] = useState<DramaEpisode | null>(null);

  const loadHome = useCallback(
    async (targetLang: 'id' | 'en') => {
      if (!token) {
        setLoading(false);
        setError('Masuk ke akun terlebih dahulu.');
        return;
      }
      setLoading(true);
      setError('');
      try {
        const res = await api.drama<{ ok: true; dramas: DramaItem[] }>(
          { action: 'home', lang: targetLang },
          token,
        );
        setDramas(res.dramas ?? []);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Gagal memuat daftar drama.');
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void loadHome(lang);
  }, [lang, loadHome]);

  async function handleSearch() {
    if (!token) return;
    const q = query.trim();
    if (!q) {
      void loadHome(lang);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.drama<{ ok: true; dramas: DramaItem[] }>(
        { action: 'search', query: q, lang },
        token,
      );
      setDramas(res.dramas ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mencari drama.');
    } finally {
      setLoading(false);
    }
  }

  async function openDrama(item: DramaItem) {
    if (!token) return;
    setSelected(item);
    setActiveEp(item.episodes?.[0] ?? null);
    setLoadingDetail(true);
    setError('');
    try {
      const res = await api.drama<{ ok: true; detail: DramaItem }>(
        { action: 'detail', slug: item.slug, lang },
        token,
      );
      if (res.detail) {
        setSelected(res.detail);
        setActiveEp(res.detail.episodes?.[0] ?? null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat episode drama.');
    } finally {
      setLoadingDetail(false);
    }
  }

  if (selected) {
    const episodes = selected.episodes ?? [];
    const currentIdx = activeEp ? episodes.findIndex((e) => e.episode === activeEp.episode) : -1;
    const nextEp = currentIdx >= 0 && currentIdx + 1 < episodes.length ? episodes[currentIdx + 1] : null;

    return (
      <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={styles.content}>
        <Pressable
          onPress={() => {
            setSelected(null);
            setActiveEp(null);
          }}
          style={styles.backBtn}>
          <ArrowLeft size={14} color="#F1F1F2" />
          <Text style={{ color: '#F1F1F2', fontSize: 12, fontWeight: '700' }}>Daftar Drama</Text>
        </Pressable>

        {activeEp ? (
          <DramaPlayer url={activeEp.url} />
        ) : loadingDetail ? (
          <View style={[styles.playerWrap, { alignItems: 'center', justifyContent: 'center' }]}>
            <ActivityIndicator color="#FFFFFF" size="large" />
            <Text style={{ color: '#A7A9AE', fontSize: 12, marginTop: 8 }}>Memuat episode...</Text>
          </View>
        ) : (
          <View style={[styles.playerWrap, { alignItems: 'center', justifyContent: 'center', padding: 16 }]}>
            <Film size={28} color="#777A80" />
            <Text style={{ color: '#8E939A', fontSize: 12.5, marginTop: 8, textAlign: 'center' }}>
              Video episode belum tersedia untuk drama ini.
            </Text>
          </View>
        )}

        <View style={styles.detailHeader}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.detailTitle}>{selected.name}</Text>
            <Text style={{ color: '#3DBE9A', fontSize: 12, fontWeight: '700' }}>
              {activeEp ? `Sedang diputar: Episode ${activeEp.episode}` : `${episodes.length} Episode`}
            </Text>
          </View>
          {nextEp ? (
            <Pressable onPress={() => setActiveEp(nextEp)} style={styles.nextBtn}>
              <Text style={styles.nextBtnText}>Ep {nextEp.episode}</Text>
              <ChevronRight size={14} color="#101113" />
            </Pressable>
          ) : null}
        </View>

        {selected.short_desc ? <Text style={styles.desc}>{selected.short_desc}</Text> : null}

        {error ? (
          <View style={styles.errBox}>
            <Text style={{ color: '#F87171', fontSize: 12 }}>{error}</Text>
          </View>
        ) : null}

        <Text style={styles.sectionLabel}>Pilih Episode ({episodes.length})</Text>
        {loadingDetail && episodes.length === 0 ? (
          <ActivityIndicator color={c.primary} style={{ marginTop: 12 }} />
        ) : (
          <View style={styles.epGrid}>
            {episodes.map((ep) => {
              const on = activeEp?.episode === ep.episode;
              return (
                <Pressable
                  key={ep.episode}
                  onPress={() => setActiveEp(ep)}
                  style={[styles.epPill, on && styles.epPillOn]}>
                  <Text style={[styles.epPillText, on && { color: '#101113' }]}>Ep {ep.episode}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={() => void loadHome(lang)} tintColor={c.primary} />
      }>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>NONTON DRAMA</Text>
          <Text style={styles.sub}>Drama pendek sub Indo &amp; English langsung di dalam app.</Text>
        </View>
        <View style={styles.langSwitch}>
          {(['id', 'en'] as const).map((code) => (
            <Pressable
              key={code}
              onPress={() => setLang(code)}
              style={[styles.langPill, lang === code && styles.langPillOn]}>
              <Text style={[styles.langText, lang === code && { color: '#101113' }]}>
                {code.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Search size={15} color="#8E939A" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => void handleSearch()}
            returnKeyType="search"
            placeholder="Cari judul drama..."
            placeholderTextColor="#777A80"
            style={styles.searchInput}
          />
        </View>
        <Pressable onPress={() => void handleSearch()} style={styles.searchBtn}>
          <Text style={styles.searchBtnText}>Cari</Text>
        </Pressable>
      </View>

      {error ? (
        <View style={styles.errBox}>
          <Text style={{ color: '#F87171', fontSize: 12 }}>{error}</Text>
        </View>
      ) : null}

      {loading && dramas.length === 0 ? (
        <ActivityIndicator color={c.primary} style={{ marginTop: 32 }} />
      ) : dramas.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={{ color: '#8E939A', fontSize: 13, textAlign: 'center' }}>
            Drama tidak ditemukan. Coba kata kunci lain atau muat ulang.
          </Text>
        </View>
      ) : (
        <View style={styles.grid}>
          {dramas.map((d) => (
            <Pressable
              key={d.slug}
              onPress={() => void openDrama(d)}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}>
              {d.cover ? (
                <Image source={{ uri: d.cover }} style={styles.poster} resizeMode="cover" />
              ) : (
                <View style={[styles.poster, { alignItems: 'center', justifyContent: 'center' }]}>
                  <Film size={24} color="#777A80" />
                </View>
              )}
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {d.name}
                </Text>
                <Text style={styles.cardMeta} numberOfLines={1}>
                  {d.total_episodes ? `${d.total_episodes} Episode` : 'Drama Pendek'}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 100, gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', letterSpacing: 0.3 },
  sub: { color: '#8E939A', fontSize: 12, marginTop: 2 },
  langSwitch: {
    flexDirection: 'row',
    backgroundColor: '#17181B',
    borderRadius: 10,
    padding: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  langPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 7 },
  langPillOn: { backgroundColor: '#FFFFFF' },
  langText: { color: '#A7A9AE', fontSize: 11, fontWeight: '800' },
  searchRow: { flexDirection: 'row', gap: 8 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, color: '#F1F1F2', fontSize: 13, paddingVertical: 10 },
  searchBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  searchBtnText: { color: '#101113', fontSize: 13, fontWeight: '800' },
  errBox: { backgroundColor: 'rgba(248,113,113,0.12)', padding: 12, borderRadius: 12 },
  emptyCard: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 16,
    padding: 20,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: {
    width: '48.2%',
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 14,
    overflow: 'hidden',
  },
  poster: { width: '100%', aspectRatio: 3 / 4, backgroundColor: '#101113' },
  cardBody: { padding: 10, gap: 4 },
  cardTitle: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700', lineHeight: 17 },
  cardMeta: { color: '#3DBE9A', fontSize: 11, fontWeight: '600' },
  backBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  playerWrap: {
    width: '100%',
    aspectRatio: 9 / 12,
    maxHeight: 460,
    backgroundColor: '#000',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  detailHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  detailTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  nextBtnText: { color: '#101113', fontSize: 12, fontWeight: '800' },
  desc: { color: '#A7A9AE', fontSize: 12.5, lineHeight: 18 },
  sectionLabel: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', marginTop: 4 },
  epGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  epPill: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  epPillOn: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  epPillText: { color: '#F1F1F2', fontSize: 12, fontWeight: '700' },
});
