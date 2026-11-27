"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MuqtarinLogo } from "@/components/brand/MuqtarinLogo";
import {
  API_BASE,
  clearAuthSession,
  getAuthHeaders,
  getStoredToken,
  getStoredUser,
} from "@/lib/api";
import { defaultsForCurrency, type VatMode } from "@/lib/store-currency";
import { CheckCircle2, Loader2, Package, Store, Coins, Warehouse } from "lucide-react";

type OnboardingStatus = {
  completed: boolean;
  store_name: string;
  subdomain: string;
  currency: string;
  vat_rate: number;
  vat_mode: VatMode;
};

const STEPS = [
  { id: 1, title: "بيانات المتجر", icon: Store },
  { id: 2, title: "العملة والضريبة", icon: Coins },
  { id: 3, title: "المخزن الافتراضي", icon: Warehouse },
  { id: 4, title: "أول منتج", icon: Package },
] as const;

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [storeName, setStoreName] = useState("");
  const [subdomain, setSubdomain] = useState("");
  const [currency, setCurrency] = useState("SAR");
  const [vatRate, setVatRate] = useState(15);
  const [vatMode, setVatMode] = useState<VatMode>("inclusive");

  const [productName, setProductName] = useState("");
  const [productPrice, setProductPrice] = useState("10");
  const [productBarcode, setProductBarcode] = useState("");

  const loadStatus = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      router.replace("/login");
      return;
    }

    const user = getStoredUser<{ user_type?: string }>();
    if (user?.user_type === "cashier") {
      router.replace("/admin/pos");
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/store/onboarding-status`, {
        headers: getAuthHeaders(),
      });
      if (res.status === 401) {
        clearAuthSession();
        router.replace("/login");
        return;
      }
      const data = (await res.json()) as OnboardingStatus;
      if (data.completed) {
        router.replace("/admin");
        return;
      }
      setStoreName(data.store_name || "");
      setSubdomain(data.subdomain || "");
      setCurrency(data.currency || "SAR");
      setVatRate(Number(data.vat_rate) || 15);
      setVatMode(data.vat_mode === "exclusive" ? "exclusive" : "inclusive");
    } catch {
      setError("تعذر تحميل حالة الإعداد.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const patchOnboarding = async (payload: Record<string, unknown>) => {
    const res = await fetch(`${API_BASE}/store/onboarding`, {
      method: "PATCH",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const firstError =
        data?.errors && typeof data.errors === "object"
          ? Object.values(data.errors as Record<string, string[]>).flat()[0]
          : null;
      throw new Error(firstError || data?.message || "تعذر حفظ خطوة الإعداد.");
    }
    return data;
  };

  const handleStep1 = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await patchOnboarding({
        store_name: storeName,
        subdomain: subdomain.trim().toLowerCase(),
      });
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطأ غير متوقع");
    } finally {
      setSaving(false);
    }
  };

  const handleStep2 = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await patchOnboarding({
        currency,
        vat_rate: vatRate,
        vat_mode: vatMode,
      });
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطأ غير متوقع");
    } finally {
      setSaving(false);
    }
  };

  const handleStep3Continue = () => {
    setError(null);
    setStep(4);
  };

  const finishOnboarding = async (createProduct: boolean) => {
    setSaving(true);
    setError(null);
    try {
      if (createProduct && productName.trim()) {
        const price = Number(productPrice) || 0;
        const res = await fetch(`${API_BASE}/products`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            name: productName.trim(),
            barcode: productBarcode.trim() || undefined,
            price,
            selling_price: price,
            purchase_price: Math.max(0, price * 0.7),
            stock_quantity: 10,
            min_stock_level: 1,
            unit: "piece",
            is_taxable: true,
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          throw new Error(data?.message || "تعذر إنشاء المنتج.");
        }
      }

      await patchOnboarding({ complete: true });
      router.replace("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطأ غير متوقع");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]" dir="rtl">
        <Loader2 className="w-8 h-8 animate-spin text-[#0F4C3A]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#ECFDF5] via-[#F8FAFC] to-white py-10 px-4" dir="rtl">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <MuqtarinLogo size={48} wordmarkVariant="dark" layout="stacked" />
          </div>
          <h1 className="text-2xl font-black text-slate-900">تجهيز حساب متجرك</h1>
          <p className="text-sm text-slate-500 mt-1">خطوات سريعة قبل الدخول إلى لوحة التحكم</p>
        </div>

        <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <div
                key={s.id}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border shrink-0 ${
                  active
                    ? "bg-[#0F4C3A] text-white border-[#0F4C3A]"
                    : done
                      ? "bg-[#ECFDF5] text-[#0A3A2C] border-[#BBF7D0]"
                      : "bg-white text-slate-400 border-slate-200"
                }`}
              >
                {done ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                <span>
                  {s.id}. {s.title}
                </span>
              </div>
            );
          })}
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8">
          {error && (
            <p className="mb-4 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2">
              {error}
            </p>
          )}

          {step === 1 && (
            <form onSubmit={handleStep1} className="space-y-4">
              <h2 className="text-lg font-black text-slate-900">اسم المتجر والنطاق الفرعي</h2>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم المتجر</label>
                <input
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">النطاق الفرعي (subdomain)</label>
                <div className="flex items-center gap-2">
                  <input
                    required
                    value={subdomain}
                    onChange={(e) => setSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                    className="flex-1 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-primary font-mono text-sm"
                    dir="ltr"
                  />
                  <span className="text-xs text-slate-400 font-bold">.casher.app</span>
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full bg-[#0F4C3A] text-white py-3 rounded-xl text-sm font-black disabled:opacity-60"
              >
                {saving ? "جاري الحفظ..." : "التالي"}
              </button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleStep2} className="space-y-4">
              <h2 className="text-lg font-black text-slate-900">العملة وضريبة القيمة المضافة</h2>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">العملة</label>
                <select
                  value={currency}
                  onChange={(e) => {
                    const code = e.target.value;
                    setCurrency(code);
                    const d = defaultsForCurrency(code);
                    setVatRate(d.vatRate);
                    setVatMode(d.vatMode);
                  }}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-primary"
                >
                  {["SAR", "EGP", "USD", "AED", "KWD", "BHD", "OMR", "QAR"].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">نسبة VAT %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.01}
                    value={vatRate}
                    onChange={(e) => setVatRate(Number(e.target.value))}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">طريقة الاحتساب</label>
                  <select
                    value={vatMode}
                    onChange={(e) => setVatMode(e.target.value as VatMode)}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-primary"
                  >
                    <option value="inclusive">شامل</option>
                    <option value="exclusive">غير شامل</option>
                  </select>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex-1 bg-slate-100 text-slate-700 py-3 rounded-xl text-sm font-bold"
                >
                  رجوع
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 bg-[#0F4C3A] text-white py-3 rounded-xl text-sm font-black disabled:opacity-60"
                >
                  {saving ? "جاري الحفظ..." : "التالي"}
                </button>
              </div>
            </form>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h2 className="text-lg font-black text-slate-900">الفرع والمخزن والخزينة</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                تم إنشاء فرع رئيسي ومخزن وخزينة افتراضية تلقائياً عند فتح حسابك. يمكنك تعديل الأسماء والتفاصيل لاحقاً من لوحة
                التحكم.
              </p>
              <ul className="text-sm space-y-2 bg-slate-50 rounded-2xl p-4 border border-slate-100">
                <li className="flex items-center gap-2 font-bold text-slate-800">
                  <CheckCircle2 className="w-4 h-4 text-[#22C55E]" /> فرع افتراضي جاهز
                </li>
                <li className="flex items-center gap-2 font-bold text-slate-800">
                  <CheckCircle2 className="w-4 h-4 text-[#22C55E]" /> مخزن رئيسي جاهز
                </li>
                <li className="flex items-center gap-2 font-bold text-slate-800">
                  <CheckCircle2 className="w-4 h-4 text-[#22C55E]" /> خزينة نقدية جاهزة
                </li>
              </ul>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="flex-1 bg-slate-100 text-slate-700 py-3 rounded-xl text-sm font-bold"
                >
                  رجوع
                </button>
                <button
                  type="button"
                  onClick={handleStep3Continue}
                  className="flex-1 bg-[#0F4C3A] text-white py-3 rounded-xl text-sm font-black"
                >
                  التالي
                </button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h2 className="text-lg font-black text-slate-900">أضف أول منتج (اختياري)</h2>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم المنتج</label>
                <input
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-primary"
                  placeholder="حليب طازج 1 لتر"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">السعر</label>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={productPrice}
                    onChange={(e) => setProductPrice(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الباركود</label>
                  <input
                    value={productBarcode}
                    onChange={(e) => setProductBarcode(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-primary font-mono"
                    dir="ltr"
                  />
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="sm:flex-1 bg-slate-100 text-slate-700 py-3 rounded-xl text-sm font-bold"
                >
                  رجوع
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => finishOnboarding(false)}
                  className="sm:flex-1 bg-white border border-slate-200 text-slate-800 py-3 rounded-xl text-sm font-bold disabled:opacity-60"
                >
                  تخطي والدخول للوحة
                </button>
                <button
                  type="button"
                  disabled={saving || !productName.trim()}
                  onClick={() => finishOnboarding(true)}
                  className="sm:flex-1 bg-[#0F4C3A] text-white py-3 rounded-xl text-sm font-black disabled:opacity-60"
                >
                  {saving ? "جاري الإنهاء..." : "حفظ المنتج وإنهاء"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
