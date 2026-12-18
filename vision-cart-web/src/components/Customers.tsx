"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  MessageCircle,
  Plus,
  Search,
  Share2,
} from "lucide-react";
import { request } from "@/lib/api";
import { Modal, money } from "./Ui";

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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
      <form className="stack" onSubmit={save}>
        <label className="field">
          <span>Customer name</span>
          <input
            name="name"
            required
            maxLength={100}
            autoComplete="off"
            placeholder="Full name"
          />
        </label>
        <label className="field">
          <span>WhatsApp number</span>
          <input
            name="phone"
            type="tel"
            inputMode="tel"
            required
            maxLength={32}
            autoComplete="off"
            placeholder="+91 98765 43210"
          />
        </label>
        <p className="helpText">
          For India, enter 10 digits. For other countries, include + and the
          country code.
        </p>
        {error && (
          <p className="alertBox" role="alert">
            {error}
          </p>
        )}
        <button disabled={busy} className="btn primary fullBtn">
          {busy ? "Saving…" : "Save customer"}
        </button>
      </form>
    </Modal>
  );
}

export function ChooseCustomer({ choose, close }: ChooseProps) {
  const [adding, setAdding] = useState(false);
  const [term, setTerm] = useState("");
  const [rows, setRows] = useState<Customer[]>([]);
  const [info, setInfo] = useState("");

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
    <Modal title="Select customer" close={close}>
      <div className="stack">
        <div className="searchField">
          <Search size={16} />
          <input
            aria-label="Search customer by name or phone"
            maxLength={100}
            placeholder="Name or phone (min 2 chars)"
            value={term}
            onChange={(e) => {
              setRows([]);
              setTerm(e.target.value);
              setInfo(e.target.value.trim().length >= 2 ? "Searching…" : "");
            }}
          />
        </div>
        {info && (
          <p className="helpText" role="status">
            {info}
          </p>
        )}
        {rows.length > 0 && (
          <div className="matchList">
            {rows.map((c) => (
              <button
                type="button"
                className="matchRow"
                key={c.id}
                onClick={() => choose(c)}
              >
                <b>{c.name}</b>
                <span>+{c.phone}</span>
              </button>
            ))}
          </div>
        )}
        <button type="button" className="btn fullBtn" onClick={() => setAdding(true)}>
          <Plus size={17} />
          Add new customer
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
  const [copied, setCopied] = useState(false);
  const canShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function";

  const body = [
    "VisionCart · Bill " + number,
    dateTime(bill.timestamp),
    ...(bill.customer ? ["Customer: " + bill.customer.name] : []),
    "",
    ...bill.items.map(
      (i) =>
        `${i.name} — ${i.quantity} × ${money(i.price)} = ${money(
          i.quantity * i.price,
        )}`,
    ),
    "",
    "Total: " + money(bill.total),
    "Thank you for shopping with us!",
  ].join("\n");

  const phone = bill.customer?.phone || "";
  const url = "https://wa.me/" + phone + "?text=" + encodeURIComponent(body);
  const large = url.length > 4000;

  const downloadReceipt = () => {
    const blob = new Blob([body], { type: "text/plain;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `VisionCart-Bill-${number.replace("#", "")}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(href);
  };

  const shareReceipt = async () => {
    if (!canShare) return;
    try {
      await navigator.share({
        title: `VisionCart Bill ${number}`,
        text: body,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <Modal title={fresh ? "Sale complete" : "Bill " + number} close={close}>
      <div className="stack receiptView">
        <div className="receiptMeta">
          <div className="rowBetween">
            <span className="badge ok">
              <i />
              Paid
            </span>
            <span className="helpText">
              {number} · {dateTime(bill.timestamp)}
            </span>
          </div>
          <h3>{bill.customer?.name || "Walk-in customer"}</h3>
          {phone && <p className="helpText">+{phone}</p>}
        </div>

        <div className="receiptLines">
          {bill.items.map((i, index) => (
            <div className="receiptRow" key={index}>
              <div>
                <b>{i.name}</b>
                <small>
                  {i.quantity} × {money(i.price)}
                </small>
              </div>
              <b>{money(i.quantity * i.price)}</b>
            </div>
          ))}
        </div>

        <div className="receiptTotalRow">
          <span>Grand total</span>
          <strong>{money(bill.total)}</strong>
        </div>

        <a
          className="btn primary whatsappBtn fullBtn"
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
          <MessageCircle size={18} />
          <span>{large ? "Open WhatsApp" : "Send via WhatsApp"}</span>
        </a>

        <div className="receiptGridActions">
          <button
            type="button"
            className="btn"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(body);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch {
                // Ignore clipboard failure
              }
            }}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>

          <button type="button" className="btn" onClick={downloadReceipt}>
            <Download size={16} />
            <span>Save .txt</span>
          </button>

          {canShare && (
            <button type="button" className="btn" onClick={shareReceipt}>
              <Share2 size={16} />
              <span>Share</span>
            </button>
          )}
        </div>

        <button type="button" className="btn fullBtn" onClick={close}>
          {fresh ? "Start next bill" : "Close"}
        </button>
      </div>
    </Modal>
  );
}

export function SavedBill({ id, close }: { id: number; close: () => void }) {
  const [bill, setBill] = useState<Bill | null>(null);
  const [error, setError] = useState(false);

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
    <Modal title="Bill receipt" close={close}>
      <p className="helpText">
        {error ? "Could not load this bill." : "Loading receipt…"}
      </p>
    </Modal>
  );
}
