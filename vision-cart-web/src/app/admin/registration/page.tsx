"use client";

import { useState, useRef } from "react";
import ProductCamera, { Capture } from "@/components/ProductCamera";
import { request } from "@/lib/api";
import { Header, Icon } from "@/components/Ui";

export default function RegistrationPage() {
  const [formData, setFormData] = useState({
    name: "",
    price: "",
    stock: "",
    parentId: "",
  });
  const [isCylindrical, setIsCylindrical] = useState(false);
  const [requireCoin, setRequireCoin] = useState(false);
  const [status, setStatus] = useState<
    "idle" | "capturing" | "success" | "error" | "partial"
  >("idle");
  const [message, setMessage] = useState("");
  const [captureStep, setCaptureStep] = useState(1);
  const [streamKey, setStreamKey] = useState(0);

  const camera = useRef<Capture>(null);

  const handleReset = () => {
    setStatus("idle");
    setMessage("");
    setCaptureStep(1);
    setFormData({ name: "", price: "", stock: "", parentId: "" });
    setRequireCoin(false);
    setIsCylindrical(false);
    setStreamKey((k) => k + 1);
  };

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!formData.name || !formData.price || !formData.stock) return;
    setStatus("capturing");
    setMessage(
      isCylindrical
        ? `Capturing angle ${captureStep} of 3...`
        : "Analyzing product...",
    );
    try {
      const query = new URLSearchParams({
        product_id: formData.name,
        price: formData.price,
        stock: formData.stock,
        is_cylindrical: String(isCylindrical),
        capture_step: String(captureStep),
        parent_id: formData.parentId.trim(),
        require_coin: String(requireCoin),
      });
      const body = await camera.current!.frame();
      const res = await request("/api/register_frame?" + query, {
        method: "POST",
        body,
      });
      const data = await res.json();
      if (res.ok) {
        if (data.status === "partial") {
          setStatus("partial");
          setMessage(data.message);
          setCaptureStep(captureStep + 1);
          camera.current?.clear();
        } else if (data.status === "success") {
          setStatus("success");
          setMessage(`Registered: ${formData.name}`);
          setFormData({ name: "", price: "", stock: "", parentId: "" });
          setIsCylindrical(false);
          setCaptureStep(1);
          camera.current?.clear();
        } else {
          setStatus("error");
          setMessage(data.error || "Registration failed.");
        }
      } else {
        setStatus("error");
        setMessage(
          data.error ||
            (typeof data.detail === "string"
              ? data.detail
              : "Check price, stock and photo."),
        );
      }
    } catch {
      setStatus("error");
      setMessage("Choose a photo or check camera and server access.");
    }
  };

  const busy = status === "capturing";
  return (
    <>
      <Header
        title="Add product"
        subtitle="Register a product with a packaging photo and its selling price."
      />
      <div className="pair">
        <section className="card">
          <div className="panelHead">
            <h2>Product photo</h2>
            <button
              aria-label="Restart camera"
              onClick={() => setStreamKey((k) => k + 1)}
            >
              <Icon name="refresh" size={18} />
            </button>
          </div>
          <ProductCamera key={streamKey} ref={camera} />
          <p className="footnote">
            Aim at one product and tap <b>Snap photo</b> (or choose a photo),
            then enter details below.
          </p>
        </section>
        <section className="card">
          <div className="panelHead">
            <h2>Product details</h2>
          </div>
          <form onSubmit={handleRegister} className="fields pad">
            <fieldset disabled={busy} className="fields">
              <label>
                Product name
                <input
                  type="text"
                  maxLength={100}
                  required
                  placeholder="Include the pack size"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                />
              </label>
              <div className="duo">
                <label>
                  Selling price (₹)
                  <input
                    type="number"
                    inputMode="decimal"
                    required
                    min=".01"
                    step=".01"
                    max="10000000"
                    placeholder="0.00"
                    value={formData.price}
                    onChange={(e) =>
                      setFormData({ ...formData, price: e.target.value })
                    }
                  />
                </label>
                <label>
                  Stock units
                  <input
                    type="number"
                    inputMode="numeric"
                    required
                    min="0"
                    max="1000000"
                    placeholder="0"
                    value={formData.stock}
                    onChange={(e) =>
                      setFormData({ ...formData, stock: e.target.value })
                    }
                  />
                </label>
              </div>
              <label>
                Product group (optional)
                <input
                  type="text"
                  maxLength={80}
                  placeholder="Group different sizes of the same product"
                  value={formData.parentId}
                  onChange={(e) =>
                    setFormData({ ...formData, parentId: e.target.value })
                  }
                />
              </label>
              <label className="option">
                <input
                  type="checkbox"
                  checked={isCylindrical}
                  onChange={(e) => {
                    setIsCylindrical(e.target.checked);
                    setCaptureStep(1);
                  }}
                />
                Capture three angles for round packaging
              </label>
              <label className="option">
                <input
                  type="checkbox"
                  checked={requireCoin}
                  onChange={(e) => setRequireCoin(e.target.checked)}
                />
                Require a reference coin for size detection
              </label>
            </fieldset>
            {message && (
              <p
                className="notice"
                role={status === "error" ? "alert" : "status"}
              >
                {message}
              </p>
            )}
            <div className="actions">
              <button
                type="button"
                disabled={busy}
                className="btn"
                onClick={handleReset}
              >
                Reset
              </button>
              <button className="btn primary" type="submit" disabled={busy}>
                <Icon name="camera" size={18} />
                {busy
                  ? "Registering…"
                  : isCylindrical
                    ? "Capture angle " + captureStep + " of 3"
                    : "Register product"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
