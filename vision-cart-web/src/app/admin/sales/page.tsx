"use client";

import { useState } from "react";
import {
  ChevronRight,
  ReceiptText,
  RefreshCw,
  Search,
} from "lucide-react";
import { SavedBill, billNumber, dateTime } from "@/components/Customers";
import {
  BillSummary,
  ErrorBanner,
  Header,
  SkeletonList,
  money,
  useRows,
} from "@/components/Ui";

function parseUtc(utc: string) {
  return new Date(utc.endsWith("Z") ? utc : utc.replace(" ", "T") + "Z");
}

export default function BillsHistory() {
  const { rows, loading, status, load } = useRows<BillSummary>("bills");
  const [query, setQuery] = useState("");
  const [range, setRange] = useState<"all" | "today" | "week">("all");
  const [datePick, setDatePick] = useState("");
  const [openBill, setOpenBill] = useState<number | null>(null);

  const now = new Date();
  const filtered = rows.filter((b) => {
    const d = parseUtc(b.created_at);
    if (datePick) {
      const localDay = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      if (localDay !== datePick) return false;
    } else if (range === "today") {
      if (
        d.getFullYear() !== now.getFullYear() ||
        d.getMonth() !== now.getMonth() ||
        d.getDate() !== now.getDate()
      ) {
        return false;
      }
    } else if (range === "week") {
      if (now.getTime() - d.getTime() > 7 * 86400 * 1000) return false;
    }

    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      billNumber(b.id).toLowerCase().includes(q) ||
      String(b.id).includes(q) ||
      (b.customer_name || "walk-in").toLowerCase().includes(q) ||
      (b.customer_phone || "").includes(q)
    );
  });

  const revenue = filtered.reduce((s, b) => s + b.total, 0);
  const units = filtered.reduce((s, b) => s + b.units, 0);

  return (
    <>
      <Header
        title="Bills"
        subtitle="Transaction history, receipts, and WhatsApp sharing."
      >
        <button type="button" className="btn" onClick={load}>
          <RefreshCw size={16} />
          <span>Refresh</span>
        </button>
      </Header>

      <div className="summaryStrip">
        <div className="card miniStat">
          <span>Bills</span>
          <strong>{loading ? "—" : filtered.length}</strong>
        </div>
        <div className="card miniStat">
          <span>Items sold</span>
          <strong>{loading ? "—" : units}</strong>
        </div>
        <div className="card miniStat">
          <span>Total value</span>
          <strong>{loading ? "—" : money(revenue)}</strong>
        </div>
      </div>

      <section className="card">
        <div className="filterBar">
          <div className="searchField">
            <Search size={16} />
            <input
              aria-label="Search bills"
              placeholder="Bill #, customer, or phone…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="chipRow">
            {(
              [
                ["all", "All"],
                ["today", "Today"],
                ["week", "Last 7 days"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={
                  "chipBtn " + (!datePick && range === k ? "active" : "")
                }
                onClick={() => {
                  setDatePick("");
                  setRange(k);
                }}
              >
                {label}
              </button>
            ))}
            <input
              type="date"
              aria-label="Filter by date"
              className="dateInput"
              value={datePick}
              onChange={(e) => setDatePick(e.target.value)}
            />
          </div>
        </div>

        {status ? (
          <ErrorBanner message={status} onRetry={load} />
        ) : loading ? (
          <div className="sectionPad">
            <SkeletonList count={5} />
          </div>
        ) : filtered.length ? (
          <div className="listGroup">
            {filtered.map((b) => (
              <button
                type="button"
                key={b.id}
                className="listRowBtn"
                onClick={() => setOpenBill(b.id)}
              >
                <div className="listMain">
                  <div className="rowGap">
                    <b>{billNumber(b.id)}</b>
                    <span className="badge ok">Paid</span>
                  </div>
                  <small>
                    {b.customer_name || "Walk-in customer"} ·{" "}
                    {dateTime(b.created_at)} · {b.units} items
                  </small>
                </div>
                <div className="listEndRow">
                  <b>{money(b.total)}</b>
                  <ChevronRight size={17} />
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="emptyState">
            <ReceiptText size={28} />
            <b>No bills match this filter</b>
            <p className="helpText">
              {rows.length
                ? "Try clearing the search or date filter."
                : "Completed checkouts from Scan & Bill will appear here."}
            </p>
          </div>
        )}
      </section>

      {openBill && <SavedBill id={openBill} close={() => setOpenBill(null)} />}
    </>
  );
}
