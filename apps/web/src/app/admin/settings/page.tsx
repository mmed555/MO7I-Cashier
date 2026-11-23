"use client";

import { useState } from "react";
import {
  Settings,
  Printer,
  Receipt,
  Percent,
  Barcode,
  Save,
  CheckCircle2,
  Building,
  Phone,
  Mail,
  MapPin
} from "lucide-react";

export default function StoreSettingsPage() {
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            إعدادات المتجر والفرع والطابعات
          </h2>
          <p className="text-xs text-text-muted mt-1">
            ضبط البيانات الضريبية، طابعات الإيصالات الحرارية، نسب القيمة المضافة، وقارئات الباركود
          </p>
        </div>

        {saved && (
          <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
            <CheckCircle2 className="w-4 h-4" /> تم حفظ الإعدادات بنجاح
          </span>
        )}
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Store Profile */}
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
            <Building className="w-4 h-4 text-primary" /> البيانات الأساسية والضريبية للمتجر
          </h3>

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

        {/* POS & Printer Config */}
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
                defaultValue="14"
                className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">حجم ورق الإيصال</label>
              <select className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground">
                <option>80 مم (قياسي للكاشير)</option>
                <option>58 مم (طابعات البلوتوث والمحمولة)</option>
                <option>A4 (فواتير شركات)</option>
              </select>
            </div>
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
              className="w-full bg-primary hover:bg-primary/90 text-white py-3 rounded-xl text-xs font-black shadow-md shadow-primary/20 flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>حفظ كل الإعدادات</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
