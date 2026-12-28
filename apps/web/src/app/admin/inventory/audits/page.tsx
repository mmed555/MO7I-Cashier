"use client";

import { useState, useEffect, useCallback } from "react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { formatArDate, formatArNumber } from "@/lib/store-currency";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import {
  FileCheck2,
  PlusCircle,
  Search,
  Filter,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  X,
  RotateCcw,
  Check,
  Calculator,
  AlertCircle,
  Save,
} from "lucide-react";
import type { StockAudit, Warehouse } from "@/lib/domain-types";

export default function AuditsPage() {
  const [audits, setAudits] = useState<StockAudit[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedAudit, setSelectedAudit] = useState<StockAudit | null>(null);
  const [isStartAuditOpen, setIsStartAuditOpen] = useState(false);
  const [revealBlindCount, setRevealBlindCount] = useState(false);

  const [newWarehouseId, setNewWarehouseId] = useState("");
  const [newAuditType, setNewAuditType] = useState<"guided" | "blind">("guided");
  const [newAuditNotes, setNewAuditNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchWarehouses = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/inventory/warehouses`, { headers: getAuthHeaders() });
      const data = await res.json().catch(() => null);
      if (data?.status === "success" && Array.isArray(data.data)) {
        setWarehouses(data.data as Warehouse[]);
        if (!newWarehouseId && data.data.length > 0) {
          setNewWarehouseId(String(data.data[0].id));
        }
      }
    } catch {
      setWarehouses([]);
    }
  }, [newWarehouseId]);

  const fetchAudits = useCallback(async () => {
    setIsLoading(true);
    try {
      let url = `${API_BASE}/inventory/audits`;
      if (statusFilter !== "all") url += `?status=${statusFilter}`;
      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.status === "success" && Array.isArray(data.data)) {
        setAudits(data.data as StockAudit[]);
      } else {
        setAudits([]);
      }
    } catch (err) {
      console.error("Error fetching stock audits:", err);
      setAudits([]);
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchWarehouses();
  }, [fetchWarehouses]);

  useEffect(() => {
    fetchAudits();
  }, [fetchAudits]);

  const openAuditDetails = async (aud: StockAudit) => {
    setErrorMsg(null);
    setRevealBlindCount(false);
    setSelectedAudit(aud);
    try {
      const res = await fetch(`${API_BASE}/inventory/audits/${aud.id}`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.status === "success" && json.data) {
        setSelectedAudit(json.data as StockAudit);
      }
    } catch {
      // keep existing summary
    }
  };

  const filteredAudits = audits.filter((aud) => {
    const matchesSearch =
      aud.audit_number.toLowerCase().includes(search.toLowerCase()) ||
      (aud.warehouse?.name || "").toLowerCase().includes(search.toLowerCase()) ||
      (aud.auditor?.name && aud.auditor.name.toLowerCase().includes(search.toLowerCase()));

    const matchesStatus = statusFilter === "all" || aud.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleStartAuditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!newWarehouseId) {
      setErrorMsg("يرجى اختيار المستودع المراد جرده");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/inventory/audits`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          warehouse_id: Number(newWarehouseId),
          type: newAuditType,
          notes: newAuditNotes.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error" || !json?.data) {
        throw new Error(json?.message || "تعذر بدء جلسة الجرد");
      }

      setIsStartAuditOpen(false);
      setNewAuditNotes("");
      setSelectedAudit(json.data as StockAudit);
      setFeedbackMsg(json?.message || "تم بدء جلسة الجرد المخزني بنجاح");
      await fetchAudits();
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err?.message || "حدث خطأ أثناء بدء الجرد");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveAuditCounts = async (audit: StockAudit): Promise<boolean> => {
    if (!audit.items || audit.items.length === 0) return true;
    const res = await fetch(`${API_BASE}/inventory/audits/${audit.id}/items`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({
        items: audit.items.map((it) => ({
          product_id: it.product_id,
          counted_quantity: Number(it.counted_quantity ?? 0),
          notes: it.notes ?? undefined,
        })),
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || json?.status === "error") {
      throw new Error(json?.message || "تعذر حفظ أرقام العد الفعلي");
    }
    if (json?.data) {
      setSelectedAudit(json.data as StockAudit);
    }
    return true;
  };

  const handleAutoBalance = async (auditId: number) => {
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      if (selectedAudit && selectedAudit.id === auditId) {
        await handleSaveAuditCounts(selectedAudit);
      }

      const res = await fetch(`${API_BASE}/inventory/audits/${auditId}/complete`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status === "error") {
        throw new Error(json?.message || "تعذر اعتماد وتسوية الجرد");
      }

      if (selectedAudit?.id === auditId && json?.data) {
        setSelectedAudit(json.data as StockAudit);
      }
      setFeedbackMsg(json?.message || "تم اعتماد الجرد الفعلي وتسوية فروقات الأرصدة آلياً بنجاح");
      await fetchAudits();
      setTimeout(() => setFeedbackMsg(null), 5000);
    } catch (err: any) {
      setErrorMsg(err?.message || "حدث خطأ أثناء اعتماد الجرد");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateItemCount = (itemId: number, newCount: number) => {
    if (!selectedAudit) return;

    const updatedItems = selectedAudit.items?.map((it) => {
      if (it.id === itemId) {
        const variance = newCount - Number(it.system_quantity ?? 0);
        return { ...it, counted_quantity: newCount, variance };
      }
      return it;
    });

    const newTotalVariance = updatedItems?.reduce((acc, curr) => acc + Number(curr.variance ?? 0), 0) ?? 0;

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
      {feedbackMsg && (
        <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-[#0F4C3A] text-xs font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button onClick={() => setFeedbackMsg(null)} className="text-[#0A3A2C]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-rose-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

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
            <span>الجرد المخزني الفعلي وتسوية الفروقات</span>
          </h2>
          <p className="text-xs text-text-muted mt-1">
            إجراء الجرد الموجه والأعمى، حساب نسب العجز والزيادة، والتسوية التلقائية للأرصدة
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
            onClick={() => {
              setErrorMsg(null);
              setIsStartAuditOpen(true);
            }}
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
            <p className="text-2xl font-black text-foreground mt-1">{formatArNumber(audits.length)}</p>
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
              {formatArNumber(audits.filter((a) => a.status === "in_progress").length)}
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
            <p className="text-2xl font-black text-primary mt-1">
              {formatArNumber(audits.filter((a) => a.status === "completed").length)}
            </p>
            <span className="text-[11px] text-primary font-semibold">تم تحديث المخزن آلياً</span>
          </div>
          <div className="p-3 bg-[#ECFDF5] text-primary rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">صافي الفروقات المسجلة</p>
            <p className="text-2xl font-black text-red-600 mt-1">
              {formatArNumber(audits.reduce((acc, curr) => acc + Number(curr.total_variance ?? 0), 0))} وحدة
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
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-6 px-4">
                    <Skeleton className="h-8 w-full mb-2" />
                    <Skeleton className="h-8 w-full" />
                  </td>
                </tr>
              ) : filteredAudits.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-text-muted">
                    <FileCheck2 className="w-10 h-10 text-border mx-auto mb-2" />
                    <p className="font-bold">لا توجد عمليات جرد مسجلة</p>
                  </td>
                </tr>
              ) : (
              filteredAudits.map((aud) => (
                <tr key={aud.id} className="hover:bg-gray-50/60 transition-colors">
                  <td className="py-3 px-4">
                    <span className="font-mono font-bold text-foreground">{aud.audit_number}</span>
                    <span className="block text-[10px] text-text-muted">{formatArDate(aud.created_at, true)}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-bold text-foreground">{aud.warehouse?.name || "—"}</span>
                    <span className="block text-[10px] text-text-muted">كود: {aud.warehouse?.code || "—"}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                        aud.type === "guided"
                          ? "bg-blue-50 text-blue-700"
                          : "bg-purple-50 text-purple-700"
                      }`}
                    >
                      {aud.type === "guided" ? "موجه" : "أعمى"}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-medium text-foreground">{aud.auditor?.name || "—"}</td>
                  <td className="py-3 px-4 text-center font-bold text-foreground">{formatArNumber(aud.counted_items)} صنف</td>
                  <td className="py-3 px-4 text-center font-black">
                    <span
                      className={
                        Number(aud.total_variance) === 0
                          ? "text-primary"
                          : Number(aud.total_variance) > 0
                          ? "text-blue-600"
                          : "text-red-600"
                      }
                    >
                      {Number(aud.total_variance) > 0 ? `+${formatArNumber(aud.total_variance)}` : formatArNumber(aud.total_variance)} وحدة
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-[10px] font-black px-2.5 py-1 rounded-full ${
                        aud.status === "completed"
                          ? "bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                      }`}
                    >
                      {aud.status === "completed" ? "معتمد ومسوى" : "قيد التنفيذ"}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        onClick={() => openAuditDetails(aud)}
                        className="flex items-center gap-1 bg-gray-50 hover:bg-gray-100 text-text-muted hover:text-foreground px-2.5 py-1 rounded-lg text-[11px] font-bold border border-border transition-all"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>فتح ومطابقة</span>
                      </button>

                      {aud.status !== "completed" && (
                        <button
                          onClick={() => handleAutoBalance(aud.id)}
                          disabled={isSubmitting}
                          className="flex items-center gap-1 bg-primary text-white hover:bg-primary/90 px-2.5 py-1 rounded-lg text-[11px] font-bold shadow-sm transition-all disabled:opacity-50"
                          title="اعتماد نتائج الجرد وتحديث أرصدة المخزن تلقائياً"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>تسوية المخزن</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )))}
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
              <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-right text-xs">
                <thead>
                  <tr className="bg-gray-50 text-text-muted border-b border-border">
                    <th className="py-2.5 px-3 font-bold">الصنف</th>
                    <th className="py-2.5 px-3 font-bold">الباركود</th>
                    <th className="py-2.5 px-3 font-bold text-center">رصيد الدفاتر</th>
                    <th className="py-2.5 px-3 font-bold text-center">العدد الفعلي المجرود</th>
                    <th className="py-2.5 px-3 font-bold text-center">الفارق</th>
                    <th className="py-2.5 px-3 font-bold">ملاحظات العجز/الزيادة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(!selectedAudit.items || selectedAudit.items.length === 0) ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-text-muted font-semibold">
                        لا توجد أصناف مسجلة في هذا المستودع حتى الآن.
                      </td>
                    </tr>
                  ) : (
                    selectedAudit.items.map((it) => {
                      const hideSystem = selectedAudit.type === "blind" && !revealBlindCount;
                      const unit = it.product?.unit || "قطعة";
                      return (
                        <tr key={it.id} className="hover:bg-gray-50/50">
                          <td className="py-2.5 px-3 font-bold text-foreground">{it.product?.name || "صنف"}</td>
                          <td className="py-2.5 px-3 font-mono text-text-muted">{it.product?.barcode || "—"}</td>
                          <td className="py-2.5 px-3 text-center font-bold text-foreground">
                            {hideSystem ? (
                              <span className="text-text-muted italic bg-gray-100 px-2 py-0.5 rounded">
                                مخفي بالجرد الأعمى
                              </span>
                            ) : (
                              `${formatArNumber(it.system_quantity)} ${unit}`
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {selectedAudit.status === "completed" ? (
                              <span className="font-black text-foreground">
                                {formatArNumber(it.counted_quantity)} {unit}
                              </span>
                            ) : (
                              <input
                                type="number"
                                min="0"
                                step="0.01"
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
                                  Number(it.variance) === 0
                                    ? "text-primary"
                                    : Number(it.variance) > 0
                                    ? "text-blue-600 font-bold"
                                    : "text-red-600 font-bold"
                                }
                              >
                                {Number(it.variance) > 0 ? `+${formatArNumber(it.variance)}` : formatArNumber(it.variance)} {unit}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-text-muted">{it.notes || "—"}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              </div>

              <div className="bg-gray-50 rounded-xl p-3 flex items-center justify-between border border-border/60 text-xs">
                <span className="text-text-muted">صافي الفروقات الإجمالية للجلسة:</span>
                <span className="font-black text-sm text-foreground">
                  {selectedAudit.type === "blind" && !revealBlindCount
                    ? "يتم كشف الإجمالي بعد انتهاء العد الأعمى"
                    : `${Number(selectedAudit.total_variance) > 0 ? "+" : ""}${formatArNumber(selectedAudit.total_variance)} وحدة`}
                </span>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-4 border-t border-border flex flex-wrap items-center justify-between gap-2 mt-4">
              <button
                onClick={() => setSelectedAudit(null)}
                className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground"
              >
                إغلاق
              </button>

              {selectedAudit.status !== "completed" && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={async () => {
                      setErrorMsg(null);
                      setIsSubmitting(true);
                      try {
                        await handleSaveAuditCounts(selectedAudit);
                        setFeedbackMsg("تم حفظ أرقام العد الفعلي بنجاح");
                        await fetchAudits();
                        setTimeout(() => setFeedbackMsg(null), 4000);
                      } catch (err: any) {
                        setErrorMsg(err?.message || "تعذر حفظ أرقام الجرد");
                      } finally {
                        setIsSubmitting(false);
                      }
                    }}
                    className="bg-gray-100 hover:bg-gray-200 text-foreground px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>حفظ العد مؤقتاً</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleAutoBalance(selectedAudit.id)}
                    className="bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all flex items-center gap-2 disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>اعتماد وتسوية الأرصدة تلقائياً</span>
                  </button>
                </div>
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
                  required
                  value={newWarehouseId}
                  onChange={(e) => setNewWarehouseId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                >
                  <option value="">اختر المستودع</option>
                  {warehouses.map((wh) => (
                    <option key={wh.id} value={String(wh.id)}>
                      {wh.code} | {wh.name}
                    </option>
                  ))}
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
                    <span className="block font-black mb-0.5">جرد موجه</span>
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
                    <span className="block font-black mb-0.5">جرد أعمى</span>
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
                  disabled={isSubmitting}
                  className="bg-primary text-white px-5 py-2 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-60"
                >
                  {isSubmitting ? "جاري البدء..." : "بدء الجرد الآن"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
