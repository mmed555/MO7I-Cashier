"use client";

import { useState } from "react";
import Link from "next/link";
import {
  History,
  ArrowRight,
  Filter,
  Calendar,
  Search,
  ShoppingCart,
  Receipt,
  RotateCcw,
  Boxes,
  Truck,
  ArrowDownLeft,
  ArrowUpRight,
  FileSpreadsheet,
  Printer,
  Download,
  Eye,
  UserCheck,
  Building2,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  Clock,
  User,
  ShieldAlert,
  ArrowRightLeft,
  FileCheck2,
  Trash2,
  DollarSign,
  Activity,
  Layers,
  ChevronDown,
  X,
  Sparkles,
  Award,
  CheckCircle2,
  Package
} from "lucide-react";

interface ProductItem {
  id: number;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  brand: string;
  currentStock: number;
  unit: string;
  lastCostPrice: number;
  lastRetailPrice: number;
  averageCost: number;
  averagePrice: number;
  totalSalesQty: number;
  totalSalesRevenue: number;
  totalPurchasesQty: number;
  totalPurchasesCost: number;
  totalNetProfit: number;
  dailySalesRate: number;
  monthlySalesRate: number;
  inventoryTurnover: string;
  daysCoverage: string;
  lastMovement: string;
}

const PRODUCTS_CATALOG: ProductItem[] = [
  {
    id: 1,
    name: "أرز الضحى 1 كجم فاخر",
    sku: "PRD-1042",
    barcode: "622114400123",
    category: "البقالة والأغذية الأساسية ➔ الأرز والحبوب",
    brand: "شركة الضحى",
    currentStock: 45,
    unit: "كيس",
    lastCostPrice: 28.00,
    lastRetailPrice: 34.50,
    averageCost: 27.80,
    averagePrice: 34.50,
    totalSalesQty: 380,
    totalSalesRevenue: 13110,
    totalPurchasesQty: 450,
    totalPurchasesCost: 12510,
    totalNetProfit: 2520,
    dailySalesRate: 12.5,
    monthlySalesRate: 375,
    inventoryTurnover: "4.8x",
    daysCoverage: "3.6 أيام",
    lastMovement: "بيع كاشير (اليوم 16:42)",
  },
  {
    id: 2,
    name: "سكر الأسرة 1 كجم",
    sku: "PRD-1043",
    barcode: "622114400999",
    category: "البقالة والأغذية الأساسية ➔ السكر والمحليات",
    brand: "شركة الأسرة",
    currentStock: 80,
    unit: "كيس",
    lastCostPrice: 22.50,
    lastRetailPrice: 27.00,
    averageCost: 22.00,
    averagePrice: 27.00,
    totalSalesQty: 520,
    totalSalesRevenue: 14040,
    totalPurchasesQty: 600,
    totalPurchasesCost: 13200,
    totalNetProfit: 2340,
    dailySalesRate: 18.0,
    monthlySalesRate: 540,
    inventoryTurnover: "6.2x",
    daysCoverage: "4.4 أيام",
    lastMovement: "بيع كاشير (اليوم 16:38)",
  },
  {
    id: 3,
    name: "زيت عافية ذرة 800 مل",
    sku: "PRD-1044",
    barcode: "622114400456",
    category: "الزيوت والسمن ➔ زيت الذرة",
    brand: "عافية",
    currentStock: 5,
    unit: "زجاجة",
    lastCostPrice: 65.00,
    lastRetailPrice: 78.00,
    averageCost: 64.50,
    averagePrice: 78.00,
    totalSalesQty: 140,
    totalSalesRevenue: 10920,
    totalPurchasesQty: 160,
    totalPurchasesCost: 10320,
    totalNetProfit: 1820,
    dailySalesRate: 4.2,
    monthlySalesRate: 126,
    inventoryTurnover: "3.5x",
    daysCoverage: "1.2 يوم (حرج)",
    lastMovement: "توريد مشتريات (اليوم 14:30)",
  },
];

interface MovementRecord {
  id: string;
  date: string;
  time: string;
  type: "sale" | "purchase" | "return_sale" | "return_purchase" | "audit" | "transfer_warehouse" | "transfer_branch" | "damage" | "manual_edit";
  typeName: string;
  docNo: string;
  qtyChange: number;
  unit: string;
  stockBefore: number;
  stockAfter: number;
  unitPrice: number;
  totalValue: number;
  user: string;
  partyName: string;
  partyPhone?: string;
  partyCode?: string;
  branch: string;
  warehouse: string;
  device?: string;
  notes?: string;
  reason?: string;
  oldValue?: string;
  newValue?: string;
  expectedStock?: number;
  actualStock?: number;
  variance?: number;
}

export default function MasterProductMovementPage() {
  // Selected Product State
  const [selectedProductId, setSelectedProductId] = useState<number>(1);
  const selectedProduct = PRODUCTS_CATALOG.find((p) => p.id === selectedProductId) || PRODUCTS_CATALOG[0];

  // Tab Views
  const [activeViewTab, setActiveViewTab] = useState<"table" | "timeline" | "customers" | "suppliers" | "analytics" | "security">("table");

  // Filters
  const [dateRange, setDateRange] = useState("هذا الشهر");
  const [movementTypeFilter, setMovementTypeFilter] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");
  const [warehouseFilter, setWarehouseFilter] = useState("all");
  const [userFilter, setUserFilter] = useState("all");
  const [searchDoc, setSearchDoc] = useState("");

  // Modal State for inspecting document
  const [selectedMovement, setSelectedMovement] = useState<MovementRecord | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  // Sample Movement Data Log
  const movements: MovementRecord[] = [
    {
      id: "MOV-1001",
      date: "2026-09-18",
      time: "16:42",
      type: "sale",
      typeName: "بيع كاشير",
      docNo: "INV-2026-0842",
      qtyChange: -2,
      unit: selectedProduct.unit,
      stockBefore: 47,
      stockAfter: 45,
      unitPrice: selectedProduct.lastRetailPrice,
      totalValue: selectedProduct.lastRetailPrice * 2,
      user: "أحمد علي (كاشير)",
      partyName: "أحمد سمير عبد الله",
      partyPhone: "01012345678",
      partyCode: "CUST-0089",
      branch: "الفرع الرئيسي - النرجس",
      warehouse: "مخزن الفرع الرئيسي",
      device: "POS-Terminal-01",
      notes: "دفع نقدي",
    },
    {
      id: "MOV-1002",
      date: "2026-09-18",
      time: "14:30",
      type: "purchase",
      typeName: "توريد مشتريات",
      docNo: "PUR-2026-0045",
      qtyChange: +50,
      unit: selectedProduct.unit,
      stockBefore: -3,
      stockAfter: 47,
      unitPrice: selectedProduct.lastCostPrice,
      totalValue: selectedProduct.lastCostPrice * 50,
      user: "محمد أحمد (مدير الفرع)",
      partyName: selectedProduct.brand + " للتوزيع",
      partyPhone: "0225556677",
      partyCode: "SUP-0012",
      branch: "الفرع الرئيسي - النرجس",
      warehouse: "مخزن الفرع الرئيسي",
      device: "Admin-PC-01",
      notes: "فاتورة توريد إذن استلام #889",
    },
    {
      id: "MOV-1003",
      date: "2026-09-17",
      time: "18:15",
      type: "return_sale",
      typeName: "مرتجع بيع من عميل",
      docNo: "RET-2026-0012",
      qtyChange: +1,
      unit: selectedProduct.unit,
      stockBefore: -4,
      stockAfter: -3,
      unitPrice: selectedProduct.lastRetailPrice,
      totalValue: selectedProduct.lastRetailPrice,
      user: "أحمد علي (كاشير)",
      partyName: "عميل عام",
      branch: "الفرع الرئيسي - النرجس",
      warehouse: "مخزن الفرع الرئيسي",
      device: "POS-Terminal-01",
      reason: "تم إرجاع الصنف لوجود خطأ في طلب العميل واسترداد القيمة نقداً",
      notes: "مرتجع مرتبط بفاتورة INV-2026-0810",
    },
    {
      id: "MOV-1004",
      date: "2026-09-17",
      time: "12:00",
      type: "transfer_branch",
      typeName: "تحويل صادر لفرع آخر",
      docNo: "TRF-2026-0033",
      qtyChange: -20,
      unit: selectedProduct.unit,
      stockBefore: 16,
      stockAfter: -4,
      unitPrice: selectedProduct.lastCostPrice,
      totalValue: selectedProduct.lastCostPrice * 20,
      user: "محمد أحمد (مدير الفرع)",
      partyName: "إلى: فرع التجمع الخامس",
      branch: "الفرع الرئيسي - النرجس",
      warehouse: "مخزن الفرع الرئيسي",
      device: "Admin-PC-01",
      reason: "تغطية نواقص في فرع التجمع الخامس",
    },
    {
      id: "MOV-1005",
      date: "2026-09-15",
      time: "10:00",
      type: "audit",
      typeName: "تسوية جرد فعلي",
      docNo: "AUD-2026-0008",
      qtyChange: -2,
      unit: selectedProduct.unit,
      stockBefore: 18,
      stockAfter: 16,
      unitPrice: selectedProduct.lastCostPrice,
      totalValue: selectedProduct.lastCostPrice * 2,
      user: "لجنة الجرد الدورية",
      partyName: "تسوية عجز جرد طبيعي",
      branch: "الفرع الرئيسي - النرجس",
      warehouse: "مخزن الفرع الرئيسي",
      expectedStock: 18,
      actualStock: 16,
      variance: -2,
      reason: "عجز غير موجود بالرف أثناء الجرد الدوري",
    },
    {
      id: "MOV-1006",
      date: "2026-09-10",
      time: "11:30",
      type: "manual_edit",
      typeName: "تعديل سعر يدوي",
      docNo: "PRC-2026-002",
      qtyChange: 0,
      unit: selectedProduct.unit,
      stockBefore: 18,
      stockAfter: 18,
      unitPrice: selectedProduct.lastRetailPrice,
      totalValue: 0,
      user: "محمد أحمد (مدير الفرع)",
      partyName: "تحديث التسعير",
      branch: "الفرع الرئيسي - النرجس",
      warehouse: "مخزن الفرع الرئيسي",
      oldValue: "سعر البيع القديم: 32.00 ج.م",
      newValue: `سعر البيع الجديد: ${selectedProduct.lastRetailPrice.toFixed(2)} ج.م`,
      reason: "ارتفاع سعر التكلفة من المورد",
    },
  ];

  // Customers who bought this item
  const customersBought = [
    { name: "أحمد سمير عبد الله", phone: "01012345678", purchasesCount: 14, totalQty: 28, totalSpent: 966.00, lastDate: "2026-09-18" },
    { name: "محمود حسن إبراهيم", phone: "01198765432", purchasesCount: 8, totalQty: 18, totalSpent: 621.00, lastDate: "2026-09-16" },
    { name: "طارق سليم الدسوقي", phone: "01233445566", purchasesCount: 5, totalQty: 12, totalSpent: 414.00, lastDate: "2026-09-12" },
    { name: "عملاء نقدي بدون تسجيل", phone: "-", purchasesCount: 180, totalQty: 322, totalSpent: 11109.00, lastDate: "2026-09-18" },
  ];

  // Suppliers who supplied this item
  const suppliersSupplied = [
    {
      name: selectedProduct.brand + " للتوزيع والتجارة",
      isPreferred: true,
      suppliesCount: 8,
      totalQty: 350,
      lastPrice: selectedProduct.lastCostPrice,
      minPrice: selectedProduct.lastCostPrice - 2,
      maxPrice: selectedProduct.lastCostPrice + 1,
      lastDate: "2026-09-18",
    },
    {
      name: "مؤسسة الأهرام لتجارة وتوزيع المواد الغذائية",
      isPreferred: false,
      suppliesCount: 2,
      totalQty: 100,
      lastPrice: selectedProduct.lastCostPrice + 0.5,
      minPrice: selectedProduct.lastCostPrice,
      maxPrice: selectedProduct.lastCostPrice + 1.5,
      lastDate: "2026-08-20",
    },
  ];

  const handleInspect = (mov: MovementRecord) => {
    setSelectedMovement(mov);
    setModalOpen(true);
  };

  const filteredMovements = movements.filter((m) => {
    const matchesType =
      movementTypeFilter === "all" ||
      (movementTypeFilter === "sales" && (m.type === "sale" || m.type === "return_sale")) ||
      (movementTypeFilter === "purchases" && (m.type === "purchase" || m.type === "return_purchase")) ||
      (movementTypeFilter === "audits" && (m.type === "audit" || m.type === "manual_edit")) ||
      (movementTypeFilter === "transfers" && (m.type === "transfer_branch" || m.type === "transfer_warehouse"));

    const matchesSearch =
      m.docNo.toLowerCase().includes(searchDoc.toLowerCase()) ||
      m.partyName.toLowerCase().includes(searchDoc.toLowerCase()) ||
      m.user.toLowerCase().includes(searchDoc.toLowerCase());

    return matchesType && matchesSearch;
  });

  return (
    <div className="space-y-6 font-tajawal">
      {/* 1. Header Bar with Dynamic Product Switcher */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/products"
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 rounded-xl transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                <History className="w-5 h-5 text-primary" />
                شاشة وسجل حركة الصنف (Module 02)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              المرجع الأساسي لتتبع وتدقيق جميع حركات البيع، الشراء، الجرد، والتحويلات وتأثيرها على المخزون
            </p>
          </div>
        </div>

        {/* Live Product Selector Dropdown */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 p-1.5 rounded-xl text-xs w-full sm:w-auto">
            <Package className="w-4 h-4 text-primary ml-1" />
            <label className="text-slate-500 font-bold whitespace-nowrap">اختر الصنف:</label>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(parseInt(e.target.value))}
              className="bg-white border border-slate-200 rounded-lg pr-2 pl-6 py-1.5 font-bold text-slate-900 outline-none focus:border-primary shadow-xs cursor-pointer"
            >
              {PRODUCTS_CATALOG.map((prod) => (
                <option key={prod.id} value={prod.id}>
                  {prod.name} ({prod.sku})
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => window.print()}
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors"
            title="طباعة كشف الحركة"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. Selected Product Master Overview Banner */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-black text-slate-900">{selectedProduct.name}</h3>
              <span className="text-xs font-mono font-bold bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-md border border-slate-200">
                {selectedProduct.sku}
              </span>
              <span className="text-xs font-mono text-slate-500 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200">
                {selectedProduct.barcode}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-2">
              <span>{selectedProduct.category}</span>
              <span>•</span>
              <span>المورد الرئيسي: <strong className="text-slate-700">{selectedProduct.brand}</strong></span>
              <span>•</span>
              <span className="text-emerald-700 font-semibold">آخر حركة: {selectedProduct.lastMovement}</span>
            </p>
          </div>

          <Link
            href={`/admin/products`}
            className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
          >
            تعديل بيانات الصنف <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
          <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/80 text-right">
            <span className="text-[11px] font-bold text-slate-500 block">الرصيد الفعلي الحالي</span>
            <span className="text-2xl font-black text-slate-900 mt-1 block">
              {selectedProduct.currentStock} <span className="text-xs font-semibold text-slate-500">{selectedProduct.unit}</span>
            </span>
            <span className="text-[10px] text-emerald-600 font-bold block mt-0.5">مطابق للجرد</span>
          </div>

          <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/80 text-right">
            <span className="text-[11px] font-bold text-slate-500 block">معدل الاستهلاك اليومي</span>
            <span className="text-2xl font-black text-blue-600 mt-1 block">
              {selectedProduct.dailySalesRate} <span className="text-xs font-semibold text-slate-500">{selectedProduct.unit}/يوم</span>
            </span>
            <span className="text-[10px] text-slate-500 block mt-0.5">شهرياً: ~{selectedProduct.monthlySalesRate}</span>
          </div>

          <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/80 text-right">
            <span className="text-[11px] font-bold text-slate-500 block">مدة تغطية المخزون</span>
            <span className="text-2xl font-black text-amber-600 mt-1 block">
              {selectedProduct.daysCoverage}
            </span>
            <span className="text-[10px] text-red-600 font-bold block mt-0.5">أمر شراء مقترح</span>
          </div>

          <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/80 text-right">
            <span className="text-[11px] font-bold text-slate-500 block">سعر الشراء / البيع</span>
            <span className="text-xl font-black text-slate-900 mt-1 block">
              {selectedProduct.lastCostPrice} / {selectedProduct.lastRetailPrice} <span className="text-[11px] font-normal">ج.م</span>
            </span>
            <span className="text-[10px] text-emerald-600 font-bold block mt-0.5">هامش ربح +23.2%</span>
          </div>

          <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/80 text-right col-span-2 sm:col-span-1">
            <span className="text-[11px] font-bold text-slate-500 block">صافي أرباح الصنف</span>
            <span className="text-xl font-black text-emerald-700 mt-1 block">
              +{selectedProduct.totalNetProfit.toLocaleString()} <span className="text-[11px] font-normal">ج.م</span>
            </span>
            <span className="text-[10px] text-slate-500 block mt-0.5">إجمالي {selectedProduct.totalSalesQty} مبيعات</span>
          </div>
        </div>
      </div>

      {/* 3. Sub-Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 bg-white p-2 rounded-2xl shadow-xs overflow-x-auto">
        {[
          { id: "table", name: "1. جدول سجل الحركات المفصل", icon: History, count: movements.length },
          { id: "timeline", name: "2. المخطط الزمني الكامل (Timeline)", icon: Activity },
          { id: "customers", name: "3. العملاء المشترين للصنف", icon: User, count: customersBought.length },
          { id: "suppliers", name: "4. الموردين وحركات التوريد", icon: Truck, count: suppliersSupplied.length },
          { id: "analytics", name: "5. تحليلات وربحية الصنف", icon: TrendingUp },
          { id: "security", name: "6. سجل الأمان والتدقيق (Audit)", icon: ShieldAlert },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeViewTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveViewTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                isActive
                  ? "bg-primary text-white shadow-xs font-black"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.name}</span>
              {tab.count !== undefined && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    isActive ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: DETAILED TABLE VIEW WITH 7 DIMENSION FILTERS */}
      {activeViewTab === "table" && (
        <div className="space-y-4">
          {/* Filter Toolbar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
              <div className="w-full sm:w-80 relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="بحث برقم المستند (INV-...)، العميل، أو المسؤول..."
                  value={searchDoc}
                  onChange={(e) => setSearchDoc(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pr-10 pl-3 py-2 text-xs font-semibold outline-none focus:border-primary focus:bg-white text-slate-900"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
                {[
                  { id: "all", name: "كل الحركات" },
                  { id: "sales", name: "المبيعات والمرتجع" },
                  { id: "purchases", name: "المشتريات والتوريد" },
                  { id: "transfers", name: "التحويلات" },
                  { id: "audits", name: "الجرد والتعديلات" },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setMovementTypeFilter(t.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                      movementTypeFilter === t.id
                        ? "bg-primary text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>

            {/* 7 Filter Dimensions */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 text-xs">
              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">الفترة الزمنية:</label>
                <select
                  value={dateRange}
                  onChange={(e) => setDateRange(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-xs font-semibold outline-none focus:border-primary"
                >
                  <option>اليوم</option>
                  <option>أمس</option>
                  <option>هذا الأسبوع</option>
                  <option>هذا الشهر</option>
                  <option>هذا العام</option>
                  <option>فترة مخصصة</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">الفرع:</label>
                <select
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-xs font-semibold outline-none focus:border-primary"
                >
                  <option value="all">جميع الفروع</option>
                  <option value="main">الفرع الرئيسي - النرجس</option>
                  <option value="tagamoa">فرع التجمع الخامس</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">المخزن:</label>
                <select
                  value={warehouseFilter}
                  onChange={(e) => setWarehouseFilter(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-xs font-semibold outline-none focus:border-primary"
                >
                  <option value="all">جميع المخازن</option>
                  <option value="wh1">مخزن الفرع الرئيسي</option>
                  <option value="central">المستودع المركزي</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 block mb-1">المستخدم / المسؤول:</label>
                <select
                  value={userFilter}
                  onChange={(e) => setUserFilter(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-xs font-semibold outline-none focus:border-primary"
                >
                  <option value="all">جميع المستخدمين</option>
                  <option value="ahmed">أحمد علي (كاشير)</option>
                  <option value="mohamed">محمد أحمد (مدير)</option>
                  <option value="audit">لجنة الجرد</option>
                </select>
              </div>
            </div>
          </div>

          {/* Movements Data Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3.5 px-4">التاريخ والوقت</th>
                    <th className="py-3.5 px-4">نوع الحركة</th>
                    <th className="py-3.5 px-4">رقم المستند</th>
                    <th className="py-3.5 px-4">الطرف الثاني / البيان</th>
                    <th className="py-3.5 px-4">الكمية والوحدة</th>
                    <th className="py-3.5 px-4">السعر والإجمالي</th>
                    <th className="py-3.5 px-4">المخزون قبل ➔ بعد</th>
                    <th className="py-3.5 px-4">الفرع والمخزن</th>
                    <th className="py-3.5 px-4">المسؤول</th>
                    <th className="py-3.5 px-4 text-center">تفاصيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredMovements.map((mov) => (
                    <tr key={mov.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 text-slate-600">
                        <span className="font-bold text-slate-900 block">{mov.date}</span>
                        <span className="text-[10px] font-mono">{mov.time}</span>
                      </td>
                      <td className="py-3.5 px-4">
                        {mov.type === "sale" && (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1 w-fit">
                            <ShoppingCart className="w-3 h-3 text-emerald-600" /> {mov.typeName}
                          </span>
                        )}
                        {mov.type === "purchase" && (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200 flex items-center gap-1 w-fit">
                            <Truck className="w-3 h-3 text-blue-600" /> {mov.typeName}
                          </span>
                        )}
                        {mov.type === "return_sale" && (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-red-50 text-red-800 border border-red-200 flex items-center gap-1 w-fit">
                            <RotateCcw className="w-3 h-3 text-red-600" /> {mov.typeName}
                          </span>
                        )}
                        {mov.type === "transfer_branch" && (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200 flex items-center gap-1 w-fit">
                            <ArrowRightLeft className="w-3 h-3 text-purple-600" /> {mov.typeName}
                          </span>
                        )}
                        {mov.type === "audit" && (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1 w-fit">
                            <FileCheck2 className="w-3 h-3 text-amber-600" /> {mov.typeName}
                          </span>
                        )}
                        {mov.type === "manual_edit" && (
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-300 flex items-center gap-1 w-fit">
                            <History className="w-3 h-3 text-slate-600" /> {mov.typeName}
                          </span>
                        )}
                      </td>
                      <td
                        onClick={() => handleInspect(mov)}
                        className="py-3.5 px-4 font-mono font-bold text-primary hover:underline cursor-pointer"
                      >
                        {mov.docNo}
                      </td>
                      <td className="py-3.5 px-4 text-slate-900 font-semibold">{mov.partyName}</td>
                      <td className={`py-3.5 px-4 font-black text-sm ${mov.qtyChange > 0 ? "text-emerald-600" : mov.qtyChange < 0 ? "text-danger" : "text-slate-700"}`}>
                        {mov.qtyChange > 0 ? `+${mov.qtyChange}` : mov.qtyChange} {mov.unit}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-slate-900 block">{mov.totalValue.toFixed(2)} ج.م</span>
                        <span className="text-[10px] text-slate-500">سعر الوحدة: {mov.unitPrice}</span>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-xs">
                        <span className="text-slate-500">{mov.stockBefore}</span>
                        <span className="mx-1 text-primary">➔</span>
                        <span className="text-slate-900 font-black">{mov.stockAfter}</span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 text-[11px]">
                        <span className="block">{mov.branch}</span>
                        <span className="text-[10px] text-slate-400">{mov.warehouse}</span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 text-[11px] font-medium">{mov.user}</td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => handleInspect(mov)}
                          title="عرض تفاصيل المستند الكاملة"
                          className="p-1.5 text-slate-500 hover:text-primary hover:bg-slate-100 rounded-lg transition-colors"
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
        </div>
      )}

      {/* TAB 2: VISUAL TIMELINE */}
      {activeViewTab === "timeline" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
          <h3 className="text-sm font-bold text-slate-900 mb-6 flex items-center gap-2">
            <Activity className="w-4 h-4 text-primary" /> الخط الزمني لتاريخ وتطور الصنف (Item Timeline)
          </h3>

          <div className="relative border-r-2 border-emerald-500/30 mr-4 pr-6 space-y-6">
            {movements.map((mov, i) => (
              <div key={i} className="relative group">
                <div className="absolute -right-[31px] top-1.5 w-4 h-4 rounded-full bg-white border-3 border-emerald-600 shadow-xs group-hover:scale-125 transition-transform" />

                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 hover:border-primary hover:shadow-sm transition-all">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/60">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{mov.typeName}</span>
                      <span className="text-xs font-mono font-bold text-primary cursor-pointer" onClick={() => handleInspect(mov)}>
                        ({mov.docNo})
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 font-medium">
                      {mov.date} - {mov.time}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3 text-xs">
                    <div>
                      <span className="text-slate-500 text-[10px] block">الكمية:</span>
                      <span className={`font-black text-sm ${mov.qtyChange > 0 ? "text-emerald-600" : mov.qtyChange < 0 ? "text-danger" : "text-slate-700"}`}>
                        {mov.qtyChange > 0 ? `+${mov.qtyChange}` : mov.qtyChange} {mov.unit}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 text-[10px] block">تأثير الرصيد:</span>
                      <span className="font-mono font-bold text-slate-800">
                        {mov.stockBefore} ➔ {mov.stockAfter} {mov.unit}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 text-[10px] block">البيان:</span>
                      <span className="font-semibold text-slate-900 truncate block">{mov.partyName}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 text-[10px] block">المسؤول:</span>
                      <span className="text-slate-700 block">{mov.user}</span>
                    </div>
                  </div>

                  {mov.reason && (
                    <p className="text-[11px] text-slate-600 bg-white p-2 rounded-lg border border-slate-200 mt-2">
                      <strong>ملاحظة/سبب:</strong> {mov.reason}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: CUSTOMERS WHO BOUGHT THIS ITEM */}
      {activeViewTab === "customers" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex justify-between items-center pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">سجل العملاء الذين اشتروا هذا الصنف</h3>
              <p className="text-xs text-slate-500">معرفة أكبر المشترين للصنف وتكرار الشراء لديهم</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4">اسم العميل</th>
                  <th className="py-3.5 px-4">رقم الهاتف</th>
                  <th className="py-3.5 px-4">عدد مرات الشراء</th>
                  <th className="py-3.5 px-4">إجمالي الكمية المشتراة</th>
                  <th className="py-3.5 px-4">إجمالي القيمة المدفوعة</th>
                  <th className="py-3.5 px-4">آخر عملية شراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {customersBought.map((c, i) => (
                  <tr key={i} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4 font-bold text-slate-900">{c.name}</td>
                    <td className="py-3.5 px-4 font-mono text-slate-500">{c.phone}</td>
                    <td className="py-3.5 px-4 font-bold text-slate-700">{c.purchasesCount} مرات</td>
                    <td className="py-3.5 px-4 font-black text-primary">{c.totalQty} {selectedProduct.unit}</td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">{c.totalSpent.toFixed(2)} ج.م</td>
                    <td className="py-3.5 px-4 text-slate-500">{c.lastDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: SUPPLIERS WHO SUPPLIED THIS ITEM */}
      {activeViewTab === "suppliers" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex justify-between items-center pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">سجل الموردين الذين تم شراء الصنف منهم</h3>
              <p className="text-xs text-slate-500">مقارنة أسعار التوريد، التكلفة التاريخية، والكميات المستلمة</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {suppliersSupplied.map((sup, i) => (
              <div key={i} className="p-5 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{sup.name}</h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">آخر توريد: {sup.lastDate}</p>
                  </div>
                  {sup.isPreferred && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      المورد المفضل المعتمد
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/60 text-xs">
                  <div>
                    <span className="text-slate-500 text-[10px] block">مرات التوريد:</span>
                    <span className="font-bold text-slate-800">{sup.suppliesCount} فواتير</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px] block">إجمالي الكمية:</span>
                    <span className="font-bold text-primary">{sup.totalQty} {selectedProduct.unit}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[10px] block">آخر سعر توريد:</span>
                    <span className="font-bold text-slate-900">{sup.lastPrice.toFixed(2)} ج.م</span>
                  </div>
                </div>

                <div className="p-2.5 bg-white rounded-xl border border-slate-200 text-xs flex justify-between text-slate-700 font-semibold">
                  <span>أقل سعر شراء تاريخي: <strong className="text-emerald-700">{sup.minPrice.toFixed(2)} ج.م</strong></span>
                  <span>أعلى سعر: <strong className="text-red-700">{sup.maxPrice.toFixed(2)} ج.م</strong></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: DEEP ANALYTICS & PROFITABILITY */}
      {activeViewTab === "analytics" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <h4 className="text-xs font-bold text-slate-500 uppercase">ملخص المبيعات والتوريد</h4>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between p-2 rounded-lg bg-slate-50 font-semibold">
                <span>إجمالي الكميات المباعة:</span>
                <span className="font-bold">{selectedProduct.totalSalesQty} {selectedProduct.unit}</span>
              </div>
              <div className="flex justify-between p-2 rounded-lg bg-slate-50 font-semibold">
                <span>إيرادات المبيعات:</span>
                <span className="font-bold text-emerald-700">{selectedProduct.totalSalesRevenue.toLocaleString()} ج.م</span>
              </div>
              <div className="flex justify-between p-2 rounded-lg bg-slate-50 font-semibold text-slate-600">
                <span>تكلفة المشتريات:</span>
                <span>-{selectedProduct.totalPurchasesCost.toLocaleString()} ج.م</span>
              </div>
              <div className="flex justify-between p-2.5 rounded-xl bg-emerald-50 text-emerald-900 font-black border border-emerald-200">
                <span>إجمالي الأرباح المحققة:</span>
                <span className="text-sm">+{selectedProduct.totalNetProfit.toLocaleString()} ج.م</span>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <h4 className="text-xs font-bold text-slate-500 uppercase">معدلات الدوران والاستهلاك</h4>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between p-2 rounded-lg bg-slate-50 font-semibold">
                <span>معدل البيع اليومي:</span>
                <span className="font-bold text-blue-600">{selectedProduct.dailySalesRate} {selectedProduct.unit}</span>
              </div>
              <div className="flex justify-between p-2 rounded-lg bg-slate-50 font-semibold">
                <span>معدل البيع الشهري:</span>
                <span className="font-bold text-blue-600">{selectedProduct.monthlySalesRate} {selectedProduct.unit}</span>
              </div>
              <div className="flex justify-between p-2 rounded-lg bg-slate-50 font-semibold">
                <span>معدل دوران المخزون (Turnover):</span>
                <span className="font-bold text-primary">{selectedProduct.inventoryTurnover}</span>
              </div>
              <div className="flex justify-between p-2 rounded-lg bg-amber-50 text-amber-900 font-bold border border-amber-200">
                <span>أيام التغطية المتبقية:</span>
                <span className="font-black text-amber-800">{selectedProduct.daysCoverage}</span>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <h4 className="text-xs font-bold text-slate-500 uppercase">أعلى المؤشرات القياسية</h4>
            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-500 block">أكثر عميل شراءً:</span>
                <span className="font-bold text-slate-900">أحمد سمير عبد الله (28 {selectedProduct.unit})</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-500 block">أكثر مورد تم الشراء منه:</span>
                <span className="font-bold text-slate-900">{selectedProduct.brand} (350 {selectedProduct.unit})</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-500 block">أكثر فرع مبيعاً للصنف:</span>
                <span className="font-bold text-slate-900">الفرع الرئيسي - النرجس (85%)</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: SECURITY & AUDIT LOG */}
      {activeViewTab === "security" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex justify-between items-center pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-primary" /> سجل الأمان وتدقيق التعديلات الحساسة
              </h3>
              <p className="text-xs text-slate-500">حفظ غير قابل للحذف لجميع التعديلات على الأسعار، البيانات، والكميات</p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex justify-between font-bold text-slate-800">
                <span>تعديل سعر البيع القطاعي للصنف</span>
                <span className="text-[11px] font-mono text-slate-500">2026-09-10 11:30</span>
              </div>
              <p className="text-[11px] text-slate-600">
                <strong>المستخدم:</strong> محمد أحمد (مدير الفرع) | <strong>الجهاز:</strong> Admin-PC-01 | <strong>IP:</strong> 192.168.1.105
              </p>
              <p className="text-[11px] text-slate-500">
                <strong>السبب المسجل:</strong> تعديل السعر تماشياً مع زيادة فاتورة التوريد من المورد.
              </p>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex justify-between font-bold text-slate-800">
                <span>تسوية جرد بعجز (-2 {selectedProduct.unit})</span>
                <span className="text-[11px] font-mono text-slate-500">2026-09-15 10:00</span>
              </div>
              <p className="text-[11px] text-slate-600">
                <strong>المستخدم:</strong> لجنة الجرد الدورية | <strong>المستند:</strong> AUD-2026-0008
              </p>
              <p className="text-[11px] text-slate-500">
                <strong>السبب المسجل:</strong> تسوية عجز طبيعي في الرفوف معتمد من الإدارة.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 4. MODAL: DETAILED DOCUMENT INSPECTOR */}
      {modalOpen && selectedMovement && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg p-6 animate-in fade-in zoom-in-95 duration-150 text-slate-900">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-primary/10 text-primary">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black">تفاصيل المستند: {selectedMovement.docNo}</h3>
                  <p className="text-xs text-slate-500">{selectedMovement.typeName} ({selectedMovement.date} {selectedMovement.time})</p>
                </div>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="my-5 space-y-3.5 text-xs">
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] text-slate-500 block">الصنف:</span>
                  <span className="font-bold text-slate-900">{selectedProduct.name}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">الكمية في الحركة:</span>
                  <span className={`font-black text-sm ${selectedMovement.qtyChange > 0 ? "text-emerald-700" : selectedMovement.qtyChange < 0 ? "text-danger" : "text-slate-700"}`}>
                    {selectedMovement.qtyChange > 0 ? `+${selectedMovement.qtyChange}` : selectedMovement.qtyChange} {selectedMovement.unit}
                  </span>
                </div>
              </div>

              <div className="space-y-2 p-3.5 rounded-2xl border border-slate-200 bg-white">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">الطرف الثاني:</span>
                  <span className="font-bold text-slate-900">{selectedMovement.partyName}</span>
                </div>
                {selectedMovement.partyPhone && selectedMovement.partyPhone !== "-" && (
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">رقم الهاتف:</span>
                    <span className="font-mono font-bold text-slate-800">{selectedMovement.partyPhone}</span>
                  </div>
                )}
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">سعر الوحدة في المستند:</span>
                  <span className="font-bold text-slate-900">{selectedMovement.unitPrice.toFixed(2)} ج.م</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">إجمالي القيمة:</span>
                  <span className="font-black text-primary text-sm">{selectedMovement.totalValue.toFixed(2)} ج.م</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">المخزون (قبل ➔ بعد):</span>
                  <span className="font-mono font-bold text-slate-900">{selectedMovement.stockBefore} ➔ {selectedMovement.stockAfter} {selectedMovement.unit}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">الفرع والمخزن:</span>
                  <span className="font-semibold text-slate-800">{selectedMovement.branch} ({selectedMovement.warehouse})</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">المستخدم والجهاز:</span>
                  <span className="font-semibold text-slate-800">{selectedMovement.user} {selectedMovement.device && `[${selectedMovement.device}]`}</span>
                </div>
              </div>

              {selectedMovement.reason && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900">
                  <strong className="block mb-0.5">سبب العملية / الملاحظات:</strong>
                  <span>{selectedMovement.reason}</span>
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setModalOpen(false)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs"
              >
                إغلاق النافذة
              </button>
              <button
                onClick={() => window.print()}
                className="flex-1 py-2.5 bg-primary hover:bg-primary/90 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة المستند</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
