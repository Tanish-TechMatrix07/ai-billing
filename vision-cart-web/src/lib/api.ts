import { useEffect, useSyncExternalStore } from "react";

export const api = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");
export const token = () => sessionStorage.getItem("token");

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
