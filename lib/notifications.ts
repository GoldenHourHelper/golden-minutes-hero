import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

// Foreground display behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

let configured = false;
async function configureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('help-requests', {
    name: 'HELP通知',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 300, 150, 300],
    lightColor: '#dc2626',
    sound: 'default',
  });
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (!configured) {
    await configureChannel();
    configured = true;
  }
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function registerForPushNotificationsAsync(): Promise<
  string | null
> {
  if (!Device.isDevice) return null;
  const granted = await ensureNotificationPermission();
  if (!granted) return null;

  // In Expo Go SDK 53+, remote push tokens are not available; fail gracefully.
  try {
    const projectId =
      (Constants.expoConfig?.extra as any)?.eas?.projectId ??
      (Constants as any).easConfig?.projectId;
    const token = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    return token.data;
  } catch (e) {
    console.warn('[push] token unavailable (likely Expo Go limitation):', e);
    return null;
  }
}

export async function showLocalHelpNotification(situation: string) {
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: '🆘 救助要請',
        body: `${situation || '緊急'} - 受信箱を確認してください`,
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.MAX,
      },
      trigger: null,
    });
  } catch (e) {
    console.warn('local notification error:', e);
  }
}

export async function showLocalInfoNotification(title: string, body: string) {
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: 'default' },
      trigger: null,
    });
  } catch (e) {
    console.warn('local notification error:', e);
  }
}
