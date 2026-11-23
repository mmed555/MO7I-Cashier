"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRightLeft,
  Boxes,
  PlusCircle,
  Search,
  Filter,
  ArrowRight,
  CheckCircle2,
  Clock,
  XCircle,
  Eye,
  X,
  Truck,
  ArrowDownLeft,
  Check,
  AlertCircle,
} from "lucide-react";
import type { WarehouseTransfer } from "@/lib/domain-types";

const INITIAL_TRANSFERS: WarehouseTransfer[] = [
  {
    id: 1,
    transfer_number: "TRF-20261123-0001",
    from_warehouse_id: 1,
    to_warehouse_id: 2,
    status: "approved",
    notes: "تحويل بضاعة تموينية لدعم فرع التجمع قبل عطلة نهاية الأسبوع",
    fromWarehouse: { id: 1, code: "WH-001", name: "المخزن الرئيسي (النرجس)", status: "active" },
    toWarehouse: { id: 2, code: "WH-002", name: "مستودع التبريد المركزي", status: "active" },
    created_by: 1,
    approved_by: 2,
    creator: { id: 1, name: "إبراهيم كمال" },
    approver: { id: 2, name: "مدير العمليات" },
    approved_at: "2026-11-23 09:30",
    created_at: "2026-11-23 08:15",
    items: [
      {
        id: 1,
        warehouse_transfer_id: 1,
        product_id: 101,
        quantity: 50,
        product: { id: 101, name: "جبن أبيض دومتي 500 جم", barcode: "6221101", unit: "علبة" },
      },
      {
        id: 2,
        warehouse_transfer_id: 1,
        product_id: 102,
        quantity: 30,
        product: { id: 102, name: "زبادي طبيعي جهينة 100 جم", barcode: "6221102", unit: "كوب" },
      },
    ],
  },
  {
    id: 2,
    transfer_number: "TRF-20261122-0004",
    from_warehouse_id: 3,
    to_warehouse_id: 1,
    status: "received",
    notes: "شحنة أرز وسكر مفرزة من مستودع العبور اللوجستي",
    fromWarehouse: { id: 3, code: "WH-003", name: "مستودع العبور اللوجستي", status: "active" },
    toWarehouse: { id: 1, code: "WH-001", name: "المخزن الرئيسي (النرجس)", status: "active" },
    created_by: 3,
    approved_by: 2,
    received_by: 1,
    creator: { id: 3, name: "سامح الدسوقي" },
    approver: { id: 2, name: "مدير العمليات" },
    receiver: { id: 1, name: "إبراهيم كمال" },
    approved_at: "2026-11-22 14:00",
    received_at: "2026-11-22 16:45",
    created_at: "2026-11-22 11:20",
    items: [
      {
        id: 3,
        warehouse_transfer_id: 2,
        product_id: 103,
        quantity: 200,
        received_quantity: 200,
        product: { id: 103, name: "أرز مصري ممتاز 5 كجم", barcode: "6221001", unit: "شيكارة" },
      },
    ],
  },
  {
    id: 3,
    transfer_number: "TRF-20261123-0002",
    from_warehouse_id: 1,
    to_warehouse_id: 3,
    status: "pending",
    notes: "طلب استعارة طارئ لفرع مدينة نصر",
    fromWarehouse: { id: 1, code: "WH-001", name: "المخزن الرئيسي (النرجس)", status: "active" },
    toWarehouse: { id: 3, code: "WH-003", name: "مستودع العبور اللوجستي", status: "active" },
    created_by: 1,
    creator: { id: 1, name: "إبراهيم كمال" },
    created_at: "2026-11-23 10:10",
    items: [
      {
        id: 4,
        warehouse_transfer_id: 3,
        product_id: 104,
        quantity: 40,
        product: { id: 104, name: "زيت عباد الشمس 1.5 لتر", barcode: "6221002", unit: "زجاجة" },
      },
    ],
  },
];

export default function TransfersPage() {
  const [transfers, setTransfers] = useState<WarehouseTransfer[]>(INITIAL_TRANSFERS);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedTransfer, setSelectedTransfer] = useState<WarehouseTransfer | null>(null);
  const [isNewTransferOpen, setIsNewTransferOpen] = useState(false);

  // New transfer form state
  const [newFromWarehouse, setNewFromWarehouse] = useState("1");
  const [newToWarehouse, setNewToWarehouse] = useState("2");
  const [newNotes, setNewNotes] = useState("");
  const [selectedProduct, setSelectedProduct] = useState("101");
  const [transferQuantity, setTransferQuantity] = useState("20");

  const filteredTransfers = transfers.filter((tr) => {
    const matchesSearch =
      tr.transfer_number.toLowerCase().includes(search.toLowerCase()) ||
      tr.fromWarehouse?.name.toLowerCase().includes(search.toLowerCase()) ||
      tr.toWarehouse?.name.toLowerCase().includes(search.toLowerCase());

    const matchesStatus = statusFilter === "all" || tr.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleApprove = (id: number) => {
    setTransfers(
      transfers.map((tr) =>
        tr.id === id
          ? {
              ...tr,
              status: "approved",
              approver: { id: 99, name: "المدير الحالي" },
              approved_at: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
            }
          : tr
      )
    );
    if (selectedTransfer?.id === id) {
      setSelectedTransfer({
        ...selectedTransfer,
        status: "approved",
        approver: { id: 99, name: "المدير الحالي" },
      });
    }
  };

  const handleReceive = (id: number) => {
    setTransfers(
      transfers.map((tr) =>
        tr.id === id
          ? {
              ...tr,
              status: "received",
              receiver: { id: 99, name: "أمين المستودع الوجهة" },
              received_at: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
            }
          : tr
      )
    );
    if (selectedTransfer?.id === id) {
      setSelectedTransfer({
        ...selectedTransfer,
        status: "received",
        receiver: { id: 99, name: "أمين المستودع الوجهة" },
      });
    }
  };

  const handleReject = (id: number) => {
    setTransfers(
      transfers.map((tr) =>
        tr.id === id
          ? {
              ...tr,
              status: "rejected",
              notes: (tr.notes ? tr.notes + " | " : "") + "تم رفض التحويل من قبل الإدارة",
            }
          : tr
      )
    );
    if (selectedTransfer?.id === id) {
      setSelectedTransfer({ ...selectedTransfer, status: "rejected" });
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newFromWarehouse === newToWarehouse) {
      alert("لا يمكن التحويل من وإلى نفس المستودع.");
      return;
    }

    const warehouseMap: Record<string, { code: string; name: string }> = {
      "1": { code: "WH-001", name: "المخزن الرئيسي (النرجس)" },
      "2": { code: "WH-002", name: "مستودع التبريد المركزي" },
      "3": { code: "WH-003", name: "مستودع العبور اللوجستي" },
    };

    const productMap: Record<string, { name: string; barcode: string; unit: string }> = {
      "101": { name: "جبن أبيض دومتي 500 جم", barcode: "6221101", unit: "علبة" },
      "102": { name: "زبادي طبيعي جهينة 100 جم", barcode: "6221102", unit: "كوب" },
      "103": { name: "أرز مصري ممتاز 5 كجم", barcode: "6221001", unit: "شيكارة" },
      "104": { name: "زيت عباد الشمس 1.5 لتر", barcode: "6221002", unit: "زجاجة" },
    };

    const newTr: WarehouseTransfer = {
      id: Date.now(),
      transfer_number: `TRF-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-00${
        transfers.length + 1
      }`,
      from_warehouse_id: parseInt(newFromWarehouse),
      to_warehouse_id: parseInt(newToWarehouse),
      status: "pending",
      notes: newNotes,
      fromWarehouse: { id: parseInt(newFromWarehouse), status: "active", ...warehouseMap[newFromWarehouse] },
      toWarehouse: { id: parseInt(newToWarehouse), status: "active", ...warehouseMap[newToWarehouse] },
      creator: { id: 1, name: "مسؤول المخزون" },
      created_at: "الآن",
      items: [
        {
          id: Date.now(),
          warehouse_transfer_id: Date.now(),
          product_id: parseInt(selectedProduct),
          quantity: parseFloat(transferQuantity),
          product: { id: parseInt(selectedProduct), ...productMap[selectedProduct] },
        },
      ],
    };

    setTransfers([newTr, ...transfers]);
    setIsNewTransferOpen(false);
    setNewNotes("");
  };

  return (
    <div className="space-y-6">
      {/* Header with Navigation */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-muted mb-1">
            <Link href="/admin/inventory" className="hover:text-primary transition-colors">
              المخازن والجرد
            </Link>
            <span>/</span>
            <span className="text-foreground font-bold">التحويلات بين الفروع والمستودعات</span>
          </div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-primary" />
            <span>التحويلات المخزنية ومتابعة حركة الشحن</span>
          </h2>
          <p className="text-xs text-text-muted mt-1">
            إصدار أذونات التحويل، دورة الاعتماد المتعددة (طلب &larr; موافقة &larr; استلام)، وتحديث الأرصدة آلياً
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
            onClick={() => setIsNewTransferOpen(true)}
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
          >
            <PlusCircle className="w-4 h-4" />
            <span>إنشاء إذن تحويل جديد</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">إجمالي التحويلات</p>
            <p className="text-2xl font-black text-foreground mt-1">{transfers.length}</p>
            <span className="text-[11px] text-text-muted">طلب مسجل بالنظام</span>
          </div>
          <div className="p-3 bg-primary/10 text-primary rounded-xl">
            <ArrowRightLeft className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">بانتظار الموافقة</p>
            <p className="text-2xl font-black text-amber-600 mt-1">
              {transfers.filter((t) => t.status === "pending").length}
            </p>
            <span className="text-[11px] text-amber-600 font-semibold">كميات محجوزة بالمصدر</span>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">معتمدة وقيد النقل</p>
            <p className="text-2xl font-black text-blue-600 mt-1">
              {transfers.filter((t) => t.status === "approved").length}
            </p>
            <span className="text-[11px] text-blue-600 font-semibold">جاهزة للتفريغ والاستلام</span>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <Truck className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">مكتملة ومستلمة</p>
            <p className="text-2xl font-black text-emerald-600 mt-1">
              {transfers.filter((t) => t.status === "received").length}
            </p>
            <span className="text-[11px] text-emerald-600 font-semibold">تم ترحيل أرصدتها</span>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-border shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="بحث برقم التحويل، أو اسم المخزن المصدر/الوجهة..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-3 pr-9 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-3.5 h-3.5 text-text-muted" />
          <span className="text-xs text-text-muted">الحالة:</span>
          {["all", "pending", "approved", "received", "rejected"].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === st
                  ? "bg-primary text-white shadow-sm"
                  : "bg-gray-50 text-text-muted hover:bg-gray-100"
              }`}
            >
              {st === "all"
                ? "الكل"
                : st === "pending"
                ? "قيد الانتظار"
                : st === "approved"
                ? "معتمد"
                : st === "received"
                ? "مستلم"
                : "مرفوض"}
            </button>
          ))}
        </div>
      </div>

      {/* Transfers Table */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="bg-gray-50/75 text-text-muted border-b border-border">
                <th className="py-3 px-4 font-bold">رقم الإذن</th>
                <th className="py-3 px-4 font-bold">من مستودع (المصدر)</th>
                <th className="py-3 px-4 font-bold">إلى مستودع (الوجهة)</th>
                <th className="py-3 px-4 font-bold">الأصناف والكميات</th>
                <th className="py-3 px-4 font-bold">تاريخ الطلب</th>
                <th className="py-3 px-4 font-bold">الحالة</th>
                <th className="py-3 px-4 font-bold text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredTransfers.map((tr) => (
                <tr key={tr.id} className="hover:bg-gray-50/60 transition-colors">
                  <td className="py-3 px-4">
                    <span className="font-mono font-bold text-foreground">{tr.transfer_number}</span>
                    {tr.notes && (
                      <p className="text-[11px] text-text-muted truncate max-w-xs">{tr.notes}</p>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-bold text-foreground">{tr.fromWarehouse?.name}</span>
                    <span className="block text-[10px] text-text-muted">كود: {tr.fromWarehouse?.code}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-bold text-foreground">{tr.toWarehouse?.name}</span>
                    <span className="block text-[10px] text-text-muted">كود: {tr.toWarehouse?.code}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-black text-primary">
                      {tr.items?.reduce((acc, curr) => acc + curr.quantity, 0)} قطعة
                    </span>
                    <span className="text-[11px] text-text-muted block">({tr.items?.length ?? 0} صنف)</span>
                  </td>
                  <td className="py-3 px-4 text-text-muted">{tr.created_at}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-[10px] font-black px-2.5 py-1 rounded-full ${
                        tr.status === "received"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : tr.status === "approved"
                          ? "bg-blue-50 text-blue-700 border border-blue-200"
                          : tr.status === "pending"
                          ? "bg-amber-50 text-amber-700 border border-amber-200"
                          : "bg-red-50 text-red-700 border border-red-200"
                      }`}
                    >
                      {tr.status === "received"
                        ? "تم الاستلام"
                        : tr.status === "approved"
                        ? "معتمد للشحن"
                        : tr.status === "pending"
                        ? "قيد المراجعة"
                        : "مرفوض"}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        onClick={() => setSelectedTransfer(tr)}
                        className="p-1.5 hover:bg-gray-100 rounded-lg text-text-muted hover:text-foreground transition-all"
                        title="تفاصيل الإذن"
                      >
                        <Eye className="w-4 h-4" />
                      </button>

                      {tr.status === "pending" && (
                        <>
                          <button
                            onClick={() => handleApprove(tr.id)}
                            className="flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all"
                            title="الموافقة على التحويل"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>موافقة</span>
                          </button>
                          <button
                            onClick={() => handleReject(tr.id)}
                            className="flex items-center gap-1 bg-red-50 hover:bg-red-100 text-red-700 px-2 py-1 rounded-lg text-[11px] font-bold transition-all"
                            title="رفض الإذن وإلغاء حجز الرصيد"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>رفض</span>
                          </button>
                        </>
                      )}

                      {tr.status === "approved" && (
                        <button
                          onClick={() => handleReceive(tr.id)}
                          className="flex items-center gap-1 bg-primary text-white hover:bg-primary/90 px-3 py-1 rounded-lg text-[11px] font-bold shadow-sm transition-all"
                          title="تأكيد استلام الشحنة بالمخزن الوجهة وترحيل الأرصدة"
                        >
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                          <span>استلام وترحيل</span>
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

      {/* Transfer Details Modal */}
      {selectedTransfer && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <div>
                <h3 className="text-base font-black text-foreground flex items-center gap-2">
                  <ArrowRightLeft className="w-5 h-5 text-primary" />
                  <span>تفاصيل إذن التحويل: {selectedTransfer.transfer_number}</span>
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  من {selectedTransfer.fromWarehouse?.name} إلى {selectedTransfer.toWarehouse?.name}
                </p>
              </div>
              <button
                onClick={() => setSelectedTransfer(null)}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-gray-50 p-3 rounded-xl border border-border/50 text-xs">
                <div>
                  <span className="text-text-muted block">الحالة الحالية:</span>
                  <span className="font-bold text-foreground">
                    {selectedTransfer.status === "received"
                      ? "تم الاستلام والترحيل"
                      : selectedTransfer.status === "approved"
                      ? "معتمد للشحن"
                      : selectedTransfer.status === "pending"
                      ? "بانتظار الموافقة"
                      : "مرفوض"}
                  </span>
                </div>
                <div>
                  <span className="text-text-muted block">منشئ الطلب:</span>
                  <span className="font-bold text-foreground">{selectedTransfer.creator?.name || "—"}</span>
                </div>
                <div>
                  <span className="text-text-muted block">المعتمد / المستلم:</span>
                  <span className="font-bold text-foreground">
                    {selectedTransfer.receiver?.name || selectedTransfer.approver?.name || "—"}
                  </span>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-foreground mb-2">قائمة الأصناف المحولة:</h4>
                <div className="border border-border rounded-xl overflow-hidden">
                  <table className="w-full text-right text-xs">
                    <thead>
                      <tr className="bg-gray-50 text-text-muted border-b border-border">
                        <th className="py-2 px-3 font-bold">الصنف</th>
                        <th className="py-2 px-3 font-bold">الباركود</th>
                        <th className="py-2 px-3 font-bold text-center">الكمية المطلوبة</th>
                        <th className="py-2 px-3 font-bold text-center">الكمية المستلمة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {selectedTransfer.items?.map((it) => (
                        <tr key={it.id}>
                          <td className="py-2 px-3 font-bold text-foreground">{it.product?.name}</td>
                          <td className="py-2 px-3 font-mono text-text-muted">{it.product?.barcode}</td>
                          <td className="py-2 px-3 text-center font-bold text-foreground">
                            {it.quantity} {it.product?.unit}
                          </td>
                          <td className="py-2 px-3 text-center font-black text-emerald-600">
                            {selectedTransfer.status === "received"
                              ? `${it.received_quantity ?? it.quantity} ${it.product?.unit}`
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {selectedTransfer.notes && (
                <div className="bg-gray-50 p-3 rounded-xl border border-border/50 text-xs">
                  <span className="font-bold text-foreground block mb-0.5">ملاحظات:</span>
                  <p className="text-text-muted">{selectedTransfer.notes}</p>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-border flex items-center justify-between mt-5">
              <button
                onClick={() => setSelectedTransfer(null)}
                className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground"
              >
                إغلاق
              </button>

              <div className="flex items-center gap-2">
                {selectedTransfer.status === "pending" && (
                  <button
                    onClick={() => handleApprove(selectedTransfer.id)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20"
                  >
                    اعتماد التحويل الآن
                  </button>
                )}
                {selectedTransfer.status === "approved" && (
                  <button
                    onClick={() => handleReceive(selectedTransfer.id)}
                    className="bg-primary text-white hover:bg-primary/90 px-4 py-2 rounded-xl text-xs font-bold shadow-md shadow-primary/20"
                  >
                    تأكيد الاستلام بالمخزن
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Transfer Request Modal */}
      {isNewTransferOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-primary" />
                <span>إنشاء طلب تحويل بضاعة بين المخازن</span>
              </h3>
              <button
                onClick={() => setIsNewTransferOpen(false)}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">المستودع المصدر (من) *</label>
                  <select
                    value={newFromWarehouse}
                    onChange={(e) => setNewFromWarehouse(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  >
                    <option value="1">WH-001 | المخزن الرئيسي (النرجس)</option>
                    <option value="2">WH-002 | مستودع التبريد المركزي</option>
                    <option value="3">WH-003 | مستودع العبور اللوجستي</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">المستودع الوجهة (إلى) *</label>
                  <select
                    value={newToWarehouse}
                    onChange={(e) => setNewToWarehouse(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  >
                    <option value="2">WH-002 | مستودع التبريد المركزي</option>
                    <option value="1">WH-001 | المخزن الرئيسي (النرجس)</option>
                    <option value="3">WH-003 | مستودع العبور اللوجستي</option>
                  </select>
                </div>
              </div>

              <div className="border border-border/80 rounded-xl p-3 bg-gray-50/50 space-y-3">
                <h4 className="text-xs font-bold text-foreground">الصنف والكمية المطلوبة</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-text-muted mb-1">الصنف *</label>
                    <select
                      value={selectedProduct}
                      onChange={(e) => setSelectedProduct(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-border rounded-xl text-foreground"
                    >
                      <option value="101">جبن أبيض دومتي 500 جم</option>
                      <option value="102">زبادي طبيعي جهينة 100 جم</option>
                      <option value="103">أرز مصري ممتاز 5 كجم</option>
                      <option value="104">زيت عباد الشمس 1.5 لتر</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-text-muted mb-1">الكمية المحولة *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={transferQuantity}
                      onChange={(e) => setTransferQuantity(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-border rounded-xl text-foreground"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">سبب التحويل أو ملاحظات</label>
                <textarea
                  rows={2}
                  placeholder="سبب النقل، رقم لوحة الشاحنة، اسم السائق..."
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsNewTransferOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="bg-primary text-white px-5 py-2 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
                >
                  إرسال طلب التحويل
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
