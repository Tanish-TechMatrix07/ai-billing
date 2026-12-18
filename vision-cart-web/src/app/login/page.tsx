"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
  ShoppingBag,
  WifiOff,
} from "lucide-react";
import { Brand } from "@/components/Ui";
import { api } from "@/lib/api";

export default function Login() {
  const router = useRouter();
  const [role, setRole] = useState<"admin" | "staff">("admin");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [serverOk, setServerOk] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    fetch(api + "/ready", { signal: AbortSignal.timeout(4500) })
      .then((r) => {
        if (active) setServerOk(r.ok);
      })
      .catch(() => {
        if (active) setServerOk(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const password = new FormData(e.currentTarget).get("password");
    try {
      const res = await fetch(api + "/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, password }),
      });
      if (!res.ok) {
        setError(
          res.status === 429
            ? "Too many login attempts. Wait a minute and try again."
            : "Incorrect password for the selected role.",
        );
        setBusy(false);
        return;
      }
      sessionStorage.setItem("token", (await res.json()).token);
      sessionStorage.setItem("role", role);
      router.replace(role === "admin" ? "/admin" : "/billing");
    } catch {
      setError(
        "Cannot reach the store server. Confirm the backend is online.",
      );
      setBusy(false);
    }
  }

  return (
    <main className="loginShell">
      <div className="loginWrap">
        <div className="loginBrand">
          <Brand />
          <span
            className={
              "statusPill " +
              (serverOk === null ? "warn" : serverOk ? "ok" : "danger")
            }
          >
            {serverOk === false ? <WifiOff size={13} /> : <i />}
            <span>
              {serverOk === null
                ? "Checking server…"
                : serverOk
                  ? "Store online"
                  : "Server offline"}
            </span>
          </span>
        </div>

        <form onSubmit={submit} className="card loginCard">
          <div>
            <h1>Sign in to POS</h1>
            <p className="subText">
              Select your counter role to open billing and inventory.
            </p>
          </div>

          <div className="roleSwitch" role="group" aria-label="Role">
            <button
              type="button"
              disabled={busy}
              aria-pressed={role === "admin"}
              onClick={() => {
                setRole("admin");
                setError("");
              }}
            >
              <ShieldCheck size={17} />
              Admin
            </button>
            <button
              type="button"
              disabled={busy}
              aria-pressed={role === "staff"}
              onClick={() => {
                setRole("staff");
                setError("");
              }}
            >
              <ShoppingBag size={17} />
              Cashier / Staff
            </button>
          </div>

          <label className="field">
            <span>Password</span>
            <span className="passwordWrap">
              <input
                type={show ? "text" : "password"}
                required
                autoComplete="current-password"
                name="password"
                placeholder="Enter role password"
              />
              <button
                type="button"
                className="iconBtn"
                aria-label={show ? "Hide password" : "Show password"}
                aria-pressed={show}
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>

          {error && (
            <p className="alertBox" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="btn primary fullBtn" disabled={busy}>
            <span>{busy ? "Signing in…" : "Open POS"}</span>
            <ArrowRight size={18} />
          </button>
        </form>
      </div>
    </main>
  );
}
