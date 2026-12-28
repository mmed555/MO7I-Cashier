"use client";

import React, { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  Loader2,
  Package,
  Search,
  ShoppingCart,
  Sparkles,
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
import { OnboardingProgress } from "./OnboardingProgress";
import { OnboardingStep } from "./OnboardingStep";

type OnboardingStatusResponse = {
  completed: boolean;
  store_name: string;
  owner_name?: string;
  subdomain: string;
  business_type?: string | null;
  currency: string;
  vat_rate: number;
  vat_mode: VatMode;
  subscription_status?: string | null;
  subscription_expires_at?: string | null;
  is_demo?: boolean;
  warehouse?: {
    id: number;
    code: string;
    name: string;
    status: string;
  } | null;
  products_count?: number;
  state?: {
    status: "not_started" | "in_progress" | "deferred" | "completed";
    current_step: number;
    deferred: boolean;
    completion_percent: number;
    draft_payload?: Record<string, unknown>;
    welcome_tour_seen?: boolean;
  };
};

type CatalogItem = {
  id: number;
  name: string;
  barcode?: string | null;
  category?: string | null;
  suggested_price?: number | null;
};

const BUSINESS_TYPES = [
  {
    value: "supermarket",
    label: "سوبر ماركت وبقالة",
    hint: "تجهيز سريع للباركود، الوحدات المتعددة، وتنبيهات تواريخ الصلاحية.",
    nextAction: "أضف أصنافك السريعة أو افتح شاشة الكاشير لتجربة مسح الباركود.",
  },
  {
    value: "restaurant",
    label: "مطعم أو كافيه",
    hint: "مناسب للبيع السريع باللمس، تعليق الطلبات، وتصنيفات القائمة.",
    nextAction: "رتّب تصنيفات القائمة وجرّب إنشاء أول طلب سريع في الكاشير.",
  },
  {
    value: "electronics",
    label: "إلكترونيات وهواتف وصيانة",
    hint: "يدعم الضمان، تذاكر الصيانة، والبيع الآجل والعملاء.",
    nextAction: "استكشف لوحة التحكم ثم أضف أصنافك أو تذاكر الصيانة.",
  },
  {
    value: "clothing",
    label: "ملابس وأزياء وأحذية",
    hint: "مثالي لطباعة ملصقات الباركود، العروض والخصومات، والمرتجعات.",
    nextAction: "أضف أصنافك واطبع ملصقات الباركود لبدء البيع المنظّم.",
  },
  {
    value: "pharmacy",
    label: "صيدلية ومستلزمات طبية",
    hint: "يركّز على متابعة تواريخ الصلاحية، النواقص، وسرعة الصرف.",
    nextAction: "استورد الأصناف الأساسية وفعّل تنبيهات النواقص والصلاحية.",
  },
  {
    value: "general",
    label: "تجارة عامة وتجزئة",
    hint: "إعداد متوازن يشمل الكاشير، المخازن، المشتريات، والتقارير المالية.",
    nextAction: "ابدأ الجولة الترحيبية السريعة في لوحة التحكم للتعرف على كل أداة.",
  },
] as const;

const CURRENCY_OPTIONS = [
  { code: "SAR", label: "SAR — الريال السعودي" },
  { code: "EGP", label: "EGP — الجنيه المصري" },
  { code: "AED", label: "AED — الدرهم الإماراتي" },
  { code: "KWD", label: "KWD — الدينار الكويتي" },
  { code: "QAR", label: "QAR — الريال القطري" },
  { code: "BHD", label: "BHD — الدينار البحريني" },
  { code: "OMR", label: "OMR — الريال العماني" },
  { code: "USD", label: "USD — الدولار الأمريكي" },
] as const;

export function OnboardingWizard() {
  const router = useRouter();

  const [step, setStep] = useState<number>(0); // 0 = Welcome, 1..4 = Setup, 5 = Complete
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Store & owner state
  const [ownerName, setOwnerName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [subdomain, setSubdomain] = useState("");
  const [businessType, setBusinessType] = useState("general");
  const [currency, setCurrency] = useState("SAR");
  const [vatRate, setVatRate] = useState<number>(15);
  const [vatMode, setVatMode] = useState<VatMode>("inclusive");
  const [warehouseName, setWarehouseName] = useState("المستودع الرئيسي");
  const [subscriptionStatus, setSubscriptionStatus] = useState<string>("trialing");
  const [trialDaysLeft, setTrialDaysLeft] = useState<number | null>(null);

  // Step 4: Manual product or Quick Catalog import
  const [productMode, setProductMode] = useState<"manual" | "catalog">("manual");
  const [productName, setProductName] = useState("");
  const [productPrice, setProductPrice] = useState("10");
  const [productBarcode, setProductBarcode] = useState("");
  const [catalogQuery, setCatalogQuery] = useState("");
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [importedCount, setImportedCount] = useState(0);
  const [importingId, setImportingId] = useState<number | null>(null);

  const selectedBusinessMeta = useMemo(
    () => BUSINESS_TYPES.find((b) => b.value === businessType) ?? BUSINESS_TYPES[5],
    [businessType],
  );

  const completionPercent = useMemo(() => {
    if (step >= 5) return 100;
    if (step <= 0) return 10;
    return Math.min(95, Math.round((step / 4) * 90));
  }, [step]);

  useEffect(() => {
    let active = true;
    (async () => {
      const token = getStoredToken();
      if (!token) {
        router.replace("/login");
        return;
      }

      const user = getStoredUser<{ user_type?: string; name?: string }>();
      if (user?.user_type === "cashier") {
        router.replace("/admin/pos");
        return;
      }
      if (user?.user_type === "driver" || user?.user_type === "courier") {
        router.replace("/delivery/driver");
        return;
      }
      if (user?.user_type === "super_admin") {
        router.replace("/super-admin");
        return;
      }

      try {
        const res = await fetch(`${API_BASE}/store/onboarding-status`, {
          headers: getAuthHeaders(),
        });
        if (!active) return;
        if (res.status === 401) {
          clearAuthSession();
          router.replace("/login");
          return;
        }
        const data = (await res.json().catch(() => null)) as
          | (OnboardingStatusResponse & { message?: string })
          | null;
        if (!active) return;
        if (!res.ok || !data) {
          setOwnerName(user?.name || "");
          setError(data?.message || "تعذر تحميل حالة الإعداد. يرجى المحاولة مرة أخرى.");
          return;
        }
        if (data.completed) {
          router.replace("/admin");
          return;
        }

        setOwnerName(data.owner_name || user?.name || "");
        setStoreName(data.store_name || "");
        setSubdomain(data.subdomain || "");
        setBusinessType(data.business_type || "general");
        setCurrency(data.currency || "SAR");
        setVatRate(Number.isFinite(Number(data.vat_rate)) ? Number(data.vat_rate) : 15);
        setVatMode(data.vat_mode === "exclusive" ? "exclusive" : "inclusive");
        setWarehouseName(data.warehouse?.name || "المستودع الرئيسي");
        setSubscriptionStatus(data.subscription_status || "trialing");
        if (data.subscription_expires_at) {
          const diff = new Date(data.subscription_expires_at).getTime() - Date.now();
          setTrialDaysLeft(
            !Number.isNaN(diff) && diff > 0 ? Math.ceil(diff / (1000 * 60 * 60 * 24)) : null,
          );
        } else {
          setTrialDaysLeft(null);
        }
        setImportedCount(data.products_count ?? 0);

        // Resume from exact saved step in PostgreSQL
        const savedStep = Number(data.state?.current_step ?? 0);
        if (savedStep >= 1 && savedStep <= 4) {
          setStep(savedStep);
        } else {
          setStep(0);
        }

        const draft = data.state?.draft_payload;
        if (draft && typeof draft === "object") {
          if (typeof draft.product_name === "string") setProductName(draft.product_name);
          if (typeof draft.product_price === "string") setProductPrice(draft.product_price);
          if (typeof draft.product_barcode === "string") setProductBarcode(draft.product_barcode);
        }
      } catch {
        if (active) setError("تعذر تحميل حالة الإعداد. يرجى المحاولة مرة أخرى.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [router]);

  const patchOnboarding = async (payload: Record<string, unknown>) => {
    const res = await fetch(`${API_BASE}/store/onboarding`, {
      method: "PATCH",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      if (data?.errors && typeof data.errors === "object") {
        const mapped: Record<string, string> = {};
        for (const [k, msgs] of Object.entries(data.errors as Record<string, string[]>)) {
          if (Array.isArray(msgs) && msgs[0]) mapped[k] = msgs[0];
        }
        setFieldErrors(mapped);
      }
      const firstError =
        data?.errors && typeof data.errors === "object"
          ? Object.values(data.errors as Record<string, string[]>).flat()[0]
          : null;
      throw new Error(firstError || data?.message || "تعذر حفظ خطوة الإعداد.");
    }
    setFieldErrors({});
    return data as OnboardingStatusResponse;
  };

  const handleStartFromWelcome = async () => {
    setSaving(true);
    setError(null);
    try {
      await patchOnboarding({ current_step: 1, resume: true });
      setStep(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطأ غير متوقع");
    } finally {
      setSaving(false);
    }
  };

  const handleDeferOnboarding = async () => {
    setSaving(true);
    setError(null);
    try {
      await patchOnboarding({ defer: true, current_step: Math.max(1, step) });
      router.replace("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تأجيل الإعداد.");
    } finally {
      setSaving(false);
    }
  };

  const handleStep1 = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const nextErrors: Record<string, string> = {};
    if (storeName.trim().length < 2) {
      nextErrors.store_name = "اسم المتجر يجب أن يكون حرفين على الأقل.";
    }
    const cleanSub = subdomain.trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSub)) {
      nextErrors.subdomain = "استخدم حروفاً إنجليزية صغيرة وأرقاماً وشرطة فقط.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      await patchOnboarding({
        store_name: storeName.trim(),
        subdomain: cleanSub,
        business_type: businessType,
        current_step: 2,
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
    setError(null);
    if (Number.isNaN(vatRate) || vatRate < 0 || vatRate > 100) {
      setFieldErrors({ vat_rate: "نسبة الضريبة يجب أن تكون بين 0 و 100." });
      return;
    }

    setSaving(true);
    try {
      await patchOnboarding({
        currency,
        vat_rate: vatRate,
        vat_mode: vatMode,
        current_step: 3,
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

  const handleStep3 = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (warehouseName.trim().length < 2) {
      setFieldErrors({ warehouse_name: "اسم المخزن يجب أن يكون حرفين على الأقل." });
      return;
    }

    setSaving(true);
    try {
      await patchOnboarding({
        warehouse_name: warehouseName.trim(),
        current_step: 4,
      });
      setStep(4);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطأ غير متوقع");
    } finally {
      setSaving(false);
    }
  };

  const searchGlobalCatalog = useCallback(async (query: string) => {
    setCatalogLoading(true);
    try {
      const qs = new URLSearchParams({ q: query.trim(), per_page: "6" }).toString();
      const res = await fetch(`${API_BASE}/catalog/search?${qs}`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      const list = Array.isArray(json?.data?.data)
        ? json.data.data
        : Array.isArray(json?.data)
          ? json.data
          : [];
      setCatalogItems(list as CatalogItem[]);
    } catch {
      setCatalogItems([]);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    if (step !== 4 || productMode !== "catalog" || catalogItems.length > 0) return;
    let active = true;
    (async () => {
      try {
        const qs = new URLSearchParams({ q: "", per_page: "6" }).toString();
        const res = await fetch(`${API_BASE}/catalog/search?${qs}`, {
          headers: getAuthHeaders(),
        });
        const json = await res.json().catch(() => null);
        if (!active) return;
        const list = Array.isArray(json?.data?.data)
          ? json.data.data
          : Array.isArray(json?.data)
            ? json.data
            : [];
        setCatalogItems(list as CatalogItem[]);
      } catch {
        if (active) setCatalogItems([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [step, productMode, catalogItems.length]);

  const handleImportCatalogItem = async (item: CatalogItem) => {
    setImportingId(item.id);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/catalog/import`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          catalog_product_id: item.id,
          selling_price: item.suggested_price || 10,
          stock_quantity: 10,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.message || "تعذر استيراد الصنف من الكتالوج.");
      }
      setImportedCount((c) => c + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر استيراد الصنف.");
    } finally {
      setImportingId(null);
    }
  };

  const finishOnboarding = async (createManualProduct: boolean) => {
    setSaving(true);
    setError(null);
    try {
      if (createManualProduct && productName.trim()) {
        const price = Number(productPrice) || 0;
        const res = await fetch(`${API_BASE}/products`, {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            name: productName.trim(),
            barcode: productBarcode.trim() || undefined,
            price,
            selling_price: price,
            purchase_price: Math.max(0, Number((price * 0.7).toFixed(2))),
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
        setImportedCount((c) => c + 1);
      }

      const updated = await patchOnboarding({
        complete: true,
        current_step: 5,
        draft_payload: {
          product_name: productName.trim() || null,
        },
      });
      if (updated?.subscription_status) {
        setSubscriptionStatus(updated.subscription_status);
      }
      setStep(5);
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

  const shellHeader =
    step === 0
      ? {
          eyebrow: "مرحباً بك في مقترن كاشير",
          title: ownerName ? `أهلاً بك يا ${ownerName}` : "أهلاً بك في مقترن كاشير",
          subtitle: `نجهّز متجر «${storeName || "متجرك الجديد"}» في أقل من دقيقتين لتبدأ البيع بثقة.`,
        }
      : step === 5
        ? {
            eyebrow: "جاهز للانطلاق",
            title: "متجرك جاهز للعمل الآن!",
            subtitle: `تم تفعيل إعدادات «${storeName}» وحفظها بنجاح.`,
          }
        : {
            eyebrow: `الخطوة ${step} من 4`,
            title: "تجهيز متجرك خطوة بخطوة",
            subtitle: "يتم حفظ تقدمك تلقائياً بعد كل خطوة ويمكنك الرجوع أو الاستكمال لاحقاً.",
          };

  return (
    <AuthShell
      eyebrow={shellHeader.eyebrow}
      title={shellHeader.title}
      subtitle={shellHeader.subtitle}
      className="pb-20 sm:pb-0"
    >
      <OnboardingProgress
        currentStep={step}
        completionPercent={completionPercent}
        onSelectStep={(targetStep) => {
          setError(null);
          setStep(targetStep);
        }}
      />

      <FieldError message={error} />

      <AnimatePresence mode="wait">
        {/* PHASE 1: Welcome Step */}
        {step === 0 && (
          <OnboardingStep stepKey="welcome">
            <div className="rounded-2xl border border-[#0F4C3A]/15 bg-[#ECFDF5]/60 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-black text-[#0F4C3A]">
                <Sparkles className="size-4 text-[#16A34A]" />
                <span>ما الذي ستنجزه خلال دقيقتين؟</span>
              </div>
              <ul className="space-y-2 text-xs text-[#1F2937]">
                {[
                  "ضبط هوية المتجر ونوع النشاط ورابط المتجر الإلكتروني.",
                  "تأكيد عملة الفواتير ونسبة ضريبة القيمة المضافة بدقة.",
                  "تجهيز المخزن الرئيسي وتسميته حسب متجرك.",
                  "إضافة أول صنف (أو استيراده من الكتالوج) لتجربة البيع فوراً.",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2 font-semibold">
                    <CheckCircle2 className="size-4 text-[#16A34A] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <Button
                type="button"
                disabled={saving}
                onClick={handleStartFromWelcome}
                className="w-full h-12 rounded-lg font-black bg-[#0F4C3A] hover:bg-[#0A3A2C]"
              >
                {saving ? <Loader2 className="size-4 animate-spin" /> : <Store className="size-4" />}
                <span>ابدأ الإعداد الآن</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={handleDeferOnboarding}
                className="w-full h-11 rounded-lg font-bold text-[#334155]"
              >
                <Clock className="size-4" />
                <span>استكمال الإعداد لاحقاً والدخول للوحة التحكم</span>
              </Button>
            </div>
          </OnboardingStep>
        )}

        {/* PHASE 2 · STEP 1: Store Identity & Business Type */}
        {step === 1 && (
          <OnboardingStep
            stepKey="step-1"
            title="هوية المتجر ونوع النشاط"
            description="تظهر هذه البيانات على فواتيرك وتساعد النظام على تكييف التجربة لنشاطك."
          >
            <form onSubmit={handleStep1} className="space-y-4">
              <div>
                <FieldLabel htmlFor="storeName" hint="مطلوب">
                  اسم المتجر
                </FieldLabel>
                <Input
                  id="storeName"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className={cn("h-11 rounded-lg", fieldErrors.store_name && "border-rose-400")}
                />
                {fieldErrors.store_name && (
                  <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.store_name}</p>
                )}
              </div>

              <div>
                <FieldLabel htmlFor="businessType" hint="مطلوب">
                  نوع النشاط التجاري
                </FieldLabel>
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
                <p className="mt-1.5 text-[11px] text-[#0F4C3A] bg-[#ECFDF5] border border-[#BBF7D0]/80 rounded-lg px-2.5 py-1.5 font-semibold">
                  {selectedBusinessMeta.hint}
                </p>
              </div>

              <div>
                <FieldLabel htmlFor="subdomain" hint="مطلوب">
                  رابط المتجر (النطاق الفرعي)
                </FieldLabel>
                <div className="flex items-center gap-2" dir="ltr">
                  <Input
                    id="subdomain"
                    required
                    value={subdomain}
                    placeholder="alnoor-market"
                    onChange={(e) =>
                      setSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
                    }
                    className={cn(
                      "h-11 min-w-0 flex-1 rounded-lg font-mono text-base sm:text-sm",
                      fieldErrors.subdomain && "border-rose-400",
                    )}
                    dir="ltr"
                  />
                  <span className="text-xs font-bold text-slate-500 shrink-0" dir="ltr">
                    .{PLATFORM_ROOT_DOMAIN}
                  </span>
                </div>
                {fieldErrors.subdomain && (
                  <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.subdomain}</p>
                )}
                <p className="mt-1.5 text-[11px] font-semibold text-slate-600 break-all">
                  معاينة الرابط:{" "}
                  <span dir="ltr" className="font-mono font-bold text-[#0F4C3A]">
                    {buildStorefrontSubdomainUrl(subdomain)}
                  </span>
                </p>
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleDeferOnboarding}
                  disabled={saving}
                  className="h-12 px-3 rounded-lg font-bold text-slate-600"
                >
                  لاحقاً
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
          </OnboardingStep>
        )}

        {/* PHASE 2 · STEP 2: Currency & VAT */}
        {step === 2 && (
          <OnboardingStep
            stepKey="step-2"
            title="العملة وضريبة القيمة المضافة"
            description="تُطبّق هذه القيم تلقائياً على شاشة الكاشير والفواتير والتقارير."
          >
            <form onSubmit={handleStep2} className="space-y-4">
              <div>
                <FieldLabel htmlFor="currency" hint="مطلوب">
                  عملة المتجر
                </FieldLabel>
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
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </AuthSelect>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel htmlFor="vatRate" hint="مطلوب">
                    نسبة الضريبة %
                  </FieldLabel>
                  <Input
                    id="vatRate"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    step={0.01}
                    value={vatRate}
                    onChange={(e) => setVatRate(Number(e.target.value))}
                    className={cn("h-11 rounded-lg", fieldErrors.vat_rate && "border-rose-400")}
                  />
                  {fieldErrors.vat_rate && (
                    <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.vat_rate}</p>
                  )}
                </div>
                <div>
                  <FieldLabel htmlFor="vatMode" hint="مطلوب">
                    نمط الضريبة
                  </FieldLabel>
                  <AuthSelect
                    id="vatMode"
                    value={vatMode}
                    onChange={(e) => setVatMode(e.target.value as VatMode)}
                  >
                    <option value="inclusive">شامل الضريبة</option>
                    <option value="exclusive">غير شامل (تُضاف للفاتورة)</option>
                  </AuthSelect>
                </div>
              </div>

              <p className="text-[11px] text-[#334155] bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                {vatMode === "inclusive"
                  ? `الأسعار التي تدخلها للأصناف تتضمن بالفعل ${vatRate}% ضريبة قيمة مضافة.`
                  : `سيضيف النظام ${vatRate}% ضريبة فوق سعر الصنف عند إصدار الفاتورة.`}
              </p>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setStep(1)}
                  className="h-12 px-4 rounded-lg font-bold"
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
          </OnboardingStep>
        )}

        {/* PHASE 2 · STEP 3: Default Warehouse */}
        {step === 3 && (
          <OnboardingStep
            stepKey="step-3"
            title="تهيئة المخزن الافتراضي"
            description="أنشأنا لك البنية التشغيلية الأساسية، ويمكنك تخصيص اسم مخزنك الرئيسي الآن."
          >
            <form onSubmit={handleStep3} className="space-y-4">
              <div>
                <FieldLabel htmlFor="warehouseName" hint="مطلوب">
                  اسم المخزن الرئيسي
                </FieldLabel>
                <Input
                  id="warehouseName"
                  required
                  value={warehouseName}
                  onChange={(e) => setWarehouseName(e.target.value)}
                  placeholder="مثلاً: المستودع الرئيسي - الفرع الأول"
                  className={cn("h-11 rounded-lg", fieldErrors.warehouse_name && "border-rose-400")}
                />
                {fieldErrors.warehouse_name && (
                  <p className="mt-1 text-xs font-semibold text-rose-600">
                    {fieldErrors.warehouse_name}
                  </p>
                )}
              </div>

              <ul className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                {[
                  "فرع رئيسي مفعّل وجاهز للعمل",
                  `مخزن نشط مرتبط بالفرع: ${warehouseName || "المستودع الرئيسي"}`,
                  `خزينة نقدية جاهزة بعملة ${currency}`,
                ].map((line) => (
                  <li key={line} className="flex items-center gap-2 text-xs font-bold text-[#1F2937]">
                    <CheckCircle2 className="size-4 text-[#16A34A] shrink-0" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setStep(2)}
                  className="h-12 px-4 rounded-lg font-bold"
                >
                  رجوع
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="flex-1 h-12 rounded-lg font-black bg-[#0F4C3A] hover:bg-[#0A3A2C]"
                >
                  {saving ? <Loader2 className="size-4 animate-spin" /> : <Warehouse className="size-4" />}
                  <span>{saving ? "جاري الحفظ..." : "تأكيد المخزن والمتابعة"}</span>
                </Button>
              </div>
            </form>
          </OnboardingStep>
        )}

        {/* PHASE 2 · STEP 4: First Product (Manual or Quick Catalog Import — Skippable) */}
        {step === 4 && (
          <OnboardingStep
            stepKey="step-4"
            title="أضف أول صنف لتجربة البيع (اختياري)"
            description="أضف صنفاً يدوياً أو استورده بضغطة من الكتالوج المعتمد، أو تخطَّ هذه الخطوة."
          >
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => setProductMode("manual")}
                className={cn(
                  "h-9 rounded-lg text-xs font-extrabold transition-colors cursor-pointer",
                  productMode === "manual"
                    ? "bg-[#0F4C3A] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                إضافة يدوية سريعة
              </button>
              <button
                type="button"
                onClick={() => setProductMode("catalog")}
                className={cn(
                  "h-9 rounded-lg text-xs font-extrabold transition-colors cursor-pointer",
                  productMode === "catalog"
                    ? "bg-[#0F4C3A] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                استيراد من الكتالوج
              </button>
            </div>

            {productMode === "manual" ? (
              <div className="space-y-3">
                <div>
                  <FieldLabel htmlFor="productName" hint="اختياري">
                    اسم الصنف
                  </FieldLabel>
                  <Input
                    id="productName"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="مثلاً: حليب طازج 1 لتر"
                    className="h-11 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel htmlFor="productPrice">سعر البيع ({currency})</FieldLabel>
                    <Input
                      id="productPrice"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step={0.01}
                      value={productPrice}
                      onChange={(e) => setProductPrice(e.target.value)}
                      className="h-11 rounded-lg"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="productBarcode" hint="اختياري">
                      الباركود
                    </FieldLabel>
                    <Input
                      id="productBarcode"
                      value={productBarcode}
                      onChange={(e) => setProductBarcode(e.target.value)}
                      className="h-11 rounded-lg font-mono"
                      dir="ltr"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="size-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
                    <Input
                      value={catalogQuery}
                      onChange={(e) => setCatalogQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void searchGlobalCatalog(catalogQuery);
                        }
                      }}
                      placeholder="ابحث في الكتالوج العام..."
                      className="h-10 ps-9 rounded-lg text-base sm:text-xs"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void searchGlobalCatalog(catalogQuery)}
                    className="h-10 px-3 text-xs font-bold"
                  >
                    بحث
                  </Button>
                </div>

                <div className="max-h-44 overflow-y-auto space-y-1.5 rounded-xl border border-slate-200 p-2 bg-slate-50/70">
                  {catalogLoading ? (
                    <div className="py-6 flex justify-center">
                      <Loader2 className="size-5 animate-spin text-[#0F4C3A]" />
                    </div>
                  ) : catalogItems.length === 0 ? (
                    <p className="py-5 text-center text-xs text-slate-500">
                      لا توجد نتائج حالياً في الكتالوج، يمكنك الإضافة يدوياً أو التخطي.
                    </p>
                  ) : (
                    catalogItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200/80 px-2.5 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1F2937] truncate">{item.name}</div>
                          {item.barcode && (
                            <div className="text-[10px] font-mono text-slate-400" dir="ltr">
                              {item.barcode}
                            </div>
                          )}
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          disabled={importingId === item.id}
                          onClick={() => void handleImportCatalogItem(item)}
                          className="h-8 px-2.5 text-[11px] font-bold bg-[#0F4C3A] hover:bg-[#0A3A2C]"
                        >
                          {importingId === item.id ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Download className="size-3" />
                          )}
                          <span>استيراد</span>
                        </Button>
                      </div>
                    ))
                  )}
                </div>

                {importedCount > 0 && (
                  <p className="text-xs font-bold text-[#16A34A]">
                    تم تجهيز {importedCount} صنف في متجرك بنجاح.
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1">
              {productMode === "manual" ? (
                <Button
                  type="button"
                  disabled={saving || !productName.trim()}
                  onClick={() => finishOnboarding(true)}
                  className="w-full h-12 rounded-lg font-black bg-[#0F4C3A] hover:bg-[#0A3A2C]"
                >
                  {saving ? <Loader2 className="size-4 animate-spin" /> : <Package className="size-4" />}
                  <span>{saving ? "جاري الإنهاء..." : "حفظ الصنف وإتمام الإعداد"}</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  disabled={saving}
                  onClick={() => finishOnboarding(false)}
                  className="w-full h-12 rounded-lg font-black bg-[#0F4C3A] hover:bg-[#0A3A2C]"
                >
                  {saving ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                  <span>{saving ? "جاري الإنهاء..." : "إتمام الإعداد الآن"}</span>
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => finishOnboarding(false)}
                className="w-full h-11 rounded-lg font-bold"
              >
                تخطي إضافة الصنف وإتمام الإعداد
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStep(3)}
                className="w-full h-9 rounded-lg font-bold text-slate-600"
              >
                رجوع للخطوة السابقة
              </Button>
            </div>
          </OnboardingStep>
        )}

        {/* PHASE 3: Completion Step */}
        {step === 5 && (
          <OnboardingStep stepKey="step-complete">
            <div className="rounded-2xl border border-[#BBF7D0] bg-[#ECFDF5] p-4 space-y-2">
              <div className="flex items-center gap-2 text-[#0F4C3A] font-black text-sm">
                <CheckCircle2 className="size-5 text-[#16A34A]" />
                <span>تم تجهيز «{storeName}» بنجاح</span>
              </div>
              <p className="text-xs text-[#334155] leading-relaxed">
                حالة الحساب:{" "}
                <strong className="text-[#0F4C3A]">
                  {subscriptionStatus === "trialing"
                    ? trialDaysLeft
                      ? `فترة تجريبية نشطة (${trialDaysLeft} يوماً متبقية)`
                      : "فترة تجريبية نشطة"
                    : "حساب مفعّل"}
                </strong>
                {" · "}العملة: <strong>{currency}</strong>
                {" · "}الضريبة: <strong>{vatRate}%</strong>
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-1.5">
              <div className="text-[11px] font-black text-[#16A34A]">
                الخطوة التالية المقترحة لنشاطك ({selectedBusinessMeta.label})
              </div>
              <p className="text-xs font-semibold text-[#1F2937] leading-relaxed">
                {selectedBusinessMeta.nextAction}
              </p>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <Button
                type="button"
                onClick={() => router.replace("/admin?startTour=admin_dashboard")}
                className="w-full h-12 rounded-lg font-black bg-[#0F4C3A] hover:bg-[#0A3A2C]"
              >
                <Compass className="size-4 text-[#F6C667]" />
                <span>دخول لوحة التحكم وبدء الجولة الترحيبية</span>
                <ArrowLeft className="size-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => router.replace("/admin/pos?startTour=admin_pos")}
                className="w-full h-11 rounded-lg font-bold border-[#0F4C3A]/30 text-[#0F4C3A]"
              >
                <ShoppingCart className="size-4" />
                <span>فتح شاشة الكاشير (POS) مباشرة</span>
              </Button>
            </div>
          </OnboardingStep>
        )}
      </AnimatePresence>

      <PageGuideFloatingTrigger label="دليل البداية والصفحة" initialTab="quickstart" />
    </AuthShell>
  );
}
