import { useEffect } from "react";
import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { api } from "./api";
import { platform } from "./auth";
import { mobileHref } from "./links";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: true,
  }),
});

/**
 * Ask for permission and register this device's Expo push token with the
 * API. Push delivery needs an EAS project id; without one (local development)
 * the app still receives in-app notifications over the socket.
 */
export async function registerForPush(): Promise<string | null> {
  if (!Device.isDevice) return null;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", { name: "Learnova", importance: Notifications.AndroidImportance.DEFAULT });
  }
  const current = await Notifications.getPermissionsAsync();
  const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await api.notifications.registerPushToken({ token, platform, deviceName: Device.deviceName ?? undefined });
  return token;
}

/** Register for push once signed in, and open the linked screen when a notification is tapped. */
export function usePushNotifications(userId: string | null | undefined, segment: string | null) {
  useEffect(() => {
    if (!userId) return;
    registerForPush().catch(() => undefined);
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const link = response.notification.request.content.data?.link;
      const href = typeof link === "string" && segment ? mobileHref(segment, link) : null;
      router.push((href ?? (segment ? `/${segment}/notifications` : "/")) as never);
    });
    return () => sub.remove();
  }, [userId, segment]);
}
