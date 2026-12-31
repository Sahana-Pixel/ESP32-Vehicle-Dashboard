import { PermissionsAndroid, Platform } from "react-native";

/** Android 12+ asks for Nearby devices; older versions need Location to scan. iOS asks by itself. */
export async function requestBlePermissions(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  const P = PermissionsAndroid.PERMISSIONS;
  const need = Number(Platform.Version) >= 31 ? [P.BLUETOOTH_SCAN, P.BLUETOOTH_CONNECT] : [P.ACCESS_FINE_LOCATION];
  const got = await PermissionsAndroid.requestMultiple(need);
  return need.every((p) => got[p] === PermissionsAndroid.RESULTS.GRANTED);
}
