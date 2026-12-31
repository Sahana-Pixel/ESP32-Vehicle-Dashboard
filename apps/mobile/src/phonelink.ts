import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, PermissionsAndroid } from "react-native";
import { requireOptionalNativeModule } from "expo";

/** The background service in modules/phone-link. Android only: iPhones don't let apps read other apps' notifications. */
interface PhoneLinkModule {
  status(): { allowed: boolean; canOpenApps: boolean; canReachPeople: boolean; canListen: boolean; link: "off" | "connecting" | "online" | "wrong-code" };
  openAccessSettings(): void;
  openAppsSettings(): void;
  configure(address: string, code: string, maps: boolean, music: boolean, messages: boolean, calls: boolean): void;
}
const native = requireOptionalNativeModule<PhoneLinkModule>("PhoneLink");

export interface Shared { maps: boolean; music: boolean; messages: boolean; calls: boolean }

/** Hands the chosen car and choices to the service, and follows how it is doing. */
export function usePhoneLink(address: string, code: string, { maps, music, messages, calls }: Shared) {
  const [status, setStatus] = useState(() => native?.status() ?? null);
  const refresh = useCallback(() => {
    const next = native?.status() ?? null;
    setStatus((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
  }, []);
  useEffect(() => { native?.configure(address, code, maps, music, messages, calls); }, [address, code, maps, music, messages, calls]);
  useEffect(() => {
    const timer = setInterval(() => { if (AppState.currentState === "active") refresh(); }, 1500);
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") refresh(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, [refresh]);
  const allowPeople = async () => {
    const P = PermissionsAndroid.PERMISSIONS;
    const got = await PermissionsAndroid.requestMultiple([P.READ_CONTACTS, P.CALL_PHONE]);
    // After two refusals Android stops asking, and only its own settings can change it.
    if (Object.values(got).includes(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN)) await Linking.openSettings();
    refresh();
  };
  const allowMic = async () => {
    const got = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    if (got === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) await Linking.openSettings();
    refresh();
  };
  return { status, allowMic, allow: () => native?.openAccessSettings(), allowApps: () => native?.openAppsSettings(), allowPeople };
}
