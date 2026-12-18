"use client";

import { Suspense, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Camera,
  CheckCircle2,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import ProductCamera, { Capture } from "@/components/ProductCamera";
import {
  Add,
  ErrorBanner,
  Header,
  Modal,
  Product,
  ProductThumb,
  SkeletonList,
  Stock,
  money,
  useRows,
} from "@/components/Ui";
import { invalidateProductPhoto, request, triggerFeedback } from "@/lib/api";

export default function Inventory() {
  return (
    <Suspense>
      <Results />
    </Suspense>
  );
}

function Results() {
  const params = useSearchParams();
  return (
    <List
      key={params.toString()}
      initial={params.get("q") || ""}
      low={!!params.get("low")}
    />
  );
}

function List({ initial, low }: { initial: string; low: boolean }) {
  const { rows, loading, status, load } = useRows<Product>("products");
  const [query, setQuery] = useState(initial);
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "out">(
    low ? "low" : "all",
  );
  const [category, setCategory] = useState("all");
  const [selection, setSelection] = useState<{
    p: Product;
    mode: "edit" | "delete" | "photo";
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const photoCam = useRef<Capture>(null);

  const categories = Array.from(
    new Set(rows.map((p) => p.parent_id?.trim()).filter(Boolean) as string[]),
  ).sort();

  const sorted = [...rows].sort((a, b) => b.id - a.id);
  const filtered = sorted.filter((p) => {
    const q = query.trim().toLowerCase();
    const matchText =
      !q ||
      p.product_id.toLowerCase().includes(q) ||
      (p.parent_id || "").toLowerCase().includes(q);
    const matchStock =
      stockFilter === "all"
        ? true
        : stockFilter === "out"
          ? p.stock === 0
          : p.stock <= 3;
    const matchCat =
      category === "all" || (p.parent_id || "").trim() === category;
    return matchText && matchStock && matchCat;
  });

  async function submitEditOrDelete(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selection || busy) return;
    const { p, mode } = selection;
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const r = await request(
        "/api/products/" + p.id,
        mode === "delete"
          ? { method: "DELETE" }
          : {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                product_id: String(data.get("product_id") || "").trim(),
                parent_id: String(data.get("parent_id") || "").trim(),
                price: Number(data.get("price")),
                stock: Number(data.get("stock")),
              }),
            },
      );
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        throw Error(body.detail || "Could not update product");
      }
      setSelection(null);
      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not update inventory. Check the values.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function uploadExtraPhoto(file?: File) {
    if (!selection || busy) return;
    setBusy(true);
    setError("");
    try {
      let body: FormData;
      if (file) {
        body = new FormData();
        body.set("file", file);
      } else {
        body = await photoCam.current!.frame();
      }
      const r = await request(`/api/products/${selection.p.id}/photo_frame`, {
        method: "POST",
        body,
      });
      const resData = await r.json().catch(() => ({}));
      if (!r.ok || resData.error) {
        throw Error(resData.error || "Could not process reference photo.");
      }
      triggerFeedback("scan");
      invalidateProductPhoto(selection.p.id);
      setSelection(null);
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Capture failed. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Header
        title="Products"
        subtitle={`${rows.length} catalog items · Search, restock, or add reference views.`}
      >
        <Add />
      </Header>

      <section className="card">
        <div className="filterBar">
          <div className="searchField">
            <Search size={16} />
            <input
              aria-label="Search products"
              placeholder="Search name or group…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="chipRow" role="group" aria-label="Stock filter">
            {(
              [
                ["all", "All"],
                ["low", "Low stock"],
                ["out", "Out of stock"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={"chipBtn " + (stockFilter === k ? "active" : "")}
                onClick={() => setStockFilter(k)}
              >
                {label}
              </button>
            ))}
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={"chipBtn " + (category === cat ? "active" : "")}
                onClick={() =>
                  setCategory((c) => (c === cat ? "all" : cat))
                }
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {status ? (
          <ErrorBanner message={status} onRetry={load} />
        ) : loading ? (
          <div className="sectionPad">
            <SkeletonList count={5} />
          </div>
        ) : filtered.length ? (
          <div className="productList">
            {filtered.map((p) => {
              const refs = p.photo_count ?? 0;
              return (
                <article key={p.id} className="productRow">
                  <ProductThumb id={p.id} alt={p.product_id} size={52} />
                  <div className="productRowMain">
                    <div className="productRowTop">
                      <b>{p.product_id}</b>
                      <span className="productPrice">{money(p.price)}</span>
                    </div>
                    <div className="productRowMeta">
                      {p.parent_id && (
                        <span className="catTag">{p.parent_id}</span>
                      )}
                      <Stock stock={p.stock} />
                      <span
                        className={
                          "badge " + (refs > 0 ? "readyTag" : "warn")
                        }
                      >
                        <CheckCircle2 size={12} />
                        {refs > 0 ? `AI Ready · ${refs} ref` : "Needs photo"}
                      </span>
                    </div>
                  </div>
                  <div className="productRowActions">
                    <button
                      type="button"
                      className="iconBtn"
                      aria-label={`Add reference photo for ${p.product_id}`}
                      title="Add reference photo"
                      onClick={() => {
                        setError("");
                        setSelection({ p, mode: "photo" });
                      }}
                    >
                      <Camera size={18} />
                    </button>
                    <button
                      type="button"
                      className="iconBtn"
                      aria-label={`Edit ${p.product_id}`}
                      title="Edit product"
                      onClick={() => {
                        setError("");
                        setSelection({ p, mode: "edit" });
                      }}
                    >
                      <Pencil size={18} />
                    </button>
                    <button
                      type="button"
                      className="iconBtn dangerText"
                      aria-label={`Delete ${p.product_id}`}
                      title="Delete product"
                      onClick={() => {
                        setError("");
                        setSelection({ p, mode: "delete" });
                      }}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="emptyState">
            <b>
              {rows.length ? "No matching products" : "Product catalog is empty"}
            </b>
            <p className="helpText">
              {rows.length
                ? "Try clearing a filter or search term."
                : "Register your first product to start AI billing."}
            </p>
            {!rows.length && <Add />}
          </div>
        )}
      </section>

      {selection && selection.mode !== "photo" && (
        <Modal
          title={
            selection.mode === "delete" ? "Delete product?" : "Edit product"
          }
          close={() => setSelection(null)}
        >
          <form className="stack" onSubmit={submitEditOrDelete}>
            {selection.mode === "delete" ? (
              <p className="helpText">
                Permanently remove <b>{selection.p.product_id}</b> and its
                reference photos?
              </p>
            ) : (
              <>
                <label className="field">
                  <span>Product name</span>
                  <input
                    name="product_id"
                    required
                    maxLength={100}
                    defaultValue={selection.p.product_id}
                  />
                </label>
                <label className="field">
                  <span>Category / Group</span>
                  <input
                    name="parent_id"
                    maxLength={80}
                    placeholder="Optional"
                    defaultValue={selection.p.parent_id || ""}
                  />
                </label>
                <div className="duoGrid">
                  <label className="field">
                    <span>Price (₹)</span>
                    <input
                      name="price"
                      required
                      type="number"
                      inputMode="decimal"
                      min=".01"
                      max="10000000"
                      step=".01"
                      defaultValue={selection.p.price}
                    />
                  </label>
                  <label className="field">
                    <span>Stock units</span>
                    <input
                      name="stock"
                      required
                      type="number"
                      inputMode="numeric"
                      min="0"
                      max="1000000"
                      defaultValue={selection.p.stock}
                    />
                  </label>
                </div>
              </>
            )}
            {error && (
              <p className="alertBox" role="alert">
                {error}
              </p>
            )}
            <button
              disabled={busy}
              className={
                "btn fullBtn " +
                (selection.mode === "delete" ? "danger" : "primary")
              }
            >
              {busy
                ? "Saving…"
                : selection.mode === "delete"
                  ? "Delete product"
                  : "Save changes"}
            </button>
          </form>
        </Modal>
      )}

      {selection && selection.mode === "photo" && (
        <Modal
          title={`Add reference · ${selection.p.product_id}`}
          close={() => setSelection(null)}
        >
          <div className="stack">
            <p className="helpText">
              Capture an additional angle to improve recognition accuracy.
              Currently indexed: <b>{selection.p.photo_count ?? 0}</b>{" "}
              reference(s).
            </p>
            <ProductCamera
              ref={photoCam}
              compact
              onSnap={(f) => void uploadExtraPhoto(f)}
            />
            {error && (
              <p className="alertBox" role="alert">
                {error}
              </p>
            )}
            <button
              type="button"
              className="btn primary fullBtn"
              disabled={busy}
              onClick={() => void uploadExtraPhoto()}
            >
              <Camera size={17} />
              <span>{busy ? "Indexing…" : "Capture & add reference"}</span>
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
