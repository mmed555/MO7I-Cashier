"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Boxes,
  ArrowRightLeft,
  PlusCircle,
  FileCheck2,
  AlertTriangle,
  Search,
  Warehouse,
  History,
  ShieldAlert,
  ArrowRight,
  ArrowUpRight,
  TrendingDown,
  CheckCircle2,
  Clock,
  Eye,
  SlidersHorizontal,
  X,
} from "lucide-react";

export default function InventoryDashboardPage() {
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustType, setAdjustType] = useState<"in" | "out" | "adjust">("in");
  const [adjustWarehouse, setAdjustWarehouse] = useState("1");
  const [adjustProduct, setAdjustProduct] = useState("101");
  const [adjustQuantity, setAdjustQuantity] = useState("10");
  const [adjustNotes, setAdjustNotes] = useState("");

  const handleAdjustSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    alert(`تم تسجيل إذن (${adjustType === "in" ? "إضافة" : adjustType === "out" ? "صرف" : "تسوية"}) كمية ${adjustQuantity} وحدة بنجاح.`);
    setIsAdjustModalOpen(false);
    setAdjustNotes("");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <h2 className="text-xl font-black text-foreground flex items-center gap-2">
            <Boxes className="w-5 h-5 text-primary" />
            <span>لوحة التحكم في المخازن وإدارة المخزون المتقدمة</span>
          </h2>
          <p className="text-xs text-text-muted mt-1">
            متابعة دقيقة للأرصدة في كافة المستودعات، التحويلات بين الفروع، الجرد الفعلي، وتنبيهات نواقص الأصناف
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsAdjustModalOpen(true)}
            className="flex items-center gap-1.5 bg-gray-50 hover:bg-gray-100 text-foreground px-3.5 py-2.5 rounded-xl text-xs font-bold border border-border transition-all"
          >
            <SlidersHorizontal className="w-4 h-4 text-text-muted" />
            <span>إذن إضافة / صرف يدوي</span>
          </button>
          <Link
            href="/admin/inventory/audits"
            className="flex items-center gap-1.5 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
          >
            <FileCheck2 className="w-4 h-4" />
            <span>بدء جرد مخزني</span>
          </Link>
        </div>
      </div>

      {/* Sub-Navigation Navigation Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            title: "دليل المستودعات",
            desc: "4 مستودعات وفروع",
            href: "/admin/inventory/warehouses",
            icon: Warehouse,
            badge: "نشط",
            color: "text-blue-600 bg-blue-50",
          },
          {
            title: "التحويلات المخزنية",
            desc: "أذونات النقل والشحن",
            href: "/admin/inventory/transfers",
            icon: ArrowRightLeft,
            badge: "1 قيد المراجعة",
            color: "text-amber-600 bg-amber-50",
          },
          {
            title: "الجرد الفعلي والمطابقة",
            desc: "جرد موجه وأعمى",
            href: "/admin/inventory/audits",
            icon: FileCheck2,
            badge: "تسوية آلية",
            color: "text-emerald-600 bg-emerald-50",
          },
          {
            title: "التالف والهوالك",
            desc: "تسجيل الخسائر والإعدام",
            href: "/admin/inventory/waste",
            icon: AlertTriangle,
            badge: "خسائر 518 ج.م",
            color: "text-red-600 bg-red-50",
          },
        ].map((item, idx) => {
          const Icon = item.icon;
          return (
            <Link
              key={idx}
              href={item.href}
              className="bg-white p-4 rounded-2xl border border-border shadow-sm hover:border-primary/50 hover:shadow-md transition-all group flex flex-col justify-between"
            >
              <div className="flex items-center justify-between mb-3">
                <div className={`p-2.5 rounded-xl ${item.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                  {item.badge}
                </span>
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground group-hover:text-primary transition-colors flex items-center justify-between">
                  <span>{item.title}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-text-muted group-hover:text-primary" />
                </h3>
                <p className="text-[11px] text-text-muted mt-0.5">{item.desc}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* KPI Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <p className="text-xs text-text-muted font-medium">إجمالي الرصيد المخزني الفعلي</p>
          <p className="text-2xl font-black text-foreground mt-1">4,150 وحدة</p>
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 font-semibold mt-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>في 3 مستودعات نشطة ومستودع موقوف</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <p className="text-xs text-text-muted font-medium">تنبيهات نواقص المخزون</p>
          <p className="text-2xl font-black text-red-600 mt-1">3 أصناف</p>
          <div className="flex items-center gap-1.5 text-[11px] text-red-600 font-semibold mt-1">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>أقل من حد إعادة الطلب الأدنى</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <p className="text-xs text-text-muted font-medium">تحويلات جارية بين الفروع</p>
          <p className="text-2xl font-black text-amber-600 mt-1">2 طلب</p>
          <div className="flex items-center gap-1.5 text-[11px] text-amber-600 font-semibold mt-1">
            <Clock className="w-3.5 h-3.5" />
            <span>80 وحدة بانتظار الاعتماد والاستلام</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-border shadow-sm">
          <p className="text-xs text-text-muted font-medium">تكلفة التالف والهالك هذا الشهر</p>
          <p className="text-2xl font-black text-foreground mt-1">518 ج.م</p>
          <div className="flex items-center gap-1.5 text-[11px] text-text-muted font-semibold mt-1">
            <TrendingDown className="w-3.5 h-3.5 text-red-500" />
            <span>23 وحدة تم إعدامها وتنزيلها</span>
          </div>
        </div>
      </div>

      {/* Low Stock Shortage Alerts Widget */}
      <div className="bg-white rounded-2xl border border-border shadow-sm p-5 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-red-50 text-red-600 rounded-xl">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-foreground">
                تنبيهات نواقص المخزون وحد إعادة الطلب (Low Stock Shortage Alerts)
              </h3>
              <p className="text-[11px] text-text-muted">
                أصناف هبط رصيدها عن الحد الأدنى المحدد، وتستوجب إصدار أمر شراء أو تحويل فوري
              </p>
            </div>
          </div>
          <Link
            href="/admin/inventory/transfers"
            className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
          >
            <span>طلب تحويل لتغذية النواقص</span>
            <ArrowRight className="w-3.5 h-3.5 rotate-180" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="bg-gray-50/75 text-text-muted border-b border-border">
                <th className="py-2.5 px-3 font-bold">الصنف</th>
                <th className="py-2.5 px-3 font-bold">المستودع</th>
                <th className="py-2.5 px-3 font-bold text-center">الرصيد الحالي</th>
                <th className="py-2.5 px-3 font-bold text-center">الحد الأدنى المطلوب</th>
                <th className="py-2.5 px-3 font-bold text-center">كمية العجز (النقص)</th>
                <th className="py-2.5 px-3 font-bold">مستوى الخطورة</th>
                <th className="py-2.5 px-3 font-bold text-center">الإجراء الموصى به</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {[
                {
                  product: "جبن أبيض دومتي 500 جم",
                  barcode: "6221101",
                  warehouse: "مستودع التبريد المركزي",
                  current: 3,
                  min: 25,
                  shortage: 22,
                  urgency: "critical",
                },
                {
                  product: "زيت عباد الشمس 1.5 لتر",
                  barcode: "6221002",
                  warehouse: "مخزن الفرع الرئيسي (النرجس)",
                  current: 8,
                  min: 30,
                  shortage: 22,
                  urgency: "high",
                },
                {
                  product: "سكر أبيض ناعم 1 كجم",
                  barcode: "6221003",
                  warehouse: "مخزن الفرع الرئيسي (النرجس)",
                  current: 12,
                  min: 40,
                  shortage: 28,
                  urgency: "medium",
                },
              ].map((row, idx) => (
                <tr key={idx} className="hover:bg-gray-50/50">
                  <td className="py-2.5 px-3 font-bold text-foreground">
                    {row.product}
                    <span className="block text-[10px] text-text-muted font-mono">{row.barcode}</span>
                  </td>
                  <td className="py-2.5 px-3 text-text-muted">{row.warehouse}</td>
                  <td className="py-2.5 px-3 text-center font-black text-red-600">{row.current} وحدة</td>
                  <td className="py-2.5 px-3 text-center font-bold text-foreground">{row.min} وحدة</td>
                  <td className="py-2.5 px-3 text-center font-black text-red-600">-{row.shortage} وحدة</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${
                        row.urgency === "critical"
                          ? "bg-red-100 text-red-800 border border-red-300"
                          : row.urgency === "high"
                          ? "bg-amber-100 text-amber-800 border border-amber-300"
                          : "bg-yellow-50 text-yellow-800 border border-yellow-200"
                      }`}
                    >
                      {row.urgency === "critical" ? "حرج جداً (نفاد وشيك)" : row.urgency === "high" ? "عالي" : "متوسط"}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <Link
                      href="/admin/inventory/transfers"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:text-primary/80 bg-primary/10 hover:bg-primary/15 px-2.5 py-1 rounded-lg transition-all"
                    >
                      <span>تحويل فوري</span>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Warehouses Grid Summary */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-foreground flex items-center gap-2">
            <Warehouse className="w-4 h-4 text-primary" />
            <span>المستودعات ومواقع التخزين المعتمدة</span>
          </h3>
          <Link
            href="/admin/inventory/warehouses"
            className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
          >
            <span>عرض كل المستودعات</span>
            <ArrowRight className="w-3.5 h-3.5 rotate-180" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              code: "WH-001",
              name: "مخزن الفرع الرئيسي (النرجس)",
              stock: 1420,
              items: 85,
              keeper: "م. إبراهيم كمال",
              location: "التجمع الخامس، القاهرة",
              status: "active",
            },
            {
              code: "WH-002",
              name: "مستودع التبريد والتجميد المركزي",
              stock: 580,
              items: 24,
              keeper: "أحمد عبد الله",
              location: "المنطقة الصناعية، بدر",
              status: "active",
            },
            {
              code: "WH-003",
              name: "مستودع العبور اللوجستي",
              stock: 2150,
              items: 140,
              keeper: "سامح الدسوقي",
              location: "سوق العبور، قطاع ج",
              status: "active",
            },
          ].map((wh, idx) => (
            <div key={idx} className="bg-white p-5 rounded-2xl border border-border shadow-sm space-y-3">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[10px] font-mono font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                    {wh.code}
                  </span>
                  <h4 className="text-sm font-bold text-foreground mt-1">{wh.name}</h4>
                  <p className="text-[11px] text-text-muted">{wh.location}</p>
                </div>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                  نشط
                </span>
              </div>

              <div className="bg-gray-50 p-2.5 rounded-xl border border-border/50 text-xs flex justify-between items-center">
                <span className="text-text-muted">الرصيد الإجمالي:</span>
                <span className="font-black text-foreground text-sm">
                  {wh.stock.toLocaleString()} وحدة ({wh.items} صنف)
                </span>
              </div>

              <div className="text-[11px] text-text-muted flex justify-between items-center pt-1 border-t border-border">
                <span>أمين العهدة: {wh.keeper}</span>
                <Link
                  href="/admin/inventory/warehouses"
                  className="text-primary font-bold hover:underline"
                >
                  تفاصيل
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Manual Stock Adjustment Modal */}
      {isAdjustModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-border p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-primary" />
                <span>إذن تسوية مخزنية يدوية (إضافة / صرف)</span>
              </h3>
              <button
                onClick={() => setIsAdjustModalOpen(false)}
                className="text-text-muted hover:text-foreground p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">نوع الإذن *</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "in", label: "إضافة (وارد)" },
                    { id: "out", label: "صرف (منصرف)" },
                    { id: "adjust", label: "تسوية مباشرة" },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setAdjustType(t.id as any)}
                      className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                        adjustType === t.id
                          ? "bg-primary text-white border-primary"
                          : "bg-gray-50 text-text-muted border-border hover:bg-gray-100"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">المستودع *</label>
                <select
                  value={adjustWarehouse}
                  onChange={(e) => setAdjustWarehouse(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl text-foreground"
                >
                  <option value="1">WH-001 | المخزن الرئيسي (النرجس)</option>
                  <option value="2">WH-002 | مستودع التبريد المركزي</option>
                  <option value="3">WH-003 | مستودع العبور اللوجستي</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">الصنف *</label>
                <select
                  value={adjustProduct}
                  onChange={(e) => setAdjustProduct(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl text-foreground"
                >
                  <option value="101">جبن أبيض دومتي 500 جم</option>
                  <option value="102">زيت عباد الشمس 1.5 لتر</option>
                  <option value="103">سكر أبيض ناعم 1 كجم</option>
                  <option value="104">أرز مصري ممتاز 5 كجم</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">الكمية *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={adjustQuantity}
                  onChange={(e) => setAdjustQuantity(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl text-foreground"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">ملاحظات وسبب الإذن</label>
                <textarea
                  rows={2}
                  placeholder="بضاعة أمانة، عينات مجانية، تعديل رصيد افتتاحي..."
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-gray-50 border border-border rounded-xl text-foreground"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsAdjustModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-text-muted hover:text-foreground"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="bg-primary text-white px-5 py-2 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
                >
                  تنفيذ الإذن المخزني
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
