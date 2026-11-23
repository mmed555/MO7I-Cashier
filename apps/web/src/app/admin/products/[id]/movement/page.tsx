"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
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
  CheckCircle2
} from "lucide-react";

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

export default function ProductMovementDetailPage() {
  const params = useParams();

  // Tab Views: Table / Timeline / Customers / Suppliers / Analytics / Audit Log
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

  // Product Master Details
  const product = {
    id: 1,
    name: "أرز الضحى 1 كجم فاخر",
    nameEn: "Eldoha Egyptian Rice 1kg",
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
  };

  // Comprehensive Movement Data Log
  const movements: MovementRecord[] = [
    {
      id: "MOV-1001",
      date: "2026-09-18",
      time: "16:42",
      type: "sale",
      typeName: "بيع كاشير",
      docNo: "INV-2026-0842",
      qtyChange: -2,
      unit: "كيس",
      stockBefore: 47,
      stockAfter: 45,
      unitPrice: 34.50,
      totalValue: 69.00,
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
      unit: "كيس",
      stockBefore: -3,
      stockAfter: 47,
      unitPrice: 28.00,
      totalValue: 1400.00,
      user: "محمد أحمد (مدير الفرع)",
      partyName: "شركة الضحى للتوزيع والتجارة",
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
      unit: "كيس",
      stockBefore: -4,
      stockAfter: -3,
      unitPrice: 34.50,
      totalValue: 34.50,
      user: "أحمد علي (كاشير)",
      partyName: "عميل عام",
      branch: "الفرع الرئيسي - النرجس",
      warehouse: "مخزن الفرع الرئيسي",
      device: "POS-Terminal-01",
      reason: "تم إرجاع الكيس لوجود خطأ في طلب العميل واسترداد القيمة نقداً",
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
      unit: "كيس",
      stockBefore: 16,
      stockAfter: -4,
      unitPrice: 28.00,
      totalValue: 560.00,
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
      unit: "كيس",
      stockBefore: 18,
      stockAfter: 16,
      unitPrice: 28.00,
      totalValue: 56.00,
      user: "لجنة الجرد الدورية",
      partyName: "تسوية عجز جرد طبيعي",
      branch: "الفرع الرئيسي - النرجس",
      warehouse: "مخزن الفرع الرئيسي",
      expectedStock: 18,
      actualStock: 16,
      variance: -2,
      reason: "عجز 2 كيس غير موجودين بالرف أثناء الجرد الدوري",
    },
    {
      id: "MOV-1006",
      date: "2026-09-10",
      time: "11:30",
      type: "manual_edit",
      typeName: "تعديل سعر يدوي",
      docNo: "PRC-2026-002",
      qtyChange: 0,
      unit: "كيس",
      stockBefore: 18,
      stockAfter: 18,
      unitPrice: 34.50,
      totalValue: 0,
      user: "محمد أحمد (مدير الفرع)",
      partyName: "تحديث التسعير",
      branch: "الفرع الرئيسي - النرجس",
      warehouse: "مخزن الفرع الرئيسي",
      oldValue: "سعر البيع القديم: 32.00 ج.م",
      newValue: "سعر البيع الجديد: 34.50 ج.م",
      reason: "ارتفاع سعر التكلفة من المورد من 26 إلى 28 ج.م",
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
      name: "شركة الضحى للتوزيع والتجارة",
      isPreferred: true,
      suppliesCount: 8,
      totalQty: 350,
      lastPrice: 28.00,
      minPrice: 26.00,
      maxPrice: 28.50,
      lastDate: "2026-09-18",
    },
    {
      name: "مؤسسة الأهرام لتجارة الحبوب",
      isPreferred: false,
      suppliesCount: 2,
      totalQty: 100,
      lastPrice: 28.50,
      minPrice: 28.00,
      maxPrice: 29.00,
      lastDate: "2026-08-20",
    },
  ];

  // Open inspection modal
  const handleInspect = (mov: MovementRecord) => {
    setSelectedMovement(mov);
    setModalOpen(true);
  };

  // Filtered Movements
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
    <div className="space-y-6">
      {/* 1. Header Bar with Master Product Overview */}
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
              <h2 className="text-xl font-black text-slate-900">{product.name}</h2>
              <span className="text-xs font-mono font-bold bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-md border border-slate-200">
                {product.sku}
              </span>
              <span className="text-xs font-mono text-slate-500 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200">
                {product.barcode}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-2">
              <span>{product.category}</span>
              <span>•</span>
              <span>العلامة: <strong className="text-slate-700">{product.brand}</strong></span>
              <span>•</span>
              <span className="text-emerald-700 font-semibold">آخر حركة: {product.lastMovement}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-2 rounded-xl text-xs font-bold transition-all"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة الكشف</span>
          </button>
          <button className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm shadow-primary/30 hover:bg-primary/90 transition-all">
            <Download className="w-4 h-4" />
            <span>تصدير تقرير Excel</span>
          </button>
        </div>
      </div>

      {/* 2. Top Metric Cards (Stock, Sales Rate, Turnover, Pricing) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs text-right">
          <span className="text-[11px] font-bold text-slate-500 block">الرصيد الفعلي الحالي</span>
          <span className="text-2xl font-black text-slate-900 mt-1 block">
            {product.currentStock} <span className="text-xs font-semibold text-slate-500">{product.unit}</span>
          </span>
          <span className="text-[10px] text-emerald-600 font-bold block mt-1">مطابق للجرد</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs text-right">
          <span className="text-[11px] font-bold text-slate-500 block">معدل الاستهلاك اليومي</span>
          <span className="text-2xl font-black text-blue-600 mt-1 block">
            {product.dailySalesRate} <span className="text-xs font-semibold text-slate-500">كيس/يوم</span>
          </span>
          <span className="text-[10px] text-slate-500 block mt-1">شهرياً: ~{product.monthlySalesRate} كيس</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs text-right">
          <span className="text-[11px] font-bold text-slate-500 block">مدة تغطية المخزون</span>
          <span className="text-2xl font-black text-amber-600 mt-1 block">
            {product.daysCoverage}
          </span>
          <span className="text-[10px] text-red-600 font-bold block mt-1">أمر شراء مقترح عاجل</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs text-right">
          <span className="text-[11px] font-bold text-slate-500 block">آخر سعر شراء / بيع</span>
          <span className="text-xl font-black text-slate-900 mt-1 block">
            {product.lastCostPrice} / {product.lastRetailPrice} <span className="text-[11px] font-normal">ج.م</span>
          </span>
          <span className="text-[10px] text-emerald-600 font-bold block mt-1">هامش ربح +23.2%</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs text-right col-span-2 sm:col-span-1">
          <span className="text-[11px] font-bold text-slate-500 block">صافي أرباح الصنف</span>
          <span className="text-xl font-black text-emerald-700 mt-1 block">
            +{product.totalNetProfit.toLocaleString()} <span className="text-[11px] font-normal">ج.م</span>
          </span>
          <span className="text-[10px] text-slate-500 block mt-1">إجمالي {product.totalSalesQty} مبيعات</span>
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
          {/* Filter Toolbar (7 Dimensions) */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
              {/* Search */}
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

              {/* Movement Type Quick Tabs */}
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

            {/* Sub-Filters Dropdowns */}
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

          {/* Table */}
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
                {/* Timeline Dot */}
                <div className="absolute -right-[31px] top-1.5 w-4 h-4 rounded-full bg-white border-3 border-emerald-600 shadow-xs group-hover:scale-125 transition-transform" />

                {/* Card */}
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
                    <td className="py-3.5 px-4 font-black text-primary">{c.totalQty} كيس</td>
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
                    <span className="font-bold text-primary">{sup.totalQty} كيس</span>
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
                <span className="font-bold">{product.totalSalesQty} كيس</span>
              </div>
              <div className="flex justify-between p-2 rounded-lg bg-slate-50 font-semibold">
                <span>إيرادات المبيعات:</span>
                <span className="font-bold text-emerald-700">{product.totalSalesRevenue.toLocaleString()} ج.م</span>
              </div>
              <div className="flex justify-between p-2 rounded-lg bg-slate-50 font-semibold text-slate-600">
                <span>تكلفة المشتريات:</span>
                <span>-{product.totalPurchasesCost.toLocaleString()} ج.م</span>
              </div>
              <div className="flex justify-between p-2.5 rounded-xl bg-emerald-50 text-emerald-900 font-black border border-emerald-200">
                <span>إجمالي الأرباح المحققة:</span>
                <span className="text-sm">+{product.totalNetProfit.toLocaleString()} ج.م</span>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <h4 className="text-xs font-bold text-slate-500 uppercase">معدلات الدوران والاستهلاك</h4>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between p-2 rounded-lg bg-slate-50 font-semibold">
                <span>معدل البيع اليومي:</span>
                <span className="font-bold text-blue-600">{product.dailySalesRate} كيس</span>
              </div>
              <div className="flex justify-between p-2 rounded-lg bg-slate-50 font-semibold">
                <span>معدل البيع الشهري:</span>
                <span className="font-bold text-blue-600">{product.monthlySalesRate} كيس</span>
              </div>
              <div className="flex justify-between p-2 rounded-lg bg-slate-50 font-semibold">
                <span>معدل دوران المخزون (Turnover):</span>
                <span className="font-bold text-primary">{product.inventoryTurnover}</span>
              </div>
              <div className="flex justify-between p-2 rounded-lg bg-amber-50 text-amber-900 font-bold border border-amber-200">
                <span>أيام التغطية المتبقية:</span>
                <span className="font-black text-amber-800">{product.daysCoverage}</span>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <h4 className="text-xs font-bold text-slate-500 uppercase">أعلى المؤشرات القياسية</h4>
            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-500 block">أكثر عميل شراءً:</span>
                <span className="font-bold text-slate-900">أحمد سمير عبد الله (28 كيس)</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] text-slate-500 block">أكثر مورد تم الشراء منه:</span>
                <span className="font-bold text-slate-900">شركة الضحى للتوزيع (350 كيس)</span>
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
                <span>تعديل سعر البيع القطاعي (من 32.00 إلى 34.50 ج.م)</span>
                <span className="text-[11px] font-mono text-slate-500">2026-09-10 11:30</span>
              </div>
              <p className="text-[11px] text-slate-600">
                <strong>المستخدم:</strong> محمد أحمد (مدير الفرع) | <strong>الجهاز:</strong> Admin-PC-01 | <strong>IP:</strong> 192.168.1.105
              </p>
              <p className="text-[11px] text-slate-500">
                <strong>السبب المسجل:</strong> تعديل السعر تماشياً مع زيادة فاتورة التوريد من شركة الضحى.
              </p>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <div className="flex justify-between font-bold text-slate-800">
                <span>تسوية جرد بعجز (-2 كيس)</span>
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
              {/* Document Overview Header */}
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] text-slate-500 block">الصنف:</span>
                  <span className="font-bold text-slate-900">{product.name}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">الكمية في الحركة:</span>
                  <span className={`font-black text-sm ${selectedMovement.qtyChange > 0 ? "text-emerald-700" : selectedMovement.qtyChange < 0 ? "text-danger" : "text-slate-700"}`}>
                    {selectedMovement.qtyChange > 0 ? `+${selectedMovement.qtyChange}` : selectedMovement.qtyChange} {selectedMovement.unit}
                  </span>
                </div>
              </div>

              {/* Specific details based on movement type */}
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
