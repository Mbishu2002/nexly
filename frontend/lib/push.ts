/* Push registration.
 *
 * The backend sends through FCM HTTP v1, so every device must register an
 * FCM registration token. Android's native device token already is one. On
 * iOS the native token is an APNs token, which FCM cannot address, so the
 * Firebase SDK (@react-native-firebase/messaging) swaps it for an FCM token;
 * FCM then relays to APNs with the key uploaded in the Firebase console.
 *
 * expo-notifications still handles the permission prompt, the Android
 * channel and foreground display. Registration is best-effort: a refusal or
 * a missing native module (Expo Go, web) never blocks the app. */

import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { api } from "@/lib/api";

let registered: string | null = null;

/** The FCM token from the Firebase SDK, or null while it is not installed.
 *
 * Firebase is not installed yet (TODO.md -> iOS push). Until it is, Android
 * registers its native token, which is already an FCM token, and iOS skips
 * registration: its native token is an APNs token, which FCM rejects.
 * Metro resolves `require` at bundle time, so the import must not exist
 * before the package does. Once `@react-native-firebase/messaging` is in:
 *
 *   const m = require("@react-native-firebase/messaging");
 *   const messaging = m.getMessaging();
 *   if (Platform.OS === "ios") await m.registerDeviceForRemoteMessages(messaging);
 *   return (await m.getToken(messaging)) || null;
 */
async function firebaseToken(): Promise<string | null> {
  return null;
}

export async function registerForPush(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const current = await Notifications.getPermissionsAsync();
    const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
    if (!granted) return;

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Nexly",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    let token = await firebaseToken();
    if (!token && Platform.OS === "android") {
      // Android's native token is an FCM token even without the Firebase SDK.
      token = String((await Notifications.getDevicePushTokenAsync()).data);
    }
    // iOS without Firebase only has an APNs token, which FCM rejects: skip.
    if (!token || token === registered) return;
    await api.registerDevice({ token, platform: Platform.OS === "ios" ? "ios" : "android" });
    registered = token;
  } catch {
    // Simulators have no push token; a failed call retries on next launch.
  }
}

/** Called before signing out so the next person on this device does not
 *  receive the previous account's notifications. */
export async function unregisterForPush(): Promise<void> {
  if (!registered) return;
  const token = registered;
  registered = null;
  await api.unregisterDevice(token).catch(() => {});
}
