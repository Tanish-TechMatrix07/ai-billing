"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ScanLine,
  Sparkles,
} from "lucide-react";
import ProductCamera, { Capture } from "@/components/ProductCamera";
import { Header, money } from "@/components/Ui";
import { request, triggerFeedback } from "@/lib/api";

type CapturedAngle = {
  file: File;
  url: string;
  width: number;
  height: number;
  sizeKb: number;
};

const ANGLE_GUIDES = [
  "Angle 1 of 3 · Front label facing camera",
  "Angle 2 of 3 · Rotate slightly to show side edge",
  "Angle 3 of 3 · Rotate to opposite side / back",
];

function measureImage(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () =>
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = url;
  });
}

export default function RegistrationPage() {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [formData, setFormData] = useState({
    name: "",
    price: "",
    stock: "",
    parentId: "",
  });
  const [isCylindrical, setIsCylindrical] = useState(false);
  const [requireCoin, setRequireCoin] = useState(false);
  const [captures, setCaptures] = useState<CapturedAngle[]>([]);
  const [retakeIdx, setRetakeIdx] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveStage, setSaveStage] = useState("");
  const [error, setError] = useState("");
  const [savedName, setSavedName] = useState("");

  const camera = useRef<Capture>(null);
  const capturesRef = useRef<CapturedAngle[]>([]);

  useEffect(() => {
    capturesRef.current = captures;
  }, [captures]);

  useEffect(() => {
    return () => {
      capturesRef.current.forEach((c) => URL.revokeObjectURL(c.url));
    };
  }, []);

  const targetCount = isCylindrical ? 3 : 1;
  const detailsValid =
    formData.name.trim().length > 0 &&
    Number(formData.price) > 0 &&
    formData.stock !== "" &&
    Number(formData.stock) >= 0;

  const resetAll = () => {
    captures.forEach((c) => URL.revokeObjectURL(c.url));
    setCaptures([]);
    setRetakeIdx(null);
    setFormData({ name: "", price: "", stock: "", parentId: "" });
    setIsCylindrical(false);
    setRequireCoin(false);
    setError("");
    setSavedName("");
    setSaveStage("");
    setStep(1);
  };

  const handleCaptured = async (file: File, url: string) => {
    setError("");
    const dims = await measureImage(url);
    const entry: CapturedAngle = {
      file,
      url,
      width: dims.width,
      height: dims.height,
      sizeKb: Math.round(file.size / 1024),
    };
    const qualityOk =
      dims.width >= 48 && dims.height >= 48 && file.size <= 5242880;
    if (!qualityOk) {
      URL.revokeObjectURL(url);
      setError("Image resolution too small or file over 5 MB. Retake photo.");
      return;
    }

    if (retakeIdx !== null) {
      setCaptures((prev) => {
        const next = [...prev];
        if (next[retakeIdx]) URL.revokeObjectURL(next[retakeIdx].url);
        next[retakeIdx] = entry;
        return next;
      });
      setRetakeIdx(null);
      setStep(3);
      return;
    }

    setCaptures((prev) => {
      const next = [...prev, entry].slice(0, targetCount);
      if (next.length >= targetCount) setStep(3);
      return next;
    });
  };

  const saveProduct = async () => {
    if (!detailsValid || captures.length < targetCount || saving) return;
    setSaving(true);
    setError("");
    setStep(4);
    try {
      for (let i = 0; i < captures.length; i++) {
        setSaveStage(
          isCylindrical
            ? `Processing angle ${i + 1} of ${captures.length} & generating AI embeddings…`
            : "Generating recognition embeddings…",
        );
        const query = new URLSearchParams({
          product_id: formData.name.trim(),
          price: formData.price,
          stock: formData.stock,
          is_cylindrical: String(isCylindrical),
          capture_step: String(i + 1),
          parent_id: formData.parentId.trim(),
          require_coin: String(requireCoin),
        });
        const body = new FormData();
        body.set("file", captures[i].file);
        const res = await request("/api/register_frame?" + query, {
          method: "POST",
          body,
        });
        const data = await res.json();
        if (!res.ok || data.status === "error") {
          setError(
            data.error ||
              (typeof data.detail === "string"
                ? data.detail
                : `Image ${i + 1} was rejected. Retake a clearer photo.`),
          );
          triggerFeedback("error");
          setSaving(false);
          return;
        }
      }
      triggerFeedback("checkout");
      setSavedName(formData.name.trim());
      setSaveStage("Product saved and indexed for instant recognition.");
    } catch {
      setError("Network or server error while saving. Check connection and retry.");
      triggerFeedback("error");
    } finally {
      setSaving(false);
    }
  };

  const steps = ["Details", "Capture", "Review", "Save"];

  return (
    <div className="wizardPage">
      <Header
        title="Register product"
        subtitle="Guided 4-step workflow for mobile camera registration."
      />

      <ol className="stepTrack" aria-label="Registration steps">
        {steps.map((label, idx) => {
          const num = (idx + 1) as 1 | 2 | 3 | 4;
          const done = step > num || (num === 4 && Boolean(savedName));
          const active = step === num && !savedName;
          return (
            <li
              key={label}
              className={
                "stepItem " +
                (done ? "done " : "") +
                (active ? "active" : "")
              }
            >
              <span className="stepDot">
                {done ? <Check size={13} /> : num}
              </span>
              <span className="stepName">{label}</span>
            </li>
          );
        })}
      </ol>

      {step === 1 && (
        <section className="card sectionPad">
          <div className="wizardHead">
            <h2>Step 1 · Product details</h2>
            <p className="helpText">
              Include pack size or weight in the product name for clear bills.
            </p>
          </div>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (!detailsValid) return;
              setError("");
              setStep(2);
            }}
          >
            <label className="field">
              <span>Product name</span>
              <input
                type="text"
                maxLength={100}
                required
                placeholder="e.g. Parle-G Gold 200g"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
              />
            </label>

            <div className="duoGrid">
              <label className="field">
                <span>Selling price (₹)</span>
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
              <label className="field">
                <span>Opening stock</span>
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

            <label className="field">
              <span>Category / Product group (optional)</span>
              <input
                type="text"
                maxLength={80}
                placeholder="e.g. Biscuits, Cold Drinks (groups size variants)"
                value={formData.parentId}
                onChange={(e) =>
                  setFormData({ ...formData, parentId: e.target.value })
                }
              />
            </label>

            <div className="toggleGroup">
              <label className="toggleRow">
                <div>
                  <b>Round / bottle packaging (3 angles)</b>
                  <small>Recommended for jars, cans, and bottles</small>
                </div>
                <input
                  type="checkbox"
                  checked={isCylindrical}
                  onChange={(e) => {
                    captures.forEach((c) => URL.revokeObjectURL(c.url));
                    setCaptures([]);
                    setIsCylindrical(e.target.checked);
                  }}
                />
              </label>
              <label className="toggleRow">
                <div>
                  <b>Require ₹1 reference coin</b>
                  <small>Improves distinguishing small vs large pack sizes</small>
                </div>
                <input
                  type="checkbox"
                  checked={requireCoin}
                  onChange={(e) => setRequireCoin(e.target.checked)}
                />
              </label>
            </div>

            <div className="wizardActions">
              <button
                type="submit"
                className="btn primary fullBtn"
                disabled={!detailsValid}
              >
                <span>Next: Capture photos</span>
                <ArrowRight size={18} />
              </button>
            </div>
          </form>
        </section>
      )}

      {step === 2 && (
        <section className="card sectionPad">
          <div className="wizardHead">
            <div className="rowBetween">
              <h2>Step 2 · Capture reference photos</h2>
              <span className="badge ok">
                {captures.length} / {targetCount}
              </span>
            </div>
            <p className="helpText">
              {retakeIdx !== null
                ? `Retaking photo ${retakeIdx + 1}`
                : isCylindrical
                  ? ANGLE_GUIDES[Math.min(captures.length, 2)]
                  : "Center the product label on a plain background"}
            </p>
          </div>

          <ProductCamera
            ref={camera}
            onSnap={(file, url) => void handleCaptured(file, url)}
          />

          {captures.length > 0 && (
            <div className="angleTray">
              {captures.map((c, idx) => (
                <div key={c.url} className="angleChip">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.url} alt={`Angle ${idx + 1}`} />
                  <span>#{idx + 1}</span>
                </div>
              ))}
            </div>
          )}

          {error && (
            <p className="alertBox" role="alert">
              {error}
            </p>
          )}

          <div className="wizardActionsSplit">
            <button
              type="button"
              className="btn"
              onClick={() => {
                setRetakeIdx(null);
                setStep(1);
              }}
            >
              <ArrowLeft size={17} />
              <span>Back</span>
            </button>
            {captures.length >= targetCount && (
              <button
                type="button"
                className="btn primary"
                onClick={() => setStep(3)}
              >
                <span>Review photos</span>
                <ArrowRight size={17} />
              </button>
            )}
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="card sectionPad">
          <div className="wizardHead">
            <h2>Step 3 · Review &amp; verify</h2>
            <p className="helpText">
              Confirm clear framing and details before indexing AI embeddings.
            </p>
          </div>

          <div className="reviewSummary">
            <div>
              <b>{formData.name.trim()}</b>
              <span>
                {formData.parentId.trim() || "Uncategorized"} ·{" "}
                {isCylindrical ? "3-angle pack" : "Single view"}
                {requireCoin ? " · ₹1 coin calibrated" : ""}
              </span>
            </div>
            <div className="reviewPrice">
              <b>{money(Number(formData.price))}</b>
              <span>{formData.stock} units</span>
            </div>
          </div>

          <div className="reviewGrid">
            {captures.map((c, idx) => (
              <div key={c.url} className="reviewCard">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.url} alt={`Captured angle ${idx + 1}`} />
                <div className="reviewCardFoot">
                  <div>
                    <b>Angle {idx + 1}</b>
                    <small>
                      {c.width}×{c.height} · {c.sizeKb} KB
                    </small>
                  </div>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => {
                      setRetakeIdx(idx);
                      setStep(2);
                    }}
                  >
                    <RotateCcw size={14} />
                    <span>Retake</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="wizardActionsSplit">
            <button type="button" className="btn" onClick={() => setStep(1)}>
              <ArrowLeft size={17} />
              <span>Edit details</span>
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={saveProduct}
            >
              <Sparkles size={17} />
              <span>Save &amp; index product</span>
            </button>
          </div>
        </section>
      )}

      {step === 4 && (
        <section className="card sectionPad saveStateCard">
          {saving ? (
            <div className="centerState" role="status">
              <Loader2 size={34} className="spin" />
              <h2>Generating recognition embeddings…</h2>
              <p className="helpText">{saveStage}</p>
            </div>
          ) : error ? (
            <div className="centerState" role="alert">
              <h2>Registration needs another photo</h2>
              <p className="alertBox">{error}</p>
              <div className="wizardActionsSplit">
                <button
                  type="button"
                  className="btn"
                  onClick={() => setStep(1)}
                >
                  Edit details
                </button>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    setError("");
                    setRetakeIdx(0);
                    setStep(2);
                  }}
                >
                  <RotateCcw size={17} />
                  <span>Retake photo</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="centerState" role="status">
              <span className="successCircle">
                <CheckCircle2 size={32} />
              </span>
              <h2>{savedName} is ready</h2>
              <p className="helpText">{saveStage}</p>
              <div className="wizardActionsSplit">
                <button
                  type="button"
                  className="btn"
                  onClick={resetAll}
                >
                  Add another
                </button>
                <Link href="/billing" className="btn primary">
                  <ScanLine size={17} />
                  <span>Test in Scan</span>
                </Link>
              </div>
              <Link href="/admin/inventory" className="textLink">
                View in Products →
              </Link>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
