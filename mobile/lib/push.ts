import Constants from 'expo-constants';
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

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;
  const expoToken = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  const raw = String(expoToken.data || '').trim();
  if (!raw || !/^(?:ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/.test(raw)) {
    throw new Error('Token notifikasi Expo tidak tersedia (coba di HP fisik).');
  }

  await api.registerPush(raw, sessionToken);
  return raw;
}
