"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Flashlight,
  FlashlightOff,
  Loader2,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  ScanLine,
  Search,
  SlidersHorizontal,
  Volume1,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from "lucide-react";

export type CameraScanFeedback = {
  type: "added" | "updated" | "error";
  code: string;
  message: string;
  timestamp: number;
};

interface CameraBarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScan: (code: string) => Promise<CameraScanFeedback | null> | CameraScanFeedback | null;
  onRefreshAndRetry?: (code: string) => Promise<CameraScanFeedback | null>;
  summary?: {
    itemCount: number;
    totalLabel?: string;
  };
  addProductHref?: string;
  showAddProductLink?: boolean;
  initialContinuous?: boolean;
  doneLabel?: string;
  title?: string;
  subtitle?: string;
}

type NativeBarcodeDetection = { rawValue?: string };
type NativeBarcodeDetectorInstance = {
  detect: (source: HTMLVideoElement) => Promise<NativeBarcodeDetection[]>;
};
type NativeBarcodeDetectorCtor = {
  new (options?: { formats?: string[] }): NativeBarcodeDetectorInstance;
  getSupportedFormats?: () => Promise<string[]>;
};

type ZoomCapability = { min?: number; max?: number; step?: number };
type ExtendedTrackCapabilities = MediaTrackCapabilities & {
  torch?: boolean;
  zoom?: ZoomCapability;
};
type ExtendedConstraintSet = MediaTrackConstraintSet & {
  torch?: boolean;
  zoom?: number;
};

type VolumeLevel = 0.4 | 0.7 | 1.0;

const VOLUME_STORAGE_KEY = "mo7i_scanner_volume_level";
const VOLUME_OPTIONS: Array<{ value: VolumeLevel; label: string }> = [
  { value: 0.4, label: "منخفض" },
  { value: 0.7, label: "متوسط" },
  { value: 1.0, label: "عالي" },
];

const SUPPORTED_FORMATS = [
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "code_128",
  "code_39",
  "code_93",
  "itf",
  "codabar",
  "qr_code",
];

const DUPLICATE_COOLDOWN_MS = 1800;

let sharedAudioCtx: AudioContext | null = null;
let sharedCompressor: DynamicsCompressorNode | null = null;

function readSavedVolume(): VolumeLevel {
  try {
    if (typeof window === "undefined") return 1.0;
    const raw = window.localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw === "0.4") return 0.4;
    if (raw === "0.7") return 0.7;
    return 1.0;
  } catch {
    return 1.0;
  }
}

function getSharedAudioContext(): {
  ctx: AudioContext;
  destination: AudioNode;
} | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
      sharedAudioCtx = new AudioCtx();
      sharedCompressor = sharedAudioCtx.createDynamicsCompressor();
      sharedCompressor.threshold.setValueAtTime(-12, sharedAudioCtx.currentTime);
      sharedCompressor.knee.setValueAtTime(18, sharedAudioCtx.currentTime);
      sharedCompressor.ratio.setValueAtTime(8, sharedAudioCtx.currentTime);
      sharedCompressor.attack.setValueAtTime(0.003, sharedAudioCtx.currentTime);
      sharedCompressor.release.setValueAtTime(0.12, sharedAudioCtx.currentTime);
      sharedCompressor.connect(sharedAudioCtx.destination);
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return {
      ctx: sharedAudioCtx,
      destination: sharedCompressor ?? sharedAudioCtx.destination,
    };
  } catch {
    return null;
  }
}

function unlockScannerAudio() {
  getSharedAudioContext();
}

function playScanBeep(kind: "success" | "error", volumeLevel: number = 1.0) {
  try {
    const audio = getSharedAudioContext();
    if (!audio) return;
    const { ctx, destination } = audio;
    const now = ctx.currentTime;
    const clamped = Math.max(0.1, Math.min(1.0, volumeLevel));

    if (kind === "success") {
      // Loud crisp hardware-scanner double chime (cuts through noisy retail environments)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(1760, now);
      osc.frequency.setValueAtTime(2349, now + 0.065);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.75 * clamped, now + 0.008);
      gain.gain.setValueAtTime(0.75 * clamped, now + 0.13);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.185);

      osc.connect(gain);
      gain.connect(destination);
      osc.start(now);
      osc.stop(now + 0.19);
    } else {
      // Distinct low double-buzz for unknown/error barcodes
      const playBuzz = (startOffset: number, freq: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.linearRampToValueAtTime(0.7 * clamped, now + startOffset + 0.01);
        gain.gain.setValueAtTime(0.65 * clamped, now + startOffset + duration - 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.01);
      };
      playBuzz(0, 290, 0.14);
      playBuzz(0.17, 200, 0.18);
    }
  } catch {
    // Ignore audio errors on locked autoplay contexts
  }
}

function vibrateFeedback(kind: "success" | "error") {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(kind === "success" ? 80 : [70, 50, 70]);
    }
  } catch {
    // Ignore unsupported vibration APIs
  }
}

export function CameraBarcodeScannerModal({
  open,
  onClose,
  onScan,
  onRefreshAndRetry,
  summary,
  addProductHref = "/admin/products/new",
  showAddProductLink = true,
  initialContinuous = true,
  doneLabel = "تم — مراجعة الفاتورة",
  title = "مسح الباركود بكاميرا الهاتف",
  subtitle = "وجّه الكاميرا نحو الباركود لإضافة الصنف مباشرة للفاتورة",
}: CameraBarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const zxingStopRef = useRef<(() => void) | null>(null);
  const sessionSeqRef = useRef(0);
  const lastScannedRef = useRef<{ code: string; time: number }>({ code: "", time: 0 });
  const isHandlingRef = useRef(false);

  const onScanRef = useRef(onScan);
  const onCloseRef = useRef(onClose);
  const continuousRef = useRef(initialContinuous);
  const soundEnabledRef = useRef(true);
  const soundVolumeRef = useRef<VolumeLevel>(1.0);
  const scanPulseTimerRef = useRef<number | null>(null);

  const [status, setStatus] = useState<"idle" | "starting" | "scanning" | "error">("idle");
  const [engineLabel, setEngineLabel] = useState<"native" | "zxing" | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomSupported, setZoomSupported] = useState(false);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number }>({ min: 1, max: 2 });
  const [zoomLevel, setZoomLevel] = useState(1);
  const [continuousMode, setContinuousMode] = useState(initialContinuous);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [soundVolume, setSoundVolume] = useState<VolumeLevel>(() => readSavedVolume());
  const [showVolumeMenu, setShowVolumeMenu] = useState(false);
  const [scanPulse, setScanPulse] = useState<"success" | "error" | null>(null);
  const [feedback, setFeedback] = useState<CameraScanFeedback | null>(null);
  const [isProcessingCode, setIsProcessingCode] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [isRetrying, setIsRetrying] = useState(false);

  const triggerScanPulse = useCallback((kind: "success" | "error") => {
    setScanPulse(kind);
    if (scanPulseTimerRef.current !== null) {
      window.clearTimeout(scanPulseTimerRef.current);
    }
    scanPulseTimerRef.current = window.setTimeout(() => {
      setScanPulse(null);
      scanPulseTimerRef.current = null;
    }, 520);
  }, []);

  useEffect(() => {
    return () => {
      if (scanPulseTimerRef.current !== null) {
        window.clearTimeout(scanPulseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    continuousRef.current = continuousMode;
  }, [continuousMode]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    soundVolumeRef.current = soundVolume;
  }, [soundVolume]);

  const stopCamera = useCallback(() => {
    sessionSeqRef.current += 1;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (zxingStopRef.current) {
      try {
        zxingStopRef.current();
      } catch {
        // Ignore teardown errors
      }
      zxingStopRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleDecodedCode = useCallback(async (rawCode: string, forceImmediate = false) => {
    const code = rawCode.trim();
    if (!code) return;
    if (isHandlingRef.current) return;

    const now = Date.now();
    if (
      !forceImmediate &&
      lastScannedRef.current.code === code &&
      now - lastScannedRef.current.time < DUPLICATE_COOLDOWN_MS
    ) {
      return;
    }

    isHandlingRef.current = true;
    setIsProcessingCode(true);

    try {
      const result = await onScanRef.current(code);
      if (result) {
        setFeedback(result);
        const isSuccess = result.type === "added" || result.type === "updated";
        if (isSuccess) {
          lastScannedRef.current = { code, time: Date.now() };
        }
        vibrateFeedback(isSuccess ? "success" : "error");
        triggerScanPulse(isSuccess ? "success" : "error");
        if (soundEnabledRef.current) {
          playScanBeep(isSuccess ? "success" : "error", soundVolumeRef.current);
        }
        if (isSuccess && !continuousRef.current) {
          window.setTimeout(() => {
            onCloseRef.current();
          }, 350);
        }
      }
    } catch {
      const errFeedback: CameraScanFeedback = {
        type: "error",
        code,
        message: "تعذر معالجة الباركود. حاول مرة أخرى.",
        timestamp: Date.now(),
      };
      setFeedback(errFeedback);
      vibrateFeedback("error");
      triggerScanPulse("error");
      if (soundEnabledRef.current) playScanBeep("error", soundVolumeRef.current);
    } finally {
      isHandlingRef.current = false;
      setIsProcessingCode(false);
    }
  }, [triggerScanPulse]);

  const startCamera = useCallback(
    async (preferredDeviceId?: string | null) => {
      stopCamera();
      const mySession = sessionSeqRef.current;

      setStatus("starting");
      setCameraError(null);
      setEngineLabel(null);
      setTorchOn(false);
      setTorchSupported(false);
      setZoomSupported(false);
      setZoomLevel(1);

      if (typeof window === "undefined") return;

      if (!window.isSecureContext && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
        setStatus("error");
        setCameraError(
          "تشغيل كاميرا الهاتف يتطلب اتصالاً آمناً (HTTPS). افتح النظام عبر رابط https أو استخدم البحث اليدوي."
        );
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("error");
        setCameraError("المتصفح الحالي لا يدعم الوصول إلى الكاميرا. استخدم Chrome أو Safari حديثاً.");
        return;
      }

      let stream: MediaStream;
      try {
        const videoConstraints: MediaTrackConstraints = preferredDeviceId
          ? {
              deviceId: { exact: preferredDeviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : {
              facingMode: { ideal: "environment" },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            };

        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: videoConstraints,
        });
      } catch (err) {
        if (sessionSeqRef.current !== mySession) return;
        const name = (err as { name?: string })?.name ?? "";
        setStatus("error");
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setCameraError(
            "تم رفض صلاحية الكاميرا. يرجى السماح للمتصفح بالوصول للكاميرا من إعدادات الموقع ثم إعادة المحاولة."
          );
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setCameraError("لم يتم العثور على كاميرا متاحة على هذا الجهاز.");
        } else if (name === "NotReadableError" || name === "TrackStartError") {
          setCameraError("الكاميرا مستخدمة حالياً من تطبيق آخر. أغلقه ثم أعد المحاولة.");
        } else {
          setCameraError("تعذر تشغيل الكاميرا. تأكد من الصلاحيات ثم أعد المحاولة.");
        }
        return;
      }

      if (sessionSeqRef.current !== mySession) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;

      const videoTrack = stream.getVideoTracks()[0];
      const trackSettings = videoTrack?.getSettings?.();
      if (trackSettings?.deviceId) {
        setActiveDeviceId(trackSettings.deviceId);
      }

      if (videoTrack && typeof videoTrack.getCapabilities === "function") {
        try {
          const caps = videoTrack.getCapabilities() as ExtendedTrackCapabilities;
          setTorchSupported(Boolean(caps.torch));
          if (caps.zoom && typeof caps.zoom.max === "number" && caps.zoom.max > 1) {
            const minZ = typeof caps.zoom.min === "number" ? caps.zoom.min : 1;
            const maxZ = caps.zoom.max;
            setZoomRange({ min: minZ, max: Math.min(maxZ, 3) });
            setZoomSupported(true);
            setZoomLevel(minZ);
          }
        } catch {
          setTorchSupported(false);
          setZoomSupported(false);
        }
      }

      // List available video devices after permission is granted
      try {
        const allDevices = await navigator.mediaDevices.enumerateDevices();
        if (sessionSeqRef.current === mySession) {
          setCameras(allDevices.filter((d) => d.kind === "videoinput"));
        }
      } catch {
        // Non-fatal
      }

      const videoEl = videoRef.current;
      if (!videoEl) {
        stopCamera();
        return;
      }

      videoEl.srcObject = stream;
      try {
        await videoEl.play();
      } catch {
        // Some mobile browsers resolve play after metadata
      }

      if (sessionSeqRef.current !== mySession) return;

      // Prefer hardware-accelerated native BarcodeDetector (Android Chrome/Edge)
      const NativeDetector = (
        window as unknown as { BarcodeDetector?: NativeBarcodeDetectorCtor }
      ).BarcodeDetector;

      let canUseNative = false;
      if (NativeDetector) {
        try {
          if (typeof NativeDetector.getSupportedFormats === "function") {
            const formats = await NativeDetector.getSupportedFormats();
            canUseNative = formats.includes("ean_13") || formats.includes("code_128");
          } else {
            canUseNative = true;
          }
        } catch {
          canUseNative = false;
        }
      }

      if (sessionSeqRef.current !== mySession) return;

      if (canUseNative && NativeDetector) {
        let detector: NativeBarcodeDetectorInstance;
        try {
          detector = new NativeDetector({ formats: SUPPORTED_FORMATS });
        } catch {
          detector = new NativeDetector();
        }

        setEngineLabel("native");
        setStatus("scanning");

        let lastDetectAt = 0;
        const detectLoop = (ts: number) => {
          if (sessionSeqRef.current !== mySession) return;
          if (ts - lastDetectAt >= 120 && videoEl.readyState >= 2 && !isHandlingRef.current) {
            lastDetectAt = ts;
            void detector
              .detect(videoEl)
              .then((results) => {
                if (sessionSeqRef.current !== mySession) return;
                const value = results.find((r) => r.rawValue && r.rawValue.trim())?.rawValue;
                if (value) {
                  void handleDecodedCode(value);
                }
              })
              .catch(() => {
                // Ignore transient frame errors
              });
          }
          rafRef.current = requestAnimationFrame(detectLoop);
        };
        rafRef.current = requestAnimationFrame(detectLoop);
        return;
      }

      // Fallback: pure JS @zxing/browser (works reliably on iOS Safari, Firefox & older browsers)
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import("@zxing/browser"),
          import("@zxing/library"),
        ]);
        if (sessionSeqRef.current !== mySession) return;

        const hints = new Map();
        hints.set(DecodeHintType.TRY_HARDER, true);
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.CODE_93,
          BarcodeFormat.ITF,
          BarcodeFormat.CODABAR,
          BarcodeFormat.QR_CODE,
        ]);

        const reader = new BrowserMultiFormatReader(hints, {
          delayBetweenScanAttempts: 160,
          delayBetweenScanSuccess: 300,
        });

        const controls = await reader.decodeFromStream(stream, videoEl, (result) => {
          if (sessionSeqRef.current !== mySession) return;
          if (!result) return;
          const text = result.getText();
          if (text) {
            void handleDecodedCode(text);
          }
        });

        if (sessionSeqRef.current !== mySession) {
          controls.stop();
          return;
        }
        zxingStopRef.current = () => controls.stop();
        setEngineLabel("zxing");
        setStatus("scanning");
      } catch (err) {
        if (sessionSeqRef.current !== mySession) return;
        console.error("ZXing camera decoder error:", err);
        setStatus("error");
        setCameraError("تعذر تشغيل قارئ الباركود في المتصفح. يمكنك إدخال الباركود يدوياً بالأسفل.");
      }
    },
    [handleDecodedCode, stopCamera]
  );

  // Start/stop camera when modal opens or closes
  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    unlockScannerAudio();
    lastScannedRef.current = { code: "", time: 0 };
    const timer = window.setTimeout(() => {
      setFeedback(null);
      setManualCode("");
      setShowVolumeMenu(false);
      setScanPulse(null);
      void startCamera(null);
    }, 0);

    return () => {
      window.clearTimeout(timer);
      stopCamera();
    };
  }, [open, startCamera, stopCamera]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as ExtendedConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const toggleZoom = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !zoomSupported) return;
    const targetZoom = zoomLevel > zoomRange.min + 0.1 ? zoomRange.min : zoomRange.max;
    try {
      await track.applyConstraints({
        advanced: [{ zoom: targetZoom } as ExtendedConstraintSet],
      });
      setZoomLevel(targetZoom);
    } catch {
      setZoomSupported(false);
    }
  };

  const handleVolumeChange = (nextVolume: VolumeLevel) => {
    setSoundVolume(nextVolume);
    setSoundEnabled(true);
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, String(nextVolume));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
    unlockScannerAudio();
    playScanBeep("success", nextVolume);
  };

  const handleTestBeep = () => {
    setSoundEnabled(true);
    unlockScannerAudio();
    playScanBeep("success", soundVolumeRef.current);
  };

  const switchCamera = () => {
    if (cameras.length < 2) return;
    const currentIdx = cameras.findIndex((c) => c.deviceId === activeDeviceId);
    const nextCam = cameras[(currentIdx + 1) % cameras.length];
    if (nextCam?.deviceId) {
      void startCamera(nextCam.deviceId);
    }
  };

  const submitManualCode = () => {
    const trimmed = manualCode.trim();
    if (!trimmed) return;
    unlockScannerAudio();
    setManualCode("");
    void handleDecodedCode(trimmed, true);
  };

  const handleRetryNotFound = async (code: string) => {
    if (!onRefreshAndRetry || isRetrying) return;
    setIsRetrying(true);
    try {
      const result = await onRefreshAndRetry(code);
      if (result) {
        setFeedback(result);
        const isSuccess = result.type === "added" || result.type === "updated";
        vibrateFeedback(isSuccess ? "success" : "error");
        triggerScanPulse(isSuccess ? "success" : "error");
        if (soundEnabledRef.current) {
          playScanBeep(isSuccess ? "success" : "error", soundVolumeRef.current);
        }
      }
    } finally {
      setIsRetrying(false);
    }
  };

  if (!open) return null;

  const VolumeIcon = !soundEnabled ? VolumeX : soundVolume <= 0.4 ? Volume1 : Volume2;
  const reticleBorderClass =
    scanPulse === "success"
      ? "border-emerald-300 shadow-[0_0_28px_rgba(16,185,129,0.9),0_0_0_9999px_rgba(2,6,23,0.48)] scale-[1.03]"
      : scanPulse === "error"
      ? "border-rose-400 shadow-[0_0_28px_rgba(244,63,94,0.9),0_0_0_9999px_rgba(2,6,23,0.48)] scale-[1.02]"
      : "border-emerald-400/80 shadow-[0_0_0_9999px_rgba(2,6,23,0.48)]";

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onPointerDown={() => unlockScannerAudio()}
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-950/90 backdrop-blur-sm"
    >
      <div className="relative w-full h-[100dvh] sm:h-auto sm:max-h-[92dvh] sm:max-w-lg bg-slate-950 text-white sm:rounded-3xl border border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Header */}
        <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] border-b border-slate-800/80 bg-slate-900/95 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0F4C3A] text-white flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black truncate">{title}</h2>
              <p className="text-[11px] text-slate-400 truncate">{subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الماسح"
            className="w-11 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Prominent Top Scan Notification Banner */}
        {feedback && (
          <div
            key={feedback.timestamp}
            role="status"
            aria-live="assertive"
            className={`px-4 py-3 text-xs font-bold border-b-2 shrink-0 space-y-2 shadow-lg z-20 transition-all ${
              feedback.type === "error"
                ? "bg-rose-600 border-rose-300 text-white"
                : feedback.type === "updated"
                ? "bg-sky-600 border-sky-300 text-white"
                : "bg-emerald-600 border-emerald-300 text-white"
            }`}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0 mt-0.5">
                  {feedback.type === "error" ? (
                    <AlertTriangle className="w-5 h-5 text-white" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-white" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-wide text-white/85">
                    {feedback.type === "error"
                      ? "تعذر العثور على الصنف"
                      : feedback.type === "updated"
                      ? "تم تحديث الكمية بنجاح"
                      : "تم مسح وإضافة الصنف بنجاح"}
                  </div>
                  <div className="text-sm font-black leading-snug break-words">
                    {feedback.message}
                  </div>
                  <div dir="ltr" className="text-[11px] font-mono text-white/90 text-start mt-0.5">
                    {feedback.code}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {feedback.type !== "error" && continuousMode && (
                  <button
                    type="button"
                    onClick={() => void handleDecodedCode(feedback.code, true)}
                    className="min-h-10 bg-white text-slate-900 hover:bg-slate-100 px-3 py-1 rounded-xl text-xs font-black cursor-pointer transition-colors shadow-xs"
                  >
                    +1
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  aria-label="إخفاء الإشعار"
                  className="w-9 h-9 rounded-xl bg-black/20 hover:bg-black/35 text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {feedback.type === "error" && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {onRefreshAndRetry && (
                  <button
                    type="button"
                    disabled={isRetrying}
                    onClick={() => void handleRetryNotFound(feedback.code)}
                    className="inline-flex items-center gap-1.5 min-h-9 bg-white/20 hover:bg-white/30 text-white px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? "animate-spin" : ""}`} />
                    <span>تحديث وإعادة البحث</span>
                  </button>
                )}
                {showAddProductLink && (
                  <a
                    href={addProductHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-9 bg-white text-rose-700 hover:bg-rose-50 px-3 py-1 rounded-lg text-[11px] font-black"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة صنف جديد</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* Camera Viewport */}
        <div className="relative flex-1 min-h-[260px] bg-black overflow-hidden flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full h-full object-cover ${status === "error" ? "opacity-20" : "opacity-100"}`}
          />

          {/* Aiming Reticle */}
          {status === "scanning" && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6">
              <div
                className={`relative w-full max-w-[310px] aspect-[16/9] rounded-2xl border-2 overflow-hidden transition-all duration-150 ${reticleBorderClass}`}
              >
                <div
                  className={`absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 rounded-tr-xl ${
                    scanPulse === "error" ? "border-rose-400" : "border-emerald-400"
                  }`}
                />
                <div
                  className={`absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 rounded-tl-xl ${
                    scanPulse === "error" ? "border-rose-400" : "border-emerald-400"
                  }`}
                />
                <div
                  className={`absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 rounded-br-xl ${
                    scanPulse === "error" ? "border-rose-400" : "border-emerald-400"
                  }`}
                />
                <div
                  className={`absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 rounded-bl-xl ${
                    scanPulse === "error" ? "border-rose-400" : "border-emerald-400"
                  }`}
                />
                <div
                  className={`absolute inset-x-3 top-1/2 -translate-y-1/2 h-0.5 animate-pulse ${
                    scanPulse === "error"
                      ? "bg-rose-400 shadow-[0_0_12px_rgba(244,63,94,0.95)]"
                      : "bg-emerald-400/90 shadow-[0_0_12px_rgba(34,197,94,0.95)]"
                  }`}
                />
              </div>

              <div className="mt-4 inline-flex items-center gap-2 bg-slate-950/75 border border-white/10 backdrop-blur-sm px-3.5 py-1.5 rounded-full text-[11px] font-bold text-slate-100">
                {isProcessingCode ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin" />
                    <span>جاري البحث عن الصنف...</span>
                  </>
                ) : (
                  <>
                    <ScanLine className="w-3.5 h-3.5 text-emerald-400" />
                    <span>
                      {continuousMode
                        ? "وضع المسح المتتالي مفعّل"
                        : "وضع المسح الفردي (إغلاق تلقائي)"}
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Starting State */}
          {status === "starting" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/85 text-slate-200 p-6 text-center">
              <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
              <p className="text-xs font-bold">جاري تشغيل الكاميرا وتهيئة القارئ...</p>
            </div>
          )}

          {/* Error State */}
          {status === "error" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/90 text-center p-6">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center">
                <CameraOff className="w-6 h-6 text-rose-400" />
              </div>
              <p className="text-xs font-bold text-rose-200 max-w-xs leading-relaxed">
                {cameraError}
              </p>
              <button
                type="button"
                onClick={() => void startCamera(activeDeviceId)}
                className="inline-flex items-center gap-1.5 bg-primary hover:bg-[#0A3A2C] text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>إعادة محاولة تشغيل الكاميرا</span>
              </button>
            </div>
          )}

          {/* Quick Camera Controls Overlay (Top of Viewport) */}
          {status === "scanning" && (
            <div className="absolute top-3 inset-x-3 flex flex-wrap items-center justify-between gap-1.5 z-10">
              <div className="flex items-center gap-1.5 flex-wrap">
                {torchSupported && (
                  <button
                    type="button"
                    onClick={() => void toggleTorch()}
                    aria-label={torchOn ? "إطفاء الفلاش" : "تشغيل الفلاش"}
                    className={`inline-flex items-center gap-1 min-h-10 px-3 py-1.5 rounded-full text-[11px] font-bold backdrop-blur-md border cursor-pointer transition-colors ${
                      torchOn
                        ? "bg-amber-400 text-slate-950 border-amber-300"
                        : "bg-slate-950/75 text-white border-white/15 hover:bg-slate-900"
                    }`}
                  >
                    {torchOn ? <FlashlightOff className="w-3.5 h-3.5" /> : <Flashlight className="w-3.5 h-3.5" />}
                    <span>{torchOn ? "إطفاء" : "فلاش"}</span>
                  </button>
                )}

                {zoomSupported && (
                  <button
                    type="button"
                    onClick={() => void toggleZoom()}
                    aria-label="تبديل التكبير"
                    className={`inline-flex items-center gap-1 min-h-10 px-3 py-1.5 rounded-full text-[11px] font-bold backdrop-blur-md border cursor-pointer transition-colors ${
                      zoomLevel > zoomRange.min + 0.1
                        ? "bg-emerald-500/30 text-emerald-100 border-emerald-400/50"
                        : "bg-slate-950/75 text-white border-white/15 hover:bg-slate-900"
                    }`}
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                    <span dir="ltr">{zoomLevel > zoomRange.min + 0.1 ? `${zoomLevel.toFixed(1)}×` : "1×"}</span>
                  </button>
                )}

                {cameras.length > 1 && (
                  <button
                    type="button"
                    onClick={switchCamera}
                    aria-label="تبديل الكاميرا"
                    className="inline-flex items-center gap-1 min-h-10 bg-slate-950/75 hover:bg-slate-900 text-white border border-white/15 backdrop-blur-md px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>تبديل</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 relative">
                <button
                  type="button"
                  onClick={() => setContinuousMode((prev) => !prev)}
                  className={`inline-flex items-center gap-1 min-h-10 px-3 py-1.5 rounded-full text-[11px] font-bold backdrop-blur-md border cursor-pointer transition-colors ${
                    continuousMode
                      ? "bg-emerald-500/25 text-emerald-100 border-emerald-400/50"
                      : "bg-slate-950/75 text-slate-200 border-white/15"
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  <span>{continuousMode ? "متتالي" : "فردي"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowVolumeMenu((prev) => !prev)}
                  aria-label="إعدادات مستوى الصوت"
                  title="إعدادات مستوى الصوت"
                  className={`w-10 h-10 rounded-full border backdrop-blur-md flex items-center justify-center cursor-pointer transition-colors ${
                    showVolumeMenu
                      ? "bg-emerald-600 text-white border-emerald-400"
                      : "bg-slate-950/75 hover:bg-slate-900 text-white border-white/15"
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !soundEnabled;
                    setSoundEnabled(next);
                    if (next) {
                      unlockScannerAudio();
                      playScanBeep("success", soundVolumeRef.current);
                    }
                  }}
                  aria-label={soundEnabled ? "كتم الصوت" : "تشغيل الصوت"}
                  className={`w-10 h-10 rounded-full border backdrop-blur-md flex items-center justify-center cursor-pointer transition-colors ${
                    soundEnabled
                      ? "bg-slate-950/75 hover:bg-slate-900 text-emerald-300 border-emerald-400/40"
                      : "bg-slate-950/75 hover:bg-slate-900 text-slate-400 border-white/15"
                  }`}
                >
                  <VolumeIcon className="w-4 h-4" />
                </button>

                {/* Volume Control Popover */}
                {showVolumeMenu && (
                  <div className="absolute top-12 end-0 w-52 bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-2xl p-3 shadow-2xl space-y-2.5 z-30">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-200">
                      <span>مستوى صوت المسح</span>
                      <span dir="ltr" className="text-emerald-400 font-mono">
                        {Math.round(soundVolume * 100)}%
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {VOLUME_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleVolumeChange(opt.value)}
                          className={`min-h-9 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            soundVolume === opt.value && soundEnabled
                              ? "bg-emerald-600 text-white border-emerald-400"
                              : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleTestBeep}
                      className="w-full min-h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>تجربة الصوت</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Engine indicator */}
          {status === "scanning" && engineLabel && (
            <span className="pointer-events-none absolute bottom-2 end-3 text-[10px] font-medium text-white/55 bg-slate-950/50 px-2 py-0.5 rounded-full">
              {engineLabel === "native" ? "قارئ النظام السريع" : "قارئ متوافق (ZXing)"}
            </span>
          )}
        </div>

        {/* Manual Barcode Fallback + Footer Action */}
        <div className="p-3.5 bg-slate-900 border-t border-slate-800 space-y-3 shrink-0 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                dir="ltr"
                lang="en"
                inputMode="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.stopPropagation();
                    submitManualCode();
                  }
                }}
                placeholder="أو اكتب الباركود يدوياً..."
                className="w-full h-11 bg-slate-950 border border-slate-700 rounded-xl ps-9 pe-3 text-base sm:text-xs font-bold text-white placeholder:text-slate-500 placeholder:text-start focus-visible:outline-2 focus-visible:outline-emerald-500"
              />
            </div>
            <button
              type="button"
              onClick={submitManualCode}
              disabled={!manualCode.trim() || isProcessingCode}
              className="h-11 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors shrink-0"
            >
              إضافة
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            {summary ? (
              <div className="text-xs min-w-0">
                <div className="text-slate-400 text-[11px]">
                  الأصناف الممسوحة:{" "}
                  <strong dir="ltr" className="text-white tabular-nums">
                    {summary.itemCount}
                  </strong>
                </div>
                {summary.totalLabel && (
                  <div dir="ltr" className="text-emerald-400 font-black tabular-nums text-start truncate">
                    {summary.totalLabel}
                  </div>
                )}
              </div>
            ) : (
              <div />
            )}

            <button
              type="button"
              onClick={onClose}
              className="h-11 px-5 rounded-xl bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-black shadow-lg shadow-[#0F4C3A]/30 cursor-pointer transition-colors shrink-0 inline-flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{doneLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
