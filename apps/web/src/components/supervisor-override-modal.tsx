"use client";

import React, { useState } from "react";
import {
  ShieldAlert,
  KeyRound,
  Lock,
  Unlock,
  AlertTriangle,
  CheckCircle2,
  X,
  FileText,
  UserCheck,
  AlertOctagon
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import type { GranularActionCode, SupervisorOverrideResponse } from "@mo7i/shared-types";

interface SupervisorOverrideModalProps {
  isOpen: boolean;
  onClose: () => void;
  actionCode: GranularActionCode;
  actionName?: string;
  actionDescription?: string;
  cashierId?: number | null;
  cashierName?: string | null;
  metadata?: Record<string, any>;
  onSuccess: (data: SupervisorOverrideResponse["data"]) => void;
}

const QUICK_REASONS = [
  "طلب العميل تعديل الأصناف",
  "خطأ في إدخال الكمية أو الصنف",
  "مرتجع فوري للعميل",
  "صرف فكة من الدرج",
  "خصم تجاري معتمد من الإدارة",
  "تجاوز استثنائي للحد الائتماني",
  "إعادة طباعة نسخة للعميل",
];

export function SupervisorOverrideModal({
  isOpen,
  onClose,
  actionCode,
  actionName,
  actionDescription,
  cashierId,
  cashierName,
  metadata,
  onSuccess,
}: SupervisorOverrideModalProps) {
  const [authMode, setAuthMode] = useState<"pin" | "password">("pin");
  const [pinCode, setPinCode] = useState("");
  const [password, setPassword] = useState("");
  const [reason, setReason] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);

  if (!isOpen) return null;

  const handleKeypadPress = (val: string) => {
    if (val === "clear") {
      setPinCode("");
    } else if (val === "backspace") {
      setPinCode((prev) => prev.slice(0, -1));
    } else {
      if (pinCode.length < 6) {
        setPinCode((prev) => prev + val);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setWarningMessage(null);

    if (authMode === "pin" && (!pinCode || pinCode.length < 4)) {
      setErrorMessage("يرجى إدخال رمز الـ PIN الخاص بالمشرف (4 إلى 6 أرقام)");
      return;
    }

    if (authMode === "password" && !password) {
      setErrorMessage("يرجى إدخال كلمة مرور المشرف");
      return;
    }

    setIsLoading(true);

    try {
      const payload: Record<string, any> = {
        action_code: actionCode,
        action_name: actionName || actionCode,
        cashier_id: cashierId || undefined,
        reason: reason || "تفويض مباشر من المشرف",
        metadata: metadata || {},
      };

      if (authMode === "pin") {
        payload.pin_code = pinCode;
      } else {
        payload.password = password;
      }

      const res = await fetch(`${API_BASE}/rbac/supervisor-overrides/authorize`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 423 || data.code === "SHIFT_LOCKED") {
          setIsLocked(true);
          setErrorMessage(data.message || "تم قفل الوردية مؤقتاً بسبب تكرار عمليات التجاوز المشبوهة.");
        } else {
          setErrorMessage(data.message || "فشل التحقق من تفويض المشرف");
        }
        return;
      }

      if (data.success && data.data) {
        if (data.data.fraud_guard?.is_suspicious) {
          setWarningMessage(data.data.fraud_guard.suspicion_reason || "تنبيه أمني: تكرار ملحوظ لعمليات التجاوز");
        }
        onSuccess(data.data);
        onClose();
      }
    } catch (err: any) {
      setErrorMessage(err.message || "حدث خطأ أثناء التواصل مع الخادم");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" dir="rtl">
      <div className="bg-white dark:bg-card border border-border w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 p-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6 text-white" />
            </div>
            <div>
              <h3 className="font-bold text-base">موافقة وتفويض المشرف (Supervisor Override)</h3>
              <p className="text-xs text-amber-100">هذا الإجراء يتطلب صلاحية المشرف للتنفيذ والتدقيق</p>
            </div>
          </div>
          <button
            onClick={onClose}
            type="button"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Details Card */}
        <div className="p-5 space-y-4 max-h-[85vh] overflow-y-auto">
          <div className="p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl flex items-start gap-3">
            <Lock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <div className="font-bold text-amber-900 dark:text-amber-200">
                الإجراء المطلوب: {actionName || actionCode}
              </div>
              {actionDescription && (
                <div className="text-amber-800/80 dark:text-amber-300/80">{actionDescription}</div>
              )}
              {cashierName && (
                <div className="text-muted-foreground flex items-center gap-1 mt-1 font-mono">
                  <UserCheck className="w-3.5 h-3.5" /> الكاشير طالب الإذن: {cashierName}
                </div>
              )}
            </div>
          </div>

          {/* Locked Shift Alert */}
          {isLocked && (
            <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 rounded-xl flex items-start gap-3 text-xs text-rose-800 dark:text-rose-200 font-semibold">
              <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0" />
              <div>
                <p className="font-bold">قفل أمني نشط على الوردية (Fraud Lockout)</p>
                <p className="mt-0.5 text-rose-700 dark:text-rose-300">
                  تم رصد تكرار مريب لعمليات التجاوز. يلزم فتح لوحة تحكم الأدوار لفك القفل يدوياً من الإدارة.
                </p>
              </div>
            </div>
          )}

          {/* Error Message */}
          {errorMessage && !isLocked && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-700 dark:text-rose-300 font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              {errorMessage}
            </div>
          )}

          {/* Warning Message */}
          {warningMessage && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 rounded-xl text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
              {warningMessage}
            </div>
          )}

          {/* Mode Switcher */}
          <div className="flex items-center gap-2 bg-muted p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setAuthMode("pin")}
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 ${
                authMode === "pin"
                  ? "bg-white dark:bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" /> رمز الـ PIN السريع
            </button>
            <button
              type="button"
              onClick={() => setAuthMode("password")}
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 ${
                authMode === "password"
                  ? "bg-white dark:bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Lock className="w-3.5 h-3.5" /> كلمة المرور
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {authMode === "pin" ? (
              <div className="space-y-3">
                <div className="text-center">
                  <label className="block text-xs font-bold text-muted-foreground mb-1.5">
                    أدخل رمز PIN المشرف (4 - 6 أرقام)
                  </label>
                  <div className="flex justify-center items-center gap-2.5 my-2">
                    {[0, 1, 2, 3, 4, 5].map((idx) => (
                      <div
                        key={idx}
                        className={`w-9 h-11 rounded-xl border flex items-center justify-center text-lg font-bold font-mono transition-all ${
                          pinCode.length > idx
                            ? "border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                            : "border-border bg-background text-muted-foreground"
                        }`}
                      >
                        {pinCode.length > idx ? "●" : ""}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Touch Keypad */}
                <div className="grid grid-cols-3 gap-2 max-w-[260px] mx-auto pt-1">
                  {["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "backspace"].map((val) => {
                    const isSpecial = val === "clear" || val === "backspace";
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => handleKeypadPress(val)}
                        disabled={isLoading}
                        className={`h-11 rounded-xl text-sm font-bold flex items-center justify-center transition border ${
                          isSpecial
                            ? "bg-muted hover:bg-muted/80 text-muted-foreground text-xs border-transparent"
                            : "bg-card hover:bg-amber-500/10 text-foreground border-border hover:border-amber-400 active:scale-95"
                        }`}
                      >
                        {val === "clear" ? "مسح" : val === "backspace" ? "⌫" : val}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-foreground">كلمة مرور المشرف / المدير</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="أدخل كلمة المرور للمشرف"
                  className="w-full bg-background border border-border rounded-xl p-2.5 text-xs outline-none focus:border-amber-500"
                  autoFocus
                />
              </div>
            )}

            {/* Quick Reasons */}
            <div className="space-y-1.5 pt-2">
              <label className="block text-xs font-bold text-foreground">سبب التجاوز والترخيص (Audit Reason)</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {QUICK_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReason(r)}
                    className={`text-[11px] px-2.5 py-1 rounded-lg border transition ${
                      reason === r
                        ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-400 font-bold"
                        : "bg-muted/50 hover:bg-muted text-muted-foreground border-transparent"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="أدخل ملاحظة أو تفاصيل إضافية للسبب..."
                rows={2}
                className="w-full bg-background border border-border rounded-xl p-2 text-xs outline-none focus:border-amber-500"
              />
            </div>

            {/* Footer Buttons */}
            <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isLoading}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-muted hover:bg-muted/80 text-foreground transition"
              >
                إلغاء العملية
              </button>
              <button
                type="submit"
                disabled={isLoading || isLocked}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5 shadow-md shadow-amber-600/20 disabled:opacity-50 transition"
              >
                {isLoading ? (
                  "جاري التحقق..."
                ) : (
                  <>
                    <Unlock className="w-3.5 h-3.5" /> تأكيد تفويض المشرف
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
