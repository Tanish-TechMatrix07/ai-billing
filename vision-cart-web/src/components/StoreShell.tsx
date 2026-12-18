"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Brand, Icon } from "@/components/Ui";
import { api, logout, useAccess } from "@/lib/api";

export default function StoreShell({
  billing = false,
  children,
}: {
  billing?: boolean;
  children: React.ReactNode;
}) {
  const path = usePathname(),
    router = useRouter(),
    access = useAccess(!billing);
  const [mode, setMode] = useState(() =>
    typeof window === "undefined"
      ? "expanded"
      : localStorage.getItem("vc.sidebar") || "expanded",
  );
  const collapsed = mode === "collapsed";
  function switchMode(next: "collapsed" | "expanded" | "closed") {
    setMode(next);
    localStorage.setItem("vc.sidebar", next);
  }
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const dismiss = () => setOpen(false);
  useEffect(() => {
    if (!open) return;
    const desktop = matchMedia("(min-width: 1021px)");
    const reset = () => setOpen(false);
    desktop.addEventListener("change", reset);
    const opener = trigger.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    return () => {
      desktop.removeEventListener("change", reset);
      document.body.style.overflow = overflow;
      opener?.focus({ preventScroll: true });
    };
  }, [open]);
  const search = useRef<HTMLInputElement>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        search.current &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        setOpen(false);
        requestAnimationFrame(() => search.current?.focus());
      }
      if (e.key === "Escape") setOpen(false);
    }
    const ping = () =>
      fetch(api + "/ready", { signal: AbortSignal.timeout(5000) })
        .then((r) => setOnline(r.ok))
        .catch(() => setOnline(false));
    void ping();
    const id = setInterval(ping, 30000);
    document.addEventListener("keydown", keys);
    return () => {
      clearInterval(id);
      document.removeEventListener("keydown", keys);
    };
  }, []);
  if (!access) return null;
  const admin = sessionStorage.getItem("role") === "admin";
  return (
    <div className={"shell " + mode}>
      {open && (
        <button
          className="shade"
          tabIndex={-1}
          onClick={() => setOpen(false)}
          aria-label="Dismiss navigation"
        />
      )}
      <aside
        id="sidebar"
        aria-label="Store navigation"
        className={open ? "open" : ""}
      >
        <div className="sidebarHead">
          <Link
            href={admin ? "/admin" : "/billing"}
            className="identity"
            aria-label="VisionCart home"
            onClick={dismiss}
          >
            <Brand />
          </Link>
          <div className="sidebarButtons">
            <button
              className="panelToggle"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              aria-controls="sidebar"
              onClick={() => switchMode(collapsed ? "expanded" : "collapsed")}
            >
              <Icon name="panel" size={19} />
            </button>
            <button
              className="panelToggle"
              aria-label="Close sidebar"
              title="Close sidebar"
              onClick={() => switchMode("closed")}
            >
              <Icon name="close" size={19} />
            </button>
          </div>
          <button
            className="burger"
            ref={closeButton}
            aria-label="Close navigation"
            onClick={dismiss}
          >
            <Icon name="close" />
          </button>
        </div>
        <nav>
          {(
            [
              ["/admin", "grid", "Dashboard"],
              ["/admin/inventory", "box", "Inventory"],
              ["/admin/customers", "customers", "Customers"],
              ["/admin/sales", "history", "Sales history"],
              ["/admin/registration", "camera", "Add product"],
              ["/billing", "cart", "Billing"],
            ] as const
          )
            .filter(([href]) => admin || href === "/billing")
            .map(([href, icon, label]) => (
              <Link
                key={href}
                href={href}
                title={collapsed ? label : undefined}
                aria-label={label}
                onClick={() => setOpen(false)}
                aria-current={path === href ? "page" : undefined}
              >
                <Icon name={icon} />
                <span>{label}</span>
              </Link>
            ))}
        </nav>
        <div className="sideEnd">
          <div
            title={
              online === null
                ? "Connecting"
                : online
                  ? "System online"
                  : "System offline"
            }
            className={"connection " + (online ? "" : "muted")}
          >
            <i />
            <span>
              {online === null
                ? "Connecting"
                : online
                  ? "System online"
                  : "System offline"}
            </span>
          </div>
          <Link
            href="/login"
            aria-label="Sign out"
            title="Sign out"
            onClick={logout}
          >
            <Icon name="logout" />
            <span>Sign out</span>
          </Link>
        </div>
      </aside>
      <div className="workspace" inert={open}>
        <div className="bar">
          {mode === "closed" && (
            <button
              className="panelToggle"
              aria-label="Open sidebar"
              title="Open sidebar"
              aria-controls="sidebar"
              onClick={() => switchMode("expanded")}
            >
              <Icon name="menu" />
            </button>
          )}
          <button
            className="burger"
            ref={trigger}
            aria-controls="sidebar"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
          >
            <Icon name="menu" />
          </button>
          {admin ? (
            <form
              className="search"
              onSubmit={(e) => {
                e.preventDefault();
                router.push(
                  "/admin/inventory?q=" +
                    encodeURIComponent(search.current!.value.trim()),
                );
                search.current!.value = "";
              }}
            >
              <Icon name="search" />
              <input
                aria-label="Search inventory"
                ref={search}
                placeholder="Search products…"
              />
              <kbd>Ctrl K</kbd>
            </form>
          ) : (
            <div className="staffBar">
              <Icon name="cart" />
              Billing
            </div>
          )}
          <div className="date">
            <Icon name="date" size={18} />
            {new Date().toLocaleDateString("en-GB", {
              weekday: "short",
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </div>
          <div className="account">
            <span className="avatar">{admin ? "A" : "S"}</span>
            {admin ? "Admin" : "Staff"}
          </div>
        </div>
        <main className={billing ? "billing" : undefined}>{children}</main>
      </div>
    </div>
  );
}
