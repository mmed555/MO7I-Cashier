"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ShieldAlert, Clock, LogOut, Loader2 } from "lucide-react";
import {
  clearAuthSession,
  IMPERSONATION_STORAGE_KEY,
  setAuthSession,
} from "@/lib/api";
import {
  superAdminApi,
  type ImpersonationClaim,
  type StoredImpersonationState,
} from "@/lib/super-admin-api";

interface ImpersonationBannerProps {
  impersonation?: ImpersonationClaim | null;
}

function readStoredImpersonation(): StoredImpersonationState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(IMPERSONATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredImpersonationState;
    if (!parsed || typeof parsed !== "object" || !parsed.tenant_id) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function formatRemainingTime(remainingMs: number): string {
  if (remainingMs <= 0) return "00:00";
  const totalSeconds = Math.floor(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, "0");
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function ImpersonationBanner({ impersonation }: ImpersonationBannerProps) {
  const [storedState, setStoredState] = useState<StoredImpersonationState | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [ending, setEnding] = useState(false);

  useEffect(() => {
    const syncFromStorage = () => {
      setStoredState(readStoredImpersonation());
    };

    syncFromStorage();
    window.addEventListener("storage", syncFromStorage);
    window.addEventListener("casher:impersonation-changed", syncFromStorage);

    return () => {
      window.removeEventListener("storage", syncFromStorage);
      window.removeEventListener("casher:impersonation-changed", syncFromStorage);
    };
  }, []);

  const activeImpersonation: StoredImpersonationState | null = useMemo(() => {
    if (impersonation) {
      return {
        ...(storedState ?? {}),
        ...impersonation,
        tenant_name: impersonation.tenant_name ?? storedState?.tenant_name,
      };
    }
    return storedState;
  }, [impersonation, storedState]);

  useEffect(() => {
    if (!activeImpersonation?.expires_at) return;
    setNowMs(Date.now());
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [activeImpersonation?.expires_at]);

  if (!activeImpersonation) {
    return null;
  }

  const expiresAtMs = activeImpersonation.expires_at
    ? Date.parse(activeImpersonation.expires_at)
    : Number.NaN;
  const hasValidExpiry = !Number.isNaN(expiresAtMs);
  const remainingMs = hasValidExpiry ? Math.max(0, expiresAtMs - nowMs) : 0;
  const isExpired = hasValidExpiry && remainingMs <= 0;

  const handleEndImpersonation = async () => {
    if (ending) return;
    setEnding(true);

    const backupToken =
      activeImpersonation.original_token ||
      (typeof window !== "undefined" ? localStorage.getItem("casher_super_admin_token") : null);
    let backupUser = activeImpersonation.original_user ?? null;

    if (!backupUser && typeof window !== "undefined") {
      try {
        const rawBackupUser = localStorage.getItem("casher_super_admin_user");
        if (rawBackupUser) {
          backupUser = JSON.parse(rawBackupUser) as Record<string, unknown>;
        }
      } catch {
        backupUser = null;
      }
    }

    try {
      await superAdminApi.endImpersonation({
        session_id: activeImpersonation.session_id ?? activeImpersonation.id,
      });
    } catch {
      // Session may already be expired/revoked on backend; still restore locally.
    } finally {
      if (typeof window !== "undefined") {
        localStorage.removeItem(IMPERSONATION_STORAGE_KEY);
        localStorage.removeItem("casher_super_admin_token");
        localStorage.removeItem("casher_super_admin_user");
        localStorage.removeItem("casher_tenant_id");
      }

      if (backupToken && backupUser) {
        setAuthSession(backupToken, backupUser as Record<string, unknown>, null);
        window.location.href = "/super-admin/tenants";
      } else {
        clearAuthSession();
        window.location.href = "/super-admin/login";
      }
    }
  };

  return (
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      className="relative z-40 w-full bg-gradient-to-l from-amber-600 via-orange-600 to-rose-600 text-white border-b border-amber-300/40 shadow-md px-3 sm:px-4 py-2.5 lg:px-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/20 backdrop-blur-xs">
            <ShieldAlert className="size-4 text-white" />
          </div>
          <div className="text-xs leading-snug">
            <div className="flex flex-wrap items-center gap-2 font-black">
              <span>وضع الدعم والانتحال نشط</span>
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold">
                المتجر: {activeImpersonation.tenant_name || `#${activeImpersonation.tenant_id}`}
              </span>
            </div>
            <p className="text-[11px] text-amber-100 font-medium mt-0.5">
              جميع الإجراءات داخل هذا الحساب مسجلة في سجل التدقيق المركزي للمنصة.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {hasValidExpiry && (
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold border ${
                isExpired
                  ? "bg-rose-950/50 border-rose-200/40 text-rose-100"
                  : "bg-black/20 border-white/25 text-white"
              }`}
              title="الوقت المتبقي لانتهاء جلسة الانتحال"
            >
              <Clock className="size-3.5 shrink-0" />
              <span>{isExpired ? "انتهت المهلة" : "ينتهي خلال:"}</span>
              <span dir="ltr" className="font-mono font-black tracking-wider">
                {formatRemainingTime(remainingMs)}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={handleEndImpersonation}
            disabled={ending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-black text-rose-700 shadow-sm hover:bg-amber-50 transition-colors cursor-pointer disabled:opacity-60"
          >
            {ending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <LogOut className="size-3.5" />
            )}
            <span>{ending ? "جاري الإنهاء..." : "إنهاء الانتحال والعودة"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
