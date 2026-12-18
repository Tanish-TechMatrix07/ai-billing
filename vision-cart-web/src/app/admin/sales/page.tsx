"use client";
import { useState } from "react";
import { SavedBill, billNumber } from "@/components/Customers";
import { Header, Icon, Sale, Metrics, money, useRows } from "@/components/Ui";

export default function Sales() {
  const { rows, status, load } = useRows<Sale>("sales");
  const [bill, setBill] = useState<number | null>(null);
  const totals = new Map<string, number>();
  rows.forEach((s) =>
    totals.set(s.product_id, (totals.get(s.product_id) || 0) + s.total_amount),
  );
  return (
    <>
      <Header title="Sales history" subtitle="Your latest 100 sales entries.">
        <button onClick={load} className="btn">
          <Icon name="refresh" size={17} />
          Refresh
        </button>
      </Header>
      <Metrics
        items={[
          [
            "money",
            "Revenue",
            status ? "—" : money(rows.reduce((n, s) => n + s.total_amount, 0)),
          ],
          [
            "layers",
            "Units sold",
            status ? "—" : rows.reduce((n, s) => n + s.quantity, 0),
          ],
          ["history", "Sales entries", status ? "—" : rows.length],
        ]}
      />
      {status ? (
        <p>{status}</p>
      ) : (
        <div className="split">
          <section className="card">
            <div className="panelHead">
              <h2>Recent sales</h2>
            </div>
            {rows.length ? (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Customer / bill</th>
                      <th>Product</th>
                      <th>Date and time</th>
                      <th>Qty</th>
                      <th>Unit price</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((s) => (
                      <tr key={s.id}>
                        <td>
                          {s.customer_name ||
                            (s.bill_id ? "Walk-in" : "Legacy sale")}
                          {s.bill_id && (
                            <small>
                              <button onClick={() => setBill(s.bill_id)}>
                                {billNumber(s.bill_id)}
                              </button>
                            </small>
                          )}
                        </td>
                        <td>{s.product_id}</td>
                        <td>
                          {new Date(
                            s.sold_at.replace(" ", "T") + "Z",
                          ).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </td>
                        <td>{s.quantity}</td>
                        <td>{money(s.price_per_unit)}</td>
                        <td>{money(s.total_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">
                <Icon name="history" size={36} />
                <h3>No sales yet</h3>
                <p>Completed sales will appear here.</p>
              </div>
            )}
          </section>
          <section className="card">
            <div className="panelHead">
              <h2>Top products by revenue</h2>
            </div>
            {rows.length ? (
              [...totals]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)
                .map(([name, sum]) => (
                  <div key={name} className="item row">
                    <b>{name}</b>
                    {money(sum)}
                  </div>
                ))
            ) : (
              <div className="empty">
                <p>No sales to rank yet.</p>
              </div>
            )}
          </section>
        </div>
      )}
      {bill && <SavedBill id={bill} close={() => setBill(null)} />}
    </>
  );
}
