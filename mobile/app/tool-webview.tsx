import { useMemo } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useAuth } from '@/lib/auth';
import { API_BASE_URL } from '@/lib/config';
import { useThemeColors } from '@/lib/theme';

const ALLOWED_TOOL_PATHS: Record<string, string> = {
  'temp-mail': '/tools/temp-mail',
  emailqu: '/tools/emailqu',
  'nf-xen': '/tools/nf-xen',
  'am-xen': '/tools/am-xen',
  'nf-auto-gen': '/tools/nf-auto-gen',
  'cookie-convert-v2': '/tools/cookie-convert-v2',
};

export default function ToolWebViewScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const params = useLocalSearchParams<{ tool?: string; title?: string }>();
  const toolKey = params.tool || '';
  const safePath = ALLOWED_TOOL_PATHS[toolKey];
  const title = params.title || 'Tools Xensyisme';

  // Pass client-side hash ONLY to whitelisted same-origin API_BASE_URL tool paths (never sent over HTTP / never to external hosts).
  const targetUrl = safePath
    ? `${API_BASE_URL}${safePath}${token ? `#xt=${encodeURIComponent(token)}` : ''}`
    : '';

  // Inject customer token ONLY when the loaded page origin strictly matches API_BASE_URL.
  const injectedJs = useMemo(() => {
    if (!token) return 'true;';
    const safeOrigin = JSON.stringify(new URL(API_BASE_URL).origin);
    const safeToken = JSON.stringify(token);
    return `
      (function() {
        try {
          if (window.location.origin === ${safeOrigin}) {
            window.localStorage.setItem('xensy_token', ${safeToken});
            window.localStorage.setItem('xensy_customer_token', ${safeToken});
          }
        } catch (e) {}
      })();
      true;
    `;
  }, [token]);

  return (
    <View style={[styles.container, { backgroundColor: c.bg, paddingBottom: insets.bottom }]}>
      <Stack.Screen options={{ title }} />
      {!safePath ? (
        <View style={styles.center}>
          <Text style={{ color: '#F87171', fontSize: 13 }}>Tool tidak valid.</Text>
        </View>
      ) : Platform.OS === 'web' ? (
        <View style={styles.flex}>
          {/* Expo Web renders embedded same-origin/dev frame inside the app screen */}
          <iframe
            title={title}
            src={targetUrl}
            style={{ flex: 1, width: '100%', height: '100%', border: 0, backgroundColor: '#101113' }}
          />
        </View>
      ) : (
        <WebView
          source={{ uri: targetUrl }}
          injectedJavaScriptBeforeContentLoaded={injectedJs}
          javaScriptEnabled
          domStorageEnabled
          startInLoadingState
          renderLoading={() => (
            <View style={[styles.loadingOverlay, { backgroundColor: c.bg }]}>
              <ActivityIndicator size="large" color={c.primary} />
            </View>
          )}
          style={{ flex: 1, backgroundColor: c.bg }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
