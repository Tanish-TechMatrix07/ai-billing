"use client";

import Image from "next/image";
import {
  Camera,
  Flashlight,
  FlashlightOff,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ScanLine,
  SwitchCamera,
  Upload,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  Ref,
} from "react";

export type Capture = {
  frame: () => Promise<FormData>;
  clear: () => void;
  snap: () => Promise<File | null>;
};

export default function ProductCamera({
  ref,
  scan,
  highlightSuccess = false,
  onSnap,
  compact = false,
}: {
  ref?: Ref<Capture>;
  scan?: (data: FormData) => Promise<string>;
  highlightSuccess?: boolean;
  onSnap?: (file: File, previewUrl: string) => void;
  compact?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("");
  const [camState, setCamState] = useState<
    "init" | "ready" | "denied" | "unsupported" | "paused" | "error"
  >("init");
  const [hint, setHint] = useState("Starting camera…");
  const [busy, setBusy] = useState(false);
  const [autoScan, setAutoScan] = useState(true);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [canSwitch, setCanSwitch] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [visible, setVisible] = useState(() =>
    typeof document === "undefined" ? true : !document.hidden,
  );
  const busyRef = useRef(false);
  const handler = useRef(scan);

  useEffect(() => {
    handler.current = scan;
  }, [scan]);

  useEffect(() => {
    const onVis = () => {
      const vis = !document.hidden;
      setVisible(vis);
      if (!vis) {
        setCamState("paused");
        setHint("Camera paused in background");
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const captureBlob = useCallback(async () => {
    const v = video.current;
    if (!v?.videoWidth) throw Error("Camera not ready. Choose a photo instead.");
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(v.videoWidth, 960);
    canvas.height = Math.round((canvas.width * v.videoHeight) / v.videoWidth);
    canvas.getContext("2d")!.drawImage(v, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92),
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
    setHint("Starting camera…");
  }, []);

  const snap = useCallback(async () => {
    try {
      const blob = await captureBlob();
      const snapped = new File([blob], `product-${Date.now()}.jpg`, {
        type: "image/jpeg",
      });
      const url = URL.createObjectURL(snapped);
      if (onSnap) {
        onSnap(snapped, url);
        return snapped;
      }
      setPreview(url);
      setHint("");
      setFile(snapped);
      return snapped;
    } catch {
      setHint("Camera unavailable. Upload a JPEG or PNG photo.");
      return null;
    }
  }, [captureBlob, onSnap]);

  useImperativeHandle(ref, () => ({ frame, clear, snap }), [
    frame,
    clear,
    snap,
  ]);

  const toggleTorch = async () => {
    const track = trackRef.current;
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  useEffect(() => {
    if (file) {
      return () => {
        if (preview) URL.revokeObjectURL(preview);
      };
    }
    if (!visible) return;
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
        } catch {
          // Handled cleanly by parent billing state
        }
      }
      if (!stopped && autoScan) timer = setTimeout(tick, 450);
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamState("unsupported");
        setHint("Camera unsupported in this browser. Upload a photo instead.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const track = stream.getVideoTracks()[0] || null;
        trackRef.current = track;
        if (track && typeof track.getCapabilities === "function") {
          const caps = track.getCapabilities() as { torch?: boolean };
          setTorchSupported(Boolean(caps.torch));
        }
        if (navigator.mediaDevices.enumerateDevices) {
          void navigator.mediaDevices.enumerateDevices().then((devs) => {
            if (!stopped) {
              const cams = devs.filter((d) => d.kind === "videoinput");
              setCanSwitch(cams.length > 1);
            }
          });
        }
        if (video.current) video.current.srcObject = stream;
        setCamState("ready");
        setHint("");
        if (autoScan && handler.current) void tick();
      } catch (err) {
        if (stopped) return;
        const name = (err as { name?: string })?.name || "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setCamState("denied");
          setHint(
            "Camera permission denied. Allow access in browser settings or upload a photo.",
          );
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setCamState("unsupported");
          setHint("No camera found. Upload a JPEG or PNG photo instead.");
        } else {
          setCamState("error");
          setHint("Could not start camera. Retry or upload a photo.");
        }
      }
    }

    const initTimer = setTimeout(() => {
      if (!stopped) {
        setCamState("init");
        setHint("Starting camera…");
        setTorchOn(false);
        setTorchSupported(false);
        void start();
      }
    }, 0);
    return () => {
      stopped = true;
      clearTimeout(initTimer);
      clearTimeout(timer);
      trackRef.current = null;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [file, preview, frame, autoScan, facing, visible]);

  const scanningActive = Boolean(
    !file && scan && camState === "ready" && autoScan,
  );

  return (
    <div className={"camWrap " + (compact ? "isCompact" : "")}>
      <div
        className={
          "camViewport " + (highlightSuccess ? "isSuccess " : "")
        }
      >
        {file ? (
          <Image fill unoptimized src={preview} alt="Captured product" />
        ) : (
          <video ref={video} autoPlay muted playsInline />
        )}

        {!file && camState === "ready" && (
          <div className="scanOverlay" aria-hidden>
            <div className="scanBox">
              <span className="corner tl" />
              <span className="corner tr" />
              <span className="corner bl" />
              <span className="corner br" />
              {scanningActive && <span className="scanBeam" />}
            </div>
          </div>
        )}

        {!file && camState === "ready" && (
          <div className="camHudTop">
            {scanningActive && (
              <span className="hudChip live">
                <i />
                Auto-scan
              </span>
            )}
            <div className="camHudBtns">
              {torchSupported && (
                <button
                  type="button"
                  className={"hudBtn " + (torchOn ? "active" : "")}
                  onClick={toggleTorch}
                  aria-label={torchOn ? "Turn off torch" : "Turn on torch"}
                  title={torchOn ? "Turn off torch" : "Turn on torch"}
                >
                  {torchOn ? (
                    <FlashlightOff size={18} />
                  ) : (
                    <Flashlight size={18} />
                  )}
                </button>
              )}
              {canSwitch && (
                <button
                  type="button"
                  className="hudBtn"
                  onClick={() =>
                    setFacing((f) =>
                      f === "environment" ? "user" : "environment",
                    )
                  }
                  aria-label="Switch camera"
                  title="Switch camera"
                >
                  <SwitchCamera size={18} />
                </button>
              )}
            </div>
          </div>
        )}

        {hint && (
          <div className="camHintOverlay" role="status">
            <Camera size={30} />
            <p>{hint}</p>
            {(camState === "denied" || camState === "error") && (
              <button
                type="button"
                className="btn sm"
                onClick={() =>
                  setFacing((f) =>
                    f === "environment" ? "environment" : "environment",
                  )
                }
              >
                <RefreshCw size={15} />
                Retry camera
              </button>
            )}
          </div>
        )}
      </div>

      <div className="camBar">
        {!file && !scan && (
          <button
            type="button"
            className="btn primary"
            disabled={busy || camState !== "ready"}
            onClick={snap}
          >
            <Camera size={18} />
            <span>Snap photo</span>
          </button>
        )}

        {!file && scan && (
          <>
            <button
              type="button"
              className="btn primary"
              disabled={busy || camState !== "ready"}
              onClick={async () => {
                busyRef.current = true;
                setBusy(true);
                try {
                  await scan(await frame());
                } catch {
                  setHint("Scan failed. Check connection and try again.");
                } finally {
                  busyRef.current = false;
                  setBusy(false);
                }
              }}
            >
              <ScanLine size={18} />
              <span>{busy ? "Scanning…" : "Scan now"}</span>
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy || camState !== "ready"}
              onClick={() => setAutoScan((v) => !v)}
            >
              {autoScan ? <Pause size={17} /> : <Play size={17} />}
              <span>{autoScan ? "Pause" : "Resume"}</span>
            </button>
          </>
        )}

        <label className="btn fileBtn">
          <Upload size={17} />
          <span>{file ? "Change photo" : "Upload"}</span>
          <input
            type="file"
            accept="image/jpeg,image/png"
            disabled={busy}
            onChange={(e) => {
              const next = e.target.files?.[0];
              if (next) {
                const url = URL.createObjectURL(next);
                if (onSnap) {
                  onSnap(next, url);
                } else {
                  setPreview(url);
                  setHint("");
                  setFile(next);
                }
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
            <RotateCcw size={17} />
            <span>{scan ? "Live camera" : "Retake"}</span>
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
                await scan(await frame());
              } catch {
                setHint("Scan failed. Check photo and try again.");
              } finally {
                busyRef.current = false;
                setBusy(false);
              }
            }}
          >
            <ScanLine size={18} />
            <span>{busy ? "Scanning…" : "Scan photo"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
