"use client";

import { useEffect, useState, useRef } from "react";
import { Header, Modal, Icon, money } from "@/components/Ui";
import ProductCamera from "@/components/ProductCamera";
import { api, token, request, useAccess } from "@/lib/api";
import {
  Bill,
  Customer,
  ChooseCustomer,
  Receipt,
} from "@/components/Customers";
import StoreShell from "@/components/StoreShell";
type CartItem = {
  name: string;
  price: number;
  confidence: number;
  timestamp: string;
  quantity: number;
  manual?: boolean;
};

type CartState = {
  items: CartItem[];
  total: number;
  status: string;
  stock_updated?: boolean;
};

export default function BillingPage() {
  const [cart, setCart] = useState<CartState>({
    items: [],
    total: 0,
    status: "Ready to scan",
  });
  const [connected, setConnected] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualPrice, setManualPrice] = useState("");
  const [receiptData, setReceiptData] = useState<Bill | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [loadingCustomer, setLoadingCustomer] = useState(true);
  const [customerError, setCustomerError] = useState("");
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("customer");
    if (!id) {
      queueMicrotask(() => setLoadingCustomer(false));
      return;
    }
    let active = true;
    request("/api/customers/" + encodeURIComponent(id))
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((c) => {
        if (active) setCustomer(c);
      })
      .catch(() => {
        if (active)
          setCustomerError(
            "Could not load the customer. Choose a customer or continue as walk-in.",
          );
      })
      .finally(() => {
        if (active) {
          setLoadingCustomer(false);
          history.replaceState(history.state, "", "/billing");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const access = useAccess();
  useEffect(() => {
    if (!access) return;
    let active = true;
    const connect = () => {
      const ws = new WebSocket(api.replace(/^http/, "ws") + "/ws/cart");
      wsRef.current = ws;
      ws.onopen = () => ws.send(token() || "");
      ws.onmessage = (e) => {
        const data = JSON.parse(e.data);
        setConnected(true);
        setCart(data);
        if (data.bill) {
          setReceiptData(data.bill);
          setCustomer(null);
          setShowReceipt(true);
        }
      };
      ws.onclose = (e) => {
        if (!active) return;
        setConnected(false);
        if (e.code === 1008) location.replace("/login");
        else reconnectTimer.current = setTimeout(connect, 3000);
      };
    };
    connect();
    return () => {
      active = false;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [access]);
  if (!access) return null;

  const sendAction = (action: string, payload?: object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN)
      wsRef.current.send(JSON.stringify({ action, ...payload }));
    else alert("Reconnect before billing");
  };
  const changeQty = (name: string, delta: number) =>
    sendAction("quantity", { name, delta });
  const addManual = () => {
    if (!manualName.trim() || !(Number(manualPrice) > 0)) return;
    sendAction("manual", {
      name: manualName.trim(),
      price: Number(manualPrice),
    });
    setManualName("");
    setManualPrice("");
    setShowManual(false);
  };
  const handleCheckout = () =>
    sendAction("checkout", {
      items: cart.items,
      customer_id: customer?.id ?? null,
    });
  const removeLast = () => sendAction("remove_last");
  const clearAll = () => sendAction("clear");
  const nextScan = () => sendAction("next_scan");
  const removeItem = (name: string) => sendAction("remove_item", { name });
  const scan = async (body: FormData) => {
    const res = await request("/api/detect_frame", { method: "POST", body });
    if (!res.ok) throw Error("Cannot scan");
    const state = await res.json();
    setCart(state);
    return state.status;
  };

  const count = cart.items.reduce((n, i) => n + i.quantity, 0);
  const waitingForClear = cart.status.toLowerCase().startsWith("remove item");
  return (
    <StoreShell billing>
      <Header
        title="Billing"
        subtitle="Scan one item at a time and verify the bill before checkout."
      >
        <span className={"badge " + (connected ? "" : "low")}>
          <i />
          {connected ? "Connected" : "Connecting"}
        </span>
      </Header>
      <div className="pair">
        <section className="card">
          <div className="panelHead">
            <h2>Product scanner</h2>
            <Icon name="camera" />
          </div>
          <ProductCamera
            scan={
              connected && !showManual && !showReceipt && !choosing
                ? scan
                : undefined
            }
          />
          <p className="notice" role="status">
            {cart.status.replace(/[^\p{L}\p{P}\p{N}\p{Z}₹]/gu, "")}
          </p>
          {waitingForClear && (
            <div className="nextScanWrap">
              <button
                type="button"
                className="btn primary"
                disabled={!connected}
                onClick={nextScan}
              >
                <Icon name="refresh" size={18} />
                Scan next item
              </button>
            </div>
          )}
          <p className="footnote">
            Remove the item before scanning the next one, or tap{" "}
            <b>Scan next item</b>. Use quantity controls for multiple units.
          </p>
        </section>
        <section id="current-bill" className="card bill">
          <div className="panelHead">
            <h2>
              Current bill <span className="count">{count}</span>
            </h2>
            <button
              className="btn"
              disabled={!connected}
              onClick={() => setShowManual(true)}
            >
              <Icon name="plus" size={16} />
              Manual entry
            </button>
          </div>
          <div className="customerStrip">
            <Icon name="customers" />
            <div>
              <b>
                {loadingCustomer
                  ? "Loading customer..."
                  : customer?.name || "Walk-in customer"}
              </b>
              {customer && <small>+{customer.phone}</small>}
            </div>
            <button
              disabled={loadingCustomer}
              onClick={() => setChoosing(true)}
            >
              {customer ? "Change" : "Choose customer"}
            </button>
            {(customer || customerError) && (
              <button
                aria-label="Use walk-in customer"
                title="Use walk-in customer"
                onClick={() => {
                  setCustomer(null);
                  setCustomerError("");
                }}
              >
                <Icon name="close" size={18} />
              </button>
            )}
          </div>
          {customerError && <p role="alert">{customerError}</p>}
          <div className="lines">
            {!count && (
              <div className="empty">
                <Icon name="cart" size={36} />
                <h3>Your bill is empty</h3>
                <p>Scan a product or enter it manually.</p>
              </div>
            )}
            {cart.items.map((i) => (
              <div key={i.name} className="line item">
                <div>
                  <b>{i.name}</b>
                  <p>{money(i.price)} each</p>
                </div>
                <div className="lineActions">
                  <div className="stepper">
                    <button
                      aria-label={"Decrease " + i.name}
                      disabled={i.quantity <= 1}
                      onClick={() => changeQty(i.name, -1)}
                    >
                      −
                    </button>
                    {i.quantity}
                    <button
                      aria-label={"Increase " + i.name}
                      onClick={() => changeQty(i.name, 1)}
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    className="removeItem"
                    aria-label={"Remove " + i.name}
                    title={"Remove " + i.name}
                    disabled={!connected}
                    onClick={() => removeItem(i.name)}
                  >
                    <Icon name="trash" size={17} />
                  </button>
                </div>
                <b>{money(i.price * i.quantity)}</b>
              </div>
            ))}
          </div>
          <div className="fields pad">
            <div className="row">
              <h2>Total</h2>
              <strong>{money(cart.total)}</strong>
            </div>
            <button
              className="btn primary"
              disabled={
                !connected || !count || loadingCustomer || !!customerError
              }
              onClick={handleCheckout}
            >
              Checkout <Icon name="arrow" size={18} />
            </button>
            <div className="row">
              <button disabled={!count || !connected} onClick={removeLast}>
                Remove last
              </button>
              <button disabled={!count || !connected} onClick={clearAll}>
                Clear bill
              </button>
            </div>
          </div>
        </section>
      </div>
      {showManual && (
        <Modal title="Manual entry" close={() => setShowManual(false)}>
          <form
            className="fields"
            onSubmit={(e) => {
              e.preventDefault();
              addManual();
            }}
          >
            <label>
              Product name
              <input
                required
                maxLength={100}
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
              />
            </label>
            <label>
              Unit price (₹)
              <input
                required
                type="number"
                inputMode="decimal"
                min=".01"
                max="10000000"
                step=".01"
                value={manualPrice}
                onChange={(e) => setManualPrice(e.target.value)}
              />
            </label>
            <p>
              An exact inventory name uses its saved price. Other items won’t
              change stock.
            </p>
            <button className="btn primary">Add to bill</button>
          </form>
        </Modal>
      )}
      {choosing && (
        <ChooseCustomer
          close={() => setChoosing(false)}
          choose={(c) => {
            setCustomer(c);
            setCustomerError("");
            setChoosing(false);
          }}
        />
      )}
      {showReceipt && receiptData && (
        <Receipt
          fresh
          bill={receiptData}
          close={() => {
            setShowReceipt(false);
            setReceiptData(null);
          }}
        />
      )}
      {count > 0 && (
        <div className="mobileBar" aria-label="Quick bill actions">
          <a href="#current-bill" className="mobileSummary">
            <span>
              {count} {count === 1 ? "item" : "items"}
            </span>
            <strong>{money(cart.total)}</strong>
          </a>
          <button
            type="button"
            className="btn primary"
            disabled={
              !connected || !count || loadingCustomer || !!customerError
            }
            onClick={handleCheckout}
          >
            Checkout <Icon name="arrow" size={18} />
          </button>
        </div>
      )}
    </StoreShell>
  );
}
