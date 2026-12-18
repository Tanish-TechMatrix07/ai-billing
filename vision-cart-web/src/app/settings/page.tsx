"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Bell,
  Users,
  PlusCircle,
  Server,
  LogOut,
  Smartphone,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import StoreShell from "@/components/StoreShell";
import { Header } from "@/components/Ui";
import { api, getPrefs, logout, setPref } from "@/lib/api";

export default function SettingsPage() {
  const [prefs, setPrefs] = useState(() => getPrefs());
  const [admin] = useState(() =>
    typeof window === "undefined"
      ? false
      : sessionStorage.getItem("role") === "admin",
  );
  const [readyInfo, setReadyInfo] = useState<{
    status: string;
    profile?: string;
    device?: string;
  } | null>(null);
  const [checking, setChecking] = useState(false);

  const checkServer = async () => {
    setChecking(true);
    try {
      const r = await fetch(api + "/ready", {
        signal: AbortSignal.timeout(5000),
      });
      if (!r.ok) throw Error();
      setReadyInfo(await r.json());
    } catch {
      setReadyInfo({ status: "offline" });
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      void checkServer();
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const toggle = (key: "sound" | "haptics") => {
    const next = !prefs[key];
    setPref(key, next);
    setPrefs({ ...prefs, [key]: next });
  };

  return (
    <StoreShell allowStaff>
      <Header
        title="Settings"
        subtitle="Scanner feedback, store shortcuts, and backend diagnostics."
      />

      <div className="settingsGrid">
        <section className="card sectionPad">
          <h2 className="sectionTitle">
            <Bell size={18} />
            Scanner feedback
          </h2>
          <div className="settingsRows">
            <label className="toggleRow">
              <div>
                <b>Sound chime on scan</b>
                <small>Play a short tone when an item is recognized</small>
              </div>
              <input
                type="checkbox"
                checked={prefs.sound}
                onChange={() => toggle("sound")}
              />
            </label>
            <label className="toggleRow">
              <div>
                <b>Haptic vibration</b>
                <small>Subtle vibration on scan and checkout (mobile)</small>
              </div>
              <input
                type="checkbox"
                checked={prefs.haptics}
                onChange={() => toggle("haptics")}
              />
            </label>
          </div>
        </section>

        {admin && (
          <section className="card sectionPad">
            <h2 className="sectionTitle">
              <Smartphone size={18} />
              Store management
            </h2>
            <div className="linkList">
              <Link href="/admin/registration" className="listNavRow">
                <span className="listNavLead">
                  <PlusCircle size={18} />
                  <span>
                    <b>Register new product</b>
                    <small>Guided photo capture &amp; AI indexing</small>
                  </span>
                </span>
                <ChevronRight size={18} />
              </Link>
              <Link href="/admin/customers" className="listNavRow">
                <span className="listNavLead">
                  <Users size={18} />
                  <span>
                    <b>Customers &amp; WhatsApp receipts</b>
                    <small>View customer directory and bill history</small>
                  </span>
                </span>
                <ChevronRight size={18} />
              </Link>
            </div>
          </section>
        )}

        <section className="card sectionPad">
          <div className="rowBetween">
            <h2 className="sectionTitle">
              <Server size={18} />
              AI backend status
            </h2>
            <button
              type="button"
              className="btn sm"
              disabled={checking}
              onClick={checkServer}
            >
              <RefreshCw size={15} />
              <span>{checking ? "Checking…" : "Check"}</span>
            </button>
          </div>
          <dl className="diagList">
            <div>
              <dt>API endpoint</dt>
              <dd>{api}</dd>
            </div>
            <div>
              <dt>Server status</dt>
              <dd>
                {readyInfo?.status === "ready"
                  ? "Ready"
                  : readyInfo?.status === "offline"
                    ? "Unavailable"
                    : "Checking…"}
              </dd>
            </div>
            {readyInfo?.profile && (
              <div>
                <dt>Model profile</dt>
                <dd>
                  {readyInfo.profile.toUpperCase()} ({readyInfo.device || "cpu"})
                </dd>
              </div>
            )}
            <div>
              <dt>Offline note</dt>
              <dd>
                Installable as a PWA. Active internet is required for AI product
                recognition and billing sync.
              </dd>
            </div>
          </dl>
        </section>

        <section className="card sectionPad">
          <h2 className="sectionTitle">
            <LogOut size={18} />
            Session
          </h2>
          <p className="helpText">
            Signed in as <b>{admin ? "Admin" : "Cashier / Staff"}</b>.
          </p>
          <div className="mt12">
            <Link
              href="/login"
              className="btn danger fullBtn"
              onClick={logout}
            >
              <LogOut size={17} />
              <span>Sign out</span>
            </Link>
          </div>
        </section>
      </div>
    </StoreShell>
  );
}
