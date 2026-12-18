"use client";
import { useEffect, useState } from "react";
import { request } from "@/lib/api";
import { Icon, Modal, money } from "./Ui";

export type Customer = { id: number; name: string; phone: string };
export type Bill = {
  id: number;
  customer: Customer | null;
  timestamp: string;
  total: number;
  items: { name: string; quantity: number; price: number }[];
};
export const billNumber = (id: number) => "#" + String(id).padStart(5, "0");
export function dateTime(utc: string) {
  return new Date(
    utc.endsWith("Z") ? utc : utc.replace(" ", "T") + "Z",
  ).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}
type ChooseProps = { choose: (c: Customer) => void; close: () => void };
export function AddCustomer({ choose, close }: ChooseProps) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    try {
      const r = await request("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      const result = await r.json();
      if (r.ok) choose(result);
      else
        setError(
          typeof result.detail === "string"
            ? result.detail
            : "Check the name and phone number.",
        );
    } catch {
      setError("Could not save the customer. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Add customer" close={close}>
      <form className="fields" onSubmit={save}>
        <label>
          Customer name
          <input
            name="name"
            required
            maxLength={100}
            autoComplete="off"
            placeholder="Full name"
          />
        </label>
        <label>
          WhatsApp number
          <input
            name="phone"
            type="tel"
            required
            maxLength={32}
            autoComplete="off"
            placeholder="+91 98765 43210"
          />
        </label>
        <p>
          For India, enter 10 digits. For other countries, include + and the
          country code.
        </p>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="btn primary">
          {busy ? "Saving…" : "Save customer"}
        </button>
      </form>
    </Modal>
  );
}
export function ChooseCustomer({ choose, close }: ChooseProps) {
  const [adding, setAdding] = useState(false),
    [term, setTerm] = useState(""),
    [rows, setRows] = useState<Customer[]>([]),
    [info, setInfo] = useState("");
  useEffect(() => {
    if (term.trim().length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await request("/api/customers/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({ term: term.trim() }),
        });
        if (!r.ok) throw Error();
        const results = await r.json();
        if (!controller.signal.aborted) {
          setRows(results);
          setInfo(results.length ? "" : "No matching customer.");
        }
      } catch {
        if (!controller.signal.aborted)
          setInfo("Search unavailable. Try again.");
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term]);
  if (adding)
    return <AddCustomer choose={choose} close={() => setAdding(false)} />;
  return (
    <Modal title="Choose customer" close={close}>
      <div className="fields">
        <label>
          Search by name or phone
          <input
            maxLength={100}
            placeholder="Enter at least 2 characters"
            value={term}
            onChange={(e) => {
              setRows([]);
              setTerm(e.target.value);
              setInfo(e.target.value.trim().length >= 2 ? "Searching…" : "");
            }}
          />
        </label>
        {info && <p role="status">{info}</p>}
        {rows.length > 0 && (
          <div className="matches">
            {rows.map((c) => (
              <button className="row item" key={c.id} onClick={() => choose(c)}>
                <b>{c.name}</b>
                <span>+{c.phone}</span>
              </button>
            ))}
          </div>
        )}
        <button className="btn" onClick={() => setAdding(true)}>
          <Icon name="plus" size={17} />
          Add customer
        </button>
      </div>
    </Modal>
  );
}

export function Receipt({
  bill,
  close,
  fresh = false,
}: {
  bill: Bill;
  close: () => void;
  fresh?: boolean;
}) {
  const number = billNumber(bill.id);
  const [copied, setCopied] = useState("");
  const body = [
    "VisionCart · Bill " + number,
    dateTime(bill.timestamp),
    ...(bill.customer ? ["Customer: " + bill.customer.name] : []),
    "",
    ...bill.items.map(
      (i) =>
        i.name +
        " — " +
        i.quantity +
        " × " +
        money(i.price) +
        " = " +
        money(i.quantity * i.price),
    ),
    "",
    "Total: " + money(bill.total),
    "Thank you for shopping with us!",
  ].join("\n");
  const phone = bill.customer?.phone || "";
  const url = "https://wa.me/" + phone + "?text=" + encodeURIComponent(body);
  const large = url.length > 4000;
  return (
    <Modal title={fresh ? "Sale recorded" : "Bill " + number} close={close}>
      <div className="fields receipt">
        <div>
          <p>
            {fresh ? "Bill " + number + " · " : ""}
            {dateTime(bill.timestamp)}
          </p>
          <h3>{bill.customer?.name || "Walk-in customer"}</h3>
          {phone && <p>+{phone}</p>}
        </div>
        <div>
          {bill.items.map((i, index) => (
            <div className="row receiptLine" key={index}>
              <span>
                {i.name}
                <small>
                  {i.quantity} × {money(i.price)}
                </small>
              </span>
              <b>{money(i.quantity * i.price)}</b>
            </div>
          ))}
        </div>
        <div className="row">
          <h2>Total</h2>
          <strong>{money(bill.total)}</strong>
        </div>
        {large && (
          <p>This bill is long. Copy the bill and paste it into WhatsApp.</p>
        )}
        <a
          className="btn primary whatsapp"
          target="_blank"
          rel="noopener noreferrer"
          referrerPolicy="no-referrer"
          href={
            large
              ? phone
                ? "https://wa.me/" + phone
                : "https://web.whatsapp.com/"
              : url
          }
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden
          >
            <path d="M4 17a10 10 0 1 1 4 4l-6 1z" />
            <path
              fill="currentColor"
              stroke="none"
              d="M8 6.5q-3 2-1 5.5t6 5.5q4 1.7 5-2l-3.5-2-1.5 1.4q-3-1.4-4-4l1.2-1.4-1.4-3z"
            />
          </svg>
          {large ? "Open WhatsApp" : "Send via WhatsApp"}
        </a>
        <p>
          {phone
            ? "Review the recipient and press Send in WhatsApp."
            : "Choose a recipient and press Send in WhatsApp."}
        </p>
        <div className="row">
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(body);
                setCopied("Copied");
              } catch {
                setCopied("Copy unavailable");
              }
            }}
          >
            {copied || "Copy bill"}
          </button>
          <button className="btn" onClick={close}>
            {fresh ? "New bill" : "Close bill"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function SavedBill({ id, close }: { id: number; close: () => void }) {
  const [bill, setBill] = useState<Bill | null>(null),
    [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    request("/api/bills/" + id)
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (active) setBill(data);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [id]);
  return bill ? (
    <Receipt bill={bill} close={close} />
  ) : (
    <Modal title="Bill" close={close}>
      <p>{error ? "Could not load this bill." : "Loading…"}</p>
    </Modal>
  );
}
