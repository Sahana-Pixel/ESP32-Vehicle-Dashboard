/**
 * Android runtime permissions needed for a proper BLE companion flow:
 *  - BLUETOOTH_SCAN / BLUETOOTH_CONNECT (Android 12+, API 31+)
 *  - ACCESS_FINE_LOCATION (required for BLE scan results on older Android)
 * Older Android versions fall back to location-only. On non-Android or in
 * Expo Go web preview this resolves to a friendly "mock" result so the UI
 * flows can still be exercised.
 */
import { PermissionsAndroid, Platform } from "react-native";

export interface PermissionReport {
  bluetoothScan: boolean;
  bluetoothConnect: boolean;
  location: boolean;
  platform: string;
}

const PERMS = [
  PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
  PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
  PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
];

export async function requestBlePermissions(): Promise<PermissionReport> {
  if (Platform.OS !== "android") {
    return { bluetoothScan: true, bluetoothConnect: true, location: true, platform: Platform.OS };
  }
  try {
    const results = await PermissionsAndroid.requestMultiple(PERMS);
    const granted = (p: string) => results[p as keyof typeof results] === PermissionsAndroid.RESULTS.GRANTED;
    return {
      bluetoothScan: granted(PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN),
      bluetoothConnect: granted(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT),
      location: granted(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION),
      platform: "android",
    };
  } catch {
    return { bluetoothScan: false, bluetoothConnect: false, location: false, platform: "android" };
  }
}

/**
 * WhatsApp replies from the vehicle path use Android's notification-reply
 * mechanism: a NotificationListenerService (native module in the dev build)
 * finds WhatsApp's reply action for a conversation and fires its RemoteInput.
 * That native listener is the one piece that cannot live in Expo Go — the
 * bridge interface below is the seam; MockReplyBridge logs instead of sending.
 */
export interface ReplyBridge {
  sendWhatsAppReply(contact: string, message: string): Promise<{ sent: boolean; note: string }>;
}

export class MockReplyBridge implements ReplyBridge {
  async sendWhatsAppReply(contact: string, message: string) {
    return {
      sent: false,
      note: `Mock bridge: would reply to ${contact} with "${message}" via the phone's WhatsApp notification reply action (needs dev-build NotificationListenerService).`,
    };
  }
}
