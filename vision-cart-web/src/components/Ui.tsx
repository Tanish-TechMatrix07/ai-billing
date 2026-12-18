"use client";

import Link from "next/link";
import { useEffect, useState, useCallback, ReactNode, useRef } from "react";
import {
  Package,
  Plus,
  X,
  ScanLine,
  RefreshCw,
} from "lucide-react";
import { fetchProductPhoto, request } from "@/lib/api";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand">
      <span className="brandMark" aria-hidden>
        <ScanLine size={18} strokeWidth={2.3} />
      </span>
      {!compact && <span>VisionCart</span>}
    </span>
  );
}

export const money = (n: number) =>
  "₹" +
  n.toLocaleString("en-IN", {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  });

export type Product = {
  id: number;
  product_id: string;
  price: number;
  stock: number;
  created_at: string;
  parent_id?: string | null;
  real_diameter_mm?: number;
  profile?: string | null;
  photo_count?: number;
};

export type Sale = {
  id: number;
  product_id: string;
  quantity: number;
  total_amount: number;
  price_per_unit: number;
  sold_at: string;
  bill_id: number | null;
  customer_name: string | null;
};

export type BillSummary = {
  id: number;
  customer_id: number | null;
  customer_name: string | null;
  customer_phone: string | null;
  total: number;
  units: number;
  line_count: number;
  created_at: string;
};

export function useRows<T>(path: string) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const load = useCallback(async () => {
    try {
      const r = await request("/api/" + path);
      if (!r.ok) throw Error();
      setRows(await r.json());
      setStatus("");
    } catch {
      setStatus("Could not load " + path + ". Check your connection.");
    } finally {
      setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    const initial = setTimeout(load, 0);
    const id = setInterval(load, 15000);
    return () => {
      clearTimeout(initial);
      clearInterval(id);
    };
  }, [load]);
  return { rows, loading, status, load };
}

export function Header({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <header className="pageHeader">
      <div className="pageHeaderText">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="pageHeaderActions">{children}</div>}
    </header>
  );
}

export function Add({ label = "Add product" }: { label?: string }) {
  return (
    <Link className="btn primary" href="/admin/registration">
      <Plus size={18} />
      <span>{label}</span>
    </Link>
  );
}

export function Stock({ stock }: { stock: number }) {
  return (
    <span className={"badge " + (!stock ? "danger" : stock <= 3 ? "warn" : "ok")}>
      <i />
      {!stock ? "Out of stock" : stock <= 3 ? `Low (${stock})` : `${stock} in stock`}
    </span>
  );
}

export function ProductThumb({
  id,
  alt,
  size = 44,
}: {
  id?: number;
  alt: string;
  size?: number;
}) {
  const [loaded, setLoaded] = useState<{ id: number; url: string | null } | null>(
    null,
  );
  useEffect(() => {
    let active = true;
    if (!id) return;
    void fetchProductPhoto(id).then((url) => {
      if (active) setLoaded({ id, url });
    });
    return () => {
      active = false;
    };
  }, [id]);

  const src = id && loaded?.id === id ? loaded.url : null;

  return (
    <span
      className="thumb"
      style={{ width: size, height: size }}
      aria-label={src ? undefined : alt}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} />
      ) : (
        <Package size={Math.round(size * 0.45)} />
      )}
    </span>
  );
}

export function SkeletonList({ count = 4 }: { count?: number }) {
  return (
    <div className="skeletonList" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div className="skeletonRow" key={i}>
          <div className="skeletonBox thumbSkel" />
          <div className="skeletonLines">
            <div className="skeletonBox lineLg" />
            <div className="skeletonBox lineSm" />
          </div>
          <div className="skeletonBox chipSkel" />
        </div>
      ))}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="card emptyState" role="alert">
      <p className="errorText">{message}</p>
      {onRetry && (
        <button type="button" className="btn" onClick={onRetry}>
          <RefreshCw size={16} />
          Retry
        </button>
      )}
    </div>
  );
}

export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dlg = ref.current;
    if (dlg && !dlg.open) dlg.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialogHead">
        <h2>{title}</h2>
        <button
          type="button"
          className="iconBtn"
          aria-label="Close"
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>
      <div className="dialogBody">{children}</div>
    </dialog>
  );
}
