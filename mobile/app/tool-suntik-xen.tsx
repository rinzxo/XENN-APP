import { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RefreshCw } from 'lucide-react-native';
import { WebView } from 'react-native-webview';
import { useAuth } from '@/lib/auth';
import { useThemeColors } from '@/lib/theme';

const ZEFAME_URL = 'https://zefame.com/en/free-services';

export default function ToolSuntikXenScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { bootstrap } = useAuth();
  const [reloadKey, setReloadKey] = useState(0);

  const canAccess = Boolean(bootstrap?.customer?.reseller?.capabilities?.auto_create);

  if (!canAccess) {
    return (
      <View style={[styles.lockWrap, { backgroundColor: c.bg }]}>
        <View style={styles.lockCard}>
          <Text style={styles.lockTitle}>Langganan Diperlukan</Text>
          <Text style={styles.lockDesc}>
            Fitur Suntik Xen hanya tersedia untuk akun yang memiliki langganan aktif.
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
    <View style={[styles.container, { backgroundColor: c.bg, paddingBottom: insets.bottom }]}>
      <View style={styles.topBar}>
        <Text style={styles.topHint} numberOfLines={1}>
          Suntik Xen · Jalur langsung dari perangkat kamu
        </Text>
        <Pressable
          onPress={() => setReloadKey((k) => k + 1)}
          style={({ pressed }) => [styles.reloadBtn, pressed && { opacity: 0.75 }]}>
          <RefreshCw size={13} color="#F1F1F2" />
          <Text style={styles.reloadText}>Muat Ulang</Text>
        </Pressable>
      </View>

      {Platform.OS === 'web' ? (
        <View style={styles.frameWrap}>
          <iframe
            key={reloadKey}
            title="Suntik Xen"
            src={ZEFAME_URL}
            style={{ width: '100%', height: '100%', border: 0, backgroundColor: '#101113' }}
            allow="clipboard-write"
          />
        </View>
      ) : (
        <View style={styles.frameWrap}>
          <WebView
            key={reloadKey}
            source={{ uri: ZEFAME_URL }}
            javaScriptEnabled
            domStorageEnabled
            thirdPartyCookiesEnabled
            sharedCookiesEnabled
            startInLoadingState
            renderLoading={() => (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator size="large" color="#FFFFFF" />
              </View>
            )}
            style={{ flex: 1, backgroundColor: '#101113' }}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    backgroundColor: '#17181B',
  },
  topHint: { color: '#A7A9AE', fontSize: 11.5, flex: 1 },
  reloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#202125',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  reloadText: { color: '#F1F1F2', fontSize: 11.5, fontWeight: '700' },
  frameWrap: { flex: 1, backgroundColor: '#101113' },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#101113',
  },
  lockWrap: { flex: 1, padding: 16, justifyContent: 'center' },
  lockCard: {
    backgroundColor: '#17181B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 18,
    padding: 20,
    gap: 10,
  },
  lockTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  lockDesc: { color: '#A7A9AE', fontSize: 13, lineHeight: 19 },
  whiteBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  whiteBtnText: { color: '#101113', fontWeight: '800', fontSize: 13 },
});
