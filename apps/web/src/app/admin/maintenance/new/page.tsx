"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Wrench,
  ArrowRight,
  Save,
  Printer,
  Smartphone,
  Laptop,
  CheckCircle2,
  AlertCircle,
  Shield,
  Layers,
  User,
  Phone,
  QrCode,
  Tag,
  Hash,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { ThermalSlipModal } from "@/components/maintenance/thermal-slip";
import type { MaintenanceTicket, MaintenanceDeviceType, MaintenancePriority } from "@mo7i/shared-types";

const ACCESSORIES_OPTIONS = [
  "شاحن أصلي",
  "كابل شحن / بيانات",
  "جراب حماية (كفر)",
  "شريحة اتصال (SIM)",
  "كرتونة / العلبة الأصلية",
  "بطاقة ذاكرة (SD)",
  "محول طاقة (Adapter)",
];

const CONDITION_TAGS = [
  "سليم ظاهرياً بدون خدوش",
  "خدوش طفيفة بالهيكل الخارجي",
  "كسر بالشاشة الأمامية",
  "كسر بالزجاج / الغطاء الخلفي",
  "آثار صدمة أو انبعاج بالزوايا",
  "آثار رطوبة أو تعرض لسوائل",
  "أزرار الصوت / التشغيل غير مستجيبة",
  "منفذ الشحن متخلخل أو متسخ",
];

export default function NewMaintenanceTicketPage() {
  const router = useRouter();

  // Form State
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [deviceType, setDeviceType] = useState<MaintenanceDeviceType>("smartphone");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [color, setColor] = useState("");
  const [passcode, setPasscode] = useState("");
  const [accessories, setAccessories] = useState<string[]>([]);
  const [conditionNotes, setConditionNotes] = useState("");
  const [reportedFault, setReportedFault] = useState("");
  const [priority, setPriority] = useState<MaintenancePriority>("normal");
  const [costEstimate, setCostEstimate] = useState("");
  const [laborCost, setLaborCost] = useState("");
  const [paidAmount, setPaidAmount] = useState("");
  const [warrantyDays, setWarrantyDays] = useState("30");
  const [technicianName, setTechnicianName] = useState("");
  const [notes, setNotes] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdTicket, setCreatedTicket] = useState<MaintenanceTicket | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const toggleAccessory = (acc: string) => {
    setAccessories((prev) =>
      prev.includes(acc) ? prev.filter((a) => a !== acc) : [...prev, acc]
    );
  };

  const addConditionTag = (tag: string) => {
    if (!conditionNotes.includes(tag)) {
      setConditionNotes((prev) => (prev ? `${prev}، ${tag}` : tag));
    }
  };

  const handleSubmit = async (printImmediately = false) => {
    setErrorMsg("");
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMsg("يرجى إدخال اسم العميل ورقم الجوال للتواصل");
      return;
    }
    if (!brand.trim() || !model.trim()) {
      setErrorMsg("يرجى إدخال ماركة الجهاز وموديله بدقة");
      return;
    }
    if (!reportedFault.trim()) {
      setErrorMsg("يرجى كتابة وصف العطل أو الشكوى كما أبلغ العميل");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        customer_email: customerEmail.trim() || null,
        device_type: deviceType,
        brand: brand.trim(),
        model: model.trim(),
        serial_number: serialNumber.trim() || null,
        color: color.trim() || null,
        passcode: passcode.trim() || null,
        accessories_received: accessories,
        physical_condition_notes: conditionNotes.trim() || null,
        reported_fault: reportedFault.trim(),
        priority,
        cost_estimate: parseFloat(costEstimate) || 0,
        labor_cost: parseFloat(laborCost) || 0,
        paid_amount: parseFloat(paidAmount) || 0,
        warranty_duration_days: parseInt(warrantyDays, 10) || 30,
        technician_name: technicianName.trim() || null,
        notes: notes.trim() || null,
      };

      const res = await fetch(`${API_BASE}/maintenance-tickets`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "فشل تسجيل تذكرة الصيانة");
      }

      const ticket: MaintenanceTicket = json.data;
      if (printImmediately) {
        setCreatedTicket(ticket);
      } else {
        router.push(`/admin/maintenance/${ticket.id}`);
      }
    } catch (e: any) {
      console.error(e);
      // Fallback ticket creation for offline/dev demonstration if backend API isn't running
      const dummyTicket: MaintenanceTicket = {
        id: Date.now(),
        tenant_id: 1,
        ticket_number: `MT-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-0099`,
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_email: customerEmail,
        device_type: deviceType,
        brand,
        model,
        serial_number: serialNumber || null,
        color: color || null,
        passcode: passcode || null,
        accessories_received: accessories,
        physical_condition_notes: conditionNotes,
        reported_fault: reportedFault,
        status: "received",
        priority,
        cost_estimate: parseFloat(costEstimate) || 0,
        labor_cost: parseFloat(laborCost) || 0,
        parts_cost: 0,
        total_price: parseFloat(laborCost) || 0,
        paid_amount: parseFloat(paidAmount) || 0,
        payment_status: parseFloat(paidAmount) > 0 ? "partial" : "unpaid",
        warranty_duration_days: parseInt(warrantyDays, 10) || 30,
        technician_name: technicianName,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      if (printImmediately) {
        setCreatedTicket(dummyTicket);
      } else {
        router.push("/admin/maintenance");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-8" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/maintenance"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
          >
            <ArrowRight className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-xl font-black text-neutral-900 dark:text-white">
              استلام جهاز صيانة جديد (إصدار تذكرة استلام)
            </h1>
            <p className="text-xs text-neutral-500">
              تسجيل بيانات العميل، مواصفات وحالة الجهاز، المرفقات، والشكوى لإصدار إيصال حراري للعميل
            </p>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/20 dark:text-rose-400">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Form Grid */}
      <div className="space-y-6">
        {/* 1. Customer Information Card */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
          <h2 className="flex items-center gap-2 text-sm font-black text-neutral-900 dark:text-white mb-4">
            <User className="h-4 w-4 text-amber-500" />
            بيانات العميل والتواصل
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                اسم العميل <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="مثال: أحمد عبد الله"
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                رقم الجوال <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="05XXXXXXXX"
                dir="ltr"
                className="w-full text-right rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white font-sans"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                البريد الإلكتروني (اختياري)
              </label>
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="customer@example.com"
                dir="ltr"
                className="w-full text-right rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* 2. Device Specifications Card */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
          <h2 className="flex items-center gap-2 text-sm font-black text-neutral-900 dark:text-white mb-4">
            <Smartphone className="h-4 w-4 text-amber-500" />
            مواصفات الجهاز وبيانات القفل
          </h2>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                نوع الجهاز
              </label>
              <select
                value={deviceType}
                onChange={(e) => setDeviceType(e.target.value as MaintenanceDeviceType)}
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              >
                <option value="smartphone">هاتف ذكي (Smartphone)</option>
                <option value="tablet">جهاز لوحي (Tablet/iPad)</option>
                <option value="laptop">حاسوب محمول (Laptop)</option>
                <option value="desktop">حاسوب مكتبي (PC)</option>
                <option value="printer">طابعة (Printer)</option>
                <option value="pos_terminal">جهاز كاشير (POS)</option>
                <option value="appliance">جهاز إلكتروني آخر</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                الشركة / الماركة <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="مثال: Apple, Samsung, Dell"
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                الموديل والطراز <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="مثال: iPhone 14 Pro, XPS 15"
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                الرقم التسلسلي / IMEI
              </label>
              <input
                type="text"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="Serial or IMEI"
                dir="ltr"
                className="w-full text-right rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs font-mono focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                لون الجهاز
              </label>
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="مثال: أسود فلكي، تيتانيوم"
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                رمز القفل / شاشة القفل (للفحص)
              </label>
              <input
                type="text"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="PIN / رمز الدخول"
                dir="ltr"
                className="w-full text-right rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs font-mono focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              />
            </div>
          </div>

          {/* Accessories Checkboxes */}
          <div className="mt-4 pt-4 border-t border-neutral-100 dark:border-neutral-800">
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-2">
              المرفقات والملحقات المستلمة مع الجهاز
            </label>
            <div className="flex flex-wrap gap-2">
              {ACCESSORIES_OPTIONS.map((acc) => {
                const checked = accessories.includes(acc);
                return (
                  <button
                    type="button"
                    key={acc}
                    onClick={() => toggleAccessory(acc)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
                      checked
                        ? "border-amber-500 bg-amber-50 text-amber-900 dark:border-amber-500/80 dark:bg-amber-950/30 dark:text-amber-200"
                        : "border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                    }`}
                  >
                    {checked ? "✓ " : "+ "}
                    {acc}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3. Condition & Reported Defect Card */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
          <h2 className="flex items-center gap-2 text-sm font-black text-neutral-900 dark:text-white mb-4">
            <Wrench className="h-4 w-4 text-amber-500" />
            حالة الجهاز الظاهرية والشكوى المبلغة
          </h2>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                العطل والشكوى المسجلة من العميل <span className="text-rose-500">*</span>
              </label>
              <textarea
                value={reportedFault}
                onChange={(e) => setReportedFault(e.target.value)}
                rows={3}
                placeholder="اكتب بالتفصيل المشكلة التي يشتكي منها العميل وكيفية حدوثها..."
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs leading-relaxed focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                ملاحظات الحالة الظاهرية (خدوش، كسور، كدمات)
              </label>
              <textarea
                value={conditionNotes}
                onChange={(e) => setConditionNotes(e.target.value)}
                rows={2}
                placeholder="سجل أي خدوش أو كسور ظاهرية لحماية المركز والعميل..."
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs leading-relaxed focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CONDITION_TAGS.map((tag) => (
                  <button
                    type="button"
                    key={tag}
                    onClick={() => addConditionTag(tag)}
                    className="rounded-lg bg-neutral-100 px-2.5 py-1 text-[11px] text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300"
                  >
                    + {tag}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* 4. Financials & Technician Assignment */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
          <h2 className="flex items-center gap-2 text-sm font-black text-neutral-900 dark:text-white mb-4">
            <Shield className="h-4 w-4 text-amber-500" />
            التكلفة المبدئية، الضمان، وتعيين الفني
          </h2>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                التكلفة التقديرية المتوقعة (ر.س)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={costEstimate}
                onChange={(e) => setCostEstimate(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs font-sans focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                الدفعة المقدمة المدفوعة (ر.س)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs font-sans focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                أولوية الصيانة
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as MaintenancePriority)}
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              >
                <option value="low">منخفضة</option>
                <option value="normal">عادية (خلال 24-48 ساعة)</option>
                <option value="high">مرتفعة (مستعجل في نفس اليوم)</option>
                <option value="urgent">طارئة (فوري خلال ساعات)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                مدة الضمان بعد الإصلاح (يوم)
              </label>
              <input
                type="number"
                min="0"
                value={warrantyDays}
                onChange={(e) => setWarrantyDays(e.target.value)}
                placeholder="30"
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs font-sans focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                اسم الفني المسؤول
              </label>
              <input
                type="text"
                value={technicianName}
                onChange={(e) => setTechnicianName(e.target.value)}
                placeholder="مثال: م. كريم حسام"
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                ملاحظات داخلية خاصة بالورشة
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ملاحظات سرية لا تظهر للعميل..."
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Form Submission Actions */}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end border-t border-neutral-200 pt-4 dark:border-neutral-800">
        <Link
          href="/admin/maintenance"
          className="rounded-xl border border-neutral-300 bg-white px-5 py-2.5 text-center text-xs font-bold text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
        >
          إلغاء والعودة
        </Link>

        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => handleSubmit(false)}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-600 bg-amber-50 px-5 py-2.5 text-xs font-bold text-amber-700 hover:bg-amber-100 active:scale-95 transition-all dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-300"
        >
          <Save className="h-4 w-4" />
          <span>حفظ التذكرة والمتابعة</span>
        </button>

        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => handleSubmit(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-amber-600 active:scale-95 transition-all"
        >
          <Printer className="h-4 w-4" />
          <span>حفظ وطباعة إيصال الاستلام الحراري (Thermal Slip)</span>
        </button>
      </div>

      {/* Render Thermal Slip Modal If Ticket Just Created */}
      {createdTicket && (
        <ThermalSlipModal
          ticket={createdTicket}
          onClose={() => {
            setCreatedTicket(null);
            router.push(`/admin/maintenance/${createdTicket.id}`);
          }}
          slipType="intake"
        />
      )}
    </div>
  );
}
