import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api } from './api';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function notifyLocalRestock(productName: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Restock Xensyisme',
        body: `${productName} baru saja restock. Cek katalog sekarang.`,
        ...(Platform.OS === 'android' ? { channelId: 'restock' } : {}),
      },
      trigger: null,
    });
  } catch {
    // Never block storefront UI on notification errors
  }
}

export async function registerDevicePushToken(sessionToken?: string | null): Promise<string> {
  if (Platform.OS === 'web') {
    throw new Error('Notifikasi HP hanya tersedia di aplikasi Android/iOS.');
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    finalStatus = req.status;
  }
  if (finalStatus !== 'granted') {
    throw new Error('Izin notifikasi ditolak. Aktifkan izin notifikasi di Pengaturan HP.');
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('restock', {
      name: 'Restock',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  // Try remote Expo Push Token (works when Firebase google-services.json is bundled in APK).
  // If APK was built without Firebase, fall back cleanly to local Android restock notifications.
  try {
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;
    const expoToken = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    const raw = String(expoToken.data || '').trim();
    if (raw && /^(?:ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/.test(raw)) {
      await api.registerPush(raw, sessionToken);
      return raw;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (!/firebase|googleServicesFile|fcm/i.test(msg)) {
      throw new Error('Gagal mendaftarkan notifikasi. Coba lagi nanti.');
    }
  }

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Notifikasi Xensyisme Aktif',
      body: 'Kamu akan menerima info restock terbaru langsung di HP.',
      ...(Platform.OS === 'android' ? { channelId: 'restock' } : {}),
    },
    trigger: null,
  });
  return 'local-restock';
}
