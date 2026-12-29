"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber } from "@/lib/store-currency";
import type { StockAudit, StockAuditMobileSession } from "@/lib/domain-types";
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  AlertTriangle,
  X,
} from "lucide-react";

interface AuditQrModalProps {
  open: boolean;
  audit: StockAudit | null;
  onClose: () => void;
  onSessionChanged?: () => void;
}

type CreatedQrPayload = {
  session: StockAuditMobileSession;
  url: string;
  qr_svg_data_uri: string;
  pin: string | null;
  expires_at: string;
  ttl_minutes: number;
};

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  active: {
    label: "جاهز للمسح",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70",
  },
  claimed: {
    label: "نشط على هاتف",
    cls: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/70",
  },
  submitted: {
    label: "تم الإرسال",
    cls: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800/70",
  },
  expired: {
    label: "منتهي الصلاحية",
    cls: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700",
  },
  revoked: {
    label: "ملغى",
    cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70",
  },
};

function formatDurationAr(minutes: number): string {
  if (minutes >= 1440 && minutes % 1440 === 0) {
    const days = minutes / 1440;
    if (days === 1) return "يوم كامل (24 ساعة)";
    if (days === 2) return "يومان (48 ساعة)";
    return days <= 10 ? `${formatArNumber(days)} أيام` : `${formatArNumber(days)} يوم`;
  }
  if (minutes >= 60 && minutes % 60 === 0) {
    const hours = minutes / 60;
    if (hours === 1) return "ساعة واحدة";
    if (hours === 2) return "ساعتان";
    return hours <= 10 ? `${formatArNumber(hours)} ساعات` : `${formatArNumber(hours)} ساعة`;
  }
  return `${formatArNumber(minutes)} دقيقة`;
}

export function AuditQrModal({ open, audit, onClose, onSessionChanged }: AuditQrModalProps) {
  const [sessions, setSessions] = useState<StockAuditMobileSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [ttlMinutes, setTtlMinutes] = useState(60);
  const [label, setLabel] = useState("");
  const [usePin, setUsePin] = useState(false);
  const [customPin, setCustomPin] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [createdQr, setCreatedQr] = useState<CreatedQrPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isInsecureHttp =
    typeof window !== "undefined" &&
    window.location.protocol === "http:" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1";

  const fetchSessions = useCallback(async () => {
    if (!audit) return;
    setLoadingSessions(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/audits/${audit.id}/mobile-sessions`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.status === "success" && Array.isArray(json.data)) {
        setSessions(json.data as StockAuditMobileSession[]);
      }
    } catch {
      // keep existing
    } finally {
      setLoadingSessions(false);
    }
  }, [audit]);

  useEffect(() => {
    if (open && audit) {
      setCreatedQr(null);
      setErrorMsg(null);
      setCopiedUrl(false);
      void fetchSessions();
    }
  }, [open, audit, fetchSessions]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isCreating) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isCreating, onClose]);

  if (!open || !audit) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (usePin && customPin.trim() && !/^\d{4,6}$/.test(customPin.trim())) {
      setErrorMsg("رمز PIN يجب أن يكون من 4 إلى 6 أرقام فقط.");
      return;
    }

    setIsCreating(true);
    try {
      const baseUrl = typeof window !== "undefined" ? window.location.origin : undefined;
      const body: Record<string, unknown> = {
        ttl_minutes: ttlMinutes,
        label: label.trim() || undefined,
        base_url: baseUrl,
      };
      if (usePin) {
        if (customPin.trim()) {
          body.pin = customPin.trim();
        } else {
          body.generate_pin = true;
        }
      }

      const res = await fetch(`${API_BASE}/inventory/audits/${audit.id}/mobile-sessions`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error" || !json?.data) {
        throw new Error(json?.message || "تعذر إنشاء رمز QR للجرد");
      }

      setCreatedQr(json.data as CreatedQrPayload);
      setLabel("");
      setCustomPin("");
      await fetchSessions();
      onSessionChanged?.();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ غير متوقع");
    } finally {
      setIsCreating(false);
    }
  };

  const handleRevoke = async (sessionId: number) => {
    setErrorMsg(null);
    try {
      const res = await fetch(
        `${API_BASE}/inventory/audits/${audit.id}/mobile-sessions/${sessionId}/revoke`,
        {
          method: "POST",
          headers: getAuthHeaders(),
        },
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر إبطال الجلسة");
      }
      if (createdQr?.session.id === sessionId) {
        setCreatedQr(null);
      }
      await fetchSessions();
      onSessionChanged?.();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر إبطال الجلسة");
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedUrl(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setErrorMsg("تعذر النسخ التلقائي — يرجى نسخ الرابط يدوياً.");
    }
  };

  const directLoginUrl =
    typeof window !== "undefined" ? `${window.location.origin}/m/audit?audit_id=${audit.id}` : `/m/audit?audit_id=${audit.id}`;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isCreating) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="audit-qr-modal-title"
        className="bg-white dark:bg-[#0e261d] w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700/80 max-h-[92dvh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#133327]/70">
          <div>
            <h3 id="audit-qr-modal-title" className="text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#0F4C3A] dark:text-emerald-400" />
              <span>جرد بالهاتف عبر QR مشفّر ومؤقت</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              جلسة: <span className="font-mono font-bold text-slate-900 dark:text-slate-100" dir="ltr">{audit.audit_number}</span> |{" "}
              {audit.warehouse?.name} |{" "}
              <span className="font-bold">{audit.type === "blind" ? "جرد أعمى (الأرصدة مخفية عن الهاتف)" : "جرد موجه"}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة رمز QR"
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5 flex-1">
          {isInsecureHttp && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">تنبيه بخصوص كاميرا الهاتف:</p>
                <p>أنت تتصفح عبر HTTP. كاميرا مسح الباركود على الهاتف تتطلب رابط HTTPS (أو localhost) لتعمل في المتصفح.</p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              <button type="button" onClick={() => setErrorMsg(null)} aria-label="إغلاق الخطأ">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Newly Generated QR Display */}
          {createdQr ? (
            <div className="rounded-2xl border-2 border-[#0F4C3A]/30 dark:border-emerald-700/50 bg-[#ECFDF5]/60 dark:bg-emerald-950/30 p-5 flex flex-col sm:flex-row items-center gap-5">
              <div className="bg-white p-3 rounded-2xl border border-emerald-200 shadow-sm shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={createdQr.qr_svg_data_uri}
                  alt="QR Code لجلسة الجرد"
                  className="w-48 h-48 object-contain"
                />
              </div>

              <div className="space-y-3 flex-1 text-center sm:text-start w-full">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0F4C3A]/10 dark:bg-emerald-900/50 text-[#0F4C3A] dark:text-emerald-300 text-[11px] font-black">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>يُفتح لمرة واحدة فقط ومشفّر بـ SHA-256</span>
                </div>

                <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                  امسح الكود بكاميرا الهاتف لفتح صفحة الجرد فوراً. بمجرد الفتح يُحرق رابط الـ QR تلقائياً وتبدأ جلسة مؤقتة لهذا الهاتف فقط.
                </p>

                {createdQr.pin && (
                  <div className="inline-flex items-center gap-2 bg-white dark:bg-[#133327] border border-amber-300 dark:border-amber-700/70 rounded-xl px-3.5 py-2">
                    <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">رمز PIN (يظهر مرة واحدة):</span>
                    <span className="font-mono text-lg font-black tracking-[0.25em] text-amber-700 dark:text-amber-300 tabular-nums" dir="ltr">
                      {createdQr.pin}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 justify-center sm:justify-start">
                  <Clock className="w-3.5 h-3.5" />
                  <span>ينتهي خلال {formatDurationAr(createdQr.ttl_minutes)} ({formatArDate(createdQr.expires_at, true)})</span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 justify-center sm:justify-start">
                  <button
                    type="button"
                    onClick={() => void handleCopy(createdQr.url)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-[#133327] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#164233] text-slate-900 dark:text-slate-100"
                  >
                    {copiedUrl ? <Check className="w-3.5 h-3.5 text-[#0F4C3A] dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedUrl ? "تم النسخ" : "نسخ الرابط"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreatedQr(null)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#0F4C3A] dark:bg-emerald-600 text-white hover:bg-[#0A3A2C] dark:hover:bg-emerald-500"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>إنشاء رمز آخر</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRevoke(createdQr.session.id)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 hover:bg-rose-100 dark:hover:bg-rose-900/50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>إبطال فوري</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleCreate} className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-[#133327]/50 p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-900 dark:text-slate-100 mb-1">وصف / اسم الجهاز (اختياري)</label>
                  <input
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="مثال: هاتف أحمد — ممر المشروبات"
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0e261d] border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-900 dark:text-slate-100 mb-1">مدة صلاحية الرابط والجلسة</label>
                  <select
                    value={ttlMinutes}
                    onChange={(e) => setTtlMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0e261d] border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500 text-slate-900 dark:text-slate-100"
                  >
                    <option value={15}>15 دقيقة</option>
                    <option value={30}>30 دقيقة</option>
                    <option value={60}>ساعة واحدة</option>
                    <option value={120}>ساعتان</option>
                    <option value={240}>4 ساعات</option>
                    <option value={480}>8 ساعات</option>
                    <option value={720}>12 ساعة</option>
                    <option value={1440}>يوم كامل (24 ساعة)</option>
                    <option value={2880}>يومان (48 ساعة)</option>
                    <option value={4320}>3 أيام</option>
                    <option value={10080}>أسبوع (7 أيام)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0e261d] border border-slate-200 dark:border-slate-700 rounded-xl p-3">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={usePin}
                    onChange={(e) => setUsePin(e.target.checked)}
                    className="rounded border-slate-300 accent-[#0F4C3A]"
                  />
                  <KeyRound className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>حماية إضافية برمز PIN (4-6 أرقام)</span>
                </label>

                {usePin && (
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    maxLength={6}
                    value={customPin}
                    onChange={(e) => setCustomPin(e.target.value.replace(/\D/g, ""))}
                    placeholder="توليد تلقائي"
                    className="w-full sm:w-48 px-3 py-1.5 text-xs font-mono text-center bg-slate-50 dark:bg-[#133327] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#0F4C3A] dark:focus:border-emerald-500 text-slate-900 dark:text-slate-100 tabular-nums"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <a
                  href={directLoginUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F4C3A] dark:text-emerald-400 hover:underline"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>أو افتح مباشرة بحسابك المسجّل</span>
                  <ExternalLink className="w-3 h-3" />
                </a>

                <button
                  type="submit"
                  disabled={isCreating}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F4C3A] dark:bg-emerald-600 text-white text-xs font-bold shadow-sm hover:bg-[#0A3A2C] dark:hover:bg-emerald-500 disabled:opacity-60"
                >
                  {isCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : <QrCode className="w-4 h-4" />}
                  <span>{isCreating ? "جاري التوليد..." : "توليد رمز QR مؤقت الآن"}</span>
                </button>
              </div>
            </form>
          )}

          {/* Existing Sessions List */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-black text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-[#0F4C3A] dark:text-emerald-400" />
                <span>جلسات الهاتف المرتبطة بهذه الجلسة ({formatArNumber(sessions.length)})</span>
              </h4>
              <button
                type="button"
                onClick={() => void fetchSessions()}
                className="flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-[#0F4C3A] dark:hover:text-emerald-300"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingSessions ? "animate-spin" : ""}`} />
                <span>تحديث</span>
              </button>
            </div>

            {sessions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6 bg-slate-50 dark:bg-[#133327]/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                لم يتم إنشاء رموز QR لهذه الجلسة بعد.
              </p>
            ) : (
              <div className="space-y-2">
                {sessions.map((s) => {
                  const badge = STATUS_BADGE[s.status] || STATUS_BADGE.expired;
                  const canRevoke = s.status === "active" || s.status === "claimed";
                  return (
                    <div
                      key={s.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#133327]/50 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {s.counter_name || s.label || `جلسة هاتف #${s.id}`}
                          </span>
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${badge.cls}`}>
                            {badge.label}
                          </span>
                          {s.requires_pin && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70">
                              PIN
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          تحديثات العد: <span className="font-bold text-slate-900 dark:text-slate-100">{formatArNumber(s.counted_updates_count)}</span>
                          {" · "}
                          {s.consumed_at
                            ? `فُتح في ${formatArDate(s.consumed_at, true)}${s.status === "claimed" && s.session_expires_at ? ` · ينتهي ${formatArDate(s.session_expires_at, true)}` : ""}`
                            : `ينتهي ${formatArDate(s.expires_at, true)}`}
                        </p>
                      </div>

                      {canRevoke && (
                        <button
                          type="button"
                          onClick={() => void handleRevoke(s.id)}
                          className="self-start sm:self-center flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 hover:bg-rose-100 dark:hover:bg-rose-900/50"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>إبطال</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
