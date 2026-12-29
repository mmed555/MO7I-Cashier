"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Save,
  Webhook,
  X,
} from "lucide-react";
import type { WhatsAppWebhookInfo } from "@mo7i/shared-types";

export interface WebhookSetupModalProps {
  open: boolean;
  onClose: () => void;
  sessionId: number;
  sessionName: string;
  provider: string;
  fallbackWebhookUrl?: string | null;
  fetchInfo: () => Promise<WhatsAppWebhookInfo>;
  saveSecret: (secret: string) => Promise<WhatsAppWebhookInfo>;
  onSaved?: (info: WhatsAppWebhookInfo) => void;
}

export function WebhookSetupModal({
  open,
  onClose,
  sessionId,
  sessionName,
  provider,
  fallbackWebhookUrl,
  fetchInfo,
  saveSecret,
  onSaved,
}: WebhookSetupModalProps) {
  const [info, setInfo] = useState<WhatsAppWebhookInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [secretInput, setSecretInput] = useState("");
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const fetchInfoRef = useRef(fetchInfo);
  fetchInfoRef.current = fetchInfo;

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    setShowSecret(false);

    fetchInfoRef.current()
      .then((data) => {
        if (!active) return;
        setInfo(data);
        setSecretInput(data.webhook_secret || "");
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : "تعذر تحميل بيانات الـ Webhook.";
        setError(msg);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, sessionId]);

  if (!open) return null;

  const isMeta = (info?.provider || provider) === "meta_cloud";
  const isWasender = (info?.provider || provider) === "wasender";
  const rawUrl = info?.webhook_url || fallbackWebhookUrl || "";
  const webhookUrl = rawUrl.replace(/([^:]\/)\/+/g, "$1");
  const currentSecret = info?.webhook_secret || "";
  const events = info?.recommended_events || (
    isMeta
      ? ["messages"]
      : ["session.status", "messages.received", "messages-personal.received", "messages.update"]
  );

  const handleCopy = async (field: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2000);
    } catch {
      setError("تعذر النسخ التلقائي — حدد النص وانسخه يدوياً.");
    }
  };

  const handleSaveSecret = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await saveSecret(secretInput.trim());
      setInfo(updated);
      setSecretInput(updated.webhook_secret || "");
      setSuccessMsg(
        isMeta
          ? "تم حفظ Verify Token بنجاح."
          : "تم حفظ Webhook Secret بنجاح.",
      );
      onSaved?.(updated);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "تعذر حفظ المفتاح السري.";
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Webhook className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                إعداد Webhook للجلسة
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200" dir="ltr">
                  ID: #{sessionId}
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                {sessionName} · {isMeta ? "Meta Cloud API" : isWasender ? "WasenderAPI" : provider}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto text-xs">
          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
              <RefreshCw className="w-4 h-4 animate-spin" />
              جاري تحميل بيانات الربط...
            </div>
          ) : (
            <>
              {info?.app_url_is_local && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40 p-3 flex items-start gap-2.5 text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p className="text-[11px] leading-relaxed">
                    قيمة <span className="font-mono font-bold">APP_URL</span> حالياً محلية. لاستقبال رسائل وتحديثات التسليم من الإنترنت، اضبط رابط HTTPS عاماً مثل <span className="font-mono" dir="ltr">https://cashier.muqtaren.com</span>.
                  </p>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 p-3 text-rose-700 dark:text-rose-200 font-bold text-[11px]">
                  {error}
                </div>
              )}

              {successMsg && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40 p-3 text-emerald-700 dark:text-emerald-200 font-bold text-[11px] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {successMsg}
                </div>
              )}

              {/* Webhook URL */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800 dark:text-slate-200">
                    {isMeta ? "Callback URL (رابط Webhook)" : "Payload URL (رابط Webhook)"}
                  </label>
                  <span className="text-[10px] text-slate-400">
                    استُبدل <span className="font-mono">{`{sessionId}`}</span> برقم الجلسة تلقائياً (<span className="font-mono font-bold">{sessionId}</span>)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    dir="ltr"
                    value={webhookUrl}
                    className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px] text-slate-800 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy("url", webhookUrl)}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-700 hover:opacity-90 text-white font-bold text-[11px] flex items-center gap-1.5 shrink-0"
                  >
                    {copiedField === "url" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedField === "url" ? "تم النسخ" : "نسخ الرابط"}
                  </button>
                </div>
              </div>

              {/* Webhook Secret / Verify Token */}
              <form onSubmit={handleSaveSecret} className="space-y-2 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/70 dark:bg-slate-950/40">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-emerald-600" />
                    {isMeta ? "Verify Token (رمز التحقق)" : "Webhook Secret (مفتاح التوقيع)"}
                  </label>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      info?.has_webhook_secret
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                    }`}
                  >
                    {info?.has_webhook_secret ? "مضبوط" : "غير مضبوط بعد"}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showSecret ? "text" : "password"}
                      dir="ltr"
                      value={secretInput}
                      onChange={(e) => setSecretInput(e.target.value)}
                      placeholder={
                        isMeta
                          ? "أدخل Verify Token مطابق لإعدادات Meta"
                          : "الصق WEBHOOK SECRET من لوحة WasenderAPI"
                      }
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px] text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret((prev) => !prev)}
                      title={showSecret ? "إخفاء" : "إظهار"}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {currentSecret && (
                    <button
                      type="button"
                      onClick={() => handleCopy("secret", currentSecret)}
                      className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-[11px] flex items-center gap-1 shrink-0"
                    >
                      {copiedField === "secret" ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedField === "secret" ? "نُسخ" : "نسخ"}
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1.5 shrink-0 disabled:opacity-60"
                  >
                    {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    حفظ
                  </button>
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {isMeta
                    ? "ضع نفس هذا الرمز في خانة Verify Token داخل Meta for Developers عند التحقق من الـ Callback URL."
                    : "انسخ قيمة WEBHOOK SECRET من صفحة Webhooks داخل WasenderAPI والصقها هنا ثم اضغط حفظ (يُرسل في هيدر X-Webhook-Signature)."}
                </p>
              </form>

              {/* Step-by-step Instructions */}
              <div className="space-y-2.5">
                <h4 className="font-black text-slate-900 dark:text-white text-xs">
                  {isMeta ? "خطوات التفعيل في Meta for Developers" : "خطوات التفعيل في WasenderAPI"}
                </h4>
                <ol className="space-y-2 text-[11px] text-slate-600 dark:text-slate-300 list-decimal list-inside leading-relaxed">
                  {isMeta ? (
                    <>
                      <li>افتح تطبيقك في Meta for Developers ← WhatsApp ← Configuration ← Webhook ← Edit.</li>
                      <li>ضع <strong>Callback URL</strong> بالأعلى واضغط نسخ، وضع نفس <strong>Verify Token</strong>.</li>
                      <li>اضغط <strong>Verify and Save</strong>.</li>
                      <li>في <strong>Webhook fields</strong> فعّل الاشتراك في الحقل <span className="font-mono font-bold">messages</span>.</li>
                    </>
                  ) : (
                    <>
                      <li>افتح لوحة WasenderAPI ← الجلسة ← <strong>Webhooks</strong> وتأكد أن زر التفعيل (Endpoint Settings) يعمل.</li>
                      <li>الصق <strong>Payload URL</strong> بالأعلى بدون شرطة مزدوجة (<span className="font-mono" dir="ltr">/api/webhooks/wasender/{sessionId}</span>).</li>
                      <li>انسخ <strong>WEBHOOK SECRET</strong> من WasenderAPI واحفظه في الخانة بالأعلى حتى يقبل النظام الطلبات الموقّعة.</li>
                      <li>
                        فعّل هذه الأحداث (Subscriptions):
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {events.map((ev) => (
                            <span
                              key={ev}
                              dir="ltr"
                              className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900"
                            >
                              {ev}
                            </span>
                          ))}
                        </div>
                      </li>
                      <li>اضغط <strong>Save Changes</strong> ثم اختبر بإرسال رسالة إلى رقم الواتساب المربوط.</li>
                    </>
                  )}
                </ol>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
