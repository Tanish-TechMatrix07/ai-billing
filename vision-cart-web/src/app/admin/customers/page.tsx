"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronRight,
  Plus,
  ReceiptText,
  Search,
  Users,
} from "lucide-react";
import {
  ErrorBanner,
  Header,
  SkeletonList,
  money,
  useRows,
} from "@/components/Ui";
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
  const { rows, loading, status, load } = useRows<Entry>(
    "customers/" + customer.id + "/bills",
  );
  const [bill, setBill] = useState<number | null>(null);

  return (
    <>
      <button type="button" className="btn sm backBtn" onClick={back}>
        <ArrowLeft size={16} />
        <span>All customers</span>
      </button>

      <Header title={customer.name} subtitle={"+" + customer.phone}>
        <Link
          className="btn primary"
          href={"/billing?customer=" + customer.id}
        >
          <Plus size={17} />
          <span>New bill</span>
        </Link>
      </Header>

      <section className="card">
        <div className="panelHead">
          <h2>
            Bill history <span className="countChip">{customer.bill_count}</span>
          </h2>
          <b>{money(customer.total)}</b>
        </div>
        {status ? (
          <ErrorBanner message={status} onRetry={load} />
        ) : loading ? (
          <div className="sectionPad">
            <SkeletonList count={3} />
          </div>
        ) : rows.length ? (
          <div className="listGroup">
            {rows.map((row) => (
              <button
                type="button"
                key={row.id}
                className="listRowBtn"
                onClick={() => setBill(row.id)}
              >
                <div className="listMain">
                  <b>{billNumber(row.id)}</b>
                  <small>
                    {dateTime(row.created_at)} · {row.units} items
                  </small>
                </div>
                <div className="listEndRow">
                  <b>{money(row.total)}</b>
                  <ChevronRight size={17} />
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="emptyState">
            <ReceiptText size={28} />
            <b>No bills yet</b>
            <p className="helpText">Start a new bill for this customer.</p>
          </div>
        )}
      </section>

      {bill && <SavedBill id={bill} close={() => setBill(null)} />}
    </>
  );
}

export default function Customers() {
  const { rows, loading, status, load } = useRows<Summary>("customers");
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [term, setTerm] = useState("");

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
        subtitle="Select a customer for billing or resend WhatsApp receipts."
      >
        <button
          type="button"
          className="btn primary"
          onClick={() => setAdding(true)}
        >
          <Plus size={17} />
          <span>Add customer</span>
        </button>
      </Header>

      <section className="card">
        <div className="filterBar">
          <div className="searchField">
            <Search size={16} />
            <input
              aria-label="Search customers"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Search by name or phone…"
            />
          </div>
        </div>

        {status ? (
          <ErrorBanner message={status} onRetry={load} />
        ) : loading ? (
          <div className="sectionPad">
            <SkeletonList count={4} />
          </div>
        ) : filtered.length ? (
          <div className="listGroup">
            {filtered.map((c) => (
              <button
                type="button"
                key={c.id}
                className="listRowBtn"
                onClick={() => setSelected(c.id)}
              >
                <div className="listMain">
                  <b>{c.name}</b>
                  <small>
                    +{c.phone} · {c.bill_count} bills
                    {c.last_bill ? ` · Last ${dateTime(c.last_bill)}` : ""}
                  </small>
                </div>
                <div className="listEndRow">
                  <b>{money(c.total)}</b>
                  <ChevronRight size={17} />
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="emptyState">
            <Users size={28} />
            <b>
              {rows.length ? "No matching customers" : "No customers saved yet"}
            </b>
            <p className="helpText">
              {rows.length
                ? "Try another name or phone number."
                : "Add a customer here or during checkout."}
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
