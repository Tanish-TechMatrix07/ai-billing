"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Home,
  Package,
  ScanLine,
  ReceiptText,
  Settings,
  Users,
  PlusCircle,
  Search,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  WifiOff,
} from "lucide-react";
import { Brand } from "@/components/Ui";
import { api, logout, useAccess } from "@/lib/api";

type NavItem = {
  href: string;
  label: string;
  icon: typeof Home;
  primary?: boolean;
  match?: (p: string) => boolean;
};

export default function StoreShell({
  billing = false,
  allowStaff = false,
  children,
}: {
  billing?: boolean;
  allowStaff?: boolean;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const access = useAccess(!(billing || allowStaff));
  const [collapsed, setCollapsed] = useState(() =>
    typeof window === "undefined"
      ? false
      : localStorage.getItem("vc.sidebar") === "collapsed",
  );
  const toggleSidebar = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem("vc.sidebar", next ? "collapsed" : "expanded");
  };

  const search = useRef<HTMLInputElement>(null);
  const [netOnline, setNetOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [serverState, setServerState] = useState<
    "checking" | "ready" | "slow" | "offline"
  >("checking");
  const [profile, setProfile] = useState<string>("");

  useEffect(() => {
    const onOnline = () => setNetOnline(true);
    const onOffline = () => {
      setNetOnline(false);
      setServerState("offline");
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const keys = (e: KeyboardEvent) => {
      if (
        search.current &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        search.current.focus();
      }
    };
    document.addEventListener("keydown", keys);

    let active = true;
    const ping = async () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        if (active) setServerState("offline");
        return;
      }
      const started = performance.now();
      try {
        const res = await fetch(api + "/ready", {
          signal: AbortSignal.timeout(5000),
        });
        if (!active) return;
        if (!res.ok) {
          setServerState("slow");
          return;
        }
        const data = await res.json();
        setProfile(String(data.profile || ""));
        setServerState(performance.now() - started > 2500 ? "slow" : "ready");
      } catch {
        if (active) setServerState("offline");
      }
    };
    void ping();
    const id = setInterval(ping, 25000);

    return () => {
      active = false;
      clearInterval(id);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("keydown", keys);
    };
  }, []);

  if (!access) return null;
  const admin = sessionStorage.getItem("role") === "admin";

  const sidebarItems: NavItem[] = admin
    ? [
        { href: "/admin", label: "Home", icon: Home, match: (p) => p === "/admin" },
        {
          href: "/admin/inventory",
          label: "Products",
          icon: Package,
          match: (p) => p.startsWith("/admin/inventory"),
        },
        {
          href: "/billing",
          label: "Scan & Bill",
          icon: ScanLine,
          primary: true,
          match: (p) => p.startsWith("/billing"),
        },
        {
          href: "/admin/sales",
          label: "Bills",
          icon: ReceiptText,
          match: (p) => p.startsWith("/admin/sales"),
        },
        {
          href: "/admin/customers",
          label: "Customers",
          icon: Users,
          match: (p) => p.startsWith("/admin/customers"),
        },
        {
          href: "/admin/registration",
          label: "Add product",
          icon: PlusCircle,
          match: (p) => p.startsWith("/admin/registration"),
        },
        {
          href: "/settings",
          label: "Settings",
          icon: Settings,
          match: (p) => p.startsWith("/settings"),
        },
      ]
    : [
        {
          href: "/billing",
          label: "Scan & Bill",
          icon: ScanLine,
          primary: true,
          match: (p) => p.startsWith("/billing"),
        },
        {
          href: "/settings",
          label: "Settings",
          icon: Settings,
          match: (p) => p.startsWith("/settings"),
        },
      ];

  const bottomTabs: NavItem[] = admin
    ? [
        { href: "/admin", label: "Home", icon: Home, match: (p) => p === "/admin" },
        {
          href: "/admin/inventory",
          label: "Products",
          icon: Package,
          match: (p) =>
            p.startsWith("/admin/inventory") ||
            p.startsWith("/admin/registration"),
        },
        {
          href: "/billing",
          label: "Scan",
          icon: ScanLine,
          primary: true,
          match: (p) => p.startsWith("/billing"),
        },
        {
          href: "/admin/sales",
          label: "Bills",
          icon: ReceiptText,
          match: (p) =>
            p.startsWith("/admin/sales") || p.startsWith("/admin/customers"),
        },
        {
          href: "/settings",
          label: "Settings",
          icon: Settings,
          match: (p) => p.startsWith("/settings"),
        },
      ]
    : [
        {
          href: "/billing",
          label: "Scan",
          icon: ScanLine,
          primary: true,
          match: (p) => p.startsWith("/billing"),
        },
        {
          href: "/settings",
          label: "Settings",
          icon: Settings,
          match: (p) => p.startsWith("/settings"),
        },
      ];

  const statusLabel = !netOnline
    ? "No internet"
    : serverState === "ready"
      ? profile
        ? `AI Ready (${profile})`
        : "AI Ready"
      : serverState === "slow"
        ? "Slow connection"
        : serverState === "checking"
          ? "Connecting…"
          : "Server offline";

  const statusClass =
    !netOnline || serverState === "offline"
      ? "danger"
      : serverState === "slow" || serverState === "checking"
        ? "warn"
        : "ok";

  return (
    <div className={"posShell " + (collapsed ? "isCollapsed" : "")}>
      <aside className="sidebar" aria-label="Desktop navigation">
        <div className="sidebarHead">
          <Link href={admin ? "/admin" : "/billing"} className="brandLink">
            <Brand compact={collapsed} />
          </Link>
          <button
            type="button"
            className="iconBtn"
            onClick={toggleSidebar}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>

        <nav className="sidebarNav">
          {sidebarItems.map((item) => {
            const IconCmp = item.icon;
            const current = item.match ? item.match(path) : path === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={
                  "sideLink " +
                  (item.primary ? "primarySide " : "") +
                  (current ? "active" : "")
                }
                aria-current={current ? "page" : undefined}
                title={collapsed ? item.label : undefined}
              >
                <IconCmp size={19} />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="sidebarFoot">
          <div className={"statusPill " + statusClass} title={statusLabel}>
            <i />
            {!collapsed && <span>{statusLabel}</span>}
          </div>
          <Link
            href="/login"
            className="sideLink"
            onClick={logout}
            title={collapsed ? "Sign out" : undefined}
          >
            <LogOut size={19} />
            {!collapsed && <span>Sign out</span>}
          </Link>
        </div>
      </aside>

      <div className="posWorkspace">
        <header className="topBar">
          <Link
            href={admin ? "/admin" : "/billing"}
            className="mobileBrand"
            aria-label="VisionCart Home"
          >
            <Brand />
          </Link>

          {admin && (
            <form
              className="topSearch"
              onSubmit={(e) => {
                e.preventDefault();
                const q = search.current?.value.trim() || "";
                router.push(
                  "/admin/inventory" + (q ? "?q=" + encodeURIComponent(q) : ""),
                );
                if (search.current) search.current.value = "";
              }}
            >
              <Search size={16} />
              <input
                ref={search}
                aria-label="Search products"
                placeholder="Search products…"
              />
              <kbd>Ctrl K</kbd>
            </form>
          )}

          <div className="topMeta">
            <span className={"statusPill " + statusClass}>
              {!netOnline ? <WifiOff size={13} /> : <i />}
              <span className="statusText">{statusLabel}</span>
            </span>
            <span className="roleChip" title={admin ? "Admin" : "Staff"}>
              <span className="roleAvatar">{admin ? "A" : "S"}</span>
              <span className="roleLabel">{admin ? "Admin" : "Staff"}</span>
            </span>
          </div>
        </header>

        {!netOnline && (
          <div className="offlineBanner" role="status">
            <WifiOff size={15} />
            <span>
              You are offline. Cloud AI product recognition requires an internet
              connection.
            </span>
          </div>
        )}

        <main className={"posMain " + (billing ? "isBilling" : "")}>
          {children}
        </main>
      </div>

      <nav className="bottomNav" aria-label="Mobile navigation">
        {bottomTabs.map((item) => {
          const IconCmp = item.icon;
          const current = item.match ? item.match(path) : path === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={
                "bottomTab " +
                (item.primary ? "scanTab " : "") +
                (current ? "active" : "")
              }
              aria-current={current ? "page" : undefined}
            >
              <span className="tabIconWrap">
                <IconCmp size={item.primary ? 22 : 20} strokeWidth={2.1} />
              </span>
              <span className="tabLabel">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
