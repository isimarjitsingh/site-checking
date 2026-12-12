import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import * as api from '../api/backend';

/**
 * Push registration is strictly best-effort: Expo Go (Android) and simulators cannot receive
 * remote push, so every failure resolves to null and the in-app inbox remains the source
 * of truth. A physical dev/release build with an EAS projectId gets real tokens.
 */
export async function registerPushToken(): Promise<string | null> {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Site alerts',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    let granted = existing.granted;
    if (!granted) {
      granted = (await Notifications.requestPermissionsAsync()).granted;
    }
    if (!granted) return null;

    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    await api.registerDeviceToken(token, Platform.OS === 'android' ? 'android' : 'ios');
    return token;
  } catch {
    return null;
  }
}

export async function unregisterPushToken(token: string | null): Promise<void> {
  if (!token) return;
  try {
    await api.unregisterDeviceToken(token, Platform.OS === 'android' ? 'android' : 'ios');
  } catch {
    // best-effort: a stale token is harmless (Expo reports DeviceNotRegistered, we prune then)
  }
}
