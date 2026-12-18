"use client";

import Image from "next/image";
import { Icon } from "./Ui";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useImperativeHandle,
  Ref,
} from "react";

export type Capture = { frame: () => Promise<FormData>; clear: () => void };

export default function ProductCamera({
  ref,
  scan,
}: {
  ref?: Ref<Capture>;
  scan?: (data: FormData) => Promise<string>;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("");
  const [hint, setHint] = useState("Opening camera…");
  const [busy, setBusy] = useState(false);
  const [autoScan, setAutoScan] = useState(true);
  const [live, setLive] = useState(false);
  const busyRef = useRef(false);
  const handler = useRef(scan);
  useEffect(() => {
    handler.current = scan;
  }, [scan]);

  const captureBlob = useCallback(async () => {
    const v = video.current;
    if (!v?.videoWidth) throw Error("Choose a photo or enable camera access");
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(v.videoWidth, 960);
    canvas.height = Math.round((canvas.width * v.videoHeight) / v.videoWidth);
    canvas.getContext("2d")!.drawImage(v, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9),
    );
    if (!blob) throw Error("Capture failed");
    return blob;
  }, []);

  const frame = useCallback(async () => {
    const data = new FormData();
    if (file) data.set("file", file);
    else data.set("file", await captureBlob(), "frame.jpg");
    return data;
  }, [file, captureBlob]);

  const clear = useCallback(() => {
    setFile(undefined);
    setPreview("");
    setHint("Opening camera…");
  }, []);

  useImperativeHandle(ref, () => ({ frame, clear }), [frame, clear]);

  const snap = async () => {
    try {
      const blob = await captureBlob();
      const snapped = new File([blob], "product.jpg", { type: "image/jpeg" });
      setPreview(URL.createObjectURL(snapped));
      setHint("");
      setFile(snapped);
    } catch {
      setHint("Camera unavailable. Choose a JPEG or PNG.");
    }
  };

  useEffect(() => {
    if (file) {
      return () => URL.revokeObjectURL(preview);
    }
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      if (stopped) return;
      if (
        autoScan &&
        !busyRef.current &&
        handler.current &&
        !document.hidden &&
        video.current?.videoWidth
      ) {
        try {
          await handler.current(await frame());
          setHint("");
        } catch {
          setHint("Scan unavailable");
        }
      }
      if (!stopped && autoScan) timer = setTimeout(tick, 450);
    }
    async function start() {
      setLive(false);
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.current!.srcObject = stream;
        setLive(true);
        setHint("");
        if (autoScan) void tick();
      } catch {
        if (!stopped) setHint("Camera unavailable. Choose a JPEG or PNG.");
      }
    }
    void start();
    return () => {
      stopped = true;
      setLive(false);
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [file, preview, frame, autoScan]);

  return (
    <div className="camera">
      <div className="preview">
        {file ? (
          <Image fill unoptimized src={preview} alt="Product photo" />
        ) : (
          <video ref={video} autoPlay muted playsInline />
        )}
        {hint && (
          <div className="hint" role="status">
            {!file && <Icon name="camera" size={36} />}
            {hint.replace(/[^\p{L}\p{P}\p{N}\p{Z}₹]/gu, "")}
          </div>
        )}
      </div>
      <div className="capture">
        {!file && !scan && live && (
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={snap}
          >
            <Icon name="camera" size={18} />
            Snap photo
          </button>
        )}
        {!file && scan && (
          <>
            <button
              type="button"
              className="btn primary"
              disabled={busy || !live}
              onClick={async () => {
                busyRef.current = true;
                setBusy(true);
                try {
                  setHint(await scan(await frame()));
                } catch {
                  setHint("Scan failed. Check camera and try again.");
                } finally {
                  busyRef.current = false;
                  setBusy(false);
                }
              }}
            >
              <Icon name="camera" size={18} />
              {busy ? "Scanning…" : "Scan now"}
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => setAutoScan((v) => !v)}
            >
              {autoScan ? "Pause auto" : "Auto-scan"}
            </button>
          </>
        )}
        <label className="btn">
          <Icon name="upload" size={18} />
          {file ? "Change photo" : "Choose photo"}
          <input
            type="file"
            accept="image/jpeg,image/png"
            disabled={busy}
            onChange={(e) => {
              const next = e.target.files?.[0];
              if (next) {
                setPreview(URL.createObjectURL(next));
                setHint("");
                setFile(next);
              }
            }}
            onClick={(e) => {
              e.currentTarget.value = "";
            }}
          />
        </label>
        {file && (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={clear}
          >
            {scan ? "Use camera" : "Retake"}
          </button>
        )}
        {file && scan && (
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={async () => {
              busyRef.current = true;
              setBusy(true);
              try {
                setHint(await scan(await frame()));
              } catch {
                setHint("Scan failed. Check the photo and try again.");
              } finally {
                busyRef.current = false;
                setBusy(false);
              }
            }}
          >
            {busy ? "Scanning…" : "Scan photo"}
          </button>
        )}
      </div>
    </div>
  );
}
