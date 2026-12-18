"use client";
import Link from "next/link";
import { useEffect, useState, useCallback, ReactNode, useRef } from "react";
import { request } from "@/lib/api";

const paths = {
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  box: "M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5V13",
  layers: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  money: "M6 4h12M6 9h12M7 4h3a5 5 0 0 1 0 10H7l8 7",
  alert:
    "M10.4 4a1.85 1.85 0 0 1 3.2 0l8.1 14a1.8 1.8 0 0 1-1.6 2.7H3.9A1.8 1.8 0 0 1 2.3 18zM12 9v4.5M12 17h.01",
  history: "M5 2l3 2 4-2 4 2 3-2v20l-3-2-4 2-4-2-3 2zM9 9h6M9 14h4",
  camera: "M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  cart: "M2 4h3l3 12h10l3-9H6M11 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0M19 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0",
  plus: "M5 12h14M12 5v14",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  logout: "M11 3H4v18h7M9 12h12m-5-5 5 5-5 5",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  date: "M3 5h18v16H3zM3 10h18M8 3v4M16 3v4",
  user: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0",
  close: "M6 6l12 12M18 6 6 18",
  customers:
    "M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21a7 6 0 0 1 14 0M16 4a4 4 0 0 1 0 8m2 3q4 1 4 6",
  panel: "M3 3h18v18H3zM9 3v18M16 9l-3 3 3 3",
  menu: "M3 6h18M3 12h18M3 18h18",
  edit: "M4 16 17 3l4 4-13 13-5 1zM14 6l4 4",
  trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7",
  refresh: "M4 10a8 8 0 1 1 1 7M4 4v6h6",
  upload: "M4 15v5h16v-5M12 16V3M6 9l6-6 6 6",
  eye: "M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  check: "M5 12l5 5L20 6",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3",
  down: "M6 9l6 6 6-6",
};
export type SymbolName = keyof typeof paths;
export function Icon({ name, size = 20 }: { name: SymbolName; size?: number }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Brand() {
  return (
    <span className="brand">
      <svg width="37" height="37" viewBox="0 0 38 38" aria-hidden>
        <rect width="38" height="38" rx="11" fill="currentColor" />
        <path
          d="M8 11h3l5 14h9l5-14M15 15l5 6 6-10"
          fill="none"
          stroke="white"
          strokeWidth="2.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M16 29h1m7 0h1"
          stroke="white"
          strokeLinecap="round"
          strokeWidth="2.7"
        />
      </svg>
      VisionCart
    </span>
  );
}
export function Art({ check = false }: { check?: boolean }) {
  return (
    <svg
      aria-hidden
      className="art"
      viewBox="0 0 160 112"
      fill="none"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <ellipse cx="80" cy="98" rx="54" ry="6" fill="#e9f2f1" />
      <g stroke="#99c9c2">
        <path d="M26 36v10m-5-5h10M131 21v8m-4-4h8M127 76h6m-3-3v6" />
        <circle cx="38" cy="73" r="2" />
        <circle cx="113" cy="13" r="2" />
      </g>
      {check ? (
        <g stroke="#458b80">
          <rect x="49" y="16" width="62" height="80" rx="8" fill="#c7e8e0" />
          <rect x="55" y="22" width="50" height="68" rx="4" fill="white" />
          <rect x="68" y="11" width="24" height="14" rx="4" fill="#99d5c9" />
          <path d="M65 41l3 3 6-7m-9 19 3 3 6-7m-9 19 3 3 6-7M81 42h14M81 57h14M81 72h6" />
          <circle
            cx="104"
            cy="78"
            r="18"
            fill="#087c6d"
            stroke="white"
            strokeWidth="3"
          />
          <path d="M96 78l6 6 10-12" stroke="white" strokeWidth="3" />
        </g>
      ) : (
        <g stroke="#3c827a">
          <path d="M46 43l34-12 34 12-34 13z" fill="#87c7bb" />
          <path d="M46 43V83l34 15V56z" fill="#d9f2eb" />
          <path d="M80 56l34-13v40L80 98z" fill="#a1d9cc" />
          <path
            d="M46 43L33 30l34-12 13 13zM80 31l13-13 34 12-13 13z"
            fill="#f3fcf9"
          />
          <path
            d="M80 56L65 70 30 56l16-13zM80 56l15 14 35-14-16-13z"
            fill="#e2f6ef"
          />
          <path d="M55 79l12 5m-12-10 8 3M80 18V7m-8 12-5-7m21 7 5-7" />
        </g>
      )}
    </svg>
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
export function useRows<T>(path: string) {
  const [rows, setRows] = useState<T[]>([]),
    [status, setStatus] = useState("Loading…");
  const load = useCallback(async () => {
    try {
      const r = await request("/api/" + path);
      if (!r.ok) throw Error();
      setRows(await r.json());
      setStatus("");
    } catch {
      setStatus("Could not load " + path + ". Check your connection.");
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
  return { rows, status, load };
}
export function Header({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children?: ReactNode;
}) {
  return (
    <header>
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {children}
    </header>
  );
}
export function Add() {
  return (
    <Link className="btn primary" href="/admin/registration">
      <Icon name="plus" />
      Add product
    </Link>
  );
}
export function Metrics({
  items,
}: {
  items: [SymbolName, string, string | number][];
}) {
  return (
    <div className="metrics">
      {items.map(([icon, label, value]) => (
        <div className="card metric" key={label}>
          <span className={"tile " + icon}>
            <Icon name={icon} size={23} />
          </span>
          <div>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        </div>
      ))}
    </div>
  );
}
export function Stock({ stock }: { stock: number }) {
  return (
    <span className={"badge " + (!stock ? "none" : stock <= 3 ? "low" : "")}>
      <i />
      {!stock ? "Out of stock" : stock <= 3 ? "Low stock" : "In stock"}
    </span>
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
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <div className="row">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
