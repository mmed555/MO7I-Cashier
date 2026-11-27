"use client";

import { useEffect, useState } from "react";
import {
  Printer,
  Save,
  CheckCircle2,
  Building,
  Coins,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import {
  cacheStoreCurrency,
  cacheStoreVat,
  currencySymbol,
  defaultsForCurrency,
  useStoreCurrency,
  type VatMode,
} from "@/lib/store-currency";

const CURRENCY_OPTIONS = ["SAR", "EGP", "USD", "AED", "KWD", "BHD", "OMR", "QAR"];

export default function StoreSettingsPage() {
  const { currencyCode, vatRate, vatMode, refresh } = useStoreCurrency();
  const [selectedCurrency, setSelectedCurrency] = useState("SAR");
  const [selectedVatRate, setSelectedVatRate] = useState(15);
  const [selectedVatMode, setSelectedVatMode] = useState<VatMode>("inclusive");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setSelectedCurrency(currencyCode);
    setSelectedVatRate(vatRate);
    setSelectedVatMode(vatMode);
  }, [currencyCode, vatRate, vatMode]);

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
      const res = await fetch(`${API_BASE}/store/settings`, {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          currency: selectedCurrency,
          vat_rate: selectedVatRate,
          vat_mode: selectedVatMode,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.message || "تعذر حفظ إعدادات المتجر.");
        return;
      }

      cacheStoreCurrency(selectedCurrency);
      cacheStoreVat(selectedVatRate, selectedVatMode);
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

        {saved && (
          <span className="flex items-center gap-1.5 text-xs font-bold text-[#0A3A2C] bg-[#ECFDF5] border border-[#BBF7D0] px-3 py-1.5 rounded-xl">
            <CheckCircle2 className="w-4 h-4" /> تم حفظ الإعدادات بنجاح
          </span>
        )}
      </div>

      {error && (
        <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2">
          {error}
        </p>
      )}

      <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-4">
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
              تُستخدم في نقطة البيع، الكوبونات، الولاء، والتقارير. قواعد البيانات الحية قد تحتاج تحديث عملة يدوياً للسجلات القديمة.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">اسم المتجر التجاري</label>
            <input
              type="text"
              defaultValue="سوبر ماركت الهدى"
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">الرقم الضريبي (VAT)</label>
              <input
                type="text"
                defaultValue="300456789"
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-mono font-semibold outline-none focus:border-primary text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">السجل التجاري (CR)</label>
              <input
                type="text"
                defaultValue="104859"
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-mono font-semibold outline-none focus:border-primary text-foreground"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">العنوان والفرع</label>
            <input
              type="text"
              defaultValue="الفرع الرئيسي - النرجس - القاهرة الجديدة"
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">رقم هاتف خدمة العملاء / الفاتورة</label>
            <input
              type="text"
              defaultValue="01012345678"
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
            <select className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground">
              <option>EPSON TM-T20III (Thermal 80mm)</option>
              <option>Xprinter XP-N160I (Thermal 80mm)</option>
              <option>Microsoft Print to PDF</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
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
                <option value="inclusive">شامل الضريبة (Inclusive)</option>
                <option value="exclusive">غير شامل (Exclusive)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">حجم ورق الإيصال</label>
            <select className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground">
              <option>80 مم (قياسي للكاشير)</option>
              <option>58 مم (طابعات البلوتوث والمحمولة)</option>
              <option>A4 (فواتير شركات)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">نص تذييل الفاتورة (Footer Greeting)</label>
            <input
              type="text"
              defaultValue="شكراً لزيارتكم - البضاعة المباعة ترد وتستبدل خلال 14 يوماً"
              className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
            />
          </div>

          <div className="pt-3">
            <button
              type="submit"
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