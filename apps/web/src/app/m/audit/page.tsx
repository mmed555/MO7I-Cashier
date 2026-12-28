"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { API_BASE, getAuthHeaders, getStoredToken } from "@/lib/api";
import { formatArNumber } from "@/lib/store-currency";
import { looksLikeBarcodeQuery } from "@/lib/pos-helpers";
import {
  CameraBarcodeScannerModal,
  type CameraScanFeedback,
} from "@/components/CameraBarcodeScannerModal";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  CloudOff,
  KeyRound,
  Layers,
  Loader2,
  Minus,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
  Send,
  ShieldCheck,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";

type AuthMode = "qr_preview" | "qr_session" | "staff_login" | "error" | "submitted";
type ScanBehavior = "prompt" | "quick_plus_one";

type PreviewData = {
  audit_number: string;
  warehouse_name?: string;
  warehouse_code?: string;
  audit_type: "blind" | "guided";
  label?: string | null;
  requires_pin: boolean;
  expires_at: string;
};

type AuditUnitOption = {
  unit_id: number | null;
  name: string;
  factor: number;
  barcode?: string | null;
  is_base: boolean;
};

type MobileAuditItem = {
  id: number;
  product_id: number;
  product: {
    id: number;
    name: string;
    barcode?: string | null;
    unit?: string | null;
    category?: string | null;
    units?: AuditUnitOption[];
  } | null;
  location_bin?: string | null;
  system_quantity: number | null;
  counted_quantity: number | null;
  counted_at?: string | null;
  counted_by_name?: string | null;
  counted_via?: string | null;
  notes?: string | null;
};

type MobileAuditState = {
  id: number;
  audit_number: string;
  type: "blind" | "guided";
  status: string;
  warehouse?: { id: number; code?: string; name: string } | null;
  total_items: number;
  counted_items: number;
  items?: MobileAuditItem[];
};

type ActiveProductCard = {
  product_id: number;
  name: string;
  barcode?: string | null;
  unit: string;
  unit_name?: string;
  matched_unit_id?: number | null;
  conversion_factor: number;
  is_secondary: boolean;
  units?: AuditUnitOption[];
  location_bin?: string | null;
  previous_count: number | null;
  system_quantity: number | null;
  notes?: string | null;
};

type PendingMutation = {
  client_mutation_id: string;
  product_id: number;
  counted_quantity: number;
  mode: "set" | "add";
  notes?: string;
  product_name: string;
  queued_at: number;
};

const STORAGE_SESSION_KEY = "mo7i_mobile_audit_session";
const STORAGE_QUEUE_PREFIX = "mo7i_mobile_audit_queue_";

function makeMutationId(): string {
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function formatCountdown(isoDate: string | null): string {
  if (!isoDate) return "";
  const diffMs = new Date(isoDate).getTime() - Date.now();
  if (diffMs <= 0) return "منتهية";
  const totalMin = Math.floor(diffMs / 60000);
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) {
    return h > 0 ? `${d} ي ${h} س` : `${d} ي ${m} د`;
  }
  return h > 0 ? `${h} س ${m} د` : `${m} د`;
}

function MobileAuditContent() {
  const searchParams = useSearchParams();
  const qrTokenParam = searchParams.get("t");
  const auditIdParam = searchParams.get("audit_id");

  const [mode, setMode] = useState<AuthMode>("qr_preview");
  const [loading, setLoading] = useState(true);
  const [errorTitle, setErrorTitle] = useState("تعذر فتح جلسة الجرد");
  const [errorMessage, setErrorMessage] = useState("");

  // QR Claim state
  const [rawToken, setRawToken] = useState<string>("");
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [counterName, setCounterName] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [claiming, setClaiming] = useState(false);

  // Active working session state
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<string | null>(null);
  const [audit, setAudit] = useState<MobileAuditState | null>(null);
  const [countdown, setCountdown] = useState("");

  // Scanner & counting state
  const [scanBehavior, setScanBehavior] = useState<ScanBehavior>("prompt");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [manualQuery, setManualQuery] = useState("");
  const [searchResults, setSearchResults] = useState<
    Array<{
      id: number;
      name: string;
      barcode?: string | null;
      sku?: string | null;
      unit?: string | null;
      units?: AuditUnitOption[];
      counted_quantity: number | null;
      system_quantity: number | null;
    }>
  >([]);
  const [searching, setSearching] = useState(false);

  // Quantity card modal
  const [activeCard, setActiveCard] = useState<ActiveProductCard | null>(null);
  const [selectedUnit, setSelectedUnit] = useState<AuditUnitOption | null>(null);
  const [qtyInput, setQtyInput] = useState("");
  const [qtyDirty, setQtyDirty] = useState(false);
  const [countMode, setCountMode] = useState<"set" | "add">("set");
  const [itemNotes, setItemNotes] = useState("");
  const [savingItem, setSavingItem] = useState(false);
  const qtyRef = useRef<HTMLInputElement>(null);

  // Toast / Online / Offline queue
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingQueue, setPendingQueue] = useState<PendingMutation[]>([]);
  const [flushing, setFlushing] = useState(false);

  // Submit confirmation
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedInfo, setSubmittedInfo] = useState<{ audit_number: string; counted_items: number } | null>(null);

  const showToast = useCallback((kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  const queueKey = audit ? `${STORAGE_QUEUE_PREFIX}${audit.id}` : null;

  const persistQueue = useCallback(
    (items: PendingMutation[]) => {
      setPendingQueue(items);
      if (queueKey && typeof window !== "undefined") {
        try {
          if (items.length === 0) {
            localStorage.removeItem(queueKey);
          } else {
            localStorage.setItem(queueKey, JSON.stringify(items));
          }
        } catch {
          // ignore storage quota errors
        }
      }
    },
    [queueKey],
  );

  // Load saved offline queue once audit ID is known
  useEffect(() => {
    if (!queueKey || typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(queueKey);
      if (raw) {
        const parsed = JSON.parse(raw) as PendingMutation[];
        if (Array.isArray(parsed)) setPendingQueue(parsed);
      }
    } catch {
      // ignore
    }
  }, [queueKey]);

  // Monitor online status
  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);
    const onUp = () => setIsOnline(true);
    const onDown = () => setIsOnline(false);
    window.addEventListener("online", onUp);
    window.addEventListener("offline", onDown);
    return () => {
      window.removeEventListener("online", onUp);
      window.removeEventListener("offline", onDown);
    };
  }, []);

  // Countdown timer
  useEffect(() => {
    if (!sessionExpiresAt) return;
    setCountdown(formatCountdown(sessionExpiresAt));
    const timer = window.setInterval(() => {
      setCountdown(formatCountdown(sessionExpiresAt));
    }, 30000);
    return () => window.clearInterval(timer);
  }, [sessionExpiresAt]);

  const loadQrSessionData = useCallback(async (sToken: string) => {
    const res = await fetch(`${API_BASE}/mobile-audit/session`, {
      headers: {
        Accept: "application/json",
        "X-Audit-Session": sToken,
      },
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || json?.status === "error" || !json?.data) {
      sessionStorage.removeItem(STORAGE_SESSION_KEY);
      throw new Error(json?.message || "انتهت صلاحية جلسة الجرد على الهاتف.");
    }
    setAudit(json.data.audit as MobileAuditState);
    setSessionExpiresAt(json.data.session?.session_expires_at || null);
    setMode("qr_session");
  }, []);

  const loadStaffAuditData = useCallback(async (targetAuditId: string) => {
    const token = getStoredToken();
    if (!token) {
      throw new Error("يرجى مسح رمز QR من المدير أو تسجيل الدخول أولاً.");
    }
    const res = await fetch(`${API_BASE}/inventory/audits/${targetAuditId}`, {
      headers: getAuthHeaders(),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || json?.status === "error" || !json?.data) {
      throw new Error(json?.message || "تعذر فتح جلسة الجرد بحسابك الحالي.");
    }
    if (json.data.status !== "in_progress") {
      throw new Error("جلسة الجرد هذه مغلقة أو مكتملة بالفعل.");
    }
    setAudit(json.data as MobileAuditState);
    setMode("staff_login");
  }, []);

  // Initial bootstrap
  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoading(true);
      try {
        // 1. Direct logged-in staff mode via ?audit_id=
        if (auditIdParam) {
          await loadStaffAuditData(auditIdParam);
          return;
        }

        // 2. One-time QR link via ?t=
        if (qrTokenParam) {
          setRawToken(qrTokenParam);
          const res = await fetch(`${API_BASE}/mobile-audit/preview?t=${encodeURIComponent(qrTokenParam)}`, {
            headers: { Accept: "application/json" },
          });
          const json = await res.json().catch(() => null);
          if (!res.ok || json?.status === "error" || !json?.data) {
            // Check if this same browser already claimed a session
            const cached = typeof window !== "undefined" ? sessionStorage.getItem(STORAGE_SESSION_KEY) : null;
            if (cached) {
              try {
                setSessionToken(cached);
                await loadQrSessionData(cached);
                return;
              } catch {
                // fall through to error
              }
            }
            if (!active) return;
            setErrorTitle("رمز الـ QR غير متاح");
            setErrorMessage(json?.message || "رابط الجرد منتهي الصلاحية أو استُخدم مسبقاً.");
            setMode("error");
            return;
          }
          if (!active) return;
          setPreview(json.data as PreviewData);
          setMode("qr_preview");
          return;
        }

        // 3. Resume active QR session in current browser tab
        const cached = typeof window !== "undefined" ? sessionStorage.getItem(STORAGE_SESSION_KEY) : null;
        if (cached) {
          setSessionToken(cached);
          await loadQrSessionData(cached);
          return;
        }

        setErrorTitle("رابط الجرد مفقود");
        setErrorMessage("امسح رمز QR الصادر من لوحة التحكم لفتح جلسة الجرد.");
        setMode("error");
      } catch (err: unknown) {
        if (!active) return;
        setErrorTitle("تعذر فتح جلسة الجرد");
        setErrorMessage(err instanceof Error ? err.message : "حدث خطأ غير متوقع.");
        setMode("error");
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [auditIdParam, qrTokenParam, loadQrSessionData, loadStaffAuditData]);

  // Claim one-time QR token
  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawToken) return;
    if (preview?.requires_pin && pinInput.trim().length < 4) {
      showToast("err", "يرجى إدخال رمز PIN المكوّن من 4 إلى 6 أرقام.");
      return;
    }

    setClaiming(true);
    try {
      const authToken = getStoredToken();
      const headers: Record<string, string> = {
        Accept: "application/json",
        "Content-Type": "application/json",
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }

      const res = await fetch(`${API_BASE}/mobile-audit/claim`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          token: rawToken,
          pin: preview?.requires_pin ? pinInput.trim() : undefined,
          counter_name: counterName.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error" || !json?.data?.session_token) {
        throw new Error(json?.message || "تعذر تفعيل جلسة الجرد.");
      }

      const newSessionToken = json.data.session_token as string;
      setSessionToken(newSessionToken);
      if (typeof window !== "undefined") {
        sessionStorage.setItem(STORAGE_SESSION_KEY, newSessionToken);
        // Strip the one-time token from the browser URL bar immediately
        window.history.replaceState({}, document.title, "/m/audit");
      }

      await loadQrSessionData(newSessionToken);
      showToast("ok", "تم تفعيل الجلسة بنجاح — يمكنك الآن مسح الباركود");
    } catch (err: unknown) {
      showToast("err", err instanceof Error ? err.message : "تعذر تفعيل الجلسة");
    } finally {
      setClaiming(false);
    }
  };

  const refreshAudit = useCallback(async () => {
    try {
      if (mode === "qr_session" && sessionToken) {
        await loadQrSessionData(sessionToken);
      } else if (mode === "staff_login" && audit) {
        await loadStaffAuditData(String(audit.id));
      }
    } catch (err: unknown) {
      showToast("err", err instanceof Error ? err.message : "تعذر تحديث البيانات");
    }
  }, [mode, sessionToken, audit, loadQrSessionData, loadStaffAuditData, showToast]);

  // Save mutation helper (works in both QR session & logged-in staff modes)
  const sendMutations = useCallback(
    async (mutations: PendingMutation[]) => {
      if (mutations.length === 0) return;

      if (mode === "qr_session" && sessionToken) {
        const res = await fetch(`${API_BASE}/mobile-audit/items`, {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "X-Audit-Session": sessionToken,
          },
          body: JSON.stringify({
            items: mutations.map((m) => ({
              product_id: m.product_id,
              counted_quantity: m.counted_quantity,
              mode: m.mode,
              notes: m.notes,
              client_mutation_id: m.client_mutation_id,
            })),
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || json?.status === "error") {
          throw new Error(json?.message || "تعذر حفظ الكمية");
        }
        await loadQrSessionData(sessionToken);
        return;
      }

      if (mode === "staff_login" && audit) {
        const res = await fetch(`${API_BASE}/inventory/audits/${audit.id}/items`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            items: mutations.map((m) => ({
              product_id: m.product_id,
              counted_quantity: m.counted_quantity,
              mode: m.mode,
              notes: m.notes,
            })),
          }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || json?.status === "error" || !json?.data) {
          throw new Error(json?.message || "تعذر حفظ الكمية");
        }
        setAudit(json.data as MobileAuditState);
      }
    },
    [mode, sessionToken, audit, loadQrSessionData],
  );

  // Flush offline queue automatically when online
  const flushQueue = useCallback(async () => {
    if (flushing || pendingQueue.length === 0 || !isOnline) return;
    setFlushing(true);
    try {
      await sendMutations(pendingQueue);
      persistQueue([]);
      showToast("ok", "تمت مزامنة الكميات المحفوظة محلياً بنجاح");
    } catch {
      // Keep in queue for next retry
    } finally {
      setFlushing(false);
    }
  }, [flushing, pendingQueue, isOnline, sendMutations, persistQueue, showToast]);

  useEffect(() => {
    if (isOnline && pendingQueue.length > 0 && (mode === "qr_session" || mode === "staff_login")) {
      void flushQueue();
    }
  }, [isOnline, pendingQueue.length, mode, flushQueue]);

  // Open quantity card from resolved barcode data
  const openQuantityCard = useCallback((card: ActiveProductCard) => {
    const unitList: AuditUnitOption[] =
      card.units && card.units.length > 0
        ? card.units
        : [
            {
              unit_id: null,
              name: card.unit || "قطعة",
              factor: 1,
              barcode: card.barcode || null,
              is_base: true,
            },
          ];

    const matched =
      (card.matched_unit_id != null
        ? unitList.find((u) => u.unit_id === card.matched_unit_id)
        : undefined) ||
      (card.is_secondary && card.conversion_factor > 1
        ? unitList.find((u) => Math.abs(u.factor - card.conversion_factor) < 0.0001)
        : undefined) ||
      unitList.find((u) => u.is_base) ||
      unitList[0];

    setActiveCard({ ...card, units: unitList });
    setSelectedUnit(matched);
    setQtyDirty(false);

    // If a secondary barcode (e.g. carton) is scanned on an already-counted item,
    // default to "add" mode with empty input so it doesn't accidentally overwrite the previous count.
    if (card.previous_count !== null && matched.factor > 1 && card.is_secondary) {
      setCountMode("add");
      setQtyInput("");
    } else {
      setCountMode("set");
      setQtyInput(card.previous_count !== null ? String(card.previous_count) : "");
    }

    setItemNotes(card.notes || "");
    window.setTimeout(() => qtyRef.current?.focus(), 120);
  }, []);

  const handleSelectUnit = useCallback(
    (nextUnit: AuditUnitOption) => {
      setSelectedUnit(nextUnit);
      if (
        activeCard &&
        countMode === "set" &&
        !qtyDirty &&
        activeCard.previous_count !== null &&
        nextUnit.factor > 0
      ) {
        const converted = Math.round((activeCard.previous_count / nextUnit.factor) * 10000) / 10000;
        setQtyInput(String(converted));
      }
    },
    [activeCard, countMode, qtyDirty],
  );

  // Resolve scanned barcode (supports primary & secondary barcodes!)
  const handleBarcodeScanned = useCallback(
    async (rawCode: string): Promise<CameraScanFeedback | null> => {
      const code = rawCode.trim();
      if (!code || !audit) return null;

      try {
        let card: ActiveProductCard;

        if (mode === "qr_session" && sessionToken) {
          const res = await fetch(`${API_BASE}/mobile-audit/lookup?code=${encodeURIComponent(code)}`, {
            headers: {
              Accept: "application/json",
              "X-Audit-Session": sessionToken,
            },
          });
          const json = await res.json().catch(() => null);
          if (!res.ok || json?.status === "error" || !json?.data) {
            return {
              type: "error",
              code,
              message: json?.message || "الصنف غير موجود بهذا الباركود",
              timestamp: Date.now(),
            };
          }
          const d = json.data;
          card = {
            product_id: d.product.id,
            name: d.product.name,
            barcode: d.matched_barcode || d.product.barcode,
            unit: d.product.unit || "قطعة",
            unit_name: d.unit_name,
            matched_unit_id: d.matched_unit_id ?? null,
            conversion_factor: Number(d.conversion_factor || 1),
            is_secondary: Boolean(d.is_secondary),
            units: Array.isArray(d.units) ? d.units : undefined,
            location_bin: d.location_bin,
            previous_count: d.counted_quantity === null ? null : Number(d.counted_quantity),
            system_quantity: d.system_quantity === null ? null : Number(d.system_quantity),
            notes: d.notes,
          };
        } else {
          const res = await fetch(`${API_BASE}/inventory/audits/${audit.id}/scan`, {
            method: "POST",
            headers: getAuthHeaders(),
            body: JSON.stringify({
              barcode: code,
              mode: scanBehavior === "quick_plus_one" ? "increment" : "lookup",
              quantity: 1,
            }),
          });
          const json = await res.json().catch(() => null);
          if (!res.ok || json?.status === "error" || !json?.data?.item) {
            return {
              type: "error",
              code,
              message: json?.message || "الصنف غير موجود بهذا الباركود",
              timestamp: Date.now(),
            };
          }
          const d = json.data;
          const it = d.item as MobileAuditItem;
          if (scanBehavior === "quick_plus_one") {
            setAudit(d.audit as MobileAuditState);
            return {
              type: d.was_added ? "added" : "updated",
              code,
              message: `${it.product?.name} → العدد: ${formatArNumber(it.counted_quantity ?? 0)}`,
              timestamp: Date.now(),
            };
          }
          card = {
            product_id: it.product_id,
            name: it.product?.name || "صنف",
            barcode: d.matched_barcode || it.product?.barcode,
            unit: it.product?.unit || "قطعة",
            unit_name: d.unit_name,
            matched_unit_id: d.matched_unit_id ?? null,
            conversion_factor: Number(d.conversion_factor || 1),
            is_secondary: Boolean(d.is_secondary),
            units: Array.isArray(d.units) ? d.units : it.product?.units,
            location_bin: it.location_bin,
            previous_count: it.counted_quantity === null ? null : Number(it.counted_quantity),
            system_quantity: it.system_quantity === null ? null : Number(it.system_quantity),
            notes: it.notes,
          };
        }

        // Quick +1 mode in QR session
        if (scanBehavior === "quick_plus_one") {
          const incQty = card.conversion_factor > 1 ? card.conversion_factor : 1;
          const mutation: PendingMutation = {
            client_mutation_id: makeMutationId(),
            product_id: card.product_id,
            counted_quantity: incQty,
            mode: "add",
            product_name: card.name,
            queued_at: Date.now(),
          };
          try {
            await sendMutations([mutation]);
            const nextVal = (card.previous_count ?? 0) + incQty;
            return {
              type: card.previous_count === null ? "added" : "updated",
              code,
              message: `${card.name} → (+${incQty}) الإجمالي: ${formatArNumber(nextVal)}`,
              timestamp: Date.now(),
            };
          } catch {
            persistQueue([...pendingQueue, mutation]);
            return {
              type: "updated",
              code,
              message: `${card.name} (محفوظ محلياً للمزامنة)`,
              timestamp: Date.now(),
            };
          }
        }

        // Default prompt mode: close scanner and open quantity card cleanly
        setScannerOpen(false);
        openQuantityCard(card);
        return {
          type: "added",
          code,
          message: card.name,
          timestamp: Date.now(),
        };
      } catch {
        return {
          type: "error",
          code,
          message: "خطأ في الاتصال بالسيرفر",
          timestamp: Date.now(),
        };
      }
    },
    [audit, mode, sessionToken, scanBehavior, sendMutations, persistQueue, pendingQueue, openQuantityCard],
  );

  // Manual search (name, SKU, or barcode)
  const handleManualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = manualQuery.trim();
    if (!q || !audit) return;

    const isBarcodeLike = looksLikeBarcodeQuery(q);
    setSearching(true);
    setSearchResults([]);
    try {
      if (mode === "qr_session" && sessionToken) {
        if (isBarcodeLike) {
          const exactRes = await fetch(`${API_BASE}/mobile-audit/lookup?code=${encodeURIComponent(q)}`, {
            headers: { Accept: "application/json", "X-Audit-Session": sessionToken },
          });
          if (exactRes.ok) {
            const exactJson = await exactRes.json().catch(() => null);
            if (exactJson?.data?.product) {
              const d = exactJson.data;
              openQuantityCard({
                product_id: d.product.id,
                name: d.product.name,
                barcode: d.matched_barcode || d.product.barcode,
                unit: d.product.unit || "قطعة",
                unit_name: d.unit_name,
                matched_unit_id: d.matched_unit_id ?? null,
                conversion_factor: Number(d.conversion_factor || 1),
                is_secondary: Boolean(d.is_secondary),
                units: Array.isArray(d.units) ? d.units : undefined,
                location_bin: d.location_bin,
                previous_count: d.counted_quantity === null ? null : Number(d.counted_quantity),
                system_quantity: d.system_quantity === null ? null : Number(d.system_quantity),
                notes: d.notes,
              });
              setManualQuery("");
              return;
            }
          }
        }

        const listRes = await fetch(`${API_BASE}/mobile-audit/lookup?q=${encodeURIComponent(q)}`, {
          headers: { Accept: "application/json", "X-Audit-Session": sessionToken },
        });
        const listJson = await listRes.json().catch(() => null);
        if (listRes.ok && Array.isArray(listJson?.data)) {
          setSearchResults(listJson.data);
          if (listJson.data.length === 0) {
            showToast("err", "لم يتم العثور على نتائج مطابقة");
          }
        } else {
          showToast("err", listJson?.message || "تعذر تنفيذ البحث");
        }
      } else {
        // Staff login mode: try exact barcode scan only when input looks like a barcode
        if (isBarcodeLike) {
          const feedback = await handleBarcodeScanned(q);
          if (feedback?.type !== "error") {
            setManualQuery("");
            return;
          }
        }

        // Full-catalog server lookup (includes products without barcodes and items not yet in audit)
        try {
          const listRes = await fetch(
            `${API_BASE}/inventory/audits/${audit.id}/lookup?q=${encodeURIComponent(q)}`,
            { headers: getAuthHeaders() },
          );
          const listJson = await listRes.json().catch(() => null);
          if (listRes.ok && Array.isArray(listJson?.data)) {
            setSearchResults(listJson.data);
            if (listJson.data.length === 0) {
              showToast("err", "لم يتم العثور على نتائج مطابقة");
            }
            return;
          }
        } catch {
          // Network fallback below
        }

        const localMatches = (audit.items || [])
          .filter(
            (it) =>
              (it.product?.name || "").toLowerCase().includes(q.toLowerCase()) ||
              (it.product?.barcode || "").toLowerCase().includes(q.toLowerCase()),
          )
          .slice(0, 50)
          .map((it) => ({
            id: it.product_id,
            name: it.product?.name || "صنف",
            barcode: it.product?.barcode,
            unit: it.product?.unit,
            units: it.product?.units,
            counted_quantity: it.counted_quantity,
            system_quantity: it.system_quantity,
          }));
        setSearchResults(localMatches);
        if (localMatches.length === 0) {
          showToast("err", "لم يتم العثور على نتائج مطابقة");
        }
      }
    } finally {
      setSearching(false);
    }
  };

  // Save quantity from active card (converts selected unit to base unit automatically)
  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCard) return;

    const num = Number(qtyInput);
    if (qtyInput.trim() === "" || !Number.isFinite(num) || num < 0) {
      showToast("err", "أدخل كمية صحيحة (0 أو أكبر).");
      return;
    }

    const activeFactor = selectedUnit && selectedUnit.factor > 0 ? selectedUnit.factor : 1;
    const baseQty = Math.round(num * activeFactor * 100) / 100;
    const usingSecondaryUnit = selectedUnit && !selectedUnit.is_base && Math.abs(activeFactor - 1) > 0.0001;
    const unitSummary = usingSecondaryUnit
      ? `${formatArNumber(num)} ${selectedUnit.name} (= ${formatArNumber(baseQty)} ${activeCard.unit})`
      : `${formatArNumber(baseQty)} ${activeCard.unit}`;

    const mutation: PendingMutation = {
      client_mutation_id: makeMutationId(),
      product_id: activeCard.product_id,
      counted_quantity: baseQty,
      mode: countMode,
      notes: itemNotes.trim() || undefined,
      product_name: activeCard.name,
      queued_at: Date.now(),
    };

    setSavingItem(true);
    try {
      if (!isOnline) {
        persistQueue([...pendingQueue, mutation]);
        showToast("ok", `تم حفظ ${unitSummary} محلياً — سيتزامن عند عودة الإنترنت`);
      } else {
        await sendMutations([mutation]);
        showToast("ok", `تم حفظ ${unitSummary} من "${activeCard.name}"`);
      }
      setActiveCard(null);
      setSearchResults([]);
      setManualQuery("");
    } catch {
      persistQueue([...pendingQueue, mutation]);
      showToast("ok", `انقطع الاتصال مؤقتاً — حُفظ ${unitSummary} محلياً للمزامنة`);
      setActiveCard(null);
    } finally {
      setSavingItem(false);
    }
  };

  // Submit mobile session for manager review
  const handleSubmitSession = async () => {
    if (pendingQueue.length > 0 && isOnline) {
      await flushQueue();
    }
    setSubmitting(true);
    try {
      if (mode === "qr_session" && sessionToken) {
        const res = await fetch(`${API_BASE}/mobile-audit/submit`, {
          method: "POST",
          headers: {
            Accept: "application/json",
            "X-Audit-Session": sessionToken,
          },
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || json?.status === "error") {
          throw new Error(json?.message || "تعذر إرسال الجلسة");
        }
        sessionStorage.removeItem(STORAGE_SESSION_KEY);
        setSubmittedInfo({
          audit_number: json.data?.audit_number || audit?.audit_number || "",
          counted_items: Number(json.data?.counted_items ?? audit?.counted_items ?? 0),
        });
      } else {
        setSubmittedInfo({
          audit_number: audit?.audit_number || "",
          counted_items: Number(audit?.counted_items ?? 0),
        });
      }
      setConfirmSubmitOpen(false);
      setMode("submitted");
    } catch (err: unknown) {
      showToast("err", err instanceof Error ? err.message : "تعذر إنهاء الجلسة");
    } finally {
      setSubmitting(false);
    }
  };

  const progressPct = useMemo(() => {
    if (!audit || !audit.total_items) return 0;
    return Math.min(100, Math.round((audit.counted_items / audit.total_items) * 100));
  }, [audit]);

  const countedList = useMemo(() => {
    return (audit?.items || []).filter((i) => i.counted_quantity !== null);
  }, [audit]);

  const activeCardUnits = activeCard?.units ?? [];
  const activeUnitFactor = selectedUnit && selectedUnit.factor > 0 ? selectedUnit.factor : 1;
  const activeUnitName = selectedUnit?.name || activeCard?.unit || "قطعة";
  const isSecondaryUnitSelected = Boolean(
    selectedUnit && !selectedUnit.is_base && Math.abs(activeUnitFactor - 1) > 0.0001,
  );
  const enteredNum = qtyInput.trim() !== "" && Number.isFinite(Number(qtyInput)) ? Number(qtyInput) : null;
  const convertedBaseQty = enteredNum !== null ? Math.round(enteredNum * activeUnitFactor * 100) / 100 : null;
  const projectedTotalQty =
    convertedBaseQty !== null
      ? countMode === "add" && activeCard?.previous_count !== null
        ? Math.round(((activeCard?.previous_count ?? 0) + convertedBaseQty) * 100) / 100
        : convertedBaseQty
      : null;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center" dir="rtl">
        <Loader2 className="w-10 h-10 text-primary animate-spin mb-3" />
        <p className="text-sm font-bold text-foreground">جاري التحقق من جلسة الجرد...</p>
      </div>
    );
  }

  if (mode === "error") {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-5" dir="rtl">
        <div className="bg-white w-full max-w-sm rounded-3xl border border-rose-200 shadow-lg p-6 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h1 className="text-lg font-black text-foreground">{errorTitle}</h1>
          <p className="text-xs text-text-muted leading-relaxed">{errorMessage}</p>
        </div>
      </div>
    );
  }

  if (mode === "submitted") {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-5" dir="rtl">
        <div className="bg-white w-full max-w-sm rounded-3xl border border-emerald-200 shadow-lg p-7 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#ECFDF5] text-primary flex items-center justify-center">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h1 className="text-xl font-black text-foreground">تم إرسال الجرد للمراجعة!</h1>
          <p className="text-xs text-text-muted leading-relaxed">
            تم حفظ{" "}
            <span className="font-black text-foreground">{formatArNumber(submittedInfo?.counted_items ?? 0)} صنف</span>{" "}
            في جلسة <span className="font-mono font-bold text-foreground">{submittedInfo?.audit_number}</span> وإغلاق صلاحية الهاتف بأمان.
            سيقوم المدير بمراجعة الفروقات واعتماد التسوية.
          </p>
        </div>
      </div>
    );
  }

  if (mode === "qr_preview" && preview) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4" dir="rtl">
        <form
          onSubmit={handleClaim}
          className="bg-white w-full max-w-sm rounded-3xl border border-border shadow-xl p-6 space-y-5"
        >
          <div className="text-center space-y-2">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#ECFDF5] text-primary flex items-center justify-center">
              <ShieldCheck className="w-8 h-8" />
            </div>
            <h1 className="text-lg font-black text-foreground">جرد المخزن من الهاتف</h1>
            <p className="text-xs text-text-muted">
              رابط مشفّر ومؤقت يُفتح لمرة واحدة فقط
            </p>
          </div>

          <div className="rounded-2xl bg-gray-50 border border-border p-3.5 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-text-muted shrink-0">رقم الجلسة:</span>
              <span dir="ltr" className="font-mono font-black text-foreground whitespace-nowrap">
                {preview.audit_number}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-muted">المخزن:</span>
              <span className="font-bold text-foreground">{preview.warehouse_name}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-muted">النوع:</span>
              <span className={`font-bold ${preview.audit_type === "blind" ? "text-purple-700" : "text-blue-700"}`}>
                {preview.audit_type === "blind" ? "جرد أعمى" : "جرد موجه"}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">اسم الموظف القائم بالعد (اختياري)</label>
            <input
              type="text"
              value={counterName}
              onChange={(e) => setCounterName(e.target.value)}
              placeholder="مثال: أحمد علي"
              className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary"
            />
          </div>

          {preview.requires_pin && (
            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-foreground mb-1">
                <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                <span>رمز الحماية (PIN) *</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
                className="w-full px-3.5 py-3 text-center text-xl font-mono font-black tracking-[0.4em] bg-amber-50/50 border border-amber-300 rounded-xl focus:outline-none focus:border-primary"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={claiming}
            className="w-full py-3.5 rounded-2xl bg-primary text-white text-sm font-black shadow-lg shadow-primary/25 hover:bg-primary/90 flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {claiming ? <Loader2 className="w-5 h-5 animate-spin" /> : <ScanLine className="w-5 h-5" />}
            <span>{claiming ? "جاري التفعيل..." : "بدء جلسة الجرد الآن"}</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-28 overflow-x-hidden" dir="rtl">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-3 left-3 right-3 z-[90] max-w-md mx-auto px-4 py-3 rounded-2xl shadow-lg text-xs font-bold flex items-center gap-2 ${
            toast.kind === "ok"
              ? "bg-[#0F4C3A] text-white"
              : "bg-rose-600 text-white"
          }`}
        >
          {toast.kind === "ok" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span className="flex-1">{toast.text}</span>
        </div>
      )}

      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-border px-4 py-3">
        <div className="max-w-lg mx-auto space-y-2.5">
          {/* Row 1: Warehouse name + Audit type badge + Refresh */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-sm font-black text-foreground truncate">
                {audit?.warehouse?.name || "جرد المخزن"}
              </h1>
              <span
                className={`text-[10px] font-black px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
                  audit?.type === "blind"
                    ? "bg-purple-50 text-purple-700 border border-purple-200/70"
                    : "bg-blue-50 text-blue-700 border border-blue-200/70"
                }`}
              >
                {audit?.type === "blind" ? "جرد أعمى" : "جرد موجه"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void refreshAudit()}
              className="p-1.5 rounded-lg bg-gray-100 text-text-muted hover:text-foreground active:scale-95 shrink-0"
              aria-label="تحديث"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Row 2: Audit code + Status chips (never wraps mid-token) */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span
              dir="ltr"
              className="font-mono text-[11px] font-bold text-text-muted whitespace-nowrap shrink-0"
            >
              {audit?.audit_number}
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
                  isOnline ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                }`}
              >
                {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                <span>{isOnline ? "متصل" : "أوفلاين"}</span>
              </span>
              {countdown && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-text-muted whitespace-nowrap shrink-0">
                  <Clock className="w-3 h-3" />
                  <span>{countdown}</span>
                </span>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-foreground">
                تم عدّ {formatArNumber(audit?.counted_items ?? 0)} من {formatArNumber(audit?.total_items ?? 0)} صنف
              </span>
              <span className="font-black text-primary whitespace-nowrap">
                {(audit?.counted_items ?? 0) > 0 && progressPct === 0
                  ? "< 1%"
                  : `${formatArNumber(progressPct)}%`}
              </span>
            </div>
            <div className="h-2 w-full bg-slate-200/80 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all duration-300"
                style={{
                  width: `${progressPct}%`,
                  minWidth: (audit?.counted_items ?? 0) > 0 ? "6px" : undefined,
                }}
              />
            </div>
          </div>

          {pendingQueue.length > 0 && (
            <button
              type="button"
              onClick={() => void flushQueue()}
              className="w-full flex items-center justify-center gap-2 py-1.5 px-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold"
            >
              <CloudOff className="w-3.5 h-3.5 shrink-0" />
              <span>
                {flushing
                  ? "جاري مزامنة الكميات..."
                  : `${formatArNumber(pendingQueue.length)} تعديل محفوظ محلياً — اضغط للمزامنة`}
              </span>
            </button>
          )}
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {/* Scan Behavior Switcher */}
        <div className="grid grid-cols-2 gap-1.5 bg-gray-100 p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => setScanBehavior("prompt")}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              scanBehavior === "prompt"
                ? "bg-white text-primary shadow-sm"
                : "text-text-muted"
            }`}
          >
            إدخال الكمية باليد
          </button>
          <button
            type="button"
            onClick={() => setScanBehavior("quick_plus_one")}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              scanBehavior === "quick_plus_one"
                ? "bg-white text-primary shadow-sm"
                : "text-text-muted"
            }`}
          >
            مسح سريع (+1 تلقائي)
          </button>
        </div>

        {/* Big Camera Scanner Button */}
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="w-full py-4 px-4 rounded-3xl bg-[#0F4C3A] text-white shadow-lg shadow-[#0F4C3A]/20 hover:bg-[#0A3A2C] active:scale-[0.99] transition-all flex items-center justify-center gap-3"
        >
          <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <Camera className="w-6 h-6" />
          </div>
          <div className="text-right min-w-0">
            <p className="text-base font-black leading-tight">افتح كاميرا مسح الباركود</p>
            <p className="text-[11px] text-white/85 mt-0.5">
              {scanBehavior === "prompt"
                ? "امسح الصنف واكتب الكمية الموجودة في اليد"
                : "كل مسحة تزيد الكمية +1 تلقائياً مع صوت واهتزاز"}
            </p>
          </div>
        </button>

        {/* Manual Barcode / Search Bar */}
        <form onSubmit={handleManualSearch} className="flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={manualQuery}
              onChange={(e) => {
                const value = e.target.value;
                setManualQuery(value);
                if (!value.trim() && searchResults.length > 0) {
                  setSearchResults([]);
                }
              }}
              placeholder="اكتب الباركود أو SKU أو اسم الصنف..."
              className="w-full pr-9 pl-3 py-3 text-sm bg-white border border-border rounded-2xl focus:outline-none focus:border-primary"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-5 py-3 rounded-2xl bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-xs font-bold shrink-0 disabled:opacity-60 active:scale-95 transition-all"
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : "بحث"}
          </button>
        </form>

        {/* Manual Search Results */}
        {searchResults.length > 0 && (
          <div className="bg-white rounded-2xl border border-border divide-y divide-border overflow-hidden">
            <div className="px-4 py-2 bg-gray-50 flex items-center justify-between gap-2 text-[11px] font-bold text-text-muted">
              <span>نتائج البحث ({formatArNumber(searchResults.length)})</span>
              <button
                type="button"
                onClick={() => {
                  setSearchResults([]);
                  setManualQuery("");
                }}
                className="text-primary hover:underline"
              >
                مسح
              </button>
            </div>
            {searchResults.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  openQuantityCard({
                    product_id: p.id,
                    name: p.name,
                    barcode: p.barcode,
                    unit: p.unit || "قطعة",
                    conversion_factor: 1,
                    is_secondary: false,
                    units: p.units,
                    previous_count: p.counted_quantity,
                    system_quantity: p.system_quantity,
                  })
                }
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-right hover:bg-gray-50"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-foreground truncate">{p.name}</p>
                  <p className="text-[11px] font-mono text-text-muted">
                    <span dir="ltr" className="inline-block">
                      {p.barcode || (p.sku ? `SKU: ${p.sku}` : "بدون باركود")}
                    </span>
                  </p>
                </div>
                <span
                  className={`text-[11px] font-black px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 ${
                    p.counted_quantity !== null
                      ? "bg-[#ECFDF5] text-primary"
                      : "bg-gray-100 text-text-muted"
                  }`}
                >
                  {p.counted_quantity !== null ? formatArNumber(p.counted_quantity) : "غير مجرود"}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Recently Counted Items */}
        <section className="space-y-2">
          <h2 className="text-xs font-black text-foreground flex items-center gap-1.5 px-1">
            <Layers className="w-4 h-4 text-primary" />
            <span>الأصناف التي تم عدّها ({formatArNumber(countedList.length)})</span>
          </h2>

          {countedList.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-border p-8 text-center text-text-muted">
              <Package className="w-9 h-9 mx-auto mb-2 opacity-40" />
              <p className="text-xs font-bold">ابدأ بمسح أول باركود لتسجيل الكميات</p>
            </div>
          ) : (
            <div className="space-y-2">
              {countedList.slice(0, 40).map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() =>
                    openQuantityCard({
                      product_id: it.product_id,
                      name: it.product?.name || "صنف",
                      barcode: it.product?.barcode,
                      unit: it.product?.unit || "قطعة",
                      conversion_factor: 1,
                      is_secondary: false,
                      units: it.product?.units,
                      location_bin: it.location_bin,
                      previous_count: it.counted_quantity,
                      system_quantity: it.system_quantity,
                      notes: it.notes,
                    })
                  }
                  className="w-full bg-white rounded-2xl border border-border p-3.5 flex items-center justify-between gap-3 text-right hover:border-primary/40 active:scale-[0.99] transition-all"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-foreground truncate">{it.product?.name || "صنف"}</p>
                    <p className="text-[11px] text-text-muted mt-0.5 flex items-center gap-1.5 flex-wrap">
                      <span dir="ltr" className="font-mono inline-block">
                        {it.product?.barcode || "—"}
                      </span>
                      {it.location_bin && <span>· رف {it.location_bin}</span>}
                    </p>
                    {it.notes && <p className="text-[10px] text-amber-700 mt-0.5 truncate">{it.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-text-muted">
                      <Pencil className="w-3 h-3" />
                      <span>تعديل</span>
                    </span>
                    <div className="min-w-[54px] text-center bg-[#ECFDF5] border border-[#BBF7D0] rounded-xl px-2.5 py-1.5">
                      <span className="block text-sm font-black text-primary leading-none tabular-nums">
                        {formatArNumber(it.counted_quantity ?? 0)}
                      </span>
                      <span className="text-[9px] text-[#0F4C3A] font-bold">{it.product?.unit || "قطعة"}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Bottom Sticky Submit Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-20 bg-white/95 backdrop-blur border-t border-border px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-lg mx-auto">
          <button
            type="button"
            onClick={() => setConfirmSubmitOpen(true)}
            className="w-full py-3.5 rounded-2xl bg-[#0F4C3A] text-white text-sm font-black flex items-center justify-center gap-2 shadow-lg hover:bg-[#0A3A2C] active:scale-[0.99] transition-all"
          >
            <Send className="w-4 h-4" />
            <span>إنهاء وإرسال للمراجعة ({formatArNumber(audit?.counted_items ?? 0)} صنف)</span>
          </button>
        </div>
      </div>

      {/* Camera Barcode Scanner Modal (Reused!) */}
      <CameraBarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeScanned}
        summary={{
          itemCount: audit?.counted_items ?? 0,
          totalLabel: `${formatArNumber(audit?.counted_items ?? 0)} / ${formatArNumber(audit?.total_items ?? 0)} صنف`,
        }}
        title={scanBehavior === "prompt" ? "امسح باركود الصنف" : "المسح السريع (+1 تلقائي)"}
        subtitle={
          scanBehavior === "prompt"
            ? "سيُفتح كارت الكمية فوراً بعد المسح"
            : "كل مسحة تزيد الكمية المجرودة بمقدار +1"
        }
      />

      {/* Quantity Entry Card (Bottom Sheet) */}
      {activeCard && (
        <div className="fixed inset-0 z-[80] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveCard}
            className="bg-white w-full max-w-md max-h-[90vh] overflow-y-auto overflow-x-hidden rounded-t-3xl sm:rounded-3xl px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 shadow-2xl animate-in slide-in-from-bottom duration-200"
          >
            {/* Mobile drag handle */}
            <div className="w-10 h-1 rounded-full bg-gray-200 mx-auto sm:hidden -mt-1" />

            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-black text-foreground leading-snug break-words">
                  {activeCard.name}
                </h3>
                <p className="text-[11px] text-text-muted mt-1 flex items-center gap-1.5 flex-wrap">
                  <span dir="ltr" className="font-mono inline-block">
                    {activeCard.barcode || "بدون باركود"}
                  </span>
                  <span>· {activeCard.unit}</span>
                  {activeCard.location_bin && <span>· رف {activeCard.location_bin}</span>}
                </p>
                {activeCard.is_secondary && activeCard.conversion_factor > 1 && (
                  <p className="text-[11px] font-bold text-blue-700 bg-blue-50 inline-block px-2 py-0.5 rounded-lg mt-1.5">
                    باركود وحدة فرعية: {activeCard.unit_name} (×{formatArNumber(activeCard.conversion_factor)} {activeCard.unit})
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveCard(null)}
                className="p-1.5 rounded-lg text-text-muted hover:bg-gray-100 shrink-0"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(activeCard.previous_count !== null ||
              (audit?.type === "guided" && activeCard.system_quantity !== null)) && (
              <div className="flex items-center gap-2 flex-wrap text-xs">
                {activeCard.previous_count !== null && (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold border border-emerald-200 whitespace-nowrap">
                    العد السابق: {formatArNumber(activeCard.previous_count)} {activeCard.unit}
                  </span>
                )}
                {audit?.type === "guided" && activeCard.system_quantity !== null && (
                  <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 font-bold border border-blue-200 whitespace-nowrap">
                    الدفتري: {formatArNumber(activeCard.system_quantity)} {activeCard.unit}
                  </span>
                )}
              </div>
            )}

            {/* Unit selector pills (when product has multiple units, e.g. قطعة / علبة / كرتونة) */}
            {activeCardUnits.length > 1 && (
              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold text-text-muted">وحدة العدّ:</span>
                <div className="flex flex-wrap gap-1.5">
                  {activeCardUnits.map((u) => {
                    const isActive =
                      selectedUnit?.unit_id === u.unit_id &&
                      selectedUnit?.name === u.name &&
                      Math.abs((selectedUnit?.factor ?? 1) - u.factor) < 0.0001;
                    return (
                      <button
                        key={`${u.unit_id ?? "base"}-${u.name}-${u.factor}`}
                        type="button"
                        onClick={() => handleSelectUnit(u)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all active:scale-95 whitespace-nowrap ${
                          isActive
                            ? "bg-[#0F4C3A] text-white border-[#0F4C3A] shadow-sm"
                            : "bg-gray-50 text-foreground border-border hover:bg-gray-100"
                        }`}
                      >
                        <span>{u.name}</span>
                        {!u.is_base && Math.abs(u.factor - 1) > 0.0001 && (
                          <span className={`mr-1 text-[10px] font-semibold ${isActive ? "text-emerald-100" : "text-text-muted"}`}>
                            (×{formatArNumber(u.factor)})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Replace vs Add toggle when already counted */}
            {activeCard.previous_count !== null && (
              <div className="grid grid-cols-2 gap-1.5 bg-gray-100 p-1 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setCountMode("set");
                    setQtyDirty(false);
                    const prev = activeCard.previous_count ?? 0;
                    const converted =
                      activeUnitFactor > 0 ? Math.round((prev / activeUnitFactor) * 10000) / 10000 : prev;
                    setQtyInput(String(converted));
                  }}
                  className={`py-2 px-2 rounded-lg transition-all whitespace-nowrap ${
                    countMode === "set" ? "bg-white text-primary shadow-sm" : "text-text-muted"
                  }`}
                >
                  استبدال الكمية
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCountMode("add");
                    setQtyDirty(false);
                    setQtyInput("");
                  }}
                  className={`py-2 px-2 rounded-lg transition-all whitespace-nowrap ${
                    countMode === "add" ? "bg-white text-primary shadow-sm" : "text-text-muted"
                  }`}
                >
                  إضافة فوق العد (+)
                </button>
              </div>
            )}

            {/* Big numeric stepper — min-w-0 prevents input from pushing + button off-screen */}
            <div className="space-y-2.5">
              <label className="block text-xs font-bold text-foreground">
                {countMode === "add" ? "الكمية الإضافية" : "الكمية الموجودة في اليد الآن"}
                {activeCardUnits.length > 1 ? ` (${activeUnitName})` : ""}:
              </label>
              <div dir="ltr" className="flex items-center gap-2 w-full">
                <button
                  type="button"
                  onClick={() => {
                    const cur = Number(qtyInput || 0);
                    setQtyDirty(true);
                    setQtyInput(String(Math.max(0, cur - 1)));
                  }}
                  className="w-12 h-12 shrink-0 rounded-2xl bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-foreground active:scale-95 transition-transform"
                  aria-label="إنقاص 1"
                >
                  <Minus className="w-5 h-5" />
                </button>

                <input
                  ref={qtyRef}
                  type="number"
                  inputMode="decimal"
                  dir="ltr"
                  min="0"
                  step="any"
                  required
                  value={qtyInput}
                  onChange={(e) => {
                    setQtyDirty(true);
                    setQtyInput(e.target.value);
                  }}
                  placeholder="0"
                  className="w-full min-w-0 flex-1 h-12 text-center text-2xl sm:text-3xl font-black bg-gray-50 border-2 border-primary/40 focus:border-primary rounded-2xl focus:outline-none tabular-nums"
                />

                <button
                  type="button"
                  onClick={() => {
                    const cur = Number(qtyInput || 0);
                    setQtyDirty(true);
                    setQtyInput(String(cur + 1));
                  }}
                  className="w-12 h-12 shrink-0 rounded-2xl bg-[#ECFDF5] hover:bg-emerald-100 border border-[#BBF7D0] flex items-center justify-center text-primary active:scale-95 transition-transform"
                  aria-label="زيادة 1"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>

              {/* Live conversion / new total preview */}
              {convertedBaseQty !== null && (isSecondaryUnitSelected || (countMode === "add" && activeCard.previous_count !== null)) && (
                <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 px-3 py-2 text-xs font-bold text-[#0F4C3A] flex items-center justify-between gap-2 flex-wrap">
                  <span>
                    {countMode === "add" ? "+" : "= "}
                    {formatArNumber(convertedBaseQty)} {activeCard.unit}
                  </span>
                  {countMode === "add" && activeCard.previous_count !== null && projectedTotalQty !== null && (
                    <span className="text-[11px] font-black text-emerald-700">
                      الإجمالي الجديد: {formatArNumber(projectedTotalQty)} {activeCard.unit}
                    </span>
                  )}
                </div>
              )}

              <div dir="ltr" className="flex items-center justify-center gap-2 flex-wrap">
                {(isSecondaryUnitSelected ? [2, 5, 10, 20] : [5, 10, 12, 24]).map((stepVal) => (
                  <button
                    key={stepVal}
                    type="button"
                    onClick={() => {
                      const cur = Number(qtyInput || 0);
                      setQtyDirty(true);
                      setQtyInput(String(cur + stepVal));
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-bold text-foreground active:scale-95 transition-transform tabular-nums"
                  >
                    +{stepVal}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              value={itemNotes}
              onChange={(e) => setItemNotes(e.target.value)}
              placeholder="ملاحظة اختيارية (مثال: رف علوي، عبوة مفتوحة...)"
              className="w-full px-3.5 py-2.5 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary"
            />

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={savingItem}
                className="flex-1 min-w-0 py-3.5 rounded-2xl bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white text-sm font-black flex items-center justify-center gap-2 shadow-md disabled:opacity-60 active:scale-[0.99] transition-all"
              >
                {savingItem ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-5 h-5" />}
                <span>
                  {isSecondaryUnitSelected && convertedBaseQty !== null
                    ? `حفظ (${formatArNumber(convertedBaseQty)} ${activeCard.unit})`
                    : "حفظ والمتابعة"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveCard(null);
                  setScannerOpen(true);
                }}
                className="w-12 shrink-0 rounded-2xl bg-gray-100 hover:bg-gray-200 text-foreground flex items-center justify-center active:scale-95 transition-transform"
                aria-label="فتح الكاميرا"
              >
                <Camera className="w-5 h-5" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-[85] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 space-y-4 shadow-2xl text-center">
            <h3 className="text-base font-black text-foreground">تأكيد إنهاء الجرد وإرساله؟</h3>
            <p className="text-xs text-text-muted leading-relaxed">
              لقد قمت بعدّ <span className="font-black text-foreground">{formatArNumber(audit?.counted_items ?? 0)} صنف</span>.
              لن تتغيّر أرصدة المخزن الآن — سيقوم المدير بمراجعة الفروقات واعتمادها.
              بعد الإرسال ستُغلق جلسة هذا الهاتف نهائياً.
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="flex-1 py-3 rounded-xl bg-gray-100 text-foreground text-xs font-bold"
              >
                متابعة العد
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmitSession()}
                className="flex-1 py-3 rounded-xl bg-[#0F4C3A] text-white text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>تأكيد الإرسال</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MobileAuditPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center" dir="rtl">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
        </div>
      }
    >
      <MobileAuditContent />
    </Suspense>
  );
}
