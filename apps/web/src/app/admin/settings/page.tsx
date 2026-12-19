"use client";

import { useEffect, useState } from "react";
import {
  Printer,
  Save,
  CheckCircle2,
  Building,
  Coins,
  Globe,
  ExternalLink,
} from "lucide-react";
import Link from "next/link";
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

const CURRENCY_OPTIONS = ["SAR", "EGP", "USD", "AED", "KWD", "BHD", "OMR", "QAR"];
const PRINTER_STORAGE_KEY = "casher_pos_printer_settings";

export default function StoreSettingsPage() {
  const { currencyCode, vatRate, vatMode, refresh } = useStoreCurrency();
  const [selectedCurrency, setSelectedCurrency] = useState("SAR");
  const [selectedVatRate, setSelectedVatRate] = useState(15);
  const [selectedVatMode, setSelectedVatMode] = useState<VatMode>("inclusive");
  const [storeName, setStoreName] = useState(
    () => ((getStoredUser()?.tenant as { name?: string } | undefined)?.name ?? ""),
  );
  const [storeSlug, setStoreSlug] = useState(() => {
    const t = getStoredUser()?.tenant as { slug?: string | null; subdomain?: string | null } | undefined;
    return t?.slug || t?.subdomain || "";
  });
  const [taxNumber, setTaxNumber] = useState("");
  const [commercialRegister, setCommercialRegister] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [printerModel, setPrinterModel] = useState("EPSON TM-T20III");
  const [paperSize, setPaperSize] = useState("80mm");
  const [receiptFooter, setReceiptFooter] = useState(
    "شكراً لزيارتكم - البضاعة المباعة ترد وتستبدل خلال 14 يوماً",
  );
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
  const [mediaSearchPlatformConfigured, setMediaSearchPlatformConfigured] = useState(false);
  const [mediaSearchQuota, setMediaSearchQuota] = useState<{
    used: number;
    limit: number | null;
    remaining: number | null;
    limit_reached: boolean;
  } | null>(null);

  useEffect(() => {
    setSelectedCurrency(currencyCode);
    setSelectedVatRate(vatRate);
    setSelectedVatMode(vatMode);
  }, [currencyCode, vatRate, vatMode]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PRINTER_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { printerModel?: string; paperSize?: string };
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
        const res = await fetch(`${API_BASE}/store/settings`, { headers: getAuthHeaders() });
        const json = await res.json();
        if (!cancelled && json?.data) {
          const tenant = getStoredUser()?.tenant as {
            name?: string;
            slug?: string | null;
            subdomain?: string | null;
          } | undefined;
          const cachedName = tenant?.name ?? "";
          setStoreName(json.data.store_name || cachedName);
          const resolvedSlug =
            json.data.slug || json.data.subdomain || tenant?.slug || tenant?.subdomain || "";
          if (resolvedSlug) {
            setStoreSlug(String(resolvedSlug));
          }
          setTaxNumber(json.data.tax_number || "");
          setCommercialRegister(json.data.commercial_register || "");
          setAddress(json.data.address || "");
          setPhone(json.data.phone || "");
          if (json.data.receipt_footer) {
            setReceiptFooter(json.data.receipt_footer);
          }
          const nova = json.data.nova_provider as {
            base_url?: string | null;
            model?: string | null;
            api_key_configured?: boolean;
          } | undefined;
          if (nova) {
            setNovaBaseUrl(nova.base_url || "");
            setNovaModel(nova.model || "");
            setNovaApiConfigured(Boolean(nova.api_key_configured));
          }
          const mediaSearch = json.data.media_search as {
            serper_api_key_configured?: boolean;
            platform_configured?: boolean;
            quota?: {
              used: number;
              limit: number | null;
              remaining: number | null;
              limit_reached: boolean;
            } | null;
          } | undefined;
          if (mediaSearch) {
            setSerperApiConfigured(Boolean(mediaSearch.serper_api_key_configured));
            setMediaSearchPlatformConfigured(Boolean(mediaSearch.platform_configured));
            setMediaSearchQuota(mediaSearch.quota ?? null);
          }
        }
      } catch {
        // keep current prefilled tenant name — never show another tenant's demo identity
      } finally {
        if (!cancelled) setLoadingProfile(false);
      }
    };
    loadProfile();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCurrencyChange = (code: string) => {
    setSelectedCurrency(code);
    const defaults = defaultsForCurrency(code);
    setSelectedVatRate(defaults.vatRate);
    setSelectedVatMode(defaults.vatMode);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");

    try {
      try {
        localStorage.setItem(
          PRINTER_STORAGE_KEY,
          JSON.stringify({ printerModel, paperSize }),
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
          store_name: storeName.trim() || undefined,
          phone: phone.trim() || null,
          address: address.trim() || null,
          tax_number: taxNumber.trim() || null,
          commercial_register: commercialRegister.trim() || null,
          receipt_footer: receiptFooter.trim() || null,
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
      const data = await res.json();

      if (!res.ok) {
        setError(data.message || "تعذر حفظ إعدادات المتجر.");
        return;
      }

      const updatedMediaSearch = data?.data?.media_search as {
        serper_api_key_configured?: boolean;
        platform_configured?: boolean;
        quota?: {
          used: number;
          limit: number | null;
          remaining: number | null;
          limit_reached: boolean;
        } | null;
      } | undefined;
      if (updatedMediaSearch) {
        setSerperApiConfigured(Boolean(updatedMediaSearch.serper_api_key_configured));
        setMediaSearchPlatformConfigured(Boolean(updatedMediaSearch.platform_configured));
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
      setTimeout(() => setSaved(false), 2000);
    } catch {
      setError("تعذر الاتصال بالخادم.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            إعدادات المتجر والفرع والطابعات
          </h2>
          <p className="text-xs text-text-muted mt-1">
            ضبط البيانات الضريبية، عملة المتجر، طابعات الإيصالات الحرارية، نسب القيمة المضافة، وقارئات الباركود
          </p>
        </div>

        <div className="flex items-center gap-2">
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
        </div>
      </div>

      {error && (
        <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2">
          {error}
        </p>
      )}

      <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div data-tour="settings-identity-section" className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
            <Building className="w-4 h-4 text-primary" /> البيانات الأساسية والضريبية للمتجر
          </h3>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">عملة المتجر الافتراضية</label>
            <div className="flex items-center gap-2">
              <Coins className="w-4 h-4 text-primary shrink-0" />
              <select
                value={selectedCurrency}
                onChange={(e) => handleCurrencyChange(e.target.value)}
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
              >
                {CURRENCY_OPTIONS.map((code) => (
                  <option key={code} value={code}>
                    {code} ({currencySymbol(code)})
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[10px] text-text-muted mt-1">
              تُستخدم في نقطة البيع، الكوبونات، الولاء، والتقارير.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">اسم المتجر التجاري</label>
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="اسم متجرك كما سيظهر في الواجهة والفواتير"
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
            />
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">الرقم الضريبي</label>
              <input
                type="text"
                value={taxNumber}
                onChange={(e) => setTaxNumber(e.target.value)}
                placeholder="اختياري"
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-mono font-semibold outline-none focus:border-primary text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">السجل التجاري</label>
              <input
                type="text"
                value={commercialRegister}
                onChange={(e) => setCommercialRegister(e.target.value)}
                placeholder="اختياري"
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-mono font-semibold outline-none focus:border-primary text-foreground"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">العنوان والفرع</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="العنوان الظاهر على الفاتورة"
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">رقم هاتف خدمة العملاء / الفاتورة</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="05xxxxxxxx"
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground font-mono"
            />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
            <Printer className="w-4 h-4 text-primary" /> إعدادات نقطة البيع والطباعة الحرارية
          </h3>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">طابعة الإيصالات الحرارية الافتراضية</label>
            <select
              value={printerModel}
              onChange={(e) => setPrinterModel(e.target.value)}
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
            >
              <option value="EPSON TM-T20III">EPSON TM-T20III (حراري 80 مم)</option>
              <option value="Xprinter XP-N160I">Xprinter XP-N160I (حراري 80 مم)</option>
              <option value="Microsoft Print to PDF">حفظ كملف PDF للطباعة</option>
            </select>
          </div>

          <div data-tour="settings-tax-section" className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">نسبة ضريبة القيمة المضافة (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                step={0.01}
                value={selectedVatRate}
                onChange={(e) => setSelectedVatRate(Number(e.target.value))}
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">طريقة احتساب الضريبة</label>
              <select
                value={selectedVatMode}
                onChange={(e) => setSelectedVatMode(e.target.value as VatMode)}
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
              >
                <option value="inclusive">شامل الضريبة</option>
                <option value="exclusive">غير شامل الضريبة</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">حجم ورق الإيصال</label>
            <select
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value)}
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
            >
              <option value="80mm">80 مم (قياسي للكاشير)</option>
              <option value="58mm">58 مم (طابعات البلوتوث والمحمولة)</option>
              <option value="A4">A4 (فواتير شركات)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">نص تذييل الفاتورة</label>
            <input
              type="text"
              value={receiptFooter}
              onChange={(e) => setReceiptFooter(e.target.value)}
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
            />
          </div>

          <div className="pt-3 border-t border-border mt-4 space-y-3">
            <h4 className="text-xs font-black text-foreground">مزود نوفا (اختياري — BYOK)</h4>
            <p className="text-[10px] text-text-muted">
              اترك الحقول فارغة لاستخدام مفتاح المنصة عند تفعيل باقة Enterprise. المفتاح يُخزَّن مشفّراً.
            </p>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">عنوان API</label>
              <input
                type="url"
                value={novaBaseUrl}
                onChange={(e) => setNovaBaseUrl(e.target.value)}
                placeholder="https://api.openai.com/v1"
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">الموديل</label>
              <input
                type="text"
                value={novaModel}
                onChange={(e) => setNovaModel(e.target.value)}
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">مفتاح API</label>
              <input
                type="password"
                autoComplete="new-password"
                value={novaApiKey}
                onChange={(e) => setNovaApiKey(e.target.value)}
                placeholder={
                  novaApiConfigured ? "مفتاح محفوظ — اتركه فارغاً للإبقاء عليه" : "مفتاح OpenAI-compatible"
                }
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-border mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-black text-foreground">
                بحث صور المنتجات (Serper — اختياري BYOK)
              </h4>
              {serperApiConfigured && !clearSerperKey ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-[#0F4C3A] border border-emerald-200">
                  مفتاح المتجر الخاص مفعّل
                </span>
              ) : mediaSearchQuota && mediaSearchQuota.limit !== null ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-foreground border border-border">
                  رصيد المنصة الشهري: {mediaSearchQuota.remaining ?? 0} / {mediaSearchQuota.limit}
                </span>
              ) : mediaSearchPlatformConfigured ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-[#0F4C3A] border border-emerald-200">
                  مفتاح المنصة غير محدود
                </span>
              ) : null}
            </div>
            <p className="text-[10px] text-text-muted leading-relaxed">
              البحث في مكتبة مقترن و Open Food Facts مجاني دائماً. أضف مفتاح Serper.dev الخاص بمتجرك لتجاوز حد الباقة الشهري لبحث الويب (يُخزَّن مشفّراً).
            </p>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">مفتاح Serper API</label>
              <input
                type="password"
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
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
              />
            </div>
            {serperApiConfigured && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-text-muted">
                  {clearSerperKey ? "محدد للحذف عند الحفظ" : "يتم استخدام مفتاح المتجر بدلاً من حصة المنصة"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setClearSerperKey((prev) => !prev);
                    setSerperApiKey("");
                  }}
                  className="font-bold text-rose-600 hover:underline"
                >
                  {clearSerperKey ? "تراجع عن الحذف" : "حذف مفتاح المتجر"}
                </button>
              </div>
            )}
          </div>

          <div className="pt-3">
            <button
              type="submit"
              data-tour="settings-save-btn"
              disabled={saving}
              className="w-full bg-primary hover:bg-primary/90 disabled:opacity-60 text-white py-3 rounded-xl text-xs font-black shadow-md shadow-primary/20 flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? "جاري الحفظ..." : "حفظ كل الإعدادات"}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
