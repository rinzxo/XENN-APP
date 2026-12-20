import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api } from './api';

export async function registerDevicePushToken(sessionToken?: string | null): Promise<string> {
  if (Platform.OS === 'web') {
    throw new Error('Push native hanya tersedia di Android/iOS.');
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    finalStatus = req.status;
  }
  if (finalStatus !== 'granted') {
    throw new Error('Izin notifikasi ditolak.');
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('restock', {
      name: 'Restock',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  // shortcut: uses native FCM/APNs device token; server push.server.ts expects FCM token (Android works directly, iOS needs Firebase Messaging config).
  const deviceToken = await Notifications.getDevicePushTokenAsync();
  const raw = String(deviceToken.data || '').trim();
  if (!raw || raw.length < 20) {
    throw new Error('Token perangkat tidak tersedia (coba di HP asli, bukan emulator tanpa Google Play Services).');
  }

  await api.registerPush(raw, sessionToken);
  return raw;
}

