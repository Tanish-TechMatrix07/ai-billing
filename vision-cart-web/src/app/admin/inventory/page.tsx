"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Add,
  Art,
  Header,
  Icon,
  Product,
  Stock,
  money,
  useRows,
  Modal,
} from "@/components/Ui";
import { request } from "@/lib/api";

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
  const { rows, status, load } = useRows<Product>("products");
  const [query, setQuery] = useState(initial),
    [filter, setFilter] = useState(low ? "low" : "all");
  const [selection, setSelection] = useState<{
    p: Product;
    remove: boolean;
  } | null>(null);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const filtered = rows.filter(
    (p) =>
      p.product_id.toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter === "all" || (filter === "low" ? p.stock <= 3 : p.stock > 3)),
  );
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selection || busy) return;
    const data = new FormData(e.currentTarget),
      { p, remove } = selection;
    setBusy(true);
    try {
      const r = await request(
        "/api/products/" + p.id,
        remove
          ? { method: "DELETE" }
          : {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                price: Number(data.get("price")),
                stock: Number(data.get("stock")),
              }),
            },
      );
      if (!r.ok) throw Error();
      setSelection(null);
      await load();
    } catch {
      setError("Could not update inventory. Check the values and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Header
        title="Inventory"
        subtitle="Manage product prices and stock levels."
      >
        <Add />
      </Header>
      <section className="card">
        <div className="panelHead">
          <div className="search">
            <Icon name="search" />
            <input
              aria-label="Filter products"
              placeholder="Filter products"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            aria-label="Stock status"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All stock levels</option>
            <option value="low">Low or out of stock</option>
            <option value="in">In stock</option>
          </select>
        </div>
        {status ? (
          <div className="empty">
            {status}
            <button className="btn" onClick={load}>
              Refresh
            </button>
          </div>
        ) : filtered.length ? (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id}>
                    <td>{p.product_id}</td>
                    <td>{money(p.price)}</td>
                    <td>{p.stock}</td>
                    <td>
                      <Stock stock={p.stock} />
                    </td>
                    <td>
                      <div className="actions">
                        {[false, true].map((remove) => (
                          <button
                            key={String(remove)}
                            aria-label={
                              (remove ? "Delete " : "Edit ") + p.product_id
                            }
                            onClick={() => {
                              setError("");
                              setSelection({ p, remove });
                            }}
                          >
                            <Icon name={remove ? "trash" : "edit"} size={18} />
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <Art />
            <h3>{rows.length ? "No matching products" : "No products yet"}</h3>
            <p>
              {rows.length
                ? "Try another search or stock level."
                : "Add a product to begin tracking inventory."}
            </p>
          </div>
        )}
      </section>
      {selection && (
        <Modal
          title={selection.remove ? "Delete product?" : "Edit product"}
          close={() => setSelection(null)}
        >
          <form className="fields" onSubmit={submit}>
            <b>{selection.p.product_id}</b>
            {selection.remove ? (
              <p>This permanently removes the product and its photos.</p>
            ) : (
              <>
                <label>
                  Price (₹)
                  <input
                    name="price"
                    required
                    type="number"
                    min=".01"
                    max="10000000"
                    step=".01"
                    defaultValue={selection.p.price}
                  />
                </label>
                <label>
                  Stock units
                  <input
                    name="stock"
                    required
                    type="number"
                    min="0"
                    max="1000000"
                    defaultValue={selection.p.stock}
                  />
                </label>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <button
              disabled={busy}
              className={"btn " + (selection.remove ? "danger" : "primary")}
            >
              {busy
                ? "Saving…"
                : selection.remove
                  ? "Delete product"
                  : "Save changes"}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
