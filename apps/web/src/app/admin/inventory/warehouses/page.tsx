"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Warehouse,
  Boxes,
  PlusCircle,
  Search,
  Filter,
  ArrowRight,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Phone,
  MapPin,
  User,
  Eye,
  Edit2,
  X,
} from "lucide-react";
import type { Warehouse as WarehouseType } from "@/lib/domain-types";

// Initial mock data mirroring backend schema for offline/client preview
const INITIAL_WAREHOUSES: WarehouseType[] = [
  {
    id: 1,
    code: "WH-001",
    name: "مخزن الفرع الرئيسي (النرجس)",
    address: "شارع التسعين الشمالي، التجمع الخامس، القاهرة",
    phone: "+20 100 234 5678",
    status: "active",
    total_stock: 1420,
    inventory_count: 85,
    keeper: { id: 101, name: "م. إبراهيم كمال", email: "ibrahim@muqtarin.example" },
    notes: "المستودع الرئيسي المغذي لجميع نقاط البيع بالقاهرة الجديدة",
  },
  {
    id: 2,
    code: "WH-002",
    name: "مستودع التبريد والتجميد المركزي",
    address: "المنطقة الصناعية الثالثة، مدينة بدر",
    phone: "+20 111 889 4433",
    status: "active",
    total_stock: 580,
    inventory_count: 24,
    keeper: { id: 102, name: "أحمد عبد الله", email: "abdullah@muqtarin.example" },
    notes: "مخصص للمنتجات الغذائية المبردة والمجمدة وسلسلة التبريد",
  },
  {
    id: 3,
    code: "WH-003",
    name: "مستودع العبور اللوجستي",
    address: "سوق العبور، قطاع ج",
    phone: "+20 122 765 4321",
    status: "active",
    total_stock: 2150,
    inventory_count: 140,
    keeper: { id: 103, name: "سامح الدسوقي", email: "sameh@muqtarin.example" },
    notes: "استقبال البضائع وشحنات الموردين والفرز وإعادة التوزيع",
  },
  {
    id: 4,
    code: "WH-004",
    name: "مخزن المعادي القديم",
    address: "شارع النصر، المعادي، القاهرة",
    phone: "+20 102 334 1122",
    status: "suspended",
    total_stock: 0,
    inventory_count: 0,
    keeper: { id: 104, name: "محمد فؤاد", email: "fouad@muqtarin.example" },
    notes: "موقوف مؤقتاً لأعمال الصيانة والتجديد السنوية",
  },
];

export default function WarehousesPage() {
  const [warehouses, setWarehouses] = useState<WarehouseType[]>(INITIAL_WAREHOUSES);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedWarehouseForStock, setSelectedWarehouseForStock] = useState<WarehouseType | null>(null);
  const [safetyAlertMessage, setSafetyAlertMessage] = useState<string | null>(null);

  // Form states for creating a new warehouse
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    address: "",
    phone: "",
    keeper_name: "",
    notes: "",
  });

  const filteredWarehouses = warehouses.filter((wh) => {
    const matchesSearch =
      wh.name.toLowerCase().includes(search.toLowerCase()) ||
      wh.code.toLowerCase().includes(search.toLowerCase()) ||
      (wh.address && wh.address.toLowerCase().includes(search.toLowerCase()));

    const matchesStatus = statusFilter === "all" || wh.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) return;

    const newWarehouse: WarehouseType = {
      id: Date.now(),
      code: formData.code || `WH-00${warehouses.length + 1}`,
      name: formData.name,
      address: formData.address,
      phone: formData.phone,
      status: "active",
      total_stock: 0,
      inventory_count: 0,
      keeper: formData.keeper_name
        ? { id: Date.now() + 1, name: formData.keeper_name, email: "staff@muqtarin.example" }
        : null,
      notes: formData.notes,
    };

    setWarehouses([newWarehouse, ...warehouses]);
    setIsCreateOpen(false);
    setFormData({ name: "", code: "", address: "", phone: "", keeper_name: "", notes: "" });
  };

  // Enforce safety rule: Cannot suspend or archive warehouse with positive stock
  const handleStatusToggle = (wh: WarehouseType, targetStatus: "active" | "suspended" | "archived") => {
    if ((targetStatus === "suspended" || targetStatus === "archived") && (wh.total_stock ?? 0) > 0) {
      setSafetyAlertMessage(
        `قاعدة أمان المخازن: لا يمكن تحويل المخزن (${wh.name}) إلى حالة "${
          targetStatus === "suspended" ? "موقوف" : "مؤرشف"
        }" لوجود رصيد بضاعة فعلي (${wh.total_stock} وحدة). يرجى تحويل أو تسوية الرصيد أولاً.`
      );
      return;
    }

    setWarehouses(
      warehouses.map((item) => (item.id === wh.id ? { ...item, status: targetStatus } : item))
    );
  };

  return (
    <div className="space-y-6">
      {/* Header with Navigation Breadcrumb */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-muted mb-1">
            <Link href="/admin/inventory" className="hover:text-primary transition-colors">
              المخازن والجرد
            </Link>
            <span>/</span>
            <span className="text-foreground font-bold">دليل المستودعات والفروع</span>
          </div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            <Warehouse className="w-5 h-5 text-primary" />
            <span>إدارة المستودعات ومواقع التخزين</span>
          </h2>
          <p className="text-xs text-text-muted mt-1">
            تعريف المستودعات الرئيسية والفرعية، ربط مسؤولي العهدة، ومراقبة الطاقة الاستيعابية
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin/inventory"
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-text-muted bg-gray-50 hover:bg-gray-100 transition-all border border-border"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>لوحة المؤشرات</span>
          </Link>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
          >
            <PlusCircle className="w-4 h-4" />
            <span>إضافة مستودع جديد</span>
          </button>
        </div>
      </div>

      {/* Safety Alert Modal */}
      {safetyAlertMessage && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 p-4 rounded-2xl flex items-start justify-between gap-3 shadow-sm animate-in fade-in duration-200">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-black text-amber-900">تنبيه حماية سلامة المخزون (Inventory Safety Rule)</h4>
              <p className="text-xs text-amber-800 mt-1 leading-relaxed">{safetyAlertMessage}</p>
            </div>
          </div>
          <button
            onClick={() => setSafetyAlertMessage(null)}
            className="text-amber-700 hover:text-amber-950 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">إجمالي المستودعات</p>
            <p className="text-2xl font-black text-foreground mt-1">{warehouses.length}</p>
            <span className="text-[11px] text-primary font-semibold">مواقع تخزين معتمدة</span>
          </div>
          <div className="p-3 bg-primary/10 text-primary rounded-xl">
            <Warehouse className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">المستودعات النشطة</p>
            <p className="text-2xl font-black text-primary mt-1">
              {warehouses.filter((w) => w.status === "active").length}
            </p>
            <span className="text-[11px] text-text-muted">متاحة للصرف والاستلام</span>
          </div>
          <div className="p-3 bg-[#ECFDF5] text-primary rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">إجمالي رصيد البضائع</p>
            <p className="text-2xl font-black text-foreground mt-1">
              {warehouses.reduce((acc, curr) => acc + (curr.total_stock ?? 0), 0).toLocaleString()}
            </p>
            <span className="text-[11px] text-text-muted">قطعة موزعة بالمخازن</span>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <Boxes className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-text-muted font-medium">المخازن الموقوفة / المؤرشفة</p>
            <p className="text-2xl font-black text-amber-600 mt-1">
              {warehouses.filter((w) => w.status !== "active").length}
            </p>
            <span className="text-[11px] text-amber-600 font-semibold">رصيد بضائع صفري محمي</span>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-border shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="البحث باسم المستودع، الكود، أو العنوان..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-3 pr-9 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-3.5 h-3.5 text-text-muted" />
          <span className="text-xs text-text-muted">الحالة:</span>
          {["all", "active", "suspended", "archived"].map((statusKey) => (
            <button
              key={statusKey}
              onClick={() => setStatusFilter(statusKey)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === statusKey
                  ? "bg-primary text-white shadow-sm"
                  : "bg-gray-50 text-text-muted hover:bg-gray-100"
              }`}
            >
              {statusKey === "all"
                ? "الكل"
                : statusKey === "active"
                ? "نشط"
                : statusKey === "suspended"
                ? "موقوف"
                : "مؤرشف"}
            </button>
          ))}
        </div>
      </div>

      {/* Warehouses Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {filteredWarehouses.map((wh) => (
          <div
            key={wh.id}
            className="bg-white rounded-2xl border border-border p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-black text-sm">
                    {wh.code}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-foreground leading-tight">{wh.name}</h3>
                    <p className="text-[11px] text-text-muted flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3" />
                      <span>{wh.address || "لا يوجد عنوان مسجل"}</span>
                    </p>
                  </div>
                </div>

                <span
                  className={`text-[10px] font-black px-2.5 py-1 rounded-full ${
                    wh.status === "active"
                      ? "bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]"
                      : wh.status === "suspended"
                      ? "bg-amber-50 text-amber-700 border border-amber-200"
                      : "bg-gray-100 text-gray-700 border border-gray-200"
                  }`}
                >
                  {wh.status === "active" ? "نشط" : wh.status === "suspended" ? "موقوف" : "مؤرشف"}
                </span>
              </div>

              <div className="bg-gray-50 rounded-xl p-3 space-y-2 mb-4 border border-border/50 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-text-muted flex items-center gap-1">
                    <User className="w-3 h-3" />
                    <span>أمين العهدة:</span>
                  </span>
                  <span className="font-bold text-foreground">{wh.keeper?.name || "غير محدد"}</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-text-muted flex items-center gap-1">
                    <Phone className="w-3 h-3" />
                    <span>هاتف التواصل:</span>
                  </span>
                  <span className="font-medium text-foreground dir-ltr">{wh.phone || "—"}</span>
                </div>

                <div className="flex items-center justify-between border-t border-border/50 pt-2">
                  <span className="text-text-muted">رصيد الأصناف المسجل:</span>
                  <span className="font-black text-primary text-sm">
                    {(wh.total_stock ?? 0).toLocaleString()} قطعة ({wh.inventory_count ?? 0} صنف)
                  </span>
                </div>
              </div>

              {wh.notes && (
                <p className="text-[11px] text-text-muted line-clamp-2 mb-4 italic bg-gray-50/50 p-2 rounded-lg">
                  &quot;{wh.notes}&quot;
                </p>
              )}
            </div>

            {/* Actions Bar */}
            <div className="flex items-center justify-between pt-3 border-t border-border gap-2">
              <button
                onClick={() => setSelectedWarehouseForStock(wh)}
                className="flex items-center gap-1.5 text-xs font-bold text-primary hover:text-primary/80 bg-primary/5 hover:bg-primary/10 px-3 py-1.5 rounded-lg transition-all"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>عرض الجرد</span>
              </button>

              <div className="flex items-center gap-1.5">
                {wh.status === "active" ? (
                  <button
                    onClick={() => handleStatusToggle(wh, "suspended")}
                    title="إيقاف المخزن (يشترط رصيد صفري)"
                    className="text-[11px] font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 px-2.5 py-1.5 rounded-lg transition-all"
                  >
                    إيقاف
                  </button>
                ) : (
                  <button
                    onClick={() => handleStatusToggle(wh, "active")}
                    className="text-[11px] font-semibold text-[#0A3A2C] bg-[#ECFDF5] hover:bg-[#DCFCE7] px-2.5 py-1.5 rounded-lg transition-all"
                  >
                    تفعيل
                  </button>
                )}

                {wh.status !== "archived" && (
                  <button
                    onClick={() => handleStatusToggle(wh, "archived")}
                    title="أرشفة المخزن (يشترط رصيد صفري)"
                    className="text-[11px] font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 px-2.5 py-1.5 rounded-lg transition-all"
                  >
                    أرشفة
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Create Warehouse Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <Warehouse className="w-5 h-5 text-primary" />
                <span>تعريف مستودع أو مخزن جديد</span>
              </h3>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">اسم المستودع *</label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: مخزن فرع المعادي"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">كود المستودع</label>
                  <input
                    type="text"
                    placeholder="مثال: WH-005"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">العنوان والموقع الجغرافي</label>
                <input
                  type="text"
                  placeholder="المحافظة، الحي، اسم الشارع..."
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">هاتف المستودع</label>
                  <input
                    type="text"
                    placeholder="+20 100 000 0000"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">أمين العهدة المسؤول</label>
                  <input
                    type="text"
                    placeholder="اسم أمين المخزن"
                    value={formData.keeper_name}
                    onChange={(e) => setFormData({ ...formData, keeper_name: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">ملاحظات تشغيلية</label>
                <textarea
                  rows={3}
                  placeholder="ملاحظات حول سعة المخزن، متطلبات التبريد، شروط الدخول..."
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl focus:outline-none focus:border-primary text-foreground"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="bg-primary text-white px-5 py-2 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
                >
                  حفظ المستودع
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Viewer Modal */}
      {selectedWarehouseForStock && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <div>
                <h3 className="text-base font-black text-foreground flex items-center gap-2">
                  <Boxes className="w-5 h-5 text-primary" />
                  <span>أرصدة الأصناف المسجلة بالمخزن: {selectedWarehouseForStock.name}</span>
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  كود المخزن: {selectedWarehouseForStock.code} | المسؤول:{" "}
                  {selectedWarehouseForStock.keeper?.name || "غير محدد"}
                </p>
              </div>
              <button
                onClick={() => setSelectedWarehouseForStock(null)}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="bg-gray-50 text-text-muted border-b border-border">
                    <th className="py-2.5 px-3 font-bold">الصنف</th>
                    <th className="py-2.5 px-3 font-bold">الباركود</th>
                    <th className="py-2.5 px-3 font-bold">الرصيد الكلي</th>
                    <th className="py-2.5 px-3 font-bold">المحجوز لتحويل</th>
                    <th className="py-2.5 px-3 font-bold">المتاح للصرف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {[
                    { name: "أرز مصري ممتاز 5 كجم", barcode: "6221001", qty: 450, reserved: 50 },
                    { name: "زيت عباد الشمس 1.5 لتر", barcode: "6221002", qty: 320, reserved: 20 },
                    { name: "سكر أبيض ناعم 1 كجم", barcode: "6221003", qty: 500, reserved: 0 },
                    { name: "شاي أسود فاخر 250 جم", barcode: "6221004", qty: 150, reserved: 0 },
                  ].map((item, idx) => (
                    <tr key={idx} className="hover:bg-gray-50/50">
                      <td className="py-2.5 px-3 font-bold text-foreground">{item.name}</td>
                      <td className="py-2.5 px-3 font-mono text-text-muted">{item.barcode}</td>
                      <td className="py-2.5 px-3 font-black text-foreground">{item.qty} وحدة</td>
                      <td className="py-2.5 px-3 text-amber-600 font-bold">{item.reserved} وحدة</td>
                      <td className="py-2.5 px-3 text-primary font-black">{item.qty - item.reserved} وحدة</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pt-3 border-t border-border flex justify-end mt-4">
              <button
                onClick={() => setSelectedWarehouseForStock(null)}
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
