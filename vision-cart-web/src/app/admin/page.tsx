"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  IndianRupee,
  Package,
  PlusCircle,
  ReceiptText,
  ScanLine,
  ShoppingBag,
} from "lucide-react";
import { SavedBill, billNumber, dateTime } from "@/components/Customers";
import {
  BillSummary,
  ErrorBanner,
  Header,
  Product,
  SkeletonList,
  money,
  useRows,
} from "@/components/Ui";

function sameLocalDay(utc: string, ref: Date) {
  const d = new Date(utc.endsWith("Z") ? utc : utc.replace(" ", "T") + "Z");
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function Dashboard() {
  const products = useRows<Product>("products");
  const bills = useRows<BillSummary>("bills");
  const [openBill, setOpenBill] = useState<number | null>(null);

  const now = new Date();
  const todayBills = bills.rows.filter((b) => sameLocalDay(b.created_at, now));
  const todaySales = todayBills.reduce((s, b) => s + b.total, 0);
  const todayUnits = todayBills.reduce((s, b) => s + b.units, 0);
  const lowStock = products.rows
    .filter((p) => p.stock <= 3)
    .sort((a, b) => a.stock - b.stock);

  const days = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(now);
    d.setDate(now.getDate() - (6 - i));
    const key = dayKey(d);
    const total = bills.rows
      .filter((b) => {
        const bd = new Date(
          b.created_at.endsWith("Z")
            ? b.created_at
            : b.created_at.replace(" ", "T") + "Z",
        );
        return dayKey(bd) === key;
      })
      .reduce((s, b) => s + b.total, 0);
    return {
      key,
      label: d.toLocaleDateString("en-IN", { weekday: "short" }).slice(0, 2),
      total,
    };
  });
  const maxDay = Math.max(1, ...days.map((d) => d.total));
  const loading = products.loading || bills.loading;

  return (
    <>
      <Header
        title="Store overview"
        subtitle="Today's counter activity, stock alerts, and quick POS actions."
      />

      <div className="quickActions">
        <Link href="/billing" className="btn primary">
          <ScanLine size={18} />
          <span>Start new bill</span>
        </Link>
        <Link href="/admin/registration" className="btn">
          <PlusCircle size={18} />
          <span>Register product</span>
        </Link>
      </div>

      <section className="metricGrid" aria-label="Store metrics">
        <div className="card metricCard">
          <span className="metricIcon blue">
            <IndianRupee size={18} />
          </span>
          <div>
            <span className="metricLabel">Today&apos;s sales</span>
            <strong className="metricVal">
              {loading ? "—" : money(todaySales)}
            </strong>
          </div>
        </div>
        <div className="card metricCard">
          <span className="metricIcon slate">
            <ReceiptText size={18} />
          </span>
          <div>
            <span className="metricLabel">Total bills</span>
            <strong className="metricVal">
              {loading ? "—" : bills.rows.length}
            </strong>
            {!loading && (
              <small className="metricSub">{todayBills.length} today</small>
            )}
          </div>
        </div>
        <div className="card metricCard">
          <span className="metricIcon green">
            <ShoppingBag size={18} />
          </span>
          <div>
            <span className="metricLabel">Items sold today</span>
            <strong className="metricVal">{loading ? "—" : todayUnits}</strong>
          </div>
        </div>
        <Link href="/admin/inventory?low=1" className="card metricCard linkCard">
          <span className="metricIcon amber">
            <AlertTriangle size={18} />
          </span>
          <div>
            <span className="metricLabel">Low-stock products</span>
            <strong className="metricVal">
              {loading ? "—" : lowStock.length}
            </strong>
          </div>
        </Link>
      </section>

      {products.status || bills.status ? (
        <ErrorBanner
          message={products.status || bills.status}
          onRetry={() => {
            void products.load();
            void bills.load();
          }}
        />
      ) : loading ? (
        <div className="card sectionPad">
          <SkeletonList count={4} />
        </div>
      ) : (
        <div className="dashGrid">
          <section className="card">
            <div className="panelHead">
              <h2>Recent transactions</h2>
              <Link href="/admin/sales" className="textLink">
                All bills <ArrowRight size={15} />
              </Link>
            </div>
            {bills.rows.length ? (
              <div className="listGroup">
                {bills.rows.slice(0, 5).map((b) => (
                  <button
                    type="button"
                    key={b.id}
                    className="listRowBtn"
                    onClick={() => setOpenBill(b.id)}
                  >
                    <div className="listMain">
                      <b>
                        {billNumber(b.id)} · {b.customer_name || "Walk-in"}
                      </b>
                      <small>
                        {dateTime(b.created_at)} · {b.units} items
                      </small>
                    </div>
                    <div className="listEnd">
                      <b>{money(b.total)}</b>
                      <span className="badge ok">Paid</span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="emptyState">
                <ReceiptText size={28} />
                <b>No bills recorded yet</b>
                <p className="helpText">
                  Completed checkouts appear here in real time.
                </p>
              </div>
            )}
          </section>

          <div className="stack">
            <section className="card sectionPad">
              <div className="rowBetween">
                <h2 className="sectionTitle">7-day sales</h2>
                <span className="helpText">Daily total</span>
              </div>
              <div className="sparkBars" aria-label="7-day sales bar chart">
                {days.map((d) => (
                  <div key={d.key} className="sparkCol" title={`${d.key}: ${money(d.total)}`}>
                    <div className="sparkTrack">
                      <span
                        className="sparkFill"
                        style={{
                          height: d.total
                            ? `${Math.max(10, Math.round((d.total / maxDay) * 100))}%`
                            : "4%",
                          opacity: d.total ? 1 : 0.25,
                        }}
                      />
                    </div>
                    <small>{d.label}</small>
                  </div>
                ))}
              </div>
            </section>

            <section className="card">
              <div className="panelHead">
                <h2>Low stock alerts</h2>
                <Link href="/admin/inventory?low=1" className="textLink">
                  Manage <ArrowRight size={15} />
                </Link>
              </div>
              {lowStock.length ? (
                <div className="listGroup">
                  {lowStock.slice(0, 4).map((p) => (
                    <div key={p.id} className="listRowStatic">
                      <div className="listMain">
                        <b>{p.product_id}</b>
                        <small>{money(p.price)}</small>
                      </div>
                      <span
                        className={
                          "badge " + (p.stock === 0 ? "danger" : "warn")
                        }
                      >
                        <i />
                        {p.stock === 0 ? "Out" : `${p.stock} left`}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="emptyState">
                  <Package size={26} />
                  <b>Stock levels healthy</b>
                  <p className="helpText">
                    Items with 3 or fewer units appear here.
                  </p>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {openBill && <SavedBill id={openBill} close={() => setOpenBill(null)} />}
    </>
  );
}
