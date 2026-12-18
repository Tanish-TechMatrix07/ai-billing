"use client";
import { useState } from "react";
import Link from "next/link";
import { Header, Icon, money, useRows } from "@/components/Ui";
import {
  AddCustomer,
  Customer,
  SavedBill,
  billNumber,
  dateTime,
} from "@/components/Customers";

type Summary = Customer & {
  bill_count: number;
  total: number;
  last_bill: string | null;
};
type Entry = { id: number; total: number; units: number; created_at: string };

function History({ customer, back }: { customer: Summary; back: () => void }) {
  const { rows, status, load } = useRows<Entry>(
    "customers/" + customer.id + "/bills",
  );
  const [bill, setBill] = useState<number | null>(null);
  return (
    <>
      <button className="back" onClick={back}>
        ← All customers
      </button>
      <Header title={customer.name} subtitle={"+" + customer.phone}>
        <Link className="btn primary" href={"/billing?customer=" + customer.id}>
          <Icon name="plus" size={17} />
          New bill
        </Link>
      </Header>
      <section className="card">
        <div className="panelHead">
          <h2>
            Bill history <span className="count">{customer.bill_count}</span>
          </h2>
          <b>Total spent · {money(customer.total)}</b>
        </div>
        {status ? (
          <div className="empty">
            <p>Loading bill history…</p>
            <button onClick={load}>Retry</button>
          </div>
        ) : rows.length ? (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Bill number</th>
                  <th>Date and time</th>
                  <th>Units</th>
                  <th>Total</th>
                  <th>Receipt</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>{billNumber(row.id)}</td>
                    <td>{dateTime(row.created_at)}</td>
                    <td>{row.units}</td>
                    <td>{money(row.total)}</td>
                    <td>
                      <button onClick={() => setBill(row.id)}>
                        View bill <Icon name="arrow" size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <Icon name="history" size={34} />
            <h3>No bills yet</h3>
            <p>Start a new bill for this customer.</p>
          </div>
        )}
      </section>
      {bill && <SavedBill id={bill} close={() => setBill(null)} />}
    </>
  );
}
export default function Customers() {
  const { rows, status, load } = useRows<Summary>("customers");
  const [adding, setAdding] = useState(false),
    [selected, setSelected] = useState<number | null>(null),
    [term, setTerm] = useState("");
  const customer = rows.find((c) => c.id === selected);
  if (customer)
    return <History customer={customer} back={() => setSelected(null)} />;
  const digits = term.replace(/\D/g, "");
  const filtered = rows.filter(
    (c) =>
      c.name.toLowerCase().includes(term.trim().toLowerCase()) ||
      (digits && c.phone.includes(digits)),
  );
  return (
    <>
      <Header
        title="Customers"
        subtitle="Find a customer, create a bill or share a past receipt."
      >
        <button className="btn primary" onClick={() => setAdding(true)}>
          <Icon name="plus" size={17} />
          Add customer
        </button>
      </Header>
      <section className="card">
        <div className="panelHead">
          <h2>
            Customer list <span className="count">{filtered.length}</span>
          </h2>
          <div className="search">
            <Icon name="search" />
            <input
              aria-label="Search customers"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Search by name or phone"
            />
          </div>
        </div>
        {status ? (
          <div className="empty">
            {status}
            <button onClick={load}>Refresh</button>
          </div>
        ) : filtered.length ? (
          <div className="scroll">
            <table className="customers">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Bills</th>
                  <th>Total spent</th>
                  <th>Last purchase</th>
                  <th>History</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <button onClick={() => setSelected(c.id)}>
                        {c.name}
                      </button>
                      <small>+{c.phone}</small>
                    </td>
                    <td>{c.bill_count}</td>
                    <td>{money(c.total)}</td>
                    <td>{c.last_bill ? dateTime(c.last_bill) : "—"}</td>
                    <td>
                      <button onClick={() => setSelected(c.id)}>
                        View bills <Icon name="arrow" size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <span className="tile">
              <Icon name="customers" size={26} />
            </span>
            <h3>
              {rows.length ? "No matching customers" : "No customers yet"}
            </h3>
            <p>
              {rows.length
                ? "Try another name or phone number."
                : "Add a customer here or when creating a bill."}
            </p>
          </div>
        )}
      </section>
      {adding && (
        <AddCustomer
          close={() => setAdding(false)}
          choose={(c) => {
            setAdding(false);
            setTerm("");
            setSelected(c.id);
            void load();
          }}
        />
      )}
    </>
  );
}
