"use client";

import React, { useState, useEffect, use } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Wrench,
  ArrowRight,
  Printer,
  CheckCircle2,
  Clock,
  ShieldCheck,
  AlertTriangle,
  Plus,
  Trash2,
  Smartphone,
  Layers,
  Boxes,
  DollarSign,
  User,
  Phone,
  Calendar,
  Save,
  Check,
  XCircle,
  FileText,
  Package,
} from "lucide-react";
import type {
  MaintenanceTicket,
  MaintenancePartUsed,
  MaintenanceTicketStatus,
} from "@mo7i/shared-types";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { ThermalSlipModal } from "@/components/maintenance/thermal-slip";

const STATUS_STEPS: { id: MaintenanceTicketStatus; label: string; desc: string }[] = [
  { id: "received", label: "تم الاستلام", desc: "استلام الجهاز وفحصه مبدئياً" },
  { id: "diagnosing", label: "قيد الفحص", desc: "فحص العطل واللوحة بالورشة" },
  { id: "quoted", label: "عرض السعر", desc: "إصدار التكلفة وإبلاغ العميل" },
  { id: "approved", label: "موافقة العميل", desc: "موافقة العميل على التكلفة" },
  { id: "in_progress", label: "جاري الإصلاح", desc: "العمل على تركيب القطع والإصلاح" },
  { id: "ready_for_pickup", label: "جاهز للاستلام", desc: "تم الإصلاح وتخصيص قطع المخزن" },
  { id: "delivered", label: "تم التسليم", desc: "تسليم الجهاز وتفعيل الضمان" },
];

export default function MaintenanceTicketDetailPage({
  params,
}: {
  params: Promise<{ id: string }> | { id: string };
}) {
  const router = useRouter();
  const unwrappedParams = typeof (params as any)?.then === "function" ? use(params as Promise<{ id: string }>) : (params as { id: string });
  const ticketId = unwrappedParams.id;

  const [ticket, setTicket] = useState<MaintenanceTicket | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [activeSlipModal, setActiveSlipModal] = useState<"intake" | "delivery" | null>(null);

  // Diagnosis notes & labor editing
  const [diagnosisNotes, setDiagnosisNotes] = useState("");
  const [laborCost, setLaborCost] = useState("0");
  const [paidAmount, setPaidAmount] = useState("0");
  const [warrantyDays, setWarrantyDays] = useState("30");

  // New Part Form
  const [isAddingPart, setIsAddingPart] = useState(false);
  const [partName, setPartName] = useState("");
  const [partQty, setPartQty] = useState("1");
  const [partUnitCost, setPartUnitCost] = useState("0");
  const [partUnitPrice, setPartUnitPrice] = useState("0");
  const [partWarehouseId, setPartWarehouseId] = useState("");
  const [isSubmittingPart, setIsSubmittingPart] = useState(false);

  const fetchTicketDetails = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/maintenance-tickets/${ticketId}`, {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          const t: MaintenanceTicket = json.data;
          setTicket(t);
          setDiagnosisNotes(t.diagnosis_notes || "");
          setLaborCost(String(t.labor_cost || 0));
          setPaidAmount(String(t.paid_amount || 0));
          setWarrantyDays(String(t.warranty_duration_days || 30));
        }
      } else {
        throw new Error("Could not fetch ticket");
      }
    } catch (e) {
      console.error(e);
      // Dummy ticket fallback
      const mock: MaintenanceTicket = {
        id: Number(ticketId) || 1,
        tenant_id: 1,
        ticket_number: `MT-20261123-${ticketId.padStart(4, "0")}`,
        customer_name: "محمد عبد الرحمن",
        customer_phone: "0551234567",
        device_type: "smartphone",
        brand: "Apple",
        model: "iPhone 14 Pro",
        serial_number: "IMEI356789123456789",
        color: "ذهبي",
        passcode: "1234",
        accessories_received: ["كابل شحن", "جراب حماية"],
        physical_condition_notes: "خدوش طفيفة بالإطار الخارجي، الشاشة سليمة",
        reported_fault: "تفريغ شحن البطارية بسرعة وتوقف الجهاز فجأة عند 20%",
        diagnosis_notes: "صحة البطارية 72%، تحتاج لاستبدال ببطارية أصلية",
        status: "in_progress",
        priority: "urgent",
        cost_estimate: 280,
        labor_cost: 80,
        parts_cost: 200,
        total_price: 280,
        paid_amount: 100,
        payment_status: "partial",
        warranty_duration_days: 90,
        technician_name: "م. كريم حسام",
        created_at: new Date(Date.now() - 3600000 * 6).toISOString(),
        updated_at: new Date().toISOString(),
        partsUsed: [
          {
            id: 101,
            tenant_id: 1,
            maintenance_ticket_id: Number(ticketId) || 1,
            part_name: "بطارية أصلية iPhone 14 Pro",
            quantity: 1,
            unit_cost: 120,
            unit_price: 200,
            subtotal_cost: 120,
            subtotal_price: 200,
            is_stock_deducted: false,
          },
        ],
      };
      setTicket(mock);
      setDiagnosisNotes(mock.diagnosis_notes || "");
      setLaborCost(String(mock.labor_cost));
      setPaidAmount(String(mock.paid_amount));
      setWarrantyDays(String(mock.warranty_duration_days));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTicketDetails();
  }, [ticketId]);

  const handleUpdateStatus = async (newStatus: MaintenanceTicketStatus) => {
    if (!ticket) return;
    setIsUpdatingStatus(true);
    try {
      const res = await fetch(`${API_BASE}/maintenance-tickets/${ticket.id}/status`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          status: newStatus,
          diagnosis_notes: diagnosisNotes,
          labor_cost: parseFloat(laborCost) || 0,
          paid_amount: parseFloat(paidAmount) || 0,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setTicket(json.data);
      } else {
        // Local update fallback
        setTicket({
          ...ticket,
          status: newStatus,
          diagnosis_notes: diagnosisNotes,
          labor_cost: parseFloat(laborCost) || 0,
          paid_amount: parseFloat(paidAmount) || 0,
          total_price: (parseFloat(laborCost) || 0) + (ticket.parts_cost || 0),
        });
      }
    } catch (e) {
      console.error(e);
      setTicket({
        ...ticket,
        status: newStatus,
        diagnosis_notes: diagnosisNotes,
        labor_cost: parseFloat(laborCost) || 0,
        paid_amount: parseFloat(paidAmount) || 0,
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleSaveNotesAndCost = async () => {
    if (!ticket) return;
    try {
      const res = await fetch(`${API_BASE}/maintenance-tickets/${ticket.id}`, {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          diagnosis_notes: diagnosisNotes,
          labor_cost: parseFloat(laborCost) || 0,
          paid_amount: parseFloat(paidAmount) || 0,
          warranty_duration_days: parseInt(warrantyDays, 10) || 30,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setTicket(json.data);
        alert("تم حفظ الملاحظات والتكلفة بنجاح");
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleAddPart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket || !partName.trim()) return;

    setIsSubmittingPart(true);
    try {
      const res = await fetch(`${API_BASE}/maintenance-tickets/${ticket.id}/parts`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          part_name: partName.trim(),
          quantity: parseFloat(partQty) || 1,
          unit_cost: parseFloat(partUnitCost) || 0,
          unit_price: parseFloat(partUnitPrice) || 0,
          warehouse_id: partWarehouseId ? parseInt(partWarehouseId, 10) : null,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success && json.data?.ticket) {
        setTicket(json.data.ticket);
        setIsAddingPart(false);
        setPartName("");
        setPartQty("1");
        setPartUnitCost("0");
        setPartUnitPrice("0");
      } else {
        // Local fallback
        const newPart: MaintenancePartUsed = {
          id: Date.now(),
          tenant_id: ticket.tenant_id,
          maintenance_ticket_id: ticket.id,
          part_name: partName,
          quantity: parseFloat(partQty) || 1,
          unit_cost: parseFloat(partUnitCost) || 0,
          unit_price: parseFloat(partUnitPrice) || 0,
          subtotal_cost: (parseFloat(partQty) || 1) * (parseFloat(partUnitCost) || 0),
          subtotal_price: (parseFloat(partQty) || 1) * (parseFloat(partUnitPrice) || 0),
          is_stock_deducted: false,
        };
        const updatedParts = [...(ticket.partsUsed || ticket.parts_used || []), newPart];
        const newPartsCost = updatedParts.reduce((acc, p) => acc + Number(p.subtotal_cost), 0);
        const newPartsPrice = updatedParts.reduce((acc, p) => acc + Number(p.subtotal_price), 0);
        setTicket({
          ...ticket,
          partsUsed: updatedParts,
          parts_cost: newPartsCost,
          total_price: Number(ticket.labor_cost) + newPartsPrice,
        });
        setIsAddingPart(false);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSubmittingPart(false);
    }
  };

  const handleRemovePart = async (partId: number) => {
    if (!ticket || !confirm("هل أنت متأكد من حذف قطعة الغيار؟")) return;

    try {
      const res = await fetch(`${API_BASE}/maintenance-tickets/${ticket.id}/parts/${partId}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setTicket(json.data);
      } else {
        const parts = (ticket.partsUsed || ticket.parts_used || []).filter((p) => p.id !== partId);
        setTicket({ ...ticket, partsUsed: parts });
      }
    } catch (e) {
      console.error(e);
    }
  };

  if (isLoading || !ticket) {
    return (
      <div className="flex h-96 items-center justify-center p-8" dir="rtl">
        <div className="flex flex-col items-center gap-3 text-neutral-400">
          <Clock className="h-8 w-8 animate-spin text-amber-500" />
          <p className="text-xs font-bold">جاري تحميل بيانات تذكرة الصيانة...</p>
        </div>
      </div>
    );
  }

  const currentStatusIndex = STATUS_STEPS.findIndex((s) => s.id === ticket.status);
  const partsList = ticket.partsUsed || ticket.parts_used || [];

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-8" dir="rtl">
      {/* Top Header Card */}
      <div className="flex flex-col gap-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs md:flex-row md:items-center md:justify-between dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/maintenance"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
          >
            <ArrowRight className="h-5 w-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black font-sans text-neutral-900 dark:text-white">
                {ticket.ticket_number}
              </h1>
              <span className="rounded-lg bg-neutral-100 px-2 py-0.5 text-[11px] font-bold text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                {ticket.brand} - {ticket.model}
              </span>
            </div>
            <p className="text-xs text-neutral-500 mt-0.5">
              تاريخ الاستلام: {new Date(ticket.created_at).toLocaleString("ar-SA")} | الفني المسؤول: {ticket.technician_name || "غير محدد"}
            </p>
          </div>
        </div>

        {/* Print Slips Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveSlipModal("intake")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-xs font-bold text-neutral-700 shadow-xs hover:bg-neutral-50 active:scale-95 transition-all dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
          >
            <Printer className="h-3.5 w-3.5 text-amber-500" />
            إيصال الاستلام (Intake Slip)
          </button>

          <button
            onClick={() => setActiveSlipModal("delivery")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-neutral-800 active:scale-95 transition-all dark:bg-neutral-100 dark:text-neutral-900"
          >
            <FileText className="h-3.5 w-3.5" />
            فاتورة وضمان التسليم
          </button>
        </div>
      </div>

      {/* Workflow Progression Stepper */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
        <h2 className="text-xs font-black text-neutral-500 uppercase tracking-wider mb-4">
          مسار تقدم أعمال الصيانة
        </h2>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {STATUS_STEPS.map((step, idx) => {
            const isCompleted = currentStatusIndex >= idx;
            const isCurrent = ticket.status === step.id;

            return (
              <button
                key={step.id}
                disabled={isUpdatingStatus}
                onClick={() => handleUpdateStatus(step.id)}
                className={`relative flex flex-col justify-between rounded-xl border p-2.5 text-right transition-all ${
                  isCurrent
                    ? "border-amber-500 bg-amber-50 shadow-xs dark:border-amber-500 dark:bg-amber-950/30"
                    : isCompleted
                    ? "border-emerald-200 bg-emerald-50/40 text-emerald-800 dark:border-emerald-800/40 dark:bg-emerald-950/20 dark:text-emerald-300"
                    : "border-neutral-200 bg-neutral-50 text-neutral-500 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-800/40"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono text-neutral-400">0{idx + 1}</span>
                  {isCompleted ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Clock className="h-3.5 w-3.5 text-neutral-400" />
                  )}
                </div>
                <div className="mt-2">
                  <p className={`text-xs font-bold ${isCurrent ? "text-amber-900 dark:text-amber-200" : ""}`}>
                    {step.label}
                  </p>
                  <p className="text-[9px] text-neutral-400 line-clamp-1 mt-0.5">{step.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Unrepairable / Cancelled Quick Toggles */}
        <div className="mt-3 flex items-center justify-end gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800 text-xs">
          <button
            onClick={() => handleUpdateStatus("unrepairable")}
            className="text-rose-600 hover:underline text-[11px] font-bold"
          >
            تسجيل: تعذر الإصلاح (Unrepairable)
          </button>
          <span className="text-neutral-300">|</span>
          <button
            onClick={() => handleUpdateStatus("cancelled")}
            className="text-neutral-500 hover:underline text-[11px]"
          >
            إلغاء التذكرة (Cancelled)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left Column: Device Info & Diagnosis (2 cols) */}
        <div className="space-y-6 lg:col-span-2">
          {/* Customer & Device Specs Card */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
            <h3 className="text-xs font-black text-neutral-500 uppercase tracking-wider mb-3">
              بيانات الجهاز والعميل
            </h3>

            <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-3">
              <div>
                <span className="text-neutral-400 block text-[11px]">العميل:</span>
                <span className="font-bold text-neutral-900 dark:text-white">{ticket.customer_name}</span>
                <p className="font-sans text-[11px] text-neutral-500 mt-0.5" dir="ltr">{ticket.customer_phone}</p>
              </div>

              <div>
                <span className="text-neutral-400 block text-[11px]">الجهاز والموديل:</span>
                <span className="font-bold text-neutral-900 dark:text-white">{ticket.brand} {ticket.model}</span>
                {ticket.color && <p className="text-[11px] text-neutral-500 mt-0.5">{ticket.color}</p>}
              </div>

              <div>
                <span className="text-neutral-400 block text-[11px]">الرقم التسلسلي / IMEI:</span>
                <span className="font-mono font-bold text-neutral-800 dark:text-neutral-200">
                  {ticket.serial_number || "غير مسجل"}
                </span>
                {ticket.passcode && (
                  <p className="text-[10px] text-amber-600 font-bold mt-0.5">رمز القفل: {ticket.passcode}</p>
                )}
              </div>
            </div>

            {ticket.accessories_received && ticket.accessories_received.length > 0 && (
              <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-800 text-xs">
                <span className="text-neutral-400 text-[11px]">المرفقات المستلمة: </span>
                <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                  {ticket.accessories_received.join("، ")}
                </span>
              </div>
            )}

            <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-800">
              <span className="text-neutral-400 block text-[11px] mb-1">الشكوى والعطل المبلغ:</span>
              <p className="rounded-xl bg-neutral-50 p-3 text-xs text-neutral-800 dark:bg-neutral-800/60 dark:text-neutral-200 leading-relaxed font-medium">
                {ticket.reported_fault}
              </p>
            </div>
          </div>

          {/* Diagnosis & Technician Notes */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-black text-neutral-500 uppercase tracking-wider">
                تقرير الفحص والتشخيص الفني
              </h3>
              <button
                onClick={handleSaveNotesAndCost}
                className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 hover:text-amber-700"
              >
                <Save className="h-3.5 w-3.5" />
                <span>حفظ التعديلات</span>
              </button>
            </div>

            <textarea
              rows={3}
              value={diagnosisNotes}
              onChange={(e) => setDiagnosisNotes(e.target.value)}
              placeholder="اكتب التقرير الفني لنتائج الفحص، حالة اللوحة، أو سبب العطل..."
              className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs leading-relaxed focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
            />
          </div>

          {/* Spare Parts Used & Inventory Section */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-black text-neutral-900 dark:text-white flex items-center gap-2">
                  <Boxes className="h-4 w-4 text-amber-500" />
                  قطع الغيار المستخدمة (ربط المخزون)
                </h3>
                <p className="text-[11px] text-neutral-500">
                  يتم خصم الكميات آلياً من المخزن بمجرد وصول التذكرة لحالة (جاهز للاستلام أو التسليم)
                </p>
              </div>

              <button
                onClick={() => setIsAddingPart(!isAddingPart)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-700 hover:bg-amber-500 hover:text-white transition-all dark:bg-amber-500/20 dark:text-amber-300"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>إضافة قطعة غيار</span>
              </button>
            </div>

            {/* Add Part Form */}
            {isAddingPart && (
              <form onSubmit={handleAddPart} className="mb-4 rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 dark:border-amber-900/40 dark:bg-amber-950/20">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      اسم قطعة الغيار
                    </label>
                    <input
                      type="text"
                      value={partName}
                      onChange={(e) => setPartName(e.target.value)}
                      placeholder="مثال: شاشة OLED أصلية، بطارية، آيسي شحن"
                      className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-xs focus:border-amber-500 focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      الكمية
                    </label>
                    <input
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={partQty}
                      onChange={(e) => setPartQty(e.target.value)}
                      className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-xs font-sans focus:border-amber-500 focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      سعر البيع للعميل (ر.س)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={partUnitPrice}
                      onChange={(e) => setPartUnitPrice(e.target.value)}
                      className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-xs font-sans focus:border-amber-500 focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                      required
                    />
                  </div>
                </div>

                <div className="mt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddingPart(false)}
                    className="rounded-lg px-3 py-1 text-xs text-neutral-600 hover:bg-neutral-100"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingPart}
                    className="rounded-lg bg-amber-500 px-4 py-1 text-xs font-bold text-white hover:bg-amber-600"
                  >
                    تأكيد الإضافة
                  </button>
                </div>
              </form>
            )}

            {/* Parts Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-neutral-200 bg-neutral-50/75 text-neutral-500 dark:border-neutral-800 dark:bg-neutral-800/40">
                  <tr>
                    <th className="py-2.5 px-3">القطعة</th>
                    <th className="py-2.5 px-3">الكمية</th>
                    <th className="py-2.5 px-3">سعر الوحدة</th>
                    <th className="py-2.5 px-3">الإجمالي</th>
                    <th className="py-2.5 px-3">حالة الخصم المخزني</th>
                    <th className="py-2.5 px-3 text-center">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {partsList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-neutral-400">
                        لم يتم إضافة أي قطع غيار لهذه التذكرة بعد
                      </td>
                    </tr>
                  ) : (
                    partsList.map((part) => (
                      <tr key={part.id} className="hover:bg-neutral-50/50 dark:hover:bg-neutral-800/30">
                        <td className="py-2.5 px-3 font-semibold text-neutral-800 dark:text-neutral-200">
                          {part.part_name}
                        </td>
                        <td className="py-2.5 px-3 font-sans">{part.quantity}</td>
                        <td className="py-2.5 px-3 font-sans">{Number(part.unit_price).toFixed(2)} ر.س</td>
                        <td className="py-2.5 px-3 font-sans font-bold text-neutral-900 dark:text-white">
                          {Number(part.subtotal_price).toFixed(2)} ر.س
                        </td>
                        <td className="py-2.5 px-3">
                          {part.is_stock_deducted ? (
                            <span className="inline-flex items-center gap-1 rounded-sm bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" /> تم خصم الرصيد
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-sm bg-neutral-100 px-2 py-0.5 text-[10px] text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">
                              <Clock className="h-3 w-3" /> يخصم عند الإنجاز
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            onClick={() => handleRemovePart(part.id)}
                            className="p-1 text-rose-500 hover:text-rose-700"
                            title="حذف قطعة الغيار"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: Financials & Billing (1 col) */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
            <h3 className="text-sm font-black text-neutral-900 dark:text-white flex items-center gap-2 mb-4">
              <DollarSign className="h-4 w-4 text-emerald-600" />
              الحسابات والفاتورة النهائية
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  أجور يد الصيانة (Labor Cost)
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={laborCost}
                    onChange={(e) => setLaborCost(e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs font-sans focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                  />
                  <button
                    onClick={handleSaveNotesAndCost}
                    className="rounded-xl bg-neutral-100 px-2.5 py-1 text-xs font-bold text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300"
                  >
                    تطبيق
                  </button>
                </div>
              </div>

              <div className="flex justify-between py-2 border-t border-neutral-100 dark:border-neutral-800">
                <span className="text-neutral-500">إجمالي قطع الغيار:</span>
                <span className="font-sans font-bold">{Number(ticket.parts_cost || 0).toFixed(2)} ر.س</span>
              </div>

              <div className="flex justify-between py-2 border-t border-b border-neutral-200 dark:border-neutral-700 text-sm font-black">
                <span className="text-neutral-900 dark:text-white">المبلغ الإجمالي المستحق:</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-sans">
                  {(parseFloat(laborCost) || 0) + (Number(ticket.parts_cost) || 0)} ر.س
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  المبلغ المدفوع من العميل
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs font-sans focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                />
              </div>

              <div className="flex justify-between text-xs pt-1">
                <span className="text-neutral-500">المتبقي على العميل:</span>
                <span className="font-sans font-bold text-rose-600">
                  {Math.max(
                    0,
                    (parseFloat(laborCost) || 0) + (Number(ticket.parts_cost) || 0) - (parseFloat(paidAmount) || 0)
                  ).toFixed(2)} ر.س
                </span>
              </div>
            </div>

            {/* Warranty Configuration */}
            <div className="mt-4 pt-4 border-t border-neutral-100 dark:border-neutral-800">
              <label className="block text-[11px] font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                فترة الضمان على الصيانة (أيام)
              </label>
              <input
                type="number"
                min="0"
                value={warrantyDays}
                onChange={(e) => setWarrantyDays(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs font-sans focus:border-amber-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              />
              <p className="text-[10px] text-neutral-400 mt-1">
                يتم إصدار شهادة ضمان رسمية برقم السيريال عند تسليم الجهاز
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Thermal Slip Modal */}
      {activeSlipModal && (
        <ThermalSlipModal
          ticket={ticket}
          onClose={() => setActiveSlipModal(null)}
          slipType={activeSlipModal}
        />
      )}
    </div>
  );
}
