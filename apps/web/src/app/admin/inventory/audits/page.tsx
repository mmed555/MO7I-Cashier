"use client";

import { useState } from "react";
import Link from "next/link";
import {
  FileCheck2,
  Boxes,
  PlusCircle,
  Search,
  Filter,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Eye,
  EyeOff,
  X,
  History,
  RotateCcw,
  Check,
  Calculator,
} from "lucide-react";
import type { StockAudit } from "@/lib/domain-types";

const INITIAL_AUDITS: StockAudit[] = [
  {
    id: 1,
    audit_number: "AUD-20261123-0001",
    warehouse_id: 1,
    type: "guided",
    status: "in_progress",
    counted_items: 4,
    total_variance: -3,
    notes: "جرد مفاجئ على قسم البقالة والمشروبات بالمخزن الرئيسي",
    warehouse: { id: 1, code: "WH-001", name: "المخزن الرئيسي (النرجس)", status: "active" },
    auditor: { id: 10, name: "كريم ممدوح (مراقب مخزون)" },
    created_at: "2026-11-23 09:00",
    items: [
      {
        id: 1,
        stock_audit_id: 1,
        product_id: 101,
        system_quantity: 450,
        counted_quantity: 448,
        variance: -2,
        notes: "كسر 2 كرتونة أثناء النقل",
        product: { id: 101, name: "أرز مصري ممتاز 5 كجم", barcode: "6221001", price: 35 },
      },
      {
        id: 2,
        stock_audit_id: 1,
        product_id: 102,
        system_quantity: 320,
        counted_quantity: 320,
        variance: 0,
        product: { id: 102, name: "زيت عباد الشمس 1.5 لتر", barcode: "6221002", price: 65 },
      },
      {
        id: 3,
        stock_audit_id: 1,
        product_id: 103,
        system_quantity: 500,
        counted_quantity: 499,
        variance: -1,
        product: { id: 103, name: "سكر أبيض ناعم 1 كجم", barcode: "6221003", price: 30 },
      },
      {
        id: 4,
        stock_audit_id: 1,
        product_id: 104,
        system_quantity: 150,
        counted_quantity: 150,
        variance: 0,
        product: { id: 104, name: "شاي أسود فاخر 250 جم", barcode: "6221004", price: 40 },
      },
    ],
  },
  {
    id: 2,
    audit_number: "AUD-20261120-0003",
    warehouse_id: 2,
    type: "blind",
    status: "completed",
    counted_items: 2,
    total_variance: 5,
    notes: "جرد أعمى دوري لمستودع التبريد المركزي للتأكد من نزاهة العهدة",
    warehouse: { id: 2, code: "WH-002", name: "مستودع التبريد المركزي", status: "active" },
    auditor: { id: 11, name: "محمود زكي (مدقق خارجي)" },
    completed_at: "2026-11-20 17:30",
    created_at: "2026-11-20 10:00",
    items: [
      {
        id: 5,
        stock_audit_id: 2,
        product_id: 105,
        system_quantity: 120,
        counted_quantity: 125,
        variance: 5,
        notes: "زيادة استلام بضاعة غير مسجلة في الفاتورة الأخيرة",
        product: { id: 105, name: "دجاج مجمد الوطنية 1 كجم", barcode: "6221201", price: 110 },
      },
      {
        id: 6,
        stock_audit_id: 2,
        product_id: 106,
        system_quantity: 80,
        counted_quantity: 80,
        variance: 0,
        product: { id: 106, name: "لحم بقري مفروم مجمد 500 جم", barcode: "6221202", price: 160 },
      },
    ],
  },
];

export default function AuditsPage() {
  const [audits, setAudits] = useState<StockAudit[]>(INITIAL_AUDITS);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedAudit, setSelectedAudit] = useState<StockAudit | null>(null);
  const [isStartAuditOpen, setIsStartAuditOpen] = useState(false);
  const [revealBlindCount, setRevealBlindCount] = useState(false);

  // New Audit State
  const [newWarehouseId, setNewWarehouseId] = useState("1");
  const [newAuditType, setNewAuditType] = useState<"guided" | "blind">("guided");
  const [newAuditNotes, setNewAuditNotes] = useState("");

  const filteredAudits = audits.filter((aud) => {
    const matchesSearch =
      aud.audit_number.toLowerCase().includes(search.toLowerCase()) ||
      aud.warehouse?.name.toLowerCase().includes(search.toLowerCase()) ||
      (aud.auditor?.name && aud.auditor.name.toLowerCase().includes(search.toLowerCase()));

    const matchesStatus = statusFilter === "all" || aud.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleStartAuditSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const whMap: Record<string, { code: string; name: string }> = {
      "1": { code: "WH-001", name: "المخزن الرئيسي (النرجس)" },
      "2": { code: "WH-002", name: "مستودع التبريد المركزي" },
      "3": { code: "WH-003", name: "مستودع العبور اللوجستي" },
    };

    const newAudit: StockAudit = {
      id: Date.now(),
      audit_number: `AUD-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-00${
        audits.length + 1
      }`,
      warehouse_id: parseInt(newWarehouseId),
      type: newAuditType,
      status: "in_progress",
      counted_items: 2,
      total_variance: 0,
      notes: newAuditNotes,
      warehouse: { id: parseInt(newWarehouseId), status: "active", ...whMap[newWarehouseId] },
      auditor: { id: 99, name: "مدقق النظام الحالي" },
      created_at: "الآن",
      items: [
        {
          id: Date.now() + 1,
          stock_audit_id: Date.now(),
          product_id: 101,
          system_quantity: 450,
          counted_quantity: newAuditType === "guided" ? 450 : 0,
          variance: 0,
          product: { id: 101, name: "أرز مصري ممتاز 5 كجم", barcode: "6221001", price: 35 },
        },
        {
          id: Date.now() + 2,
          stock_audit_id: Date.now(),
          product_id: 102,
          system_quantity: 320,
          counted_quantity: newAuditType === "guided" ? 320 : 0,
          variance: 0,
          product: { id: 102, name: "زيت عباد الشمس 1.5 لتر", barcode: "6221002", price: 65 },
        },
      ],
    };

    setAudits([newAudit, ...audits]);
    setIsStartAuditOpen(false);
    setSelectedAudit(newAudit);
  };

  // Auto-balance inventory: Reconciles variances and updates warehouse inventory balances
  const handleAutoBalance = (auditId: number) => {
    setAudits(
      audits.map((a) =>
        a.id === auditId
          ? {
              ...a,
              status: "completed",
              completed_at: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
            }
          : a
      )
    );

    if (selectedAudit?.id === auditId) {
      setSelectedAudit({
        ...selectedAudit,
        status: "completed",
        completed_at: "الآن",
      });
    }

    alert("تم اعتماد الجرد الفعلي وتسوية فروقات الأرصدة آلياً في سجلات المخزون بنجاح!");
  };

  const handleUpdateItemCount = (itemId: number, newCount: number) => {
    if (!selectedAudit) return;

    const updatedItems = selectedAudit.items?.map((it) => {
      if (it.id === itemId) {
        const variance = newCount - it.system_quantity;
        return { ...it, counted_quantity: newCount, variance };
      }
      return it;
    });

    const newTotalVariance = updatedItems?.reduce((acc, curr) => acc + curr.variance, 0) ?? 0;

    const updatedAudit: StockAudit = {
      ...selectedAudit,
      items: updatedItems,
      total_variance: newTotalVariance,
    };

    setSelectedAudit(updatedAudit);
    setAudits(audits.map((a) => (a.id === updatedAudit.id ? updatedAudit : a)));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-muted mb-1">
            <Link href="/admin/inventory" className="hover:text-primary transition-colors">
              المخازن والجرد
            </Link>
            <span>/</span>
            <span className="text-foreground font-bold">الجرد الفعلي والمطابقة</span>
          </div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-primary" />
            <span>الجرد المخزني الفعلي وتسوية الفروقات (Stock Audits)</span>
          </h2>
          <p className="text-xs text-text-muted mt-1">
            إجراء الجرد الموجه (Guided) والأعمى (Blind)، حساب نسب العجز والزيادة، والتسوية التلقائية للأرصدة
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin/inventory"
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-text-muted bg-gray-50 hover:bg-gray-100 transition-all border border-border"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>المؤشرات</span>
          </Link>
          <button
            onClick={() => setIsStartAuditOpen(true)}
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
          >
            <PlusCircle className="w-4 h-4" />
            <span>بدء جلسة جرد جديدة</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">جلسات الجرد المنفذة</p>
            <p className="text-2xl font-black text-foreground mt-1">{audits.length}</p>
            <span className="text-[11px] text-text-muted">جلسة تدقيق مسجلة</span>
          </div>
          <div className="p-3 bg-primary/10 text-primary rounded-xl">
            <FileCheck2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">جلسات قيد التنفيذ</p>
            <p className="text-2xl font-black text-amber-600 mt-1">
              {audits.filter((a) => a.status === "in_progress").length}
            </p>
            <span className="text-[11px] text-amber-600 font-semibold">بانتظار إدخال الأرقام</span>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <RotateCcw className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">جلسات معتمدة ومسواة</p>
            <p className="text-2xl font-black text-emerald-600 mt-1">
              {audits.filter((a) => a.status === "completed").length}
            </p>
            <span className="text-[11px] text-emerald-600 font-semibold">تم تحديث المخزن آلياً</span>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">صافي الفروقات المسجلة</p>
            <p className="text-2xl font-black text-red-600 mt-1">
              {audits.reduce((acc, curr) => acc + curr.total_variance, 0)} وحدة
            </p>
            <span className="text-[11px] text-text-muted">عجز وزيادات تراكمية</span>
          </div>
          <div className="p-3 bg-red-50 text-red-600 rounded-xl">
            <Calculator className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-border shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="بحث برقم الجلسة، اسم المخزن، أو المدقق..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-3 pr-9 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-3.5 h-3.5 text-text-muted" />
          <span className="text-xs text-text-muted">الحالة:</span>
          {["all", "in_progress", "completed"].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === st
                  ? "bg-primary text-white shadow-sm"
                  : "bg-gray-50 text-text-muted hover:bg-gray-100"
              }`}
            >
              {st === "all" ? "الكل" : st === "in_progress" ? "قيد التنفيذ" : "مكتمل ومسوى"}
            </button>
          ))}
        </div>
      </div>

      {/* Audits Table */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="bg-gray-50/75 text-text-muted border-b border-border">
                <th className="py-3 px-4 font-bold">رقم الجلسة</th>
                <th className="py-3 px-4 font-bold">المستودع المدقق</th>
                <th className="py-3 px-4 font-bold">نوع الجرد</th>
                <th className="py-3 px-4 font-bold">المدقق المسؤول</th>
                <th className="py-3 px-4 font-bold text-center">الأصناف المجرودة</th>
                <th className="py-3 px-4 font-bold text-center">إجمالي الفارق</th>
                <th className="py-3 px-4 font-bold">الحالة</th>
                <th className="py-3 px-4 font-bold text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredAudits.map((aud) => (
                <tr key={aud.id} className="hover:bg-gray-50/60 transition-colors">
                  <td className="py-3 px-4">
                    <span className="font-mono font-bold text-foreground">{aud.audit_number}</span>
                    <span className="block text-[10px] text-text-muted">{aud.created_at}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-bold text-foreground">{aud.warehouse?.name}</span>
                    <span className="block text-[10px] text-text-muted">كود: {aud.warehouse?.code}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                        aud.type === "guided"
                          ? "bg-blue-50 text-blue-700"
                          : "bg-purple-50 text-purple-700"
                      }`}
                    >
                      {aud.type === "guided" ? "موجه (Guided)" : "أعمى (Blind)"}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-medium text-foreground">{aud.auditor?.name || "—"}</td>
                  <td className="py-3 px-4 text-center font-bold text-foreground">{aud.counted_items} صنف</td>
                  <td className="py-3 px-4 text-center font-black">
                    <span
                      className={
                        aud.total_variance === 0
                          ? "text-emerald-600"
                          : aud.total_variance > 0
                          ? "text-blue-600"
                          : "text-red-600"
                      }
                    >
                      {aud.total_variance > 0 ? `+${aud.total_variance}` : aud.total_variance} وحدة
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-[10px] font-black px-2.5 py-1 rounded-full ${
                        aud.status === "completed"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                      }`}
                    >
                      {aud.status === "completed" ? "معتمد ومسوى" : "قيد التنفيذ"}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        onClick={() => setSelectedAudit(aud)}
                        className="flex items-center gap-1 bg-gray-50 hover:bg-gray-100 text-text-muted hover:text-foreground px-2.5 py-1 rounded-lg text-[11px] font-bold border border-border transition-all"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>فتح ومطابقة</span>
                      </button>

                      {aud.status !== "completed" && (
                        <button
                          onClick={() => handleAutoBalance(aud.id)}
                          className="flex items-center gap-1 bg-primary text-white hover:bg-primary/90 px-2.5 py-1 rounded-lg text-[11px] font-bold shadow-sm transition-all"
                          title="اعتماد نتائج الجرد وتحديث أرصدة المخزن تلقائياً"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>تسوية المخزن</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock Counting & Variance Reconciliation Modal */}
      {selectedAudit && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <div>
                <h3 className="text-base font-black text-foreground flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-primary" />
                  <span>
                    مطابقة الجرد الفعلي: {selectedAudit.audit_number} ({selectedAudit.warehouse?.name})
                  </span>
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  نوع الجرد: {selectedAudit.type === "guided" ? "جرد موجه ومكشوف" : "جرد أعمى سري"} | المدقق:{" "}
                  {selectedAudit.auditor?.name || "غير محدد"}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {selectedAudit.type === "blind" && (
                  <button
                    onClick={() => setRevealBlindCount(!revealBlindCount)}
                    className="flex items-center gap-1.5 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 px-3 py-1.5 rounded-xl border border-purple-200 transition-all"
                  >
                    {revealBlindCount ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{revealBlindCount ? "إخفاء رصيد الدفاتر" : "كشف رصيد الدفاتر للمطابقة"}</span>
                  </button>
                )}
                <button
                  onClick={() => setSelectedAudit(null)}
                  className="text-text-muted hover:text-foreground p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Counting Worksheet */}
            <div className="overflow-y-auto flex-1 space-y-3">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="bg-gray-50 text-text-muted border-b border-border">
                    <th className="py-2.5 px-3 font-bold">الصنف</th>
                    <th className="py-2.5 px-3 font-bold">الباركود</th>
                    <th className="py-2.5 px-3 font-bold text-center">
                      رصيد الدفاتر (النظام)
                    </th>
                    <th className="py-2.5 px-3 font-bold text-center">
                      العدد الفعلي المجرود
                    </th>
                    <th className="py-2.5 px-3 font-bold text-center">الفارق</th>
                    <th className="py-2.5 px-3 font-bold">ملاحظات العجز/الزيادة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {selectedAudit.items?.map((it) => {
                    const hideSystem = selectedAudit.type === "blind" && !revealBlindCount;
                    return (
                      <tr key={it.id} className="hover:bg-gray-50/50">
                        <td className="py-2.5 px-3 font-bold text-foreground">{it.product?.name}</td>
                        <td className="py-2.5 px-3 font-mono text-text-muted">{it.product?.barcode}</td>
                        <td className="py-2.5 px-3 text-center font-bold text-foreground">
                          {hideSystem ? (
                            <span className="text-text-muted italic bg-gray-100 px-2 py-0.5 rounded">
                              مخفي بالجرد الأعمى
                            </span>
                          ) : (
                            `${it.system_quantity} قطعة`
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {selectedAudit.status === "completed" ? (
                            <span className="font-black text-foreground">{it.counted_quantity} قطعة</span>
                          ) : (
                            <input
                              type="number"
                              min="0"
                              value={it.counted_quantity}
                              onChange={(e) =>
                                handleUpdateItemCount(it.id, parseFloat(e.target.value) || 0)
                              }
                              className="w-20 px-2 py-1 text-center font-black bg-gray-50 border border-border rounded-lg text-foreground focus:outline-none focus:border-primary"
                            />
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-black">
                          {hideSystem ? (
                            <span className="text-text-muted">—</span>
                          ) : (
                            <span
                              className={
                                it.variance === 0
                                  ? "text-emerald-600"
                                  : it.variance > 0
                                  ? "text-blue-600 font-bold"
                                  : "text-red-600 font-bold"
                              }
                            >
                              {it.variance > 0 ? `+${it.variance}` : it.variance} قطعة
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-text-muted">{it.notes || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="bg-gray-50 rounded-xl p-3 flex items-center justify-between border border-border/60 text-xs">
                <span className="text-text-muted">صافي الفروقات الإجمالية للجلسة:</span>
                <span className="font-black text-sm text-foreground">
                  {selectedAudit.type === "blind" && !revealBlindCount
                    ? "يتم كشف الإجمالي بعد انتهاء العد الأعمى"
                    : `${selectedAudit.total_variance > 0 ? "+" : ""}${
                        selectedAudit.total_variance
                      } وحدة`}
                </span>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-4 border-t border-border flex items-center justify-between mt-4">
              <button
                onClick={() => setSelectedAudit(null)}
                className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground"
              >
                إغلاق
              </button>

              {selectedAudit.status !== "completed" && (
                <button
                  onClick={() => handleAutoBalance(selectedAudit.id)}
                  className="bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>اعتماد وتسوية الأرصدة تلقائياً (Auto-Balance Inventory)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Start New Audit Modal */}
      {isStartAuditOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-primary" />
                <span>بدء جلسة جرد ومطابقة مخزنية جديدة</span>
              </h3>
              <button
                onClick={() => setIsStartAuditOpen(false)}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleStartAuditSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">المستودع المراد جرده *</label>
                <select
                  value={newWarehouseId}
                  onChange={(e) => setNewWarehouseId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                >
                  <option value="1">WH-001 | المخزن الرئيسي (النرجس)</option>
                  <option value="2">WH-002 | مستودع التبريد المركزي</option>
                  <option value="3">WH-003 | مستودع العبور اللوجستي</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">نوع ومنهجية الجرد *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewAuditType("guided")}
                    className={`p-3 rounded-xl border text-xs font-bold text-right transition-all ${
                      newAuditType === "guided"
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border text-text-muted hover:bg-gray-50"
                    }`}
                  >
                    <span className="block font-black mb-0.5">جرد موجه (Guided)</span>
                    <span className="text-[10px] font-normal text-text-muted">
                      عرض رصيد النظام أمام المراجع أثناء العد الفعلي
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewAuditType("blind")}
                    className={`p-3 rounded-xl border text-xs font-bold text-right transition-all ${
                      newAuditType === "blind"
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border text-text-muted hover:bg-gray-50"
                    }`}
                  >
                    <span className="block font-black mb-0.5">جرد أعمى (Blind)</span>
                    <span className="text-[10px] font-normal text-text-muted">
                      إخفاء رصيد النظام لمنع التحيز وضمان النزاهة التامة
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">ملاحظات الجلسة أو أسباب التدقيق</label>
                <textarea
                  rows={2}
                  placeholder="جرد سنوي، جرد دوري مفاجئ، تسليم عهدة جديدة..."
                  value={newAuditNotes}
                  onChange={(e) => setNewAuditNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsStartAuditOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="bg-primary text-white px-5 py-2 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
                >
                  بدء الجرد الآن
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
