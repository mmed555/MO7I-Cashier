"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Boxes,
  PlusCircle,
  Search,
  Filter,
  ArrowRight,
  Trash2,
  DollarSign,
  Calendar,
  XCircle,
  Eye,
  X,
  FileText,
  Clock,
  CheckCircle2,
} from "lucide-react";
import type { DamagedGoods } from "@/lib/domain-types";

const INITIAL_WASTE_ITEMS: DamagedGoods[] = [
  {
    id: 1,
    tracking_number: "DMG-20261123-0001",
    warehouse_id: 1,
    product_id: 101,
    quantity: 6,
    cost_value: 28,
    total_cost: 168,
    reason: "damaged",
    disposal_status: "disposed",
    notes: "سقوط الكراتين أثناء التفريغ من شاحنة المورد",
    warehouse: { id: 1, code: "WH-001", name: "المخزن الرئيسي (النرجس)", status: "active" },
    product: {
      id: 101,
      name: "زيت عباد الشمس 1.5 لتر",
      barcode: "6221002",
      price: 65,
      purchase_price: 28,
      unit: "زجاجة",
    },
    recorder: { id: 10, name: "إبراهيم كمال" },
    created_at: "2026-11-23 09:15",
    disposed_at: "2026-11-23 09:30",
  },
  {
    id: 2,
    tracking_number: "DMG-20261122-0003",
    warehouse_id: 2,
    product_id: 102,
    quantity: 15,
    cost_value: 12,
    total_cost: 180,
    reason: "expired",
    disposal_status: "written_off",
    notes: "انتهاء فترة الصلاحية في ثلاجة حفظ الألبان",
    warehouse: { id: 2, code: "WH-002", name: "مستودع التبريد المركزي", status: "active" },
    product: {
      id: 102,
      name: "زبادي طبيعي جهينة 100 جم",
      barcode: "6221102",
      price: 18,
      purchase_price: 12,
      unit: "كوب",
    },
    recorder: { id: 11, name: "أحمد عبد الله" },
    created_at: "2026-11-22 14:00",
    disposed_at: "2026-11-22 15:00",
  },
  {
    id: 3,
    tracking_number: "DMG-20261121-0002",
    warehouse_id: 1,
    product_id: 103,
    quantity: 2,
    cost_value: 85,
    total_cost: 170,
    reason: "lost",
    disposal_status: "pending",
    notes: "عجز غير مبرر في الرفوف جاري مراجعة كاميرات المراقبة",
    warehouse: { id: 1, code: "WH-001", name: "المخزن الرئيسي (النرجس)", status: "active" },
    product: {
      id: 103,
      name: "دجاج مجمد الوطنية 1 كجم",
      barcode: "6221201",
      price: 110,
      purchase_price: 85,
      unit: "كيس",
    },
    recorder: { id: 10, name: "إبراهيم كمال" },
    created_at: "2026-11-21 16:30",
  },
];

export default function WastePage() {
  const [wasteItems, setWasteItems] = useState<DamagedGoods[]>(INITIAL_WASTE_ITEMS);
  const [search, setSearch] = useState("");
  const [reasonFilter, setReasonFilter] = useState<string>("all");
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<DamagedGoods | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    warehouse_id: "1",
    product_id: "101",
    quantity: "1",
    cost_value: "28",
    reason: "damaged" as "damaged" | "expired" | "lost" | "other",
    notes: "",
  });

  const filteredItems = wasteItems.filter((item) => {
    const matchesSearch =
      item.tracking_number.toLowerCase().includes(search.toLowerCase()) ||
      item.product?.name.toLowerCase().includes(search.toLowerCase()) ||
      item.warehouse?.name.toLowerCase().includes(search.toLowerCase());

    const matchesReason = reasonFilter === "all" || item.reason === reasonFilter;
    return matchesSearch && matchesReason;
  });

  const totalFinancialLoss = wasteItems.reduce((acc, curr) => acc + curr.total_cost, 0);
  const totalUnitsLost = wasteItems.reduce((acc, curr) => acc + curr.quantity, 0);

  const handleRecordSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const whMap: Record<string, { code: string; name: string }> = {
      "1": { code: "WH-001", name: "المخزن الرئيسي (النرجس)" },
      "2": { code: "WH-002", name: "مستودع التبريد المركزي" },
      "3": { code: "WH-003", name: "مستودع العبور اللوجستي" },
    };

    const prodMap: Record<string, { name: string; barcode: string; unit: string; price: number }> = {
      "101": { name: "زيت عباد الشمس 1.5 لتر", barcode: "6221002", unit: "زجاجة", price: 65 },
      "102": { name: "زبادي طبيعي جهينة 100 جم", barcode: "6221102", unit: "كوب", price: 18 },
      "103": { name: "دجاج مجمد الوطنية 1 كجم", barcode: "6221201", unit: "كيس", price: 110 },
      "104": { name: "أرز مصري ممتاز 5 كجم", barcode: "6221001", unit: "شيكارة", price: 35 },
    };

    const qty = parseFloat(formData.quantity) || 1;
    const cost = parseFloat(formData.cost_value) || 20;

    const newItem: DamagedGoods = {
      id: Date.now(),
      tracking_number: `DMG-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-00${
        wasteItems.length + 1
      }`,
      warehouse_id: parseInt(formData.warehouse_id),
      product_id: parseInt(formData.product_id),
      quantity: qty,
      cost_value: cost,
      total_cost: qty * cost,
      reason: formData.reason,
      disposal_status: "disposed",
      notes: formData.notes,
      warehouse: { id: parseInt(formData.warehouse_id), status: "active", ...whMap[formData.warehouse_id] },
      product: {
        id: parseInt(formData.product_id),
        purchase_price: cost,
        ...prodMap[formData.product_id],
      },
      recorder: { id: 99, name: "أمين المخزن الحالي" },
      created_at: "الآن",
      disposed_at: "الآن",
    };

    setWasteItems([newItem, ...wasteItems]);
    setIsRecordOpen(false);
    setFormData({
      warehouse_id: "1",
      product_id: "101",
      quantity: "1",
      cost_value: "28",
      reason: "damaged",
      notes: "",
    });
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
            <span className="text-foreground font-bold">التالف ومنتهي الصلاحية والهوالك</span>
          </div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-red-600" />
            <span>إدارة البضاعة التالفة والهوالك وخسائر المخزون</span>
          </h2>
          <p className="text-xs text-text-muted mt-1">
            إثبات المنتجات التالفة والمنتهية، خصمها المباشر من رصيد المستودع، وحساب الأثر المالي على تكلفة النشاط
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
            onClick={() => setIsRecordOpen(true)}
            className="flex items-center gap-2 bg-red-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-red-600/20 hover:bg-red-700 transition-all"
          >
            <PlusCircle className="w-4 h-4" />
            <span>تسجيل بضاعة تالفة / هالكة</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">إجمالي الخسارة المالية</p>
            <p className="text-2xl font-black text-red-600 mt-1">
              {totalFinancialLoss.toLocaleString()} ج.م
            </p>
            <span className="text-[11px] text-text-muted">تكلفة البضاعة المهدورة</span>
          </div>
          <div className="p-3 bg-red-50 text-red-600 rounded-xl">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">إجمالي الكميات الهالكة</p>
            <p className="text-2xl font-black text-foreground mt-1">{totalUnitsLost} وحدة</p>
            <span className="text-[11px] text-text-muted">تم استبعادها من المخازن</span>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <Trash2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">منتهي الصلاحية</p>
            <p className="text-2xl font-black text-purple-600 mt-1">
              {wasteItems.filter((w) => w.reason === "expired").length} حالات
            </p>
            <span className="text-[11px] text-purple-600 font-semibold">بسبب انقضاء التاريخ</span>
          </div>
          <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
            <Calendar className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">كسر وتلف ميكانيكي</p>
            <p className="text-2xl font-black text-blue-600 mt-1">
              {wasteItems.filter((w) => w.reason === "damaged").length} حالات
            </p>
            <span className="text-[11px] text-blue-600 font-semibold">حوادث نقل وتخزين</span>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-border shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="بحث برقم المحضر، اسم الصنف، أو المستودع..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-3 pr-9 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-3.5 h-3.5 text-text-muted" />
          <span className="text-xs text-text-muted">السبب:</span>
          {["all", "damaged", "expired", "lost"].map((rs) => (
            <button
              key={rs}
              onClick={() => setReasonFilter(rs)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                reasonFilter === rs
                  ? "bg-red-600 text-white shadow-sm"
                  : "bg-gray-50 text-text-muted hover:bg-gray-100"
              }`}
            >
              {rs === "all"
                ? "الكل"
                : rs === "damaged"
                ? "تلف وكسر"
                : rs === "expired"
                ? "انتهاء صلاحية"
                : "فقد وعجز"}
            </button>
          ))}
        </div>
      </div>

      {/* Waste Items Table */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="bg-gray-50/75 text-text-muted border-b border-border">
                <th className="py-3 px-4 font-bold">رقم محضر الهالك</th>
                <th className="py-3 px-4 font-bold">المستودع</th>
                <th className="py-3 px-4 font-bold">الصنف المتضرر</th>
                <th className="py-3 px-4 font-bold text-center">الكمية</th>
                <th className="py-3 px-4 font-bold">تكلفة الوحدة</th>
                <th className="py-3 px-4 font-bold">إجمالي الخسارة</th>
                <th className="py-3 px-4 font-bold">سبب الإتلاف</th>
                <th className="py-3 px-4 font-bold">حالة التخلص</th>
                <th className="py-3 px-4 font-bold text-center">التفاصيل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredItems.map((item) => (
                <tr key={item.id} className="hover:bg-gray-50/60 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-foreground">
                    {item.tracking_number}
                    <span className="block text-[10px] text-text-muted">{item.created_at}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-bold text-foreground">{item.warehouse?.name}</span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-bold text-foreground">{item.product?.name}</span>
                    <span className="block text-[10px] text-text-muted font-mono">{item.product?.barcode}</span>
                  </td>
                  <td className="py-3 px-4 text-center font-black text-red-600">
                    {item.quantity} {item.product?.unit}
                  </td>
                  <td className="py-3 px-4 text-text-muted">{item.cost_value} ج.م</td>
                  <td className="py-3 px-4 font-black text-red-600 text-sm">
                    {item.total_cost.toLocaleString()} ج.م
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                        item.reason === "expired"
                          ? "bg-purple-50 text-purple-700 border border-purple-200"
                          : item.reason === "damaged"
                          ? "bg-red-50 text-red-700 border border-red-200"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                      }`}
                    >
                      {item.reason === "expired"
                        ? "منتهي الصلاحية"
                        : item.reason === "damaged"
                        ? "تالف / مكسور"
                        : "مفقود"}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        item.disposal_status === "disposed"
                          ? "bg-emerald-50 text-emerald-700"
                          : item.disposal_status === "written_off"
                          ? "bg-gray-100 text-gray-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {item.disposal_status === "disposed"
                        ? "تم الإعدام"
                        : item.disposal_status === "written_off"
                        ? "شطب دفتري"
                        : "قيد المراجعة"}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <button
                      onClick={() => setSelectedItem(item)}
                      className="p-1.5 hover:bg-gray-100 rounded-lg text-text-muted hover:text-foreground transition-all"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Waste Modal */}
      {isRecordOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-red-600" />
                <span>إثبات بضاعة تالفة أو منتهية الصلاحية</span>
              </h3>
              <button
                onClick={() => setIsRecordOpen(false)}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">المستودع *</label>
                  <select
                    value={formData.warehouse_id}
                    onChange={(e) => setFormData({ ...formData, warehouse_id: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  >
                    <option value="1">WH-001 | المخزن الرئيسي (النرجس)</option>
                    <option value="2">WH-002 | مستودع التبريد المركزي</option>
                    <option value="3">WH-003 | مستودع العبور اللوجستي</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">الصنف المتضرر *</label>
                  <select
                    value={formData.product_id}
                    onChange={(e) => setFormData({ ...formData, product_id: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  >
                    <option value="101">زيت عباد الشمس 1.5 لتر</option>
                    <option value="102">زبادي طبيعي جهينة 100 جم</option>
                    <option value="103">دجاج مجمد الوطنية 1 كجم</option>
                    <option value="104">أرز مصري ممتاز 5 كجم</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">الكمية التالفة *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">تكلفة شراء الوحدة *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    required
                    value={formData.cost_value}
                    onChange={(e) => setFormData({ ...formData, cost_value: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">سبب الإتلاف *</label>
                  <select
                    value={formData.reason}
                    onChange={(e) => setFormData({ ...formData, reason: e.target.value as any })}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  >
                    <option value="damaged">كسر وتلف مادي</option>
                    <option value="expired">انتهاء الصلاحية</option>
                    <option value="lost">فقد أو عجز جرد</option>
                    <option value="other">أسباب أخرى</option>
                  </select>
                </div>
              </div>

              <div className="bg-red-50 p-3 rounded-xl border border-red-200 flex items-center justify-between text-xs">
                <span className="text-red-800 font-medium">الخسارة المالية الإجمالية المقدرة:</span>
                <span className="font-black text-sm text-red-600">
                  {((parseFloat(formData.quantity) || 0) * (parseFloat(formData.cost_value) || 0)).toLocaleString()}{" "}
                  ج.م
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">تفاصيل الواقعة أو الملاحظات</label>
                <textarea
                  rows={2}
                  placeholder="رقم التشغيلة، سبب الكسر، اسم الموظف المسؤول..."
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsRecordOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="bg-red-600 text-white px-5 py-2 rounded-xl text-xs font-bold shadow-md shadow-red-600/20 hover:bg-red-700 transition-all"
                >
                  تسجيل وخصم من المخزن
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Details Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <FileText className="w-5 h-5 text-red-600" />
                <span>محضر إتلاف بضاعة: {selectedItem.tracking_number}</span>
              </h3>
              <button
                onClick={() => setSelectedItem(null)}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-gray-50 p-3 rounded-xl border border-border/50 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-text-muted">المستودع:</span>
                  <span className="font-bold text-foreground">{selectedItem.warehouse?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">الصنف:</span>
                  <span className="font-bold text-foreground">{selectedItem.product?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">الكمية التالفة:</span>
                  <span className="font-black text-red-600">
                    {selectedItem.quantity} {selectedItem.product?.unit}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">إجمالي التكلفة:</span>
                  <span className="font-black text-red-600">{selectedItem.total_cost} ج.م</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">المسؤول عن التسجيل:</span>
                  <span className="font-medium text-foreground">{selectedItem.recorder?.name || "—"}</span>
                </div>
              </div>

              {selectedItem.notes && (
                <div className="p-3 bg-gray-50 rounded-xl border border-border/50">
                  <span className="font-bold text-foreground block mb-1">الملاحظات:</span>
                  <p className="text-text-muted">{selectedItem.notes}</p>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-border flex justify-end mt-4">
              <button
                onClick={() => setSelectedItem(null)}
                className="bg-primary text-white px-5 py-2 rounded-xl text-xs font-bold"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
