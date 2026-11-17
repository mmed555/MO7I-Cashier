"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Package,
  Layers,
  DollarSign,
  Truck,
  Globe,
  Barcode,
  Calendar,
  Scale,
  Plus,
  Trash2,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Info,
  Boxes,
  HelpCircle,
  Tag,
  ShieldAlert,
  Percent,
  Clock,
  History
} from "lucide-react";

interface ProductUnit {
  id: string;
  name: string;
  type: "base" | "large";
  parentUnit: string;
  factor: number;
  barcode: string;
  isDefaultSale: boolean;
  isDefaultPurchase: boolean;
  costPrice: number;
  salePriceRetail: number;
  salePriceSemiWholesale: number;
  salePriceWholesale: number;
  minSalePrice: number;
}

export default function EditProductPage() {
  const params = useParams();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"basic" | "units" | "pricing" | "suppliers" | "store">("basic");

  // Basic Info State
  const [nameAr, setNameAr] = useState("أرز الضحى 1 كجم فاخر");
  const [nameEn, setNameEn] = useState("Eldoha Egyptian Rice 1kg");
  const [sku, setSku] = useState("PRD-1042");
  const [category, setCategory] = useState("البقالة والأغذية الأساسية");
  const [subCategory, setSubCategory] = useState("الأرز والحبوب");
  const [brand, setBrand] = useState("شركة الضحى");
  const [productType, setProductType] = useState<"standard" | "weighted" | "expiry" | "weighted_expiry" | "service">("standard");
  const [initialStock, setInitialStock] = useState(500);
  const [minStockLimit, setMinStockLimit] = useState(200);
  const [reorderQuantity, setReorderQuantity] = useState(600);
  const [status, setStatus] = useState<"active" | "inactive" | "archived">("active");

  // Expiry / Batch (if productType is expiry or weighted_expiry)
  const [batchNumber, setBatchNumber] = useState("BATCH-2026-A");
  const [productionDate, setProductionDate] = useState("2026-06-01");
  const [expiryDate, setExpiryDate] = useState("2027-06-01");

  // Multi-Units State
  const [units, setUnits] = useState<ProductUnit[]>([
    {
      id: "u1",
      name: "قطعة",
      type: "base",
      parentUnit: "مرجعية أساسية",
      factor: 1,
      barcode: "622114400123",
      isDefaultSale: true,
      isDefaultPurchase: false,
      costPrice: 28.00,
      salePriceRetail: 34.50,
      salePriceSemiWholesale: 32.00,
      salePriceWholesale: 30.00,
      minSalePrice: 29.00,
    },
    {
      id: "u2",
      name: "علبة (10 قطع)",
      type: "large",
      parentUnit: "قطعة",
      factor: 10,
      barcode: "622114400124",
      isDefaultSale: false,
      isDefaultPurchase: false,
      costPrice: 275.00,
      salePriceRetail: 340.00,
      salePriceSemiWholesale: 315.00,
      salePriceWholesale: 295.00,
      minSalePrice: 285.00,
    },
    {
      id: "u3",
      name: "كرتونة (12 علبة / 120 قطعة)",
      type: "large",
      parentUnit: "علبة",
      factor: 12,
      barcode: "622114400125",
      isDefaultSale: false,
      isDefaultPurchase: true,
      costPrice: 3200.00,
      salePriceRetail: 3950.00,
      salePriceSemiWholesale: 3700.00,
      salePriceWholesale: 3500.00,
      minSalePrice: 3350.00,
    },
  ]);

  // Suppliers State
  const [suppliers, setSuppliers] = useState([
    { name: "شركة الضحى للصناعات الغذائية", isPreferred: true, lastPrice: 28.00, deliveryDays: 2 },
    { name: "مؤسسة الأهرام للتجارة والتوزيع", isPreferred: false, lastPrice: 28.50, deliveryDays: 4 },
  ]);

  // E-Commerce & SEO State
  const [showInStore, setShowInStore] = useState(true);
  const [allowOnlineOrder, setAllowOnlineOrder] = useState(true);
  const [allowDelivery, setAllowDelivery] = useState(true);
  const [allowPickup, setAllowPickup] = useState(true);
  const [shortDesc, setShortDesc] = useState("أرز مصري فاخر عالي الجودة ناصع البياض مغسول ومعبأ آلياً");
  const [slug, setSlug] = useState("eldoha-egyptian-rice-1kg");
  const [seoTitle, setSeoTitle] = useState("أرز الضحى 1 كجم - سوبر ماركت كاشير");

  const handleAddUnit = () => {
    const newId = `u_${Date.now()}`;
    const baseUnitName = units[0]?.name || "قطعة";
    setUnits([
      ...units,
      {
        id: newId,
        name: "باكت",
        type: "large",
        parentUnit: baseUnitName,
        factor: 6,
        barcode: Math.floor(100000000000 + Math.random() * 900000000000).toString(),
        isDefaultSale: false,
        isDefaultPurchase: false,
        costPrice: 160.00,
        salePriceRetail: 200.00,
        salePriceSemiWholesale: 185.00,
        salePriceWholesale: 175.00,
        minSalePrice: 170.00,
      },
    ]);
  };

  const handleRemoveUnit = (id: string) => {
    if (units.length <= 1) return;
    setUnits(units.filter((u) => u.id !== id));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    alert("تم حفظ وتحديث بيانات الصنف وجميع الوحدات والأسعار بنجاح!");
    router.push("/admin/products");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/products"
            className="p-2 bg-gray-100 hover:bg-gray-200 text-text-muted hover:text-foreground rounded-xl transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div>
            <h2 className="text-xl font-black text-foreground flex items-center gap-2">
              تعديل بيانات الصنف: {nameAr}
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              تحديث البيانات الأساسية، نظام الوحدات، الأسعار، الموردين، وإعدادات المتجر الإلكتروني
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/admin/products/${params.id || "1"}/movement`}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold rounded-xl text-xs transition-colors"
          >
            <History className="w-4 h-4" />
            <span>عرض حركة الصنف</span>
          </Link>
          <button
            onClick={handleSave}
            className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-black shadow-md shadow-primary/20 hover:bg-primary/90 transition-all hover:scale-105"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>حفظ التعديلات</span>
          </button>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-border bg-white p-2 rounded-2xl shadow-sm overflow-x-auto">
        {[
          { id: "basic", name: "1. البيانات الأساسية والنوع", icon: Package },
          { id: "units", name: "2. نظام الوحدات الذكي والباركود", icon: Layers, badge: `${units.length} وحدات` },
          { id: "pricing", name: "3. هيكل الأسعار والضرائب", icon: DollarSign },
          { id: "suppliers", name: "4. الموردين والمخزون", icon: Truck },
          { id: "store", name: "5. المتجر الإلكتروني والـ SEO", icon: Globe },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                isActive
                  ? "bg-primary text-white shadow-sm"
                  : "text-text-muted hover:bg-gray-100 hover:text-foreground"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.name}</span>
              {tab.badge && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    isActive ? "bg-white/20 text-white" : "bg-gray-200 text-text-muted"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: BASIC INFO */}
      {activeTab === "basic" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-border shadow-sm p-6 space-y-5">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
              <Package className="w-4 h-4 text-primary" /> تفاصيل وهوية الصنف (Section 01)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">اسم الصنف الكامل (عربي) *</label>
                <input
                  type="text"
                  required
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold outline-none focus:border-primary text-foreground"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">اسم الصنف بالإنجليزية (اختياري)</label>
                <input
                  type="text"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold outline-none focus:border-primary text-foreground"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">كود الصنف الداخلي (SKU) *</label>
                <input
                  type="text"
                  required
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-mono font-bold outline-none focus:border-primary text-foreground"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">القسم الرئيسي *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold outline-none focus:border-primary text-foreground"
                >
                  <option>البقالة والأغذية الأساسية</option>
                  <option>الألبان والأجبان</option>
                  <option>الزيوت والسمن</option>
                  <option>المعلبات والصلصات</option>
                  <option>المشروبات والعصائر</option>
                  <option>الخدمات والرسوم</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">القسم الفرعي</label>
                <select
                  value={subCategory}
                  onChange={(e) => setSubCategory(e.target.value)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold outline-none focus:border-primary text-foreground"
                >
                  <option>الأرز والحبوب</option>
                  <option>المكرونة والمعجنات</option>
                  <option>السكر والمحليات</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">العلامة التجارية (Brand)</label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold outline-none focus:border-primary text-foreground"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">حالة الصنف</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold outline-none focus:border-primary text-foreground"
                >
                  <option value="active">نشط ومتاح للبيع والشراء</option>
                  <option value="inactive">موقوف مؤقتاً</option>
                  <option value="archived">مؤرشف</option>
                </select>
              </div>
            </div>
          </div>

          {/* Product Type Selector */}
          <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-4">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
              <Boxes className="w-4 h-4 text-primary" /> نوع وطبيعة الصنف (Section 02)
            </h3>

            <div className="space-y-2.5">
              {[
                { id: "standard", title: "منتج مخزني قياسي", desc: "يدعم الجرد والوحدات والباركود" },
                { id: "weighted", title: "منتج موزون (ميزان)", desc: "يدعم الكيلو والجرام وكسور الوزن" },
                { id: "expiry", title: "منتج ذو تاريخ صلاحية", desc: "يدعم أرقام التشغيلات وسياسة FIFO" },
                { id: "weighted_expiry", title: "موزون مع صلاحية", desc: "لحوم وأجبان طازجة بالميزان والصلاحية" },
                { id: "service", title: "خدمة غير مخزنية", desc: "توصيل / شحن / تغليف (بدون رصيد مخزن)" },
              ].map((t) => (
                <div
                  key={t.id}
                  onClick={() => setProductType(t.id as any)}
                  className={`p-3 rounded-xl border cursor-pointer transition-all ${
                    productType === t.id
                      ? "bg-primary/10 border-primary shadow-xs"
                      : "bg-gray-50 border-border hover:bg-gray-100"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold ${productType === t.id ? "text-primary" : "text-foreground"}`}>
                      {t.title}
                    </span>
                    <input
                      type="radio"
                      checked={productType === t.id}
                      onChange={() => setProductType(t.id as any)}
                      className="w-4 h-4 text-primary"
                    />
                  </div>
                  <p className="text-[11px] text-text-muted mt-1">{t.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SMART MULTI-UNITS SYSTEM */}
      {activeTab === "units" && (
        <div className="space-y-6">
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3">
            <div className="p-2 bg-emerald-600 text-white rounded-xl">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-emerald-900">
                فلسفة نظام الوحدات الذكي (Smart Multi-Unit Engine)
              </h4>
              <p className="text-[11px] text-emerald-800 mt-1 leading-relaxed">
                يتم حفظ الرصيد دائماً على أصغر وحدة مرجعية فقط (<code className="font-mono font-bold bg-emerald-100 px-1 py-0.5 rounded">stock_base_quantity</code>). 
                عند بيع كرتونة، يقوم النظام تلقائياً بخصم المعامل الرياضي من رصيد القطع بدون الحاجة لتكرار الصنف!
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-sm font-bold text-foreground">شجرة وحدات الصنف والتحويلات</h3>
                <p className="text-xs text-text-muted">أضف الوحدات الكبرى (علبة، كرتونة، باكت) وحدد معامل التحويل والباركود المستقل</p>
              </div>
              <button
                type="button"
                onClick={handleAddUnit}
                className="flex items-center gap-1.5 bg-primary/10 hover:bg-primary/20 text-primary px-3.5 py-2 rounded-xl text-xs font-bold transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة وحدة كبرى جديدة</span>
              </button>
            </div>

            <div className="overflow-x-auto border border-border rounded-2xl">
              <table className="w-full text-right text-xs">
                <thead className="bg-gray-50 text-text-muted font-bold">
                  <tr>
                    <th className="py-3 px-3">اسم الوحدة</th>
                    <th className="py-3 px-3">النوع</th>
                    <th className="py-3 px-3">الوحدة الأب</th>
                    <th className="py-3 px-3">معامل التحويل</th>
                    <th className="py-3 px-3">باركود الوحدة</th>
                    <th className="py-3 px-3 text-center">افتراضي بيع</th>
                    <th className="py-3 px-3 text-center">افتراضي شراء</th>
                    <th className="py-3 px-3 text-center">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {units.map((unit, idx) => (
                    <tr key={unit.id} className="hover:bg-gray-50">
                      <td className="py-3 px-3">
                        <input
                          type="text"
                          value={unit.name}
                          onChange={(e) => {
                            const updated = [...units];
                            updated[idx].name = e.target.value;
                            setUnits(updated);
                          }}
                          className="w-full bg-white border border-border rounded-lg p-2 text-xs font-bold"
                        />
                      </td>
                      <td className="py-3 px-3 text-text-muted">
                        {unit.type === "base" ? (
                          <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-bold text-[10px]">صغرى مرجعية</span>
                        ) : (
                          <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded font-bold text-[10px]">كبرى</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {unit.type === "base" ? (
                          <span className="text-text-muted text-[11px]">—</span>
                        ) : (
                          <select
                            value={unit.parentUnit}
                            onChange={(e) => {
                              const updated = [...units];
                              updated[idx].parentUnit = e.target.value;
                              setUnits(updated);
                            }}
                            className="bg-white border border-border rounded-lg p-1.5 text-xs"
                          >
                            {units.slice(0, idx).map((u) => (
                              <option key={u.id} value={u.name}>{u.name}</option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          disabled={unit.type === "base"}
                          value={unit.factor}
                          onChange={(e) => {
                            const updated = [...units];
                            updated[idx].factor = parseFloat(e.target.value) || 1;
                            setUnits(updated);
                          }}
                          className="w-20 bg-white border border-border rounded-lg p-2 text-xs font-mono font-bold"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="text"
                          value={unit.barcode}
                          onChange={(e) => {
                            const updated = [...units];
                            updated[idx].barcode = e.target.value;
                            setUnits(updated);
                          }}
                          className="w-full bg-white border border-border rounded-lg p-2 text-xs font-mono"
                        />
                      </td>
                      <td className="py-3 px-3 text-center">
                        <input
                          type="radio"
                          name="default_sale"
                          checked={unit.isDefaultSale}
                          onChange={() => {
                            setUnits(units.map((u, i) => ({ ...u, isDefaultSale: i === idx })));
                          }}
                          className="w-4 h-4 text-primary"
                        />
                      </td>
                      <td className="py-3 px-3 text-center">
                        <input
                          type="radio"
                          name="default_purchase"
                          checked={unit.isDefaultPurchase}
                          onChange={() => {
                            setUnits(units.map((u, i) => ({ ...u, isDefaultPurchase: i === idx })));
                          }}
                          className="w-4 h-4 text-primary"
                        />
                      </td>
                      <td className="py-3 px-3 text-center">
                        {unit.type !== "base" && (
                          <button
                            type="button"
                            onClick={() => handleRemoveUnit(unit.id)}
                            className="p-1.5 text-text-muted hover:text-danger rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PRICING MATRIX */}
      {activeTab === "pricing" && (
        <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-5">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
            <DollarSign className="w-4 h-4 text-primary" /> مصفوفة التسعير لكل وحدة (Section 04)
          </h3>

          <div className="overflow-x-auto border border-border rounded-2xl">
            <table className="w-full text-right text-xs">
              <thead className="bg-gray-50 text-text-muted font-bold">
                <tr>
                  <th className="py-3 px-3">الوحدة</th>
                  <th className="py-3 px-3">سعر الشراء (التكلفة)</th>
                  <th className="py-3 px-3">سعر قطاعي</th>
                  <th className="py-3 px-3">سعر نصف جملة</th>
                  <th className="py-3 px-3">سعر جملة</th>
                  <th className="py-3 px-3">أقل سعر بيع</th>
                  <th className="py-3 px-3">هامش الربح %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {units.map((unit, idx) => {
                  const profit = unit.salePriceRetail - unit.costPrice;
                  const profitPercent = unit.costPrice > 0 ? ((profit / unit.costPrice) * 100).toFixed(0) : 0;
                  return (
                    <tr key={unit.id} className="hover:bg-gray-50">
                      <td className="py-3 px-3 font-bold text-foreground">{unit.name}</td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          step="0.01"
                          value={unit.costPrice}
                          onChange={(e) => {
                            const updated = [...units];
                            updated[idx].costPrice = parseFloat(e.target.value) || 0;
                            setUnits(updated);
                          }}
                          className="w-24 bg-white border border-border rounded-lg p-2 text-xs font-mono font-bold"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          step="0.01"
                          value={unit.salePriceRetail}
                          onChange={(e) => {
                            const updated = [...units];
                            updated[idx].salePriceRetail = parseFloat(e.target.value) || 0;
                            setUnits(updated);
                          }}
                          className="w-24 bg-white border border-border rounded-lg p-2 text-xs font-mono font-black text-primary"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          step="0.01"
                          value={unit.salePriceSemiWholesale}
                          onChange={(e) => {
                            const updated = [...units];
                            updated[idx].salePriceSemiWholesale = parseFloat(e.target.value) || 0;
                            setUnits(updated);
                          }}
                          className="w-24 bg-white border border-border rounded-lg p-2 text-xs font-mono"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          step="0.01"
                          value={unit.salePriceWholesale}
                          onChange={(e) => {
                            const updated = [...units];
                            updated[idx].salePriceWholesale = parseFloat(e.target.value) || 0;
                            setUnits(updated);
                          }}
                          className="w-24 bg-white border border-border rounded-lg p-2 text-xs font-mono"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          step="0.01"
                          value={unit.minSalePrice}
                          onChange={(e) => {
                            const updated = [...units];
                            updated[idx].minSalePrice = parseFloat(e.target.value) || 0;
                            setUnits(updated);
                          }}
                          className="w-24 bg-white border border-border rounded-lg p-2 text-xs font-mono text-red-600 font-bold"
                        />
                      </td>
                      <td className="py-3 px-3 font-bold text-emerald-600">
                        +{profit.toFixed(2)} ({profitPercent}%)
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: SUPPLIERS & STOCK */}
      {activeTab === "suppliers" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-4">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
              <Truck className="w-4 h-4 text-primary" /> قائمة الموردين المرتبطين (Section 05)
            </h3>
            <div className="space-y-3">
              {suppliers.map((sup, idx) => (
                <div key={idx} className="p-3 bg-gray-50 border border-border rounded-xl flex items-center justify-between">
                  <div>
                    <h5 className="text-xs font-bold text-foreground">{sup.name}</h5>
                    <p className="text-[10px] text-text-muted mt-0.5">
                      آخر سعر شراء: {sup.lastPrice.toFixed(2)} ج.م • مدة التوريد: {sup.deliveryDays} أيام
                    </p>
                  </div>
                  {sup.isPreferred && (
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                      المورد المفضل ⭐
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-4">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
              <Boxes className="w-4 h-4 text-primary" /> حدود ومستويات المخزون (Section 01 & 08)
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">الحد الأدنى للتنبيه بالمخزون</label>
                <input
                  type="number"
                  value={minStockLimit}
                  onChange={(e) => setMinStockLimit(parseInt(e.target.value) || 0)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">كمية إعادة الطلب المقترحة</label>
                <input
                  type="number"
                  value={reorderQuantity}
                  onChange={(e) => setReorderQuantity(parseInt(e.target.value) || 0)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-bold"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: STOREFRONT & SEO */}
      {activeTab === "store" && (
        <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-5">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
            <Globe className="w-4 h-4 text-primary" /> المتجر الإلكتروني ومحركات البحث SEO (Section 10)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="flex items-center gap-2 p-3 bg-gray-50 border border-border rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={showInStore}
                onChange={(e) => setShowInStore(e.target.checked)}
                className="w-4 h-4 text-primary rounded"
              />
              <span className="text-xs font-bold text-foreground">إظهار الصنف في المتجر الإلكتروني</span>
            </label>

            <label className="flex items-center gap-2 p-3 bg-gray-50 border border-border rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={allowDelivery}
                onChange={(e) => setAllowDelivery(e.target.checked)}
                className="w-4 h-4 text-primary rounded"
              />
              <span className="text-xs font-bold text-foreground">متاح للتوصيل للمنازل</span>
            </label>

            <label className="flex items-center gap-2 p-3 bg-gray-50 border border-border rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={allowPickup}
                onChange={(e) => setAllowPickup(e.target.checked)}
                className="w-4 h-4 text-primary rounded"
              />
              <span className="text-xs font-bold text-foreground">متاح للاستلام من الفرع</span>
            </label>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-foreground mb-1">وصف مختصر للمنتج</label>
              <input
                type="text"
                value={shortDesc}
                onChange={(e) => setShortDesc(e.target.value)}
                className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">الرابط المخصص (Slug)</label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">عنوان محركات البحث (SEO Title)</label>
                <input
                  type="text"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
