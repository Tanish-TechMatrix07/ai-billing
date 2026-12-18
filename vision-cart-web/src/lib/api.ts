import { useEffect, useSyncExternalStore } from "react";

export const api = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

export const token = () =>
  typeof window === "undefined" ? null : sessionStorage.getItem("token");

export async function request(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + token());
  const response = await fetch(api + path, { ...init, headers });
  if (response.status === 401 || response.status === 403) {
    location.replace("/login");
    throw Error("Sign in again");
  }
  return response;
}

export function logout() {
  void request("/api/logout", {
    method: "POST",
    body: "",
    keepalive: true,
  }).catch(() => {});
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("role");
}

const subscribe = () => () => {};
export function useAccess(admin = false) {
  const ok = useSyncExternalStore(
    subscribe,
    () =>
      Boolean(token()) &&
      (!admin || sessionStorage.getItem("role") === "admin"),
    () => false,
  );
  useEffect(() => {
    if (!token() || (admin && sessionStorage.getItem("role") !== "admin"))
      location.replace("/login");
  }, [admin]);
  return ok;
}

const photoCache = new Map<number, string | null>();
const pendingPhotos = new Map<number, Promise<string | null>>();

export async function fetchProductPhoto(id: number): Promise<string | null> {
  if (photoCache.has(id)) return photoCache.get(id) ?? null;
  if (pendingPhotos.has(id)) return pendingPhotos.get(id)!;
  const p = (async () => {
    try {
      const res = await fetch(`${api}/api/products/${id}/photo`, {
        headers: { Authorization: "Bearer " + token() },
      });
      if (!res.ok) {
        photoCache.set(id, null);
        return null;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      photoCache.set(id, url);
      return url;
    } catch {
      return null;
    } finally {
      pendingPhotos.delete(id);
    }
  })();
  pendingPhotos.set(id, p);
  return p;
}

export function invalidateProductPhoto(id: number) {
  const prev = photoCache.get(id);
  if (prev) URL.revokeObjectURL(prev);
  photoCache.delete(id);
}

export type PosPrefs = {
  sound: boolean;
  haptics: boolean;
};

export function getPrefs(): PosPrefs {
  if (typeof window === "undefined") return { sound: true, haptics: true };
  return {
    sound: localStorage.getItem("vc.sound") !== "false",
    haptics: localStorage.getItem("vc.haptics") !== "false",
  };
}

export function setPref(key: keyof PosPrefs, value: boolean) {
  if (typeof window === "undefined") return;
  localStorage.setItem(`vc.${key}`, String(value));
}

let audioCtx: AudioContext | null = null;

export function triggerFeedback(kind: "scan" | "error" | "checkout") {
  if (typeof window === "undefined") return;
  const prefs = getPrefs();
  if (prefs.haptics && typeof navigator.vibrate === "function") {
    if (kind === "scan") navigator.vibrate(25);
    else if (kind === "checkout") navigator.vibrate([30, 40, 50]);
    else navigator.vibrate([40, 30, 40]);
  }
  if (!prefs.sound) return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;
    audioCtx = audioCtx || new Ctx();
    if (audioCtx.state === "suspended") void audioCtx.resume();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    if (kind === "scan") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1174, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (kind === "checkout") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.25);
    } else {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(240, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    }
  } catch {
    // Ignore audio context restrictions
  }
}
