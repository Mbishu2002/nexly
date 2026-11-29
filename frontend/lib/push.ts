/* Push registration.
 *
 * The backend sends through FCM, so it needs the native device token, not an
 * Expo push token. On Android that is an FCM token. On iOS it is an APNs
 * token, which FCM can only deliver to once the Firebase iOS SDK is set up --
 * see TODO.md. Registration is best-effort: a refusal never blocks the app. */

import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { api } from "@/lib/api";

let registered: string | null = null;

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

    const { data } = await Notifications.getDevicePushTokenAsync();
    const token = String(data);
    if (token === registered) return;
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
