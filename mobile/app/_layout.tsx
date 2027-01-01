import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Alert, Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import 'react-native-reanimated';

import { I18nProvider } from '@/lib/i18n';
import { AuthProvider } from '@/lib/auth';
import { XENSY_COLORS } from '@/lib/theme';
import { XensySplash } from '@/components/XensySplash';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

const XensyDarkTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: XENSY_COLORS.primary,
    background: XENSY_COLORS.bg,
    card: XENSY_COLORS.surface,
    text: XENSY_COLORS.text,
    border: XENSY_COLORS.border,
    notification: XENSY_COLORS.primary,
  },
};

export default function RootLayout() {
  const router = useRouter();
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1 },
        },
      }),
  );

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  // Open target menu (e.g. /tool-claude-reff) when user taps a push notification.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const openLink = (data: Record<string, unknown> | undefined) => {
      const link = typeof data?.link === 'string' ? data.link.trim() : '';
      if (link && link.startsWith('/') && link !== '/') {
        router.push(link as never);
      }
    };
    const sub = Notifications.addNotificationResponseReceivedListener((res) => {
      openLink(res.notification.request.content.data as Record<string, unknown> | undefined);
    });
    void Notifications.getLastNotificationResponseAsync()
      .then((res) => {
        if (res) openLink(res.notification.request.content.data as Record<string, unknown> | undefined);
      })
      .catch(() => {});
    return () => sub.remove();
  }, [router]);

  // Silent OTA check on native production builds — updates app without user reinstalling APK/IPA.
  useEffect(() => {
    if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) return;
    let active = true;
    (async () => {
      try {
        const res = await Updates.checkForUpdateAsync();
        if (!active || !res.isAvailable) return;
        await Updates.fetchUpdateAsync();
        if (!active) return;
        Alert.alert(
          'Update Tersedia',
          'Pembaruan fitur Xensyisme sudah siap tanpa perlu install ulang. Terapkan sekarang?',
          [
            { text: 'Nanti', style: 'cancel' },
            { text: 'Terapkan', onPress: () => void Updates.reloadAsync() },
          ],
        );
      } catch {
        // Ignore offline/network check errors; will retry on next launch.
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (!loaded) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <AuthProvider>
          <ThemeProvider value={XensyDarkTheme}>
            <StatusBar style="light" />
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: XENSY_COLORS.bg },
                headerTintColor: XENSY_COLORS.text,
                headerShadowVisible: false,
                contentStyle: { backgroundColor: XENSY_COLORS.bg },
              }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen
                name="auth"
                options={{ title: 'Masuk atau Daftar', presentation: 'modal' }}
              />
              <Stack.Screen name="checkout" options={{ title: 'Pembayaran QRIS' }} />
              <Stack.Screen name="library/[id]" options={{ title: 'Detail Pesanan' }} />
              <Stack.Screen name="tool-ai-image" options={{ title: 'AI Generate Gambar' }} />
              <Stack.Screen name="tool-drama" options={{ title: 'Nonton Drama' }} />
              <Stack.Screen name="tool-free-nokos" options={{ title: 'Free Nokos Xen' }} />
              <Stack.Screen name="tool-suntik-xen" options={{ title: 'Suntik Xen' }} />
              <Stack.Screen name="tool-smm-v2" options={{ title: 'SMM V2' }} />
              <Stack.Screen name="tool-nf-converter" options={{ title: 'NF Converter' }} />
              <Stack.Screen name="tool-am-xen" options={{ title: 'Alight Motion (AM XEN)' }} />
              <Stack.Screen name="tool-claude-reff" options={{ title: 'Auto Hash Claude' }} />
              <Stack.Screen name="tool-chatgpt-claim" options={{ title: 'ChatGPT' }} />
              <Stack.Screen name="tool-chatgpt-v2-plus" options={{ title: 'ChatGPT V2 Plus' }} />
              <Stack.Screen name="tool-api-ai" options={{ title: 'API AI' }} />
              <Stack.Screen name="tool-nfxen-v2" options={{ title: 'NF XEN V2' }} />
              <Stack.Screen name="tool-cookie-convert-v3" options={{ title: 'Cookie Convert V3' }} />
              <Stack.Screen name="tool-webview" options={{ title: 'Tools Xensyisme' }} />
            </Stack>
            <XensySplash />
          </ThemeProvider>
        </AuthProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
