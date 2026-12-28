"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Building,
  Coins,
  Globe,
  ExternalLink,
  Palette,
  Phone,
  Share2,
  ScrollText,
  Printer,
  Sparkles,
  Save,
  CheckCircle2,
  FileText,
  ArrowLeft,
  Info,
  Hash,
  MapPin,
  Clock,
  Image as ImageIcon,
} from "lucide-react";
import { API_BASE, getAuthHeaders, getStoredUser } from "@/lib/api";
import {
  cacheStoreCurrency,
  cacheStoreVat,
  currencySymbol,
  defaultsForCurrency,
  useStoreCurrency,
  type VatMode,
} from "@/lib/store-currency";
import {
  buildStorefrontPreviewPath,
  buildStorefrontSubdomainUrl,
} from "@/lib/round7-helpers";
import { ImageUploadSlot } from "@/components/settings/ImageUploadSlot";
import {
  createEmptyStoreProfile,
  normalizeStoreProfile,
  type ExtendedStoreSettings,
  type InvoiceQrMode,
  type MediaSearchQuota,
  type StoreLogos,
  type StoreProfile,
  type StoreSocialLinks,
} from "@/lib/store-settings-types";

const CURRENCY_OPTIONS = ["SAR", "EGP", "USD", "AED", "KWD", "BHD", "OMR", "QAR"];
const PRINTER_STORAGE_KEY = "casher_pos_printer_settings";

const BUSINESS_TYPE_OPTIONS = [
  { value: "", label: "اختر نوع النشاط (اختياري)" },
  { value: "grocery", label: "بقالة وسوبرماركت" },
  { value: "restaurant", label: "مطعم أو مقهى" },
  { value: "pharmacy", label: "صيدلية ومستلزمات طبية" },
  { value: "electronics", label: "إلكترونيات واتصالات" },
  { value: "clothing", label: "ملابس وأزياء" },
  { value: "cosmetics", label: "عطور وتجميل" },
  { value: "services", label: "خدمات وصيانة" },
  { value: "wholesale", label: "تجارة جملة وتوزيع" },
  { value: "other", label: "نشاط تجاري آخر" },
];

type SettingsTabId = "basic" | "branding" | "contact" | "policies" | "printing";

const TABS: Array<{
  id: SettingsTabId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "basic",
    label: "البيانات الأساسية والضريبة",
    shortLabel: "الأساسية والضريبة",
    icon: Building,
  },
  {
    id: "branding",
    label: "الشعارات والهوية والختم",
    shortLabel: "الشعارات والختم",
    icon: Palette,
  },
  {
    id: "contact",
    label: "التواصل والفروع والسوشيال",
    shortLabel: "التواصل والسوشيال",
    icon: Phone,
  },
  {
    id: "policies",
    label: "السياسات والشروط",
    shortLabel: "السياسات والشروط",
    icon: ScrollText,
  },
  {
    id: "printing",
    label: "الطباعة والذكاء الاصطناعي",
    shortLabel: "الطباعة والذكاء",
    icon: Printer,
  },
];

const QR_MODE_OPTIONS: Array<{
  value: InvoiceQrMode;
  label: string;
  desc: string;
}> = [
  {
    value: "auto",
    label: "تلقائي (موصى به)",
    desc: "رمز ZATCA عند توفر الرقم الضريبي، أو رابط الفاتورة العام تلقائياً.",
  },
  {
    value: "zatca_tlv",
    label: "رمز هيئة الزكاة والضريبة (ZATCA TLV)",
    desc: "تضمين بيانات البائع والضريبة والإجمالي بصيغة TLV المعتمدة.",
  },
  {
    value: "public_url",
    label: "رابط التحقق العام للفاتورة",
    desc: "رمز QR يفتح نسخة الفاتورة الإلكترونية مباشرة للعميل.",
  },
  {
    value: "none",
    label: "بدون رمز QR",
    desc: "إخفاء رمز الاستجابة السريعة من الفواتير بشكل افتراضي.",
  },
];

const SOCIAL_FIELDS: Array<{
  key: keyof StoreSocialLinks;
  label: string;
  placeholder: string;
}> = [
  {
    key: "instagram",
    label: "إنستغرام (Instagram)",
    placeholder: "https://instagram.com/yourstore",
  },
  {
    key: "tiktok",
    label: "تيك توك (TikTok)",
    placeholder: "https://tiktok.com/@yourstore",
  },
  {
    key: "x",
    label: "إكس / تويتر (X)",
    placeholder: "https://x.com/yourstore",
  },
  {
    key: "facebook",
    label: "فيسبوك (Facebook)",
    placeholder: "https://facebook.com/yourstore",
  },
  {
    key: "snapchat",
    label: "سناب شات (Snapchat)",
    placeholder: "https://snapchat.com/add/yourstore",
  },
  {
    key: "youtube",
    label: "يوتيوب (YouTube)",
    placeholder: "https://youtube.com/@yourstore",
  },
];

function cleanOptional(value?: string | null): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

const INPUT_CLASS =
  "w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary focus:bg-white transition-colors text-foreground";

const TEXTAREA_CLASS =
  "w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-medium leading-6 outline-none focus:border-primary focus:bg-white transition-colors text-foreground resize-y";

export default function StoreSettingsPage() {
  const { currencyCode, vatRate, vatMode, refresh } = useStoreCurrency();
  const [activeTab, setActiveTab] = useState<SettingsTabId>("basic");

  const [selectedCurrency, setSelectedCurrency] = useState("SAR");
  const [selectedVatRate, setSelectedVatRate] = useState(15);
  const [selectedVatMode, setSelectedVatMode] = useState<VatMode>("inclusive");
  const [storeSlug, setStoreSlug] = useState(() => {
    const t = getStoredUser()?.tenant as
      | { slug?: string | null; subdomain?: string | null }
      | undefined;
    return t?.slug || t?.subdomain || "";
  });

  const [storeName, setStoreName] = useState(
    () =>
      (getStoredUser()?.tenant as { name?: string } | undefined)?.name ?? "",
  );
  const [businessType, setBusinessType] = useState("");
  const [taxNumber, setTaxNumber] = useState("");
  const [commercialRegister, setCommercialRegister] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [receiptFooter, setReceiptFooter] = useState(
    "شكراً لزيارتكم - البضاعة المباعة ترد وتستبدل خلال 14 يوماً",
  );
  const [profile, setProfile] = useState<StoreProfile>(() =>
    createEmptyStoreProfile(),
  );

  const [printerModel, setPrinterModel] = useState("EPSON TM-T20III");
  const [paperSize, setPaperSize] = useState("80mm");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loadingProfile, setLoadingProfile] = useState(true);

  const [novaBaseUrl, setNovaBaseUrl] = useState("");
  const [novaModel, setNovaModel] = useState("");
  const [novaApiKey, setNovaApiKey] = useState("");
  const [novaApiConfigured, setNovaApiConfigured] = useState(false);
  const [serperApiKey, setSerperApiKey] = useState("");
  const [serperApiConfigured, setSerperApiConfigured] = useState(false);
  const [clearSerperKey, setClearSerperKey] = useState(false);
  const [mediaSearchPlatformConfigured, setMediaSearchPlatformConfigured] =
    useState(false);
  const [mediaSearchQuota, setMediaSearchQuota] =
    useState<MediaSearchQuota | null>(null);

  useEffect(() => {
    setSelectedCurrency(currencyCode);
    setSelectedVatRate(vatRate);
    setSelectedVatMode(vatMode);
  }, [currencyCode, vatRate, vatMode]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PRINTER_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          printerModel?: string;
          paperSize?: string;
        };
        if (parsed.printerModel) setPrinterModel(parsed.printerModel);
        if (parsed.paperSize) setPaperSize(parsed.paperSize);
      }
    } catch {
      // ignore invalid storage payload
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadProfile = async () => {
      try {
        const res = await fetch(`${API_BASE}/store/settings`, {
          headers: getAuthHeaders(),
        });
        const json = (await res.json()) as { data?: ExtendedStoreSettings };
        if (!cancelled && json?.data) {
          const tenant = getStoredUser()?.tenant as
            | {
                name?: string;
                slug?: string | null;
                subdomain?: string | null;
              }
            | undefined;
          const cachedName = tenant?.name ?? "";
          setStoreName(json.data.store_name || cachedName);
          setBusinessType(json.data.business_type || "");
          setTaxNumber(json.data.tax_number || "");
          setCommercialRegister(json.data.commercial_register || "");
          setPhone(json.data.phone || "");
          setAddress(json.data.address || "");
          if (json.data.receipt_footer) {
            setReceiptFooter(json.data.receipt_footer);
          }
          setProfile(normalizeStoreProfile(json.data));

          const resolvedSlug =
            json.data.slug ||
            json.data.subdomain ||
            tenant?.slug ||
            tenant?.subdomain ||
            "";
          if (resolvedSlug) {
            setStoreSlug(String(resolvedSlug));
          }

          if (json.data.nova_provider) {
            setNovaBaseUrl(json.data.nova_provider.base_url || "");
            setNovaModel(json.data.nova_provider.model || "");
            setNovaApiConfigured(
              Boolean(json.data.nova_provider.api_key_configured),
            );
          }

          if (json.data.media_search) {
            setSerperApiConfigured(
              Boolean(json.data.media_search.serper_api_key_configured),
            );
            setMediaSearchPlatformConfigured(
              Boolean(json.data.media_search.platform_configured),
            );
            setMediaSearchQuota(json.data.media_search.quota ?? null);
          }
        }
      } catch {
        // keep current prefilled tenant name — never show another tenant's demo identity
      } finally {
        if (!cancelled) setLoadingProfile(false);
      }
    };
    void loadProfile();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateProfileField = <K extends keyof StoreProfile>(
    key: K,
    value: StoreProfile[K],
  ) => {
    setProfile((prev) => ({ ...prev, [key]: value }));
  };

  const updateLogo = (key: keyof StoreLogos, value: string | null) => {
    setProfile((prev) => ({
      ...prev,
      logos: { ...prev.logos, [key]: value },
    }));
  };

  const updateContact = <K extends Exclude<keyof StoreProfile["contact"], "social">>(
    key: K,
    value: string,
  ) => {
    setProfile((prev) => ({
      ...prev,
      contact: { ...prev.contact, [key]: value },
    }));
  };

  const updateSocial = (key: keyof StoreSocialLinks, value: string) => {
    setProfile((prev) => ({
      ...prev,
      contact: {
        ...prev.contact,
        social: { ...prev.contact.social, [key]: value },
      },
    }));
  };

  const updatePolicy = (
    key: keyof StoreProfile["policies"],
    value: string,
  ) => {
    setProfile((prev) => ({
      ...prev,
      policies: { ...prev.policies, [key]: value },
    }));
  };

  const updateInvoicePref = <K extends keyof StoreProfile["invoice_prefs"]>(
    key: K,
    value: StoreProfile["invoice_prefs"][K],
  ) => {
    setProfile((prev) => ({
      ...prev,
      invoice_prefs: { ...prev.invoice_prefs, [key]: value },
    }));
  };

  const handleCurrencyChange = (code: string) => {
    setSelectedCurrency(code);
    const defaults = defaultsForCurrency(code);
    setSelectedVatRate(defaults.vatRate);
    setSelectedVatMode(defaults.vatMode);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    setError("");

    const cleanNameAr = storeName.trim();
    const cleanPhone = cleanOptional(phone);
    const cleanAddress = cleanOptional(address);
    const cleanTaxNumber = cleanOptional(taxNumber);
    const cleanCR = cleanOptional(commercialRegister);
    const cleanBusinessType = cleanOptional(businessType);
    const cleanFooter = cleanOptional(receiptFooter);
    const safeCopies = Math.min(
      10,
      Math.max(1, Math.round(Number(profile.invoice_prefs.default_copies) || 1)),
    );

    const storeProfilePayload: StoreProfile = {
      store_name_en: cleanOptional(profile.store_name_en),
      tagline: cleanOptional(profile.tagline),
      about_us: cleanOptional(profile.about_us),
      primary_color: cleanOptional(profile.primary_color) || "#0F4C3A",
      secondary_color: cleanOptional(profile.secondary_color) || "#F6C667",
      logos: {
        logo_primary: cleanOptional(profile.logos.logo_primary),
        logo_dark: cleanOptional(profile.logos.logo_dark),
        logo_thermal: cleanOptional(profile.logos.logo_thermal),
        favicon: cleanOptional(profile.logos.favicon),
        official_stamp: cleanOptional(profile.logos.official_stamp),
        signature_image: cleanOptional(profile.logos.signature_image),
        storefront_cover: cleanOptional(profile.logos.storefront_cover),
      },
      contact: {
        support_email: cleanOptional(profile.contact.support_email),
        whatsapp_number: cleanOptional(profile.contact.whatsapp_number),
        secondary_phone: cleanOptional(profile.contact.secondary_phone),
        city: cleanOptional(profile.contact.city),
        postal_code: cleanOptional(profile.contact.postal_code),
        map_url: cleanOptional(profile.contact.map_url),
        working_hours: cleanOptional(profile.contact.working_hours),
        social: {
          instagram: cleanOptional(profile.contact.social.instagram),
          tiktok: cleanOptional(profile.contact.social.tiktok),
          x: cleanOptional(profile.contact.social.x),
          facebook: cleanOptional(profile.contact.social.facebook),
          snapchat: cleanOptional(profile.contact.social.snapchat),
          youtube: cleanOptional(profile.contact.social.youtube),
        },
      },
      policies: {
        privacy_policy: cleanOptional(profile.policies.privacy_policy),
        terms_conditions: cleanOptional(profile.policies.terms_conditions),
        return_policy: cleanOptional(profile.policies.return_policy),
        return_policy_summary: cleanOptional(
          profile.policies.return_policy_summary,
        ),
        shipping_policy: cleanOptional(profile.policies.shipping_policy),
        warranty_policy: cleanOptional(profile.policies.warranty_policy),
      },
      invoice_prefs: {
        invoice_prefix: cleanOptional(profile.invoice_prefs.invoice_prefix),
        quotation_prefix: cleanOptional(profile.invoice_prefs.quotation_prefix),
        return_prefix: cleanOptional(profile.invoice_prefs.return_prefix),
        default_qr_mode: profile.invoice_prefs.default_qr_mode,
        auto_open_pdf_after_pos_sale: Boolean(
          profile.invoice_prefs.auto_open_pdf_after_pos_sale,
        ),
        default_copies: safeCopies,
      },
    };

    try {
      try {
        localStorage.setItem(
          PRINTER_STORAGE_KEY,
          JSON.stringify({
            printerModel,
            paperSize,
            autoOpenPdfAfterSale:
              storeProfilePayload.invoice_prefs.auto_open_pdf_after_pos_sale,
            defaultCopies: storeProfilePayload.invoice_prefs.default_copies,
            defaultQrMode: storeProfilePayload.invoice_prefs.default_qr_mode,
          }),
        );
      } catch {
        // ignore storage failure
      }

      const res = await fetch(`${API_BASE}/store/settings`, {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          currency: selectedCurrency,
          vat_rate: selectedVatRate,
          vat_mode: selectedVatMode,
          store_name: cleanNameAr || undefined,
          business_type: cleanBusinessType,
          phone: cleanPhone,
          address: cleanAddress,
          tax_number: cleanTaxNumber,
          commercial_register: cleanCR,
          receipt_footer: cleanFooter,
          store_profile: storeProfilePayload,
          nova_base_url: novaBaseUrl.trim() || null,
          nova_model: novaModel.trim() || null,
          ...(novaApiKey.trim() ? { nova_api_key: novaApiKey.trim() } : {}),
          ...(clearSerperKey
            ? { clear_serper_key: true }
            : serperApiKey.trim()
              ? { serper_api_key: serperApiKey.trim() }
              : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        errors?: Record<string, string[]>;
        data?: ExtendedStoreSettings;
      };

      if (!res.ok) {
        const firstValidationError = data?.errors
          ? Object.values(data.errors).flat()[0]
          : undefined;
        setError(
          firstValidationError || data?.message || "تعذر حفظ إعدادات المتجر.",
        );
        return;
      }

      if (data?.data?.store_profile) {
        setProfile(normalizeStoreProfile(data.data));
      }

      if (data?.data?.nova_provider) {
        setNovaApiConfigured(
          Boolean(data.data.nova_provider.api_key_configured),
        );
        setNovaApiKey("");
      }

      const updatedMediaSearch = data?.data?.media_search;
      if (updatedMediaSearch) {
        setSerperApiConfigured(
          Boolean(updatedMediaSearch.serper_api_key_configured),
        );
        setMediaSearchPlatformConfigured(
          Boolean(updatedMediaSearch.platform_configured),
        );
        setMediaSearchQuota(updatedMediaSearch.quota ?? null);
      }
      setSerperApiKey("");
      setClearSerperKey(false);

      cacheStoreCurrency(selectedCurrency);
      cacheStoreVat(selectedVatRate, selectedVatMode);
      if (typeof window !== "undefined" && data?.data?.store_name) {
        window.dispatchEvent(
          new CustomEvent("casher:store-profile-changed", {
            detail: { store_name: data.data.store_name },
          }),
        );
      }
      await refresh();
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {
      setError("تعذر الاتصال بالخادم.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 pb-20">
      {/* Header + Sticky Save */}
      <div className="sticky top-0 z-20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white/95 backdrop-blur-md p-4 sm:p-5 rounded-2xl border border-border shadow-sm">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-black text-foreground flex items-center gap-2">
            إعدادات المتجر والهوية والطباعة
          </h2>
          <p className="text-xs text-text-muted mt-0.5">
            إدارة البيانات الضريبية، الشعارات والأختام، بيانات التواصل، السياسات القانونية، وإعدادات الطباعة والذكاء الاصطناعي
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
          {loadingProfile && (
            <span className="text-xs font-semibold text-text-muted bg-gray-100 px-3 py-1.5 rounded-xl">
              جاري مزامنة ملف المتجر...
            </span>
          )}
          {saved && (
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#0A3A2C] bg-[#ECFDF5] border border-[#BBF7D0] px-3 py-1.5 rounded-xl">
              <CheckCircle2 className="w-4 h-4" /> تم حفظ الإعدادات بنجاح
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleSave()}
            data-tour="settings-save-btn"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-black shadow-md shadow-primary/20 transition-colors cursor-pointer w-full sm:w-auto"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "جاري الحفظ..." : "حفظ كل الإعدادات"}</span>
          </button>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5"
        >
          {error}
        </p>
      )}

      {/* Tabs Navigation */}
      <div
        role="tablist"
        aria-label="أقسام إعدادات المتجر"
        className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`settings-panel-${tab.id}`}
              id={`settings-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-bold border transition-all shrink-0 cursor-pointer ${
                isActive
                  ? "bg-primary text-white border-primary shadow-sm shadow-primary/20"
                  : "bg-white text-foreground border-border hover:bg-gray-50 hover:border-primary/40"
              }`}
            >
              <Icon
                className={`w-4 h-4 ${isActive ? "text-white" : "text-primary"}`}
              />
              <span className="hidden md:inline">{tab.label}</span>
              <span className="md:hidden">{tab.shortLabel}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* TAB 1: Basic & Tax */}
        {activeTab === "basic" && (
          <div
            role="tabpanel"
            id="settings-panel-basic"
            aria-labelledby="settings-tab-basic"
            className="grid grid-cols-1 lg:grid-cols-2 gap-6"
          >
            <div
              data-tour="settings-identity-section"
              className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-4"
            >
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
                <Building className="w-4 h-4 text-primary" /> هوية المتجر الأساسية
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    اسم المتجر (بالعربية)
                  </label>
                  <input
                    type="text"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="مثال: أسواق النخيل"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    اسم المتجر (بالإنجليزية)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={profile.store_name_en || ""}
                    onChange={(e) =>
                      updateProfileField("store_name_en", e.target.value)
                    }
                    placeholder="e.g. Al Nakheel Market"
                    className={`${INPUT_CLASS} text-left`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">
                  الشعار اللفظي / الوصف المختصر (Tagline)
                </label>
                <input
                  type="text"
                  value={profile.tagline || ""}
                  onChange={(e) =>
                    updateProfileField("tagline", e.target.value)
                  }
                  placeholder="مثال: كل احتياجات منزلك بأفضل سعر وجودة يومية"
                  className={INPUT_CLASS}
                />
                <p className="text-[10px] text-text-muted mt-1">
                  يظهر أسفل اسم المتجر في صفحة من نحن وترويسة الفواتير الرسمية.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">
                  نوع النشاط التجاري
                </label>
                <select
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {BUSINESS_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0A3A2C] flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-primary" />
                    رابط المتجر الإلكتروني
                  </span>
                  <Link
                    href={buildStorefrontPreviewPath(storeSlug)}
                    target="_blank"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                  >
                    <span>معاينة المتجر</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
                <div
                  dir="ltr"
                  className="w-full bg-white border border-emerald-200 rounded-lg px-3 py-2 text-xs font-mono font-bold text-slate-700 truncate select-all"
                >
                  {buildStorefrontSubdomainUrl(storeSlug)}
                </div>
                <p className="text-[10px] text-slate-500">
                  يُستخدم النطاق الفرعي لمتجرك في الروابط العامة، أو يمكنك فتح المعاينة المباشرة من الرابط أعلاه.
                </p>
              </div>
            </div>

            <div className="space-y-6">
              <div
                data-tour="settings-tax-section"
                className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-4"
              >
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
                  <Coins className="w-4 h-4 text-primary" /> العملة والضريبة والبيانات الرسمية
                </h3>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    عملة المتجر الافتراضية
                  </label>
                  <select
                    value={selectedCurrency}
                    onChange={(e) => handleCurrencyChange(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {CURRENCY_OPTIONS.map((code) => (
                      <option key={code} value={code}>
                        {code} ({currencySymbol(code)})
                      </option>
                    ))}
                  </select>
                  <p className="text-[10px] text-text-muted mt-1">
                    تُستخدم في نقطة البيع، الكوبونات، الولاء، والتقارير.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      نسبة ضريبة القيمة المضافة (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.01}
                      value={selectedVatRate}
                      onChange={(e) =>
                        setSelectedVatRate(Number(e.target.value))
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      طريقة احتساب الضريبة
                    </label>
                    <select
                      value={selectedVatMode}
                      onChange={(e) =>
                        setSelectedVatMode(e.target.value as VatMode)
                      }
                      className={INPUT_CLASS}
                    >
                      <option value="inclusive">شامل الضريبة</option>
                      <option value="exclusive">غير شامل الضريبة</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      الرقم الضريبي
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={taxNumber}
                      onChange={(e) => setTaxNumber(e.target.value)}
                      placeholder="300000000000003"
                      className={`${INPUT_CLASS} font-mono text-left`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      السجل التجاري
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={commercialRegister}
                      onChange={(e) => setCommercialRegister(e.target.value)}
                      placeholder="1010000000"
                      className={`${INPUT_CLASS} font-mono text-left`}
                    />
                  </div>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
                  <Hash className="w-4 h-4 text-primary" /> بادئات ترقيم المستندات
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      بادئة الفواتير
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={profile.invoice_prefs.invoice_prefix || ""}
                      onChange={(e) =>
                        updateInvoicePref("invoice_prefix", e.target.value)
                      }
                      placeholder="INV-"
                      className={`${INPUT_CLASS} font-mono text-left`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      بادئة عروض الأسعار
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={profile.invoice_prefs.quotation_prefix || ""}
                      onChange={(e) =>
                        updateInvoicePref("quotation_prefix", e.target.value)
                      }
                      placeholder="QTN-"
                      className={`${INPUT_CLASS} font-mono text-left`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      بادئة المرتجعات
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={profile.invoice_prefs.return_prefix || ""}
                      onChange={(e) =>
                        updateInvoicePref("return_prefix", e.target.value)
                      }
                      placeholder="RET-"
                      className={`${INPUT_CLASS} font-mono text-left`}
                    />
                  </div>
                </div>
                <p className="text-[10px] text-text-muted">
                  تُستخدم عند ترقيم فواتير المبيعات الجديدة وعروض الأسعار وإشعارات المرتجع.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Branding, Logos & Stamp */}
        {activeTab === "branding" && (
          <div
            role="tabpanel"
            id="settings-panel-branding"
            aria-labelledby="settings-tab-branding"
            className="space-y-6"
          >
            <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-4">
              <div className="pb-2 border-b border-border flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-primary" /> شعارات المتجر والأختام الرسمية
                </h3>
                <span className="text-[11px] font-semibold text-text-muted">
                  يُنصح برفع صور PNG بخلفية شفافة للشعارات والأختام
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <ImageUploadSlot
                  label="الشعار الرئيسي (Logo Primary)"
                  hint="يظهر في المتجر الإلكتروني وفواتير A4"
                  value={profile.logos.logo_primary}
                  onChange={(url) => updateLogo("logo_primary", url)}
                  folder="logos"
                  surface="checker"
                />
                <ImageUploadSlot
                  label="الشعار للخلفيات الداكنة"
                  hint="نسخة بيضاء أو فاتحة للترويسات الداكنة"
                  value={profile.logos.logo_dark}
                  onChange={(url) => updateLogo("logo_dark", url)}
                  folder="logos"
                  surface="dark"
                />
                <ImageUploadSlot
                  label="شعار الإيصال الحراري (80/58mm)"
                  hint="أبيض وأسود عالي التباين للطابعات الحرارية"
                  value={profile.logos.logo_thermal}
                  onChange={(url) => updateLogo("logo_thermal", url)}
                  folder="logos"
                  surface="light"
                />
                <ImageUploadSlot
                  label="أيقونة المتصفح (Favicon)"
                  hint="مقاس مربع مفضل (64×64 أو 128×128)"
                  value={profile.logos.favicon}
                  onChange={(url) => updateLogo("favicon", url)}
                  folder="logos"
                  surface="checker"
                  aspect="square"
                />
                <ImageUploadSlot
                  label="الختم الرسمي للمتجر"
                  hint="يُطبع تلقائياً على الفواتير وعروض الأسعار"
                  value={profile.logos.official_stamp}
                  onChange={(url) => updateLogo("official_stamp", url)}
                  folder="stamps"
                  surface="checker"
                />
                <ImageUploadSlot
                  label="التوقيع المعتمد"
                  hint="صورة التوقيع الشخصي للمسؤول على الفواتير"
                  value={profile.logos.signature_image}
                  onChange={(url) => updateLogo("signature_image", url)}
                  folder="stamps"
                  surface="checker"
                />
              </div>

              <div className="pt-2">
                <ImageUploadSlot
                  label="صورة غلاف المتجر (Storefront Cover)"
                  hint="صورة عريضة تظهر في واجهة المتجر وصفحة من نحن"
                  value={profile.logos.storefront_cover}
                  onChange={(url) => updateLogo("storefront_cover", url)}
                  folder="logos"
                  surface="light"
                  aspect="wide"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
                  <Palette className="w-4 h-4 text-primary" /> ألوان الهوية البصرية
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1.5">
                      اللون الأساسي (Primary)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={profile.primary_color || "#0F4C3A"}
                        onChange={(e) =>
                          updateProfileField("primary_color", e.target.value)
                        }
                        aria-label="اختيار اللون الأساسي"
                        className="h-10 w-12 rounded-lg border border-border bg-white p-0.5 cursor-pointer shrink-0"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={profile.primary_color || ""}
                        onChange={(e) =>
                          updateProfileField("primary_color", e.target.value)
                        }
                        placeholder="#0F4C3A"
                        className={`${INPUT_CLASS} font-mono text-left`}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1.5">
                      اللون الثانوي (Secondary)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={profile.secondary_color || "#F6C667"}
                        onChange={(e) =>
                          updateProfileField("secondary_color", e.target.value)
                        }
                        aria-label="اختيار اللون الثانوي"
                        className="h-10 w-12 rounded-lg border border-border bg-white p-0.5 cursor-pointer shrink-0"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={profile.secondary_color || ""}
                        onChange={(e) =>
                          updateProfileField("secondary_color", e.target.value)
                        }
                        placeholder="#F6C667"
                        className={`${INPUT_CLASS} font-mono text-left`}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-border bg-gray-50 p-3">
                  <div
                    className="h-8 w-8 rounded-lg shadow-xs border border-black/10 shrink-0"
                    style={{
                      backgroundColor: profile.primary_color || "#0F4C3A",
                    }}
                  />
                  <div
                    className="h-8 w-8 rounded-lg shadow-xs border border-black/10 shrink-0"
                    style={{
                      backgroundColor: profile.secondary_color || "#F6C667",
                    }}
                  />
                  <p className="text-[11px] text-text-muted leading-relaxed">
                    تُطبّق هذه الألوان في واجهة متجرك الإلكتروني وقوالب الفواتير والـ PDF.
                  </p>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-foreground pb-2 border-b border-border">
                  نبذة تعريفية عن المتجر (من نحن)
                </h3>
                <textarea
                  rows={5}
                  value={profile.about_us || ""}
                  onChange={(e) =>
                    updateProfileField("about_us", e.target.value)
                  }
                  placeholder="اكتب قصة متجرك وما يميز منتجاتك وخدماتك..."
                  className={TEXTAREA_CLASS}
                />
                <p className="text-[10px] text-text-muted flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  تظهر في صفحة «من نحن» بالمتجر الإلكتروني؛ وعند تركها فارغة يُعرض النص الافتراضي.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Contact, Branches & Social */}
        {activeTab === "contact" && (
          <div
            role="tabpanel"
            id="settings-panel-contact"
            aria-labelledby="settings-tab-contact"
            className="grid grid-cols-1 lg:grid-cols-2 gap-6"
          >
            <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
                <Phone className="w-4 h-4 text-primary" /> بيانات التواصل والعنوان
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    رقم الهاتف الرئيسي
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="05xxxxxxxx"
                    className={`${INPUT_CLASS} font-mono text-left`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    رقم هاتف إضافي
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={profile.contact.secondary_phone || ""}
                    onChange={(e) =>
                      updateContact("secondary_phone", e.target.value)
                    }
                    placeholder="011xxxxxxx"
                    className={`${INPUT_CLASS} font-mono text-left`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    رقم واتساب خدمة العملاء
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={profile.contact.whatsapp_number || ""}
                    onChange={(e) =>
                      updateContact("whatsapp_number", e.target.value)
                    }
                    placeholder="9665xxxxxxxx"
                    className={`${INPUT_CLASS} font-mono text-left`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    البريد الإلكتروني للدعم
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    value={profile.contact.support_email || ""}
                    onChange={(e) =>
                      updateContact("support_email", e.target.value)
                    }
                    placeholder="support@yourstore.com"
                    className={`${INPUT_CLASS} text-left`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    المدينة
                  </label>
                  <input
                    type="text"
                    value={profile.contact.city || ""}
                    onChange={(e) => updateContact("city", e.target.value)}
                    placeholder="الرياض"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    الرمز البريدي
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={profile.contact.postal_code || ""}
                    onChange={(e) =>
                      updateContact("postal_code", e.target.value)
                    }
                    placeholder="12211"
                    className={`${INPUT_CLASS} font-mono text-left`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-primary" /> العنوان التفصيلي والفرع
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="الشارع، الحي، رقم المبنى (يظهر على الفاتورة والمتجر)"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">
                  رابط الموقع على خرائط Google
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={profile.contact.map_url || ""}
                  onChange={(e) => updateContact("map_url", e.target.value)}
                  placeholder="https://maps.google.com/?q=..."
                  className={`${INPUT_CLASS} text-left`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-primary" /> ساعات العمل
                </label>
                <textarea
                  rows={2}
                  value={profile.contact.working_hours || ""}
                  onChange={(e) =>
                    updateContact("working_hours", e.target.value)
                  }
                  placeholder="السبت - الخميس: 9:00 صباحاً حتى 11:00 مساءً"
                  className={TEXTAREA_CLASS}
                />
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-4 h-fit">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
                <Share2 className="w-4 h-4 text-primary" /> حسابات التواصل الاجتماعي
              </h3>
              <p className="text-[11px] text-text-muted">
                أضف الروابط الكاملة لحساباتك لعرضها في صفحة «تواصل معنا» وتذييل المتجر الإلكتروني والفواتير.
              </p>

              <div className="space-y-3">
                {SOCIAL_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      {field.label}
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={profile.contact.social[field.key] || ""}
                      onChange={(e) => updateSocial(field.key, e.target.value)}
                      placeholder={field.placeholder}
                      className={`${INPUT_CLASS} text-left font-mono`}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: Policies & Legal */}
        {activeTab === "policies" && (
          <div
            role="tabpanel"
            id="settings-panel-policies"
            aria-labelledby="settings-tab-policies"
            className="space-y-5"
          >
            <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl px-4 py-3 flex items-start gap-2.5 text-xs text-[#0A3A2C]">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
              <p className="leading-relaxed">
                عند ترك أي سياسة فارغة، يعرض المتجر الإلكتروني النص الافتراضي تلقائياً. أي نص تكتبه هنا سيظهر مباشرة في صفحات السياسات وبعضها يُدرج في الفواتير.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-bold text-foreground">
                    ملخص سياسة الإرجاع (للفواتير)
                  </label>
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-[#0F4C3A]">
                    المتجر + الفواتير
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={profile.policies.return_policy_summary || ""}
                  onChange={(e) =>
                    updatePolicy("return_policy_summary", e.target.value)
                  }
                  placeholder="مثال: الاسترجاع والاستبدال خلال 14 يوماً بإحضار أصل الفاتورة وبحالتها الأصلية."
                  className={TEXTAREA_CLASS}
                />
                <p className="text-[10px] text-text-muted">
                  سطر مختصر يظهر في تذييل الفواتير ومقدمة صفحة الإرجاع.
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-bold text-foreground">
                    سياسة الإرجاع والاستبدال الكاملة
                  </label>
                  <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[10px] font-bold text-blue-700">
                    صفحة /return-policy
                  </span>
                </div>
                <textarea
                  rows={6}
                  value={profile.policies.return_policy || ""}
                  onChange={(e) =>
                    updatePolicy("return_policy", e.target.value)
                  }
                  placeholder="اكتب شروط الاسترجاع والاستبدال التفصيلية لعملائك..."
                  className={TEXTAREA_CLASS}
                />
              </div>

              <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-bold text-foreground">
                    سياسة الخصوصية
                  </label>
                  <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[10px] font-bold text-blue-700">
                    صفحة /privacy
                  </span>
                </div>
                <textarea
                  rows={7}
                  value={profile.policies.privacy_policy || ""}
                  onChange={(e) =>
                    updatePolicy("privacy_policy", e.target.value)
                  }
                  placeholder="اشرح كيف يجمع متجرك بيانات العملاء ويحميها..."
                  className={TEXTAREA_CLASS}
                />
              </div>

              <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-bold text-foreground">
                    الشروط والأحكام
                  </label>
                  <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[10px] font-bold text-blue-700">
                    صفحة /terms
                  </span>
                </div>
                <textarea
                  rows={7}
                  value={profile.policies.terms_conditions || ""}
                  onChange={(e) =>
                    updatePolicy("terms_conditions", e.target.value)
                  }
                  placeholder="اكتب شروط استخدام المتجر وأحكام الطلب والدفع..."
                  className={TEXTAREA_CLASS}
                />
              </div>

              <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-bold text-foreground">
                    سياسة الشحن والتوصيل
                  </label>
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-[#0F4C3A]">
                    المتجر + الفواتير
                  </span>
                </div>
                <textarea
                  rows={5}
                  value={profile.policies.shipping_policy || ""}
                  onChange={(e) =>
                    updatePolicy("shipping_policy", e.target.value)
                  }
                  placeholder="مثال: يتم التوصيل داخل المدينة خلال 24 ساعة من تأكيد الطلب..."
                  className={TEXTAREA_CLASS}
                />
              </div>

              <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-bold text-foreground">
                    سياسة الضمان
                  </label>
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-[#0F4C3A]">
                    المتجر + الفواتير
                  </span>
                </div>
                <textarea
                  rows={5}
                  value={profile.policies.warranty_policy || ""}
                  onChange={(e) =>
                    updatePolicy("warranty_policy", e.target.value)
                  }
                  placeholder="مثال: يشمل الضمان العيوب المصنعية لمدة 12 شهراً مع إبراز الفاتورة..."
                  className={TEXTAREA_CLASS}
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: Printing & AI */}
        {activeTab === "printing" && (
          <div
            role="tabpanel"
            id="settings-panel-printing"
            aria-labelledby="settings-tab-printing"
            className="space-y-6"
          >
            {/* Prominent Invoice Templates Studio CTA */}
            <div className="bg-gradient-to-l from-[#0F4C3A] to-[#0A3A2C] text-white rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                  <FileText className="w-6 h-6 text-[#4ADE80]" />
                </div>
                <div>
                  <h3 className="text-base font-black">
                    استوديو قوالب الفواتير والـ PDF
                  </h3>
                  <p className="text-xs text-white/80 mt-1 leading-relaxed">
                    خصّص شكل فواتير A4 و A5 والحراري (80mm / 58mm)، اختر العناصر الظاهرة، الأختام، ورموز QR مع معاينة مباشرة قبل الطباعة.
                  </p>
                </div>
              </div>

              <Link
                href="/admin/settings/invoice-templates"
                className="inline-flex items-center justify-center gap-2 bg-white text-[#0F4C3A] hover:bg-emerald-50 px-5 py-3 rounded-xl text-xs font-black whitespace-nowrap shadow-sm transition-colors w-full sm:w-auto"
              >
                <span>فتح استوديو قوالب الفواتير والـ PDF</span>
                <ArrowLeft className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Printing & Invoice Defaults */}
              <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
                  <Printer className="w-4 h-4 text-primary" /> تفضيلات الطباعة والإيصالات الافتراضية
                </h3>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    طابعة الإيصالات الحرارية الافتراضية
                  </label>
                  <select
                    value={printerModel}
                    onChange={(e) => setPrinterModel(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="EPSON TM-T20III">
                      EPSON TM-T20III (حراري 80 مم)
                    </option>
                    <option value="Xprinter XP-N160I">
                      Xprinter XP-N160I (حراري 80 مم)
                    </option>
                    <option value="Microsoft Print to PDF">
                      حفظ كملف PDF للطباعة
                    </option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      حجم ورق الإيصال
                    </label>
                    <select
                      value={paperSize}
                      onChange={(e) => setPaperSize(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="80mm">80 مم (قياسي للكاشير)</option>
                      <option value="58mm">58 مم (طابعات البلوتوث والمحمولة)</option>
                      <option value="A4">A4 (فواتير شركات)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      عدد النسخ الافتراضي
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={profile.invoice_prefs.default_copies}
                      onChange={(e) =>
                        updateInvoicePref(
                          "default_copies",
                          Math.min(10, Math.max(1, Number(e.target.value) || 1)),
                        )
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    وضع رمز QR الافتراضي للفواتير
                  </label>
                  <div className="space-y-2">
                    {QR_MODE_OPTIONS.map((opt) => {
                      const checked =
                        profile.invoice_prefs.default_qr_mode === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors ${
                            checked
                              ? "border-primary bg-emerald-50/50"
                              : "border-border bg-gray-50 hover:bg-gray-100/70"
                          }`}
                        >
                          <input
                            type="radio"
                            name="default_qr_mode"
                            value={opt.value}
                            checked={checked}
                            onChange={() =>
                              updateInvoicePref("default_qr_mode", opt.value)
                            }
                            className="mt-0.5 accent-primary"
                          />
                          <div className="min-w-0">
                            <span className="block text-xs font-bold text-foreground">
                              {opt.label}
                            </span>
                            <span className="block text-[10px] text-text-muted mt-0.5">
                              {opt.desc}
                            </span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-gray-50 p-3.5 cursor-pointer">
                  <div>
                    <span className="block text-xs font-bold text-foreground">
                      فتح معاينة الـ PDF تلقائياً بعد البيع
                    </span>
                    <span className="block text-[10px] text-text-muted mt-0.5">
                      يعرض نافذة الطباعة والـ PDF فور إتمام عملية البيع في الكاشير.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={profile.invoice_prefs.auto_open_pdf_after_pos_sale}
                    onChange={(e) =>
                      updateInvoicePref(
                        "auto_open_pdf_after_pos_sale",
                        e.target.checked,
                      )
                    }
                    className="h-4 w-4 accent-primary shrink-0"
                  />
                </label>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">
                    نص تذييل الفاتورة
                  </label>
                  <input
                    type="text"
                    value={receiptFooter}
                    onChange={(e) => setReceiptFooter(e.target.value)}
                    placeholder="شكراً لزيارتكم - البضاعة المباعة ترد وتستبدل خلال 14 يوماً"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              {/* AI & Search BYOK */}
              <div className="space-y-6">
                <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-3">
                  <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
                    <Sparkles className="w-4 h-4 text-primary" /> مزود نوفا (اختياري — BYOK)
                  </h3>
                  <p className="text-[11px] text-text-muted leading-relaxed">
                    اترك الحقول فارغة لاستخدام مفتاح المنصة عند تفعيل باقة Enterprise. المفتاح يُخزَّن مشفّراً.
                  </p>
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      عنوان API
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={novaBaseUrl}
                      onChange={(e) => setNovaBaseUrl(e.target.value)}
                      placeholder="https://api.openai.com/v1"
                      className={`${INPUT_CLASS} text-left font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      الموديل
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={novaModel}
                      onChange={(e) => setNovaModel(e.target.value)}
                      placeholder="gpt-4o-mini"
                      className={`${INPUT_CLASS} text-left font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      مفتاح API
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      autoComplete="new-password"
                      value={novaApiKey}
                      onChange={(e) => setNovaApiKey(e.target.value)}
                      placeholder={
                        novaApiConfigured
                          ? "مفتاح محفوظ — اتركه فارغاً للإبقاء عليه"
                          : "مفتاح OpenAI-compatible"
                      }
                      className={`${INPUT_CLASS} text-left`}
                    />
                  </div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border">
                    <h3 className="text-sm font-bold text-foreground">
                      بحث صور المنتجات (Serper — اختياري BYOK)
                    </h3>
                    {serperApiConfigured && !clearSerperKey ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-[#0F4C3A] border border-emerald-200">
                        مفتاح المتجر الخاص مفعّل
                      </span>
                    ) : mediaSearchQuota && mediaSearchQuota.limit !== null ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-foreground border border-border">
                        {`رصيد المنصة الشهري: ${mediaSearchQuota.remaining ?? 0} / ${mediaSearchQuota.limit}`}
                      </span>
                    ) : mediaSearchPlatformConfigured ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-[#0F4C3A] border border-emerald-200">
                        مفتاح المنصة غير محدود
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-text-muted leading-relaxed">
                    البحث في مكتبة مقترن و Open Food Facts مجاني دائماً. أضف مفتاح Serper.dev الخاص بمتجرك لتجاوز حد الباقة الشهري لبحث الويب (يُخزَّن مشفّراً).
                  </p>
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      مفتاح Serper API
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      autoComplete="new-password"
                      value={serperApiKey}
                      onChange={(e) => {
                        setSerperApiKey(e.target.value);
                        if (clearSerperKey) setClearSerperKey(false);
                      }}
                      placeholder={
                        clearSerperKey
                          ? "سيتم مسح المفتاح عند الحفظ"
                          : serperApiConfigured
                            ? "مفتاح محفوظ — اتركه فارغاً للإبقاء عليه"
                            : "أدخل مفتاح Serper API (اختياري)"
                      }
                      className={`${INPUT_CLASS} text-left`}
                    />
                  </div>
                  {serperApiConfigured && (
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-text-muted">
                        {clearSerperKey
                          ? "محدد للحذف عند الحفظ"
                          : "يتم استخدام مفتاح المتجر بدلاً من حصة المنصة"}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setClearSerperKey((prev) => !prev);
                          setSerperApiKey("");
                        }}
                        className="font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        {clearSerperKey
                          ? "تراجع عن الحذف"
                          : "حذف مفتاح المتجر"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
