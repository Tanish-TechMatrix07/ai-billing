"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  ShoppingCart,
  Trash2,
  UserCheck,
  AlertCircle,
  ScanLine,
} from "lucide-react";
import ProductCamera from "@/components/ProductCamera";
import StoreShell from "@/components/StoreShell";
import { Modal, ProductThumb, money } from "@/components/Ui";
import {
  Bill,
  ChooseCustomer,
  Customer,
  Receipt,
} from "@/components/Customers";
import { request, triggerFeedback } from "@/lib/api";

type CartItem = {
  name: string;
  price: number;
  confidence: number;
  timestamp: string;
  quantity: number;
  manual?: boolean;
};

type LastScan = {
  matched: boolean;
  name: string;
  price: number;
  stock: number;
  parent_id: string;
  real_diameter_mm: number;
  confidence: number;
};

type CartState = {
  items: CartItem[];
  total: number;
  status: string;
  last_scan?: LastScan | null;
  stock_updated?: boolean;
};

function parseGuidance(rawStatus: string) {
  const clean = rawStatus.replace(/[^\p{L}\p{P}\p{N}\p{Z}₹]/gu, "").trim();
  const lower = clean.toLowerCase();
  if (!clean || lower === "ready" || lower === "clear view") {
    return {
      tone: "neutral" as const,
      title: "Position product inside the frame",
      detail: "Center the packaging label in good lighting.",
      waitingClear: false,
    };
  }
  if (lower.startsWith("remove item")) {
    return {
      tone: "success" as const,
      title: "Product recognized",
      detail: "Remove item or tap Scan next to scan another.",
      waitingClear: true,
    };
  }
  if (lower.startsWith("added")) {
    return {
      tone: "success" as const,
      title: "Product recognized",
      detail: clean,
      waitingClear: true,
    };
  }
  if (lower.includes("confirming size variant")) {
    return {
      tone: "info" as const,
      title: "Confirm product variant",
      detail: clean,
      waitingClear: false,
    };
  }
  if (lower.startsWith("confirming")) {
    return {
      tone: "info" as const,
      title: "Hold product steady",
      detail: clean,
      waitingClear: false,
    };
  }
  if (lower.includes("ambiguous")) {
    return {
      tone: "warn" as const,
      title: "Rotate product slightly",
      detail: "Or confirm variant size manually in the cart.",
      waitingClear: false,
    };
  }
  if (lower.includes("no object") || lower.includes("invalid")) {
    return {
      tone: "warn" as const,
      title: "Move product closer",
      detail: "Fill the framing box with the product.",
      waitingClear: false,
    };
  }
  if (
    lower.includes("unknown") ||
    lower.includes("low confidence") ||
    lower.includes("size mismatch")
  ) {
    return {
      tone: "warn" as const,
      title: "Product not registered",
      detail: "Try rotating slightly, or add via Manual entry.",
      waitingClear: false,
    };
  }
  if (lower.includes("out of stock") || lower.includes("inventory empty")) {
    return {
      tone: "danger" as const,
      title: clean,
      detail: "Update stock or register products in Products.",
      waitingClear: false,
    };
  }
  return {
    tone: "neutral" as const,
    title: clean,
    detail: "",
    waitingClear: false,
  };
}

function extractWeightTag(name: string, diameterMm?: number) {
  const m = name.match(/\b(\d+(?:\.\d+)?\s?(?:g|gm|kg|ml|l|ltr|pcs|pack))\b/i);
  if (m) return m[1];
  if (diameterMm && diameterMm > 5) return `~${diameterMm.toFixed(0)} mm`;
  return null;
}

export default function BillingPage() {
  const [cart, setCart] = useState<CartState>({
    items: [],
    total: 0,
    status: "Ready",
    last_scan: null,
  });
  const [connected, setConnected] = useState(false);
  const [connError, setConnError] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualPrice, setManualPrice] = useState("");
  const [receiptData, setReceiptData] = useState<Bill | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [loadingCustomer, setLoadingCustomer] = useState(true);
  const [customerError, setCustomerError] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const [thumbIds, setThumbIds] = useState<Record<string, number>>({});
  const dragStartY = useRef<number | null>(null);
  const prevQtyRef = useRef(0);

  useEffect(() => {
    if (sessionStorage.getItem("role") !== "admin") return;
    let active = true;
    request("/api/products")
      .then((r) => (r.ok ? r.json() : []))
      .then((list: { id: number; product_id: string }[]) => {
        if (!active) return;
        const map: Record<string, number> = {};
        for (const p of list) map[p.product_id] = p.id;
        setThumbIds(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wsUrl = (
    process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
  ).replace(/\/$/, "");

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
            "Could not load customer. Select again or continue as walk-in.",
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

  useEffect(() => {
    let active = true;
    const connect = () => {
      const tok = sessionStorage.getItem("token");
      if (!tok) {
        location.replace("/login");
        return;
      }
      const ws = new WebSocket(wsUrl.replace(/^http/, "ws") + "/ws/cart");
      wsRef.current = ws;
      ws.onopen = () => {
        ws.send(tok);
        setConnError("");
      };
      ws.onmessage = (e) => {
        const data = JSON.parse(e.data) as CartState & { bill?: Bill };
        setConnected(true);
        setCart(data);
        const totalQty = data.items.reduce((n, i) => n + i.quantity, 0);
        prevQtyRef.current = totalQty;
        if (data.bill) {
          triggerFeedback("checkout");
          setReceiptData(data.bill);
          setCustomer(null);
          setSheetOpen(false);
          setShowReceipt(true);
        }
      };
      ws.onerror = () => {
        if (active) setConnError("Reconnecting to billing session…");
      };
      ws.onclose = (e) => {
        if (!active) return;
        setConnected(false);
        if (e.code === 1008) location.replace("/login");
        else reconnectTimer.current = setTimeout(connect, 2500);
      };
    };
    connect();
    return () => {
      active = false;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [wsUrl]);

  const sendAction = (action: string, payload?: object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action, ...payload }));
    } else {
      setConnError("Waiting for connection to store server…");
    }
  };

  const changeQty = (name: string, delta: number) =>
    sendAction("quantity", { name, delta });

  const removeItem = (name: string) => sendAction("remove_item", { name });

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

  const scan = async (body: FormData) => {
    const res = await request("/api/detect_frame", { method: "POST", body });
    if (res.status === 429) return cart.status;
    if (!res.ok) throw Error("Scan unavailable");
    const state = (await res.json()) as CartState;
    const nextQty = state.items.reduce((n, i) => n + i.quantity, 0);
    if (nextQty > prevQtyRef.current) {
      triggerFeedback("scan");
    } else if (
      state.status.toLowerCase().includes("out of stock") ||
      state.status.toLowerCase().includes("unknown")
    ) {
      // Quietly avoid spamming audio on every empty/unknown tick
    }
    prevQtyRef.current = nextQty;
    setCart(state);
    return state.status;
  };

  const count = cart.items.reduce((n, i) => n + i.quantity, 0);
  const guidance = parseGuidance(cart.status);
  const recognized = cart.last_scan
    ? cart.items.find((i) => i.name === cart.last_scan?.name) || null
    : null;
  const activeResult = cart.last_scan;
  const weightTag = activeResult
    ? extractWeightTag(activeResult.name, activeResult.real_diameter_mm)
    : null;

  const onPointerDown = (e: React.PointerEvent) => {
    dragStartY.current = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (dragStartY.current === null) return;
    const dy = e.clientY - dragStartY.current;
    setDragOffset(Math.max(-120, Math.min(120, dy)));
  };
  const onPointerUp = () => {
    if (dragStartY.current === null) return;
    if (dragOffset < -36) setSheetOpen(true);
    else if (dragOffset > 36) setSheetOpen(false);
    else setSheetOpen((v) => !v);
    dragStartY.current = null;
    setDragOffset(0);
  };

  const cartPanelContent = (
    <div className="cartBody">
      <div className="cartCustomer">
        <span className="customerLead">
          <UserCheck size={17} />
          <span>
            <b>
              {loadingCustomer
                ? "Loading customer…"
                : customer?.name || "Walk-in customer"}
            </b>
            {customer && <small>+{customer.phone}</small>}
          </span>
        </span>
        <div className="rowGap">
          <button
            type="button"
            className="btn sm"
            disabled={loadingCustomer}
            onClick={() => setChoosing(true)}
          >
            {customer ? "Change" : "Customer"}
          </button>
          <button
            type="button"
            className="btn sm"
            disabled={!connected}
            onClick={() => setShowManual(true)}
          >
            <Plus size={15} />
            Manual
          </button>
        </div>
      </div>

      {customerError && (
        <p className="alertBox" role="alert">
          {customerError}
        </p>
      )}

      <div className="cartItems">
        {!count ? (
          <div className="emptyCart">
            <ShoppingCart size={28} />
            <b>Cart is empty</b>
            <p>Scan an item or tap Manual to add one.</p>
          </div>
        ) : (
          cart.items.map((item) => (
            <div key={item.name} className="cartRow">
              <ProductThumb id={thumbIds[item.name]} alt={item.name} size={42} />
              <div className="cartRowInfo">
                <b>{item.name}</b>
                <span>
                  {money(item.price)} each
                  {item.manual ? " · Manual" : ""}
                </span>
              </div>
              <div className="stepper">
                <button
                  type="button"
                  aria-label={`Decrease ${item.name}`}
                  disabled={item.quantity <= 1 || !connected}
                  onClick={() => changeQty(item.name, -1)}
                >
                  <Minus size={15} />
                </button>
                <span>{item.quantity}</span>
                <button
                  type="button"
                  aria-label={`Increase ${item.name}`}
                  disabled={!connected}
                  onClick={() => changeQty(item.name, 1)}
                >
                  <Plus size={15} />
                </button>
              </div>
              <div className="cartRowEnd">
                <b>{money(item.price * item.quantity)}</b>
                <button
                  type="button"
                  className="iconBtn dangerText"
                  aria-label={`Remove ${item.name}`}
                  disabled={!connected}
                  onClick={() => removeItem(item.name)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="cartFooter">
        <div className="summaryLines">
          <div className="rowBetween">
            <span>Subtotal ({count} items)</span>
            <span>{money(cart.total)}</span>
          </div>
          <div className="rowBetween mutedLine">
            <span>Tax &amp; discounts</span>
            <span>Included / None</span>
          </div>
          <div className="rowBetween grandRow">
            <span>Grand total</span>
            <strong>{money(cart.total)}</strong>
          </div>
        </div>

        <div className="checkoutRow">
          <button
            type="button"
            className="btn"
            disabled={!count || !connected}
            onClick={() => sendAction("clear")}
          >
            Clear
          </button>
          <button
            type="button"
            className="btn primary checkoutBtn"
            disabled={!connected || !count || loadingCustomer || !!customerError}
            onClick={handleCheckout}
          >
            <span>Checkout {money(cart.total)}</span>
            <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <StoreShell billing>
      <div className="scanWorkbench">
        <section className="scanPane">
          <div className="sessionBar">
            <div className="sessionMeta">
              <span className="sessionTitle">
                <ScanLine size={17} />
                <b>Active bill</b>
                <span className="countChip">{count}</span>
              </span>
              <span className={"statusPill " + (connected ? "ok" : "warn")}>
                <i />
                <span>{connected ? "Connected" : "Connecting…"}</span>
              </span>
            </div>
            <button
              type="button"
              className="btn sm"
              disabled={!connected}
              onClick={() => setShowManual(true)}
            >
              <Plus size={15} />
              <span>Manual</span>
            </button>
          </div>

          {connError && (
            <div className="alertBox rowGap" role="status">
              <AlertCircle size={16} />
              <span>{connError}</span>
            </div>
          )}

          <ProductCamera
            compact
            highlightSuccess={guidance.tone === "success"}
            scan={
              connected && !showManual && !showReceipt && !choosing
                ? scan
                : undefined
            }
          />

          <div className={"guidanceStrip " + guidance.tone} role="status">
            <div className="guidanceText">
              <b>{guidance.title}</b>
              {guidance.detail && <span>{guidance.detail}</span>}
            </div>
            {guidance.waitingClear && (
              <button
                type="button"
                className="btn primary sm"
                disabled={!connected}
                onClick={() => sendAction("next_scan")}
              >
                <RefreshCw size={15} />
                <span>Scan next</span>
              </button>
            )}
          </div>

          {activeResult && (
            <div className="resultCard" aria-live="polite">
              <ProductThumb id={thumbIds[activeResult.name]} alt={activeResult.name} size={48} />
              <div className="resultInfo">
                <div className="rowGap">
                  <b>{activeResult.name}</b>
                  <span className="badge ok">
                    <CheckCircle2 size={12} />
                    {Math.round(activeResult.confidence * 100)}%
                  </span>
                </div>
                <span className="resultMeta">
                  {activeResult.parent_id || "Standard"}
                  {weightTag ? ` · ${weightTag}` : ""}
                  {" · "}
                  <b>{money(activeResult.price)}</b>
                </span>
              </div>
              <div className="resultActions">
                {recognized ? (
                  <>
                    <div className="stepper compactStepper">
                      <button
                        type="button"
                        aria-label={`Decrease ${recognized.name}`}
                        disabled={recognized.quantity <= 1 || !connected}
                        onClick={() => changeQty(recognized.name, -1)}
                      >
                        <Minus size={14} />
                      </button>
                      <span>{recognized.quantity}</span>
                      <button
                        type="button"
                        aria-label={`Increase ${recognized.name}`}
                        disabled={!connected}
                        onClick={() => changeQty(recognized.name, 1)}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    <button
                      type="button"
                      className="iconBtn dangerText"
                      aria-label={`Undo ${recognized.name}`}
                      title="Remove item"
                      onClick={() => removeItem(recognized.name)}
                    >
                      <RotateCcw size={16} />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => sendAction("next_scan")}
                  >
                    Dismiss
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Desktop side cart */}
        <aside className="card desktopCart" aria-label="Active cart">
          <div className="panelHead">
            <h2>
              Active cart <span className="countChip">{count}</span>
            </h2>
            <strong>{money(cart.total)}</strong>
          </div>
          {cartPanelContent}
        </aside>
      </div>

      {/* Mobile draggable bottom cart sheet */}
      {sheetOpen && (
        <button
          type="button"
          className="sheetBackdrop"
          aria-label="Collapse cart"
          onClick={() => setSheetOpen(false)}
        />
      )}
      <section
        className={"cartSheet " + (sheetOpen ? "expanded" : "collapsed")}
        style={
          dragOffset
            ? { transform: `translateY(${Math.max(0, dragOffset)}px)` }
            : undefined
        }
        aria-label="Active cart sheet"
      >
        <div
          className="sheetHandleBar"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          role="button"
          tabIndex={0}
          aria-expanded={sheetOpen}
          aria-label={sheetOpen ? "Collapse cart" : "Expand cart"}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setSheetOpen((v) => !v);
          }}
        >
          <span className="dragGrip" aria-hidden />
          <div className="sheetBarRow">
            <div className="sheetSummary">
              <span className="sheetCount">
                <ShoppingCart size={16} />
                <b>
                  {count} {count === 1 ? "item" : "items"}
                </b>
              </span>
              <strong>{money(cart.total)}</strong>
            </div>
            <div className="rowGap">
              {!sheetOpen && count > 0 && (
                <button
                  type="button"
                  className="btn primary sm"
                  disabled={
                    !connected || !count || loadingCustomer || !!customerError
                  }
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCheckout();
                  }}
                >
                  Checkout
                </button>
              )}
              <span className="sheetChevron" aria-hidden>
                {sheetOpen ? (
                  <ChevronDown size={20} />
                ) : (
                  <ChevronUp size={20} />
                )}
              </span>
            </div>
          </div>
        </div>

        {sheetOpen && <div className="sheetContent">{cartPanelContent}</div>}
      </section>

      {showManual && (
        <Modal title="Manual entry" close={() => setShowManual(false)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              addManual();
            }}
          >
            <label className="field">
              <span>Product name</span>
              <input
                required
                maxLength={100}
                placeholder="e.g. Loose Sugar 1kg"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Unit price (₹)</span>
              <input
                required
                type="number"
                inputMode="decimal"
                min=".01"
                max="10000000"
                step=".01"
                placeholder="0.00"
                value={manualPrice}
                onChange={(e) => setManualPrice(e.target.value)}
              />
            </label>
            <p className="helpText">
              Matching an inventory product name uses its saved price; custom
              entries won&apos;t deduct stock.
            </p>
            <button className="btn primary fullBtn">Add to bill</button>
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
    </StoreShell>
  );
}
