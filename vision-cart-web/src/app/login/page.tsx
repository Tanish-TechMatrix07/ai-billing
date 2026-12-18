"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Brand, Icon } from "@/components/Ui";
import { api } from "@/lib/api";

export default function Login() {
  const router = useRouter();
  const [role, setRole] = useState("admin"),
    [show, setShow] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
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
            ? "Too many attempts. Wait a minute."
            : "Check your role and password.",
        );
        setBusy(false);
        return;
      }
      sessionStorage.setItem("token", (await res.json()).token);
      sessionStorage.setItem("role", role);
      router.replace(role === "admin" ? "/admin" : "/billing");
    } catch {
      setError("Cannot reach the store server.");
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <Brand />
      <form onSubmit={submit} className="card fields">
        <div>
          <h1>Sign in</h1>
          <p>Choose your role to access the store.</p>
        </div>
        <div className="roles">
          {["admin", "staff"].map((r) => (
            <button
              type="button"
              key={r}
              disabled={busy}
              aria-pressed={role === r}
              onClick={() => {
                setRole(r);
                setError("");
              }}
            >
              <Icon name={r === "admin" ? "user" : "cart"} />
              {r === "admin" ? "Admin" : "Staff"}
            </button>
          ))}
        </div>
        <label>
          Password
          <span className="password">
            <input
              type={show ? "text" : "password"}
              required
              autoComplete="current-password"
              name="password"
              placeholder="Enter your password"
            />
            <button
              type="button"
              aria-label={show ? "Hide password" : "Show password"}
              aria-pressed={show}
              onClick={() => setShow(!show)}
            >
              <Icon name="eye" />
            </button>
          </span>
        </label>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
          <Icon name="arrow" size={18} />
        </button>
      </form>
    </main>
  );
}
