"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  CheckCircle2,
  Coins,
  Loader2,
  Package,
  Store,
  Warehouse,
} from "lucide-react";
import { AuthSelect, AuthShell, FieldError, FieldLabel } from "@/components/auth/AuthShell";
import { PageGuideFloatingTrigger } from "@/components/PageGuideModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  API_BASE,
  clearAuthSession,
  getAuthHeaders,
  getStoredToken,
  getStoredUser,
} from "@/lib/api";
import {
  cacheStoreCurrency,
  cacheStoreVat,
  defaultsForCurrency,
  type VatMode,
} from "@/lib/store-currency";
import {
  PLATFORM_ROOT_DOMAIN,
  buildStorefrontSubdomainUrl,
} from "@/lib/round7-helpers";
import { cn } from "@/lib/utils";

type OnboardingStatus = {
  completed: boolean;
  store_name: string;
  subdomain: string;
  business_type?: string | null;
  currency: string;
  vat_rate: number;
  vat_mode: VatMode;
};

const BUSINESS_TYPES = [
  { value: "supermarket", label: "سوبر ماركت وبقالة" },
  { value: "restaurant", label: "مطعم أو كافيه" },
  { value: "electronics", label: "إلكترونيات وهواتف وصيانة" },
  { value: "clothing", label: "ملابس وأزياء وأحذية" },
  { value: "pharmacy", label: "صيدلية ومستلزمات طبية" },
  { value: "general", label: "تجارة عامة وتجزئة" },
] as const;

const STEPS = [
  { id: 1, title: "المتجر", icon: Store },
  { id: 2, title: "الضريبة", icon: Coins },
  { id: 3, title: "المخزن", icon: Warehouse },
  { id: 4, title: "منتج", icon: Package },
] as const;

export default function OnboardingPage() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [storeName, setStoreName] = useState("");
  const [subdomain, setSubdomain] = useState("");
  const [businessType, setBusinessType] = useState("general");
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
      setBusinessType(data.business_type || "general");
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
        store_name: storeName.trim(),
        subdomain: subdomain.trim().toLowerCase(),
        business_type: businessType,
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
      cacheStoreCurrency(currency);
      cacheStoreVat(vatRate, vatMode);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطأ غير متوقع");
    } finally {
      setSaving(false);
    }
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
        <Loader2 className="size-8 animate-spin text-[#0F4C3A]" />
      </div>
    );
  }

  return (
    <AuthShell
      eyebrow={`الخطوة ${step} من ${STEPS.length}`}
      title="تجهيز حساب متجرك"
      subtitle="أربع خطوات قصيرة. يمكنك تخطي إضافة المنتج والدخول للوحة مباشرة."
    >
      {/* Progress */}
      <ol className="mb-5 grid grid-cols-4 gap-2" aria-label="خطوات الإعداد">
        {STEPS.map((s) => {
          const Icon = s.icon;
          const active = step === s.id;
          const done = step > s.id;
          return (
            <li key={s.id} className="min-w-0">
              <div
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-xl border px-1 py-2.5 text-center transition-colors",
                  active && "border-[#0F4C3A] bg-[#0F4C3A] text-white",
                  done && !active && "border-[#BBF7D0] bg-[#ECFDF5] text-[#0A3A2C]",
                  !active && !done && "border-slate-200 bg-slate-50 text-slate-400"
                )}
              >
                {done ? <CheckCircle2 className="size-4" /> : <Icon className="size-4" />}
                <span className="text-[10px] font-bold truncate w-full px-0.5">{s.title}</span>
              </div>
            </li>
          );
        })}
      </ol>

      <FieldError message={error} />

      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
          {step === 1 && (
            <form onSubmit={handleStep1} className="space-y-4">
              <div>
                <FieldLabel htmlFor="storeName">اسم المتجر</FieldLabel>
                <Input
                  id="storeName"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="h-11 rounded-lg"
                />
              </div>
              <div>
                <FieldLabel htmlFor="businessType">نوع النشاط التجاري</FieldLabel>
                <AuthSelect
                  id="businessType"
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                >
                  {BUSINESS_TYPES.map((bt) => (
                    <option key={bt.value} value={bt.value}>
                      {bt.label}
                    </option>
                  ))}
                </AuthSelect>
              </div>
              <div>
                <FieldLabel htmlFor="subdomain" hint="اختياري التعديل">
                  رابط المتجر (النطاق الفرعي)
                </FieldLabel>
                <div className="flex items-center gap-2">
                  <Input
                    id="subdomain"
                    required
                    value={subdomain}
                    placeholder="alnoor-market"
                    onChange={(e) =>
                      setSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
                    }
                    className="h-11 rounded-lg font-mono text-sm"
                    dir="ltr"
                  />
                  <span className="text-xs font-bold text-slate-400 shrink-0" dir="ltr">
                    .{PLATFORM_ROOT_DOMAIN}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  اختر اسماً إنجليزياً قصيراً ومقروءاً لرابط متجرك (حروف إنجليزية وأرقام وشرطة فقط).
                </p>
                <p className="mt-1 text-[11px] font-semibold text-slate-600">
                  سيكون رابط متجرك:{" "}
                  <span dir="ltr" className="font-mono font-bold text-[#0F4C3A]">
                    {buildStorefrontSubdomainUrl(subdomain)}
                  </span>
                </p>
              </div>
              <Button
                type="submit"
                disabled={saving}
                className="w-full h-12 rounded-lg font-black bg-[#0F4C3A] hover:bg-[#0A3A2C]"
              >
                {saving ? <Loader2 className="size-4 animate-spin" /> : null}
                <span>{saving ? "جاري الحفظ..." : "حفظ والمتابعة"}</span>
              </Button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleStep2} className="space-y-4">
              <div>
                <FieldLabel htmlFor="currency">العملة</FieldLabel>
                <AuthSelect
                  id="currency"
                  value={currency}
                  onChange={(e) => {
                    const code = e.target.value;
                    setCurrency(code);
                    const d = defaultsForCurrency(code);
                    setVatRate(d.vatRate);
                    setVatMode(d.vatMode);
                  }}
                >
                  {["SAR", "EGP", "USD", "AED", "KWD", "BHD", "OMR", "QAR"].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </AuthSelect>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel htmlFor="vatRate">نسبة الضريبة %</FieldLabel>
                  <Input
                    id="vatRate"
                    type="number"
                    min={0}
                    max={100}
                    step={0.01}
                    value={vatRate}
                    onChange={(e) => setVatRate(Number(e.target.value))}
                    className="h-11 rounded-lg"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="vatMode">طريقة الاحتساب</FieldLabel>
                  <AuthSelect
                    id="vatMode"
                    value={vatMode}
                    onChange={(e) => setVatMode(e.target.value as VatMode)}
                  >
                    <option value="inclusive">شامل الضريبة</option>
                    <option value="exclusive">غير شامل</option>
                  </AuthSelect>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setStep(1)}
                  className="flex-1 h-12 rounded-lg font-bold"
                >
                  رجوع
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="flex-1 h-12 rounded-lg font-black bg-[#0F4C3A] hover:bg-[#0A3A2C]"
                >
                  {saving ? <Loader2 className="size-4 animate-spin" /> : null}
                  <span>{saving ? "جاري الحفظ..." : "حفظ والمتابعة"}</span>
                </Button>
              </div>
            </form>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <p className="text-sm text-[#334155] leading-relaxed">
                أنشأنا لك البنية التشغيلية الافتراضية الجاهزة للبدء الفوري، ويمكنك تعديل أسمائها لاحقاً من الإعدادات:
              </p>
              <ul className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                {[
                  "فرع رئيسي جاهز للعمل",
                  "مخزن رئيسي مرتبط بالفرع",
                  "خزينة نقدية لنقطة البيع",
                ].map((line) => (
                  <li key={line} className="flex items-center gap-2 text-sm font-bold text-[#1F2937]">
                    <CheckCircle2 className="size-4 text-[#16A34A] shrink-0" />
                    {line}
                  </li>
                ))}
              </ul>
              <div className="flex gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setStep(2)}
                  className="flex-1 h-11 rounded-lg font-bold"
                >
                  رجوع
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep(4);
                  }}
                  className="flex-1 h-11 rounded-lg font-black bg-[#0F4C3A] hover:bg-[#0A3A2C]"
                >
                  متابعة
                </Button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <p className="text-sm text-[#334155]">أضف منتجاً واحداً للتجربة، أو تخطَّ وادخل للوحة مباشرة.</p>
              <div>
                <FieldLabel htmlFor="productName" hint="اختياري">
                  اسم المنتج
                </FieldLabel>
                <Input
                  id="productName"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="حليب طازج 1 لتر"
                  className="h-11 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel htmlFor="productPrice">السعر</FieldLabel>
                  <Input
                    id="productPrice"
                    type="number"
                    min={0}
                    step={0.01}
                    value={productPrice}
                    onChange={(e) => setProductPrice(e.target.value)}
                    className="h-11 rounded-lg"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="productBarcode">الباركود</FieldLabel>
                  <Input
                    id="productBarcode"
                    value={productBarcode}
                    onChange={(e) => setProductBarcode(e.target.value)}
                    className="h-11 rounded-lg font-mono"
                    dir="ltr"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  disabled={saving || !productName.trim()}
                  onClick={() => finishOnboarding(true)}
                  className="w-full h-12 rounded-lg font-black bg-[#0F4C3A] hover:bg-[#0A3A2C]"
                >
                  {saving ? <Loader2 className="size-4 animate-spin" /> : null}
                  <span>{saving ? "جاري الإنهاء..." : "حفظ المنتج ودخول اللوحة"}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => finishOnboarding(false)}
                  className="w-full h-12 rounded-lg font-bold"
                >
                  تخطي ودخول اللوحة
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setStep(3)}
                  className="w-full h-10 rounded-lg font-bold text-slate-600"
                >
                  رجوع
                </Button>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
      <PageGuideFloatingTrigger label="دليل البداية والصفحة" initialTab="quickstart" />
    </AuthShell>
  );
}
