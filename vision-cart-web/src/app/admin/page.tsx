"use client";
import Link from "next/link";
import {
  Add,
  Art,
  Header,
  Icon,
  Metrics,
  Product,
  Stock,
  money,
  useRows,
} from "@/components/Ui";

export default function Dashboard() {
  const { rows, status, load } = useRows<Product>("products");
  const low = rows
    .filter((p) => p.stock <= 3)
    .sort((a, b) => a.stock - b.stock);
  const recent = [...rows].sort((a, b) => b.id - a.id).slice(0, 6);
  return (
    <>
      <Header
        title="Dashboard"
        subtitle="An overview of your store’s inventory."
      >
        <Add />
      </Header>
      <Metrics
        items={[
          ["box", "Total products", status ? "—" : rows.length],
          [
            "layers",
            "Stock units",
            status ? "—" : rows.reduce((n, p) => n + p.stock, 0),
          ],
          [
            "money",
            "Inventory value",
            status
              ? "—"
              : money(rows.reduce((n, p) => n + p.stock * p.price, 0)),
          ],
          ["alert", "Low stock", status ? "—" : low.length],
        ]}
      />
      {status ? (
        <div className="card empty" role="status">
          {status}
          <button className="btn" onClick={load}>
            Refresh
          </button>
        </div>
      ) : (
        <div className="split">
          <section className="card">
            <div className="panelHead">
              <h2>Recent products</h2>
              <Link href="/admin/inventory">
                View inventory <Icon name="arrow" size={16} />
              </Link>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((p) => (
                    <tr key={p.id}>
                      <td>{p.product_id}</td>
                      <td>{money(p.price)}</td>
                      <td>{p.stock}</td>
                      <td>
                        <Stock stock={p.stock} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!rows.length && (
              <div className="empty">
                <Art />
                <h3>No products yet</h3>
                <p>Add your first product to start tracking stock.</p>
                <Link className="btn" href="/admin/registration">
                  <Icon name="plus" size={17} />
                  Add product
                </Link>
              </div>
            )}
          </section>
          <section className="card alerts">
            <div className="panelHead">
              <h2>Low stock alerts</h2>
              <span className="count">{low.length}</span>
            </div>
            {low.length ? (
              <>
                {low.slice(0, 6).map((p) => (
                  <div className="row item" key={p.id}>
                    <b>{p.product_id}</b>
                    <span className="badge low">{p.stock} left</span>
                  </div>
                ))}
                <Link className="more" href="/admin/inventory?low=1">
                  Review stock <Icon name="arrow" size={16} />
                </Link>
              </>
            ) : (
              <div className="empty">
                <Art check />
                <h3>No low stock alerts</h3>
                <p>Products with 3 or fewer units will appear here.</p>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
