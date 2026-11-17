"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Package,
  Search,
  Plus,
  Filter,
  Barcode,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  ArrowUpDown,
  Download,
  Upload,
  X,
  Sparkles,
  FolderTree,
  History,
  Printer,
  Calendar,
  Layers,
  ArrowUpRight,
  TrendingUp,
  Tag,
  Scale,
  ShieldAlert,
  Globe,
  Truck,
  DollarSign,
  Boxes,
  Eye,
  FileSpreadsheet,
  RefreshCw,
  Clock,
  Building2,
  SlidersHorizontal,
  ChevronDown,
  Info,
  ShoppingCart
} from "lucide-react";

export interface ProductUnit {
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

export interface ProductSupplier {
  name: string;
  isPreferred: boolean;
  isLast: boolean;
  lastCost: number;
  avgCost: number;
  minCost: number;
  maxCost: number;
  deliveryDays: number;
  lastPurchaseDate: string;
  totalPurchasedQty: number;
}

export interface FullProduct {
  id: number;
  name: string;
  nameEn: string;
  sku: string;
  barcode: string;
  category: string;
  subCategory: string;
  brand: string;
  productType: "standard" | "weighted" | "expiry" | "weighted_expiry" | "service";
  stockBaseQuantity: number; // The absolute stock in smallest unit (Section 3 & 8)
  baseUnit: string;
  minStockLimit: number;
  reorderQuantity: number;
  initialStock: number;
  status: "active" | "inactive" | "archived";
  hasMovements: boolean; // For Rule 1 (Cannot delete if has movements)
  
  // Pricing
  costPrice: number;
  retailPrice: number;
  semiWholesalePrice: number;
  wholesalePrice: number;
  minSalePrice: number;
  taxRate: number;
  allowBelowMinPrice: boolean;
  
  // Smart Units Breakdown
  units: ProductUnit[];
  smartStockDisplay: string; // e.g. "13 كرتونة، 0 علبة، 5 قطعة"
  
  // Suppliers
  suppliers: ProductSupplier[];
  
  // Expiry / Batch
  batchNumber?: string;
  productionDate?: string;
  expiryDate?: string;
  
  // E-commerce
  showInStore: boolean;
  allowDelivery: boolean;
  allowPickup: boolean;
  shortDesc: string;
  slug: string;
  
  // Audit
  createdAt: string;
  updatedAt: string;
}

const INITIAL_PRODUCTS_DATABASE: FullProduct[] = [
  {
    id: 1,
    name: "أرز الضحى 1 كجم فاخر",
    nameEn: "Eldoha Egyptian Rice 1kg",
    sku: "PRD-1042",
    barcode: "622114400123",
    category: "البقالة والأغذية الأساسية",
    subCategory: "الأرز والحبوب",
    brand: "شركة الضحى",
    productType: "standard",
    stockBaseQuantity: 1565, // 1565 pieces = 13 cartons (120/ea) + 0 boxes (10/ea) + 5 pieces
    baseUnit: "قطعة",
    minStockLimit: 200,
    reorderQuantity: 600,
    initialStock: 500,
    status: "active",
    hasMovements: true,
    costPrice: 28.00,
    retailPrice: 34.50,
    semiWholesalePrice: 32.00,
    wholesalePrice: 30.00,
    minSalePrice: 29.00,
    taxRate: 0,
    allowBelowMinPrice: false,
    smartStockDisplay: "13 كرتونة و 0 علبة و 5 قطعة",
    units: [
      { id: "u1", name: "قطعة", type: "base", parentUnit: "أساسية", factor: 1, barcode: "622114400123", isDefaultSale: true, isDefaultPurchase: false, costPrice: 28.0, salePriceRetail: 34.5, salePriceSemiWholesale: 32.0, salePriceWholesale: 30.0, minSalePrice: 29.0 },
      { id: "u2", name: "علبة (10 قطع)", type: "large", parentUnit: "قطعة", factor: 10, barcode: "622114400124", isDefaultSale: false, isDefaultPurchase: false, costPrice: 275.0, salePriceRetail: 340.0, salePriceSemiWholesale: 315.0, salePriceWholesale: 295.0, minSalePrice: 285.0 },
      { id: "u3", name: "كرتونة (12 علبة / 120 قطعة)", type: "large", parentUnit: "علبة", factor: 12, barcode: "622114400125", isDefaultSale: false, isDefaultPurchase: true, costPrice: 3200.0, salePriceRetail: 3950.0, salePriceSemiWholesale: 3700.0, salePriceWholesale: 3500.0, minSalePrice: 3350.0 },
    ],
    suppliers: [
      { name: "شركة الضحى للصناعات الغذائية", isPreferred: true, isLast: true, lastCost: 28.00, avgCost: 27.80, minCost: 26.50, maxCost: 28.50, deliveryDays: 2, lastPurchaseDate: "2026-09-12", totalPurchasedQty: 4500 },
      { name: "مؤسسة الأهرام للتوزيع والتوكيلات", isPreferred: false, isLast: false, lastCost: 28.50, avgCost: 28.20, minCost: 27.00, maxCost: 29.00, deliveryDays: 4, lastPurchaseDate: "2026-07-20", totalPurchasedQty: 1200 },
    ],
    showInStore: true,
    allowDelivery: true,
    allowPickup: true,
    shortDesc: "أرز مصري فاخر ناصع البياض منقى ومغسول آلياً",
    slug: "eldoha-egyptian-rice-1kg",
    createdAt: "2026-01-10",
    updatedAt: "2026-09-18",
  },
  {
    id: 2,
    name: "جبنة رومي قديمة مصرية (وزن)",
    nameEn: "Aged Roumy Cheese Weighed",
    sku: "PRD-2088",
    barcode: "990144002341",
    category: "الألبان والأجبان",
    subCategory: "الأجبان الموزونة",
    brand: "مزارع دينا",
    productType: "weighted_expiry",
    stockBaseQuantity: 18.750, // 18.75 kg
    baseUnit: "كجم",
    minStockLimit: 5.0,
    reorderQuantity: 25.0,
    initialStock: 20.0,
    status: "active",
    hasMovements: true,
    costPrice: 220.00,
    retailPrice: 280.00,
    semiWholesalePrice: 265.00,
    wholesalePrice: 250.00,
    minSalePrice: 245.00,
    taxRate: 0,
    allowBelowMinPrice: false,
    smartStockDisplay: "18.750 كجم (يدعم كسور الميزان 0.125 / 0.250)",
    batchNumber: "ROUMY-2026-09",
    productionDate: "2026-08-01",
    expiryDate: "2027-02-01",
    units: [
      { id: "u_w1", name: "كيلوجرام", type: "base", parentUnit: "أساسية", factor: 1, barcode: "990144002341", isDefaultSale: true, isDefaultPurchase: true, costPrice: 220.0, salePriceRetail: 280.0, salePriceSemiWholesale: 265.0, salePriceWholesale: 250.0, minSalePrice: 245.0 },
    ],
    suppliers: [
      { name: "مزارع دينا للألبان", isPreferred: true, isLast: true, lastCost: 220.0, avgCost: 218.0, minCost: 210.0, maxCost: 225.0, deliveryDays: 1, lastPurchaseDate: "2026-09-15", totalPurchasedQty: 320 },
    ],
    showInStore: true,
    allowDelivery: true,
    allowPickup: true,
    shortDesc: "جبن رومي مصري معتق طبيعياً خالي من الزيوت النباتية",
    slug: "aged-roumy-cheese-weighed",
    createdAt: "2026-02-01",
    updatedAt: "2026-09-18",
  },
  {
    id: 3,
    name: "حليب جهينة كامل الدسم 1 لتر",
    nameEn: "Juhayna Full Cream Milk 1L",
    sku: "PRD-1046",
    barcode: "622114400789",
    category: "الألبان والأجبان",
    subCategory: "الحليب المعبأ",
    brand: "شركة جهينة",
    productType: "expiry",
    stockBaseQuantity: 8, // Low stock
    baseUnit: "علبة",
    minStockLimit: 30,
    reorderQuantity: 120,
    initialStock: 60,
    status: "active",
    hasMovements: true,
    costPrice: 35.00,
    retailPrice: 42.00,
    semiWholesalePrice: 40.00,
    wholesalePrice: 38.50,
    minSalePrice: 37.00,
    taxRate: 0,
    allowBelowMinPrice: false,
    smartStockDisplay: "8 علب (نواقص عاجلة - أقل من الحد 30)",
    batchNumber: "JUH-2026-AUG",
    productionDate: "2026-08-15",
    expiryDate: "2026-11-15",
    units: [
      { id: "u1", name: "علبة", type: "base", parentUnit: "أساسية", factor: 1, barcode: "622114400789", isDefaultSale: true, isDefaultPurchase: false, costPrice: 35.0, salePriceRetail: 42.0, salePriceSemiWholesale: 40.0, salePriceWholesale: 38.5, minSalePrice: 37.0 },
      { id: "u2", name: "كرتونة (12 علبة)", type: "large", parentUnit: "علبة", factor: 12, barcode: "622114400790", isDefaultSale: false, isDefaultPurchase: true, costPrice: 410.0, salePriceRetail: 495.0, salePriceSemiWholesale: 470.0, salePriceWholesale: 450.0, minSalePrice: 435.0 },
    ],
    suppliers: [
      { name: "شركة جهينة للصناعات الغذائية", isPreferred: true, isLast: true, lastCost: 35.0, avgCost: 34.5, minCost: 33.0, maxCost: 35.5, deliveryDays: 2, lastPurchaseDate: "2026-09-02", totalPurchasedQty: 1800 },
    ],
    showInStore: true,
    allowDelivery: true,
    allowPickup: true,
    shortDesc: "حليب طبيعي معقم 100% كامل الدسم بدون مواد حافظة",
    slug: "juhayna-full-cream-milk-1l",
    createdAt: "2026-03-12",
    updatedAt: "2026-09-17",
  },
  {
    id: 4,
    name: "صلصة هاينز طماطم 360 جم",
    nameEn: "Heinz Tomato Paste 360g",
    sku: "PRD-1049",
    barcode: "622114400222",
    category: "المعلبات والصلصات",
    subCategory: "صلصة الطماطم",
    brand: "هاينز كرافت",
    productType: "expiry",
    stockBaseQuantity: 0, // Out of stock
    baseUnit: "برطمان",
    minStockLimit: 20,
    reorderQuantity: 100,
    initialStock: 40,
    status: "active",
    hasMovements: true,
    costPrice: 18.00,
    retailPrice: 24.00,
    semiWholesalePrice: 22.00,
    wholesalePrice: 20.50,
    minSalePrice: 19.50,
    taxRate: 14,
    allowBelowMinPrice: false,
    smartStockDisplay: "0 برطمان (نفذ الرصيد بالكامل)",
    batchNumber: "HNZ-9912",
    productionDate: "2026-05-10",
    expiryDate: "2027-05-10",
    units: [
      { id: "u1", name: "برطمان", type: "base", parentUnit: "أساسية", factor: 1, barcode: "622114400222", isDefaultSale: true, isDefaultPurchase: false, costPrice: 18.0, salePriceRetail: 24.0, salePriceSemiWholesale: 22.0, salePriceWholesale: 20.5, minSalePrice: 19.5 },
      { id: "u2", name: "كرتونة (24 برطمان)", type: "large", parentUnit: "برطمان", factor: 24, barcode: "622114400223", isDefaultSale: false, isDefaultPurchase: true, costPrice: 420.0, salePriceRetail: 560.0, salePriceSemiWholesale: 515.0, salePriceWholesale: 480.0, minSalePrice: 460.0 },
    ],
    suppliers: [
      { name: "الشركة المصرية لتوزيع الأغذية", isPreferred: true, isLast: true, lastCost: 18.0, avgCost: 17.8, minCost: 17.0, maxCost: 18.5, deliveryDays: 3, lastPurchaseDate: "2026-08-20", totalPurchasedQty: 600 },
    ],
    showInStore: true,
    allowDelivery: true,
    allowPickup: true,
    shortDesc: "صلصة طماطم هاينز المركزة الغنية بلون طبيعي ونكهة مميزة",
    slug: "heinz-tomato-paste-360g",
    createdAt: "2026-04-05",
    updatedAt: "2026-09-18",
  },
  {
    id: 5,
    name: "خدمة توصيل الطلبات للمنازل السريع",
    nameEn: "Express Home Delivery Service",
    sku: "SRV-1001",
    barcode: "SRV-DELIV-01",
    category: "الخدمات والرسوم",
    subCategory: "خدمات التوصيل والشحن",
    brand: "خدمات المتجر",
    productType: "service", // Service type: No stock, no inventory
    stockBaseQuantity: 0,
    baseUnit: "خدمة",
    minStockLimit: 0,
    reorderQuantity: 0,
    initialStock: 0,
    status: "active",
    hasMovements: false,
    costPrice: 15.00,
    retailPrice: 25.00,
    semiWholesalePrice: 25.00,
    wholesalePrice: 25.00,
    minSalePrice: 20.00,
    taxRate: 14,
    allowBelowMinPrice: false,
    smartStockDisplay: "خدمة لا تتطلب مخزون أو جرد",
    units: [
      { id: "u_srv", name: "خدمة", type: "base", parentUnit: "أساسية", factor: 1, barcode: "SRV-DELIV-01", isDefaultSale: true, isDefaultPurchase: false, costPrice: 15.0, salePriceRetail: 25.0, salePriceSemiWholesale: 25.0, salePriceWholesale: 25.0, minSalePrice: 20.0 },
    ],
    suppliers: [],
    showInStore: false,
    allowDelivery: true,
    allowPickup: false,
    shortDesc: "خدمة توصيل سريعة حتى باب المنزل خلال 45 دقيقة",
    slug: "express-home-delivery-service",
    createdAt: "2026-01-01",
    updatedAt: "2026-09-10",
  },
  {
    id: 6,
    name: "زيت عافية ذرة نقي 800 مل",
    nameEn: "Afia Pure Corn Oil 800ml",
    sku: "PRD-1044",
    barcode: "622114400456",
    category: "الزيوت والسمن",
    subCategory: "زيوت الطعام",
    brand: "عافية الدولية",
    productType: "standard",
    stockBaseQuantity: 5, // Low stock
    baseUnit: "زجاجة",
    minStockLimit: 24,
    reorderQuantity: 120,
    initialStock: 48,
    status: "active",
    hasMovements: true,
    costPrice: 65.00,
    retailPrice: 78.00,
    semiWholesalePrice: 74.00,
    wholesalePrice: 71.00,
    minSalePrice: 69.00,
    taxRate: 0,
    allowBelowMinPrice: false,
    smartStockDisplay: "5 زجاجات (نواقص عاجلة - الحد الأدنى 24)",
    units: [
      { id: "u1", name: "زجاجة", type: "base", parentUnit: "أساسية", factor: 1, barcode: "622114400456", isDefaultSale: true, isDefaultPurchase: false, costPrice: 65.0, salePriceRetail: 78.0, salePriceSemiWholesale: 74.0, salePriceWholesale: 71.0, minSalePrice: 69.0 },
      { id: "u2", name: "كرتونة (12 زجاجة)", type: "large", parentUnit: "زجاجة", factor: 12, barcode: "622114400457", isDefaultSale: false, isDefaultPurchase: true, costPrice: 760.0, salePriceRetail: 920.0, salePriceSemiWholesale: 875.0, salePriceWholesale: 840.0, minSalePrice: 810.0 },
    ],
    suppliers: [
      { name: "شركة صافولا للأغذية والتوزيع", isPreferred: true, isLast: true, lastCost: 65.0, avgCost: 64.0, minCost: 62.0, maxCost: 66.0, deliveryDays: 2, lastPurchaseDate: "2026-09-08", totalPurchasedQty: 720 },
    ],
    showInStore: true,
    allowDelivery: true,
    allowPickup: true,
    shortDesc: "زيت ذرة نقي 100% غني بفيتامين هـ لصحة القلب والطهي الصحي",
    slug: "afia-pure-corn-oil-800ml",
    createdAt: "2026-02-15",
    updatedAt: "2026-09-18",
  },
];

export default function ProductsDirectoryPage() {
  const [products, setProducts] = useState<FullProduct[]>(INITIAL_PRODUCTS_DATABASE);
  
  // 6-Dimension Search & Filtering State (Section 11)
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "standard" | "weighted" | "expiry" | "weighted_expiry" | "service">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive" | "archived">("all");
  const [stockLevelFilter, setStockLevelFilter] = useState<"all" | "available" | "low" | "out">("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [brandFilter, setBrandFilter] = useState("all");
  const [storefrontFilter, setStorefrontFilter] = useState<"all" | "online" | "offline">("all");

  // Modals & Drawers State
  const [selectedProduct, setSelectedProduct] = useState<FullProduct | null>(null);
  const [unitsModalOpen, setUnitsModalOpen] = useState(false);
  const [suppliersModalOpen, setSuppliersModalOpen] = useState(false);
  const [deleteSecurityModalOpen, setDeleteSecurityModalOpen] = useState(false);
  const [reorderSheetModalOpen, setReorderSheetModalOpen] = useState(false);
  const [previewDrawerOpen, setPreviewDrawerOpen] = useState(false);

  // Filter Logic
  const filteredProducts = products.filter((p) => {
    // 1. Text Search: Name, SKU, Barcode, English Name
    const matchesSearch =
      searchQuery === "" ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.nameEn.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.barcode.includes(searchQuery) ||
      p.brand.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.units.some(u => u.barcode.includes(searchQuery));

    // 2. Category
    const matchesCategory = categoryFilter === "all" || p.category === categoryFilter;

    // 3. Type
    const matchesType = typeFilter === "all" || p.productType === typeFilter;

    // 4. Status
    const matchesStatus = statusFilter === "all" || p.status === statusFilter;

    // 5. Stock Level
    let matchesStock = true;
    if (p.productType !== "service") {
      if (stockLevelFilter === "available") matchesStock = p.stockBaseQuantity > p.minStockLimit;
      if (stockLevelFilter === "low") matchesStock = p.stockBaseQuantity <= p.minStockLimit && p.stockBaseQuantity > 0;
      if (stockLevelFilter === "out") matchesStock = p.stockBaseQuantity <= 0;
    }

    // 6. Supplier
    const matchesSupplier = supplierFilter === "all" || p.suppliers.some(s => s.name === supplierFilter);

    // 7. Brand
    const matchesBrand = brandFilter === "all" || p.brand === brandFilter;

    // 8. Storefront
    const matchesStorefront =
      storefrontFilter === "all" ||
      (storefrontFilter === "online" && p.showInStore) ||
      (storefrontFilter === "offline" && !p.showInStore);

    return matchesSearch && matchesCategory && matchesType && matchesStatus && matchesStock && matchesSupplier && matchesBrand && matchesStorefront;
  });

  // Extract distinct lists for filter dropdowns
  const categoriesList = Array.from(new Set(products.map(p => p.category)));
  const brandsList = Array.from(new Set(products.map(p => p.brand).filter(Boolean)));
  const suppliersList = Array.from(new Set(products.flatMap(p => p.suppliers.map(s => s.name))));

  // Inventory KPI calculations
  const totalItemsCount = products.length;
  const lowStockCount = products.filter(p => p.productType !== "service" && p.stockBaseQuantity <= p.minStockLimit && p.stockBaseQuantity > 0).length;
  const outOfStockCount = products.filter(p => p.productType !== "service" && p.stockBaseQuantity <= 0).length;
  const totalInventoryCostValue = products.reduce((acc, p) => p.productType !== "service" ? acc + (p.stockBaseQuantity * p.costPrice) : acc, 0);
  const totalInventoryRetailValue = products.reduce((acc, p) => p.productType !== "service" ? acc + (p.stockBaseQuantity * p.retailPrice) : acc, 0);

  // Security Rule 1 Check: Attempting to delete a product
  const handleDeleteAttempt = (product: FullProduct) => {
    setSelectedProduct(product);
    if (product.hasMovements) {
      // Cannot delete if it has previous transactions! (Rule 1)
      setDeleteSecurityModalOpen(true);
    } else {
      if (confirm(`هل أنت متأكد من حذف الصنف "${product.name}" نهائياً من النظام؟`)) {
        setProducts(products.filter(p => p.id !== product.id));
      }
    }
  };

  const handleDeactivateInstead = (productId: number) => {
    setProducts(products.map(p => p.id === productId ? { ...p, status: "inactive" } : p));
    setDeleteSecurityModalOpen(false);
  };

  const handleArchiveInstead = (productId: number) => {
    setProducts(products.map(p => p.id === productId ? { ...p, status: "archived" } : p));
    setDeleteSecurityModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP HEADER & QUICK STATS */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-border shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 bg-primary/10 text-primary rounded-xl">
              <Package className="w-5 h-5" />
            </span>
            <h2 className="text-xl font-black text-foreground">
              دليل وإدارة كتالوج الأصناف والمنتجات
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Module 01 - معتمد ✅
            </span>
          </div>
          <p className="text-xs text-text-muted mt-1">
            إدارة المخزون الذكي (stock_base_quantity)، شجرة الوحدات، مصفوفة التسعير، الموردين، ومطابقة قواعد الأمان
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => setReorderSheetModalOpen(true)}
            className="flex items-center gap-1.5 bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 px-4 py-2.5 rounded-xl text-xs font-bold transition-all"
          >
            <AlertCircle className="w-4 h-4 text-amber-600 animate-pulse" />
            <span>كشف النواقص ({lowStockCount + outOfStockCount})</span>
          </button>

          <Link
            href="/admin/products/new"
            className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-black shadow-md shadow-primary/20 hover:bg-primary/90 transition-all hover:scale-105"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة صنف جديد</span>
          </Link>
        </div>
      </div>

      {/* 2. SUB-MODULE QUICK NAVIGATION BAR */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link
          href="/admin/products/categories"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all group"
        >
          <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl group-hover:bg-primary group-hover:text-white transition-colors">
            <FolderTree className="w-5 h-5" />
          </div>
          <div className="text-right">
            <h4 className="text-xs font-bold text-foreground">شجرة الأقسام</h4>
            <p className="text-[10px] text-text-muted">الهيكل والتصنيفات الفرعية</p>
          </div>
        </Link>

        <Link
          href="/admin/products/movement"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all group"
        >
          <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl group-hover:bg-primary group-hover:text-white transition-colors">
            <History className="w-5 h-5" />
          </div>
          <div className="text-right">
            <h4 className="text-xs font-bold text-foreground">سجل حركات الأصناف</h4>
            <p className="text-[10px] text-text-muted">تدقيق البيع والشراء والتحويل</p>
          </div>
        </Link>

        <Link
          href="/admin/products/barcodes"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all group"
        >
          <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl group-hover:bg-primary group-hover:text-white transition-colors">
            <Printer className="w-5 h-5" />
          </div>
          <div className="text-right">
            <h4 className="text-xs font-bold text-foreground">ملصقات الباركود والموازين</h4>
            <p className="text-[10px] text-text-muted">طباعة وقراءة باركود الميزان</p>
          </div>
        </Link>

        <Link
          href="/admin/products/expiries"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all group"
        >
          <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl group-hover:bg-primary group-hover:text-white transition-colors">
            <Calendar className="w-5 h-5" />
          </div>
          <div className="text-right">
            <h4 className="text-xs font-bold text-foreground">متابعة الصلاحيات (FIFO)</h4>
            <p className="text-[10px] text-text-muted">أرقام التشغيلات والتواريخ</p>
          </div>
        </Link>
      </div>

      {/* 3. KPI FINANCIAL & INVENTORY STATS */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>إجمالي الأصناف المسجلة</span>
            <Boxes className="w-4 h-4 text-primary" />
          </div>
          <div className="text-xl font-black text-foreground">{totalItemsCount} صنف</div>
          <div className="text-[10px] text-text-muted mt-1 flex items-center gap-1">
            <span>{products.filter(p => p.status === "active").length} نشط</span> • 
            <span>{products.filter(p => p.showInStore).length} بالمتجر</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>قيمة المخزون (بالتكلفة)</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-black text-emerald-700">
            {totalInventoryCostValue.toLocaleString("ar-EG", { minimumFractionDigits: 0, maximumFractionDigits: 0 })} ج.م
          </div>
          <div className="text-[10px] text-text-muted mt-1">
            رأس المال المجمد في المخازن
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>القيمة التقديرية (بالبيع)</span>
            <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-black text-blue-700">
            {totalInventoryRetailValue.toLocaleString("ar-EG", { minimumFractionDigits: 0, maximumFractionDigits: 0 })} ج.م
          </div>
          <div className="text-[10px] text-emerald-600 font-bold mt-1">
            ربح متوقع: +{(totalInventoryRetailValue - totalInventoryCostValue).toLocaleString("ar-EG", { maximumFractionDigits: 0 })} ج.م
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>نواقص حد الطلب</span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-black text-amber-600">{lowStockCount} أصناف</div>
          <div className="text-[10px] text-amber-700 mt-1">
            تحتاج لإصدار أمر توريد فوري
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>أصناف نفذ رصيدها</span>
            <X className="w-4 h-4 text-red-500" />
          </div>
          <div className="text-xl font-black text-red-600">{outOfStockCount} صنف</div>
          <div className="text-[10px] text-red-700 mt-1">
            رصيد المخزن 0 (متوقفة عن البيع)
          </div>
        </div>
      </div>

      {/* 4. ADVANCED 6-DIMENSION FILTER BAR (Section 11) */}
      <div className="bg-white p-4 rounded-2xl border border-border shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Main Search Input */}
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-text-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="بحث بالاسم، الباركود، كود SKU، العلامة التجارية، أو باركود أي وحدة..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-gray-50 border border-border rounded-xl pr-10 pl-3 py-2.5 text-xs font-semibold outline-none focus:border-primary focus:bg-white transition-all text-foreground"
            />
          </div>

          {/* Category Filter */}
          <div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full bg-gray-50 border border-border rounded-xl px-3 py-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
            >
              <option value="all">📁 جميع الأقسام والتصنيفات</option>
              {categoriesList.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Product Type Filter (5 Types from Section 2) */}
          <div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as any)}
              className="w-full bg-gray-50 border border-border rounded-xl px-3 py-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
            >
              <option value="all">📦 جميع أنواع الأصناف</option>
              <option value="standard">📦 منتج مخزني قياسي</option>
              <option value="weighted">⚖️ منتج موزون (ميزان)</option>
              <option value="expiry">📅 منتج ذو صلاحية (FIFO)</option>
              <option value="weighted_expiry">⚖️📅 موزون ذو صلاحية</option>
              <option value="service">🛠️ خدمة (بدون مخزون)</option>
            </select>
          </div>
        </div>

        {/* Secondary Filter Chips Row */}
        <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-border/60">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold text-text-muted ml-1 flex items-center gap-1">
              <SlidersHorizontal className="w-3 h-3" /> تصفية سريعة:
            </span>

            {/* Stock Level Chips */}
            {[
              { id: "all", label: "كل حالات المخزون" },
              { id: "available", label: "متوفر بكفاية" },
              { id: "low", label: "نواقص (تحت الحد)" },
              { id: "out", label: "نفذ الرصيد (0)" },
            ].map((chip) => (
              <button
                key={chip.id}
                onClick={() => setStockLevelFilter(chip.id as any)}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                  stockLevelFilter === chip.id
                    ? "bg-primary text-white shadow-xs"
                    : "bg-gray-100 text-text-muted hover:bg-gray-200"
                }`}
              >
                {chip.label}
              </button>
            ))}

            {/* Status Chips */}
            <div className="h-4 w-px bg-border mx-1"></div>
            {[
              { id: "all", label: "الكل" },
              { id: "active", label: "نشط فقط" },
              { id: "inactive", label: "موقوف" },
              { id: "archived", label: "مؤرشف" },
            ].map((chip) => (
              <button
                key={chip.id}
                onClick={() => setStatusFilter(chip.id as any)}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all ${
                  statusFilter === chip.id
                    ? "bg-slate-800 text-white"
                    : "bg-gray-100 text-text-muted hover:bg-gray-200"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Supplier & Storefront Quick Select */}
          <div className="flex items-center gap-2">
            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="bg-gray-50 border border-border rounded-xl px-2.5 py-1 text-[11px] font-semibold text-foreground outline-none"
            >
              <option value="all">🚛 كل الموردين</option>
              {suppliersList.map((sup) => (
                <option key={sup} value={sup}>
                  {sup}
                </option>
              ))}
            </select>

            <select
              value={storefrontFilter}
              onChange={(e) => setStorefrontFilter(e.target.value as any)}
              className="bg-gray-50 border border-border rounded-xl px-2.5 py-1 text-[11px] font-semibold text-foreground outline-none"
            >
              <option value="all">🌐 كل القنوات</option>
              <option value="online">معروض بالمتجر أونلاين</option>
              <option value="offline">داخل الفرع فقط</option>
            </select>

            {(searchQuery || categoryFilter !== "all" || typeFilter !== "all" || statusFilter !== "all" || stockLevelFilter !== "all" || supplierFilter !== "all" || storefrontFilter !== "all") && (
              <button
                onClick={() => {
                  setSearchQuery("");
                  setCategoryFilter("all");
                  setTypeFilter("all");
                  setStatusFilter("all");
                  setStockLevelFilter("all");
                  setSupplierFilter("all");
                  setStorefrontFilter("all");
                }}
                className="text-[11px] text-danger hover:underline font-bold px-2 py-1"
              >
                تفريغ الفلاتر
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 5. MASTER PRODUCT CATALOG TABLE */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="p-4 border-b border-border bg-gray-50/70 flex items-center justify-between">
          <span className="text-xs font-black text-foreground">
            قائمة الأصناف المعروضة ({filteredProducts.length} من أصل {products.length})
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-border hover:bg-gray-100 text-text-muted hover:text-foreground rounded-xl text-xs font-bold transition-all"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة القائمة</span>
            </button>
            <button
              onClick={() => alert("تم تصدير كشف المنتجات بصيغة Excel بنجاح!")}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-border hover:bg-gray-100 text-text-muted hover:text-foreground rounded-xl text-xs font-bold transition-all"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>تصدير إكسل</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-gray-50 text-text-muted font-bold border-b border-border">
              <tr>
                <th className="py-3.5 px-4">الصنف والباركود</th>
                <th className="py-3.5 px-4">النوع والقسم</th>
                <th className="py-3.5 px-4">الرصيد الذكي (stock_base)</th>
                <th className="py-3.5 px-4">الوحدات والتحويلات</th>
                <th className="py-3.5 px-4">هيكل التسعير (قطاعي/جملة/تكلفة)</th>
                <th className="py-3.5 px-4">المورد المفضل</th>
                <th className="py-3.5 px-4">المتجر والحالة</th>
                <th className="py-3.5 px-4 text-center">إجراءات التحكم</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-medium">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-text-muted">
                    <Package className="w-10 h-10 mx-auto text-gray-300 mb-2" />
                    <p className="font-bold">لا توجد أصناف مطابقة لمعايير البحث الحالية</p>
                    <p className="text-[11px] mt-1">جرب تغيير كلمات البحث أو إعادة ضبط الفلاتر</p>
                  </td>
                </tr>
              ) : (
                filteredProducts.map((item) => {
                  const profitMargin = item.retailPrice - item.costPrice;
                  const profitPercent = item.costPrice > 0 ? ((profitMargin / item.costPrice) * 100).toFixed(0) : 0;
                  const preferredSupplier = item.suppliers.find(s => s.isPreferred) || item.suppliers[0];

                  return (
                    <tr key={item.id} className="hover:bg-gray-50/80 transition-colors">
                      {/* Product Name & Identifiers */}
                      <td className="py-3 px-4">
                        <div className="flex items-start gap-2.5">
                          <div className="w-10 h-10 rounded-xl bg-gray-100 border border-border flex items-center justify-center text-text-muted flex-shrink-0">
                            {item.productType === "weighted" || item.productType === "weighted_expiry" ? (
                              <Scale className="w-5 h-5 text-purple-600" />
                            ) : item.productType === "service" ? (
                              <Truck className="w-5 h-5 text-blue-600" />
                            ) : (
                              <Package className="w-5 h-5 text-emerald-600" />
                            )}
                          </div>
                          <div>
                            <Link
                              href={`/admin/products/${item.id}/movement`}
                              className="font-black text-foreground hover:text-primary transition-colors flex items-center gap-1 group text-sm"
                            >
                              <span>{item.name}</span>
                              <ArrowUpRight className="w-3.5 h-3.5 text-text-muted group-hover:text-primary group-hover:translate-x-[-2px] transition-transform" />
                            </Link>
                            <span className="text-[10px] text-text-muted block">{item.nameEn}</span>
                            <div className="flex items-center gap-2 mt-0.5 text-[10px] font-mono">
                              <span className="bg-gray-100 text-gray-700 px-1.5 py-0.2 rounded font-bold">{item.sku}</span>
                              <span className="text-text-muted flex items-center gap-0.5">
                                <Barcode className="w-3 h-3" /> {item.barcode}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Type & Category */}
                      <td className="py-3 px-4">
                        <div className="space-y-1">
                          <span className="px-2 py-0.5 bg-gray-100 text-gray-800 rounded-md text-[11px] font-bold block w-fit">
                            {item.category}
                          </span>
                          <span className="text-[10px] text-text-muted block">➔ {item.subCategory}</span>
                          
                          {/* Type Badge */}
                          <div className="mt-1">
                            {item.productType === "standard" && (
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                📦 مخزني
                              </span>
                            )}
                            {item.productType === "weighted" && (
                              <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200">
                                ⚖️ ميزان
                              </span>
                            )}
                            {item.productType === "expiry" && (
                              <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                📅 صلاحية (FIFO)
                              </span>
                            )}
                            {item.productType === "weighted_expiry" && (
                              <span className="text-[10px] font-bold text-pink-700 bg-pink-50 px-1.5 py-0.5 rounded border border-pink-200">
                                ⚖️📅 ميزان وصلاحية
                              </span>
                            )}
                            {item.productType === "service" && (
                              <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                                🛠️ خدمة
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Smart Stock Quantity (Section 8) */}
                      <td className="py-3 px-4">
                        {item.productType === "service" ? (
                          <span className="text-text-muted text-[11px] font-semibold italic">غير مخزني (خدمة)</span>
                        ) : (
                          <div>
                            <div className="flex items-center gap-1.5 font-black text-sm">
                              <span className={item.stockBaseQuantity <= 0 ? "text-red-600" : item.stockBaseQuantity <= item.minStockLimit ? "text-amber-600" : "text-foreground"}>
                                {item.stockBaseQuantity} {item.baseUnit}
                              </span>
                              {item.stockBaseQuantity <= 0 ? (
                                <span className="text-[10px] px-1.5 py-0.2 bg-red-100 text-red-700 rounded-full font-bold">منتهي</span>
                              ) : item.stockBaseQuantity <= item.minStockLimit ? (
                                <span className="text-[10px] px-1.5 py-0.2 bg-amber-100 text-amber-800 rounded-full font-bold animate-pulse">نواقص</span>
                              ) : null}
                            </div>
                            <span className="text-[10px] text-text-muted block mt-0.5 font-medium leading-tight">
                              {item.smartStockDisplay}
                            </span>
                            <span className="text-[9px] text-gray-400 block mt-0.5">
                              حد الطلب: {item.minStockLimit} • المقترح: {item.reorderQuantity}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Multi-Units Button / Popover (Section 3) */}
                      <td className="py-3 px-4">
                        <button
                          onClick={() => {
                            setSelectedProduct(item);
                            setUnitsModalOpen(true);
                          }}
                          className="flex items-center gap-1.5 px-2.5 py-1.5 bg-gray-50 hover:bg-emerald-50 text-text-muted hover:text-emerald-700 border border-border rounded-xl transition-all text-[11px] font-bold"
                        >
                          <Layers className="w-3.5 h-3.5 text-primary" />
                          <span>{item.units.length} وحدات مسجلة</span>
                        </button>
                        <span className="text-[10px] text-text-muted block mt-1">
                          البيع: {item.units.find(u => u.isDefaultSale)?.name || item.baseUnit}
                        </span>
                      </td>

                      {/* Pricing Matrix Breakdown (Section 4) */}
                      <td className="py-3 px-4">
                        <div>
                          <div className="flex items-baseline gap-1">
                            <span className="text-sm font-black text-foreground">{item.retailPrice.toFixed(2)} ج.م</span>
                            <span className="text-[10px] text-text-muted">قطاعي</span>
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-text-muted mt-0.5">
                            <span>جملة: <b className="text-foreground">{item.wholesalePrice.toFixed(2)}</b></span>
                            <span>|</span>
                            <span>تكلفة: <b className="text-foreground">{item.costPrice.toFixed(2)}</b></span>
                          </div>
                          <span className="text-[10px] text-emerald-600 font-bold block mt-0.5">
                            هامش الربح: +{profitMargin.toFixed(2)} ج.م ({profitPercent}%)
                          </span>
                        </div>
                      </td>

                      {/* Supplier (Section 5) */}
                      <td className="py-3 px-4">
                        {preferredSupplier ? (
                          <div>
                            <button
                              onClick={() => {
                                setSelectedProduct(item);
                                setSuppliersModalOpen(true);
                              }}
                              className="font-bold text-foreground hover:text-primary transition-colors text-right block"
                            >
                              {preferredSupplier.name}
                            </button>
                            <span className="text-[10px] text-text-muted block mt-0.5">
                              آخر تكلفة: {preferredSupplier.lastCost.toFixed(2)} ج.م ({preferredSupplier.deliveryDays} يوم)
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] text-text-muted">لا يوجد مورد</span>
                        )}
                      </td>

                      {/* E-Commerce & Status (Section 1 & 10) */}
                      <td className="py-3 px-4">
                        <div className="space-y-1">
                          {item.status === "active" && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 block w-fit">
                              نشط
                            </span>
                          )}
                          {item.status === "inactive" && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700 border border-gray-300 block w-fit">
                              موقوف
                            </span>
                          )}
                          {item.status === "archived" && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 block w-fit">
                              مؤرشف
                            </span>
                          )}

                          {item.showInStore ? (
                            <span className="text-[10px] text-emerald-600 flex items-center gap-1 font-semibold">
                              <Globe className="w-3 h-3" /> متاح بالمتجر
                            </span>
                          ) : (
                            <span className="text-[10px] text-text-muted flex items-center gap-1">
                              مخفي بالمتجر
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Control Actions */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {/* Movement History */}
                          <Link
                            href={`/admin/products/${item.id}/movement`}
                            title="سجل حركة الصنف التفصيلي"
                            className="p-1.5 text-text-muted hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          >
                            <History className="w-4 h-4" />
                          </Link>

                          {/* Quick Preview */}
                          <button
                            title="معاينة بطاقة الصنف"
                            onClick={() => {
                              setSelectedProduct(item);
                              setPreviewDrawerOpen(true);
                            }}
                            className="p-1.5 text-text-muted hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* Print Barcode Label */}
                          <Link
                            href={`/admin/products/barcodes`}
                            title="طباعة ملصق باركود"
                            className="p-1.5 text-text-muted hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                          >
                            <Printer className="w-4 h-4" />
                          </Link>

                          {/* Edit */}
                          <Link
                            href={`/admin/products/${item.id}/edit`}
                            title="تعديل الصنف والوحدات والأسعار"
                            className="p-1.5 text-text-muted hover:text-primary hover:bg-gray-100 rounded-lg transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                          </Link>

                          {/* Delete with Rule 1 Protection */}
                          <button
                            title="حذف الصنف (فحص قواعد الأمان)"
                            onClick={() => handleDeleteAttempt(item)}
                            className="p-1.5 text-text-muted hover:text-danger hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ====================================================
          MODAL 1: SMART MULTI-UNITS BREAKDOWN (Section 3 & 8)
          ==================================================== */}
      {unitsModalOpen && selectedProduct && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-border animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-primary/10 text-primary rounded-xl">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-foreground">
                    هيكل الوحدات الذكية: {selectedProduct.name}
                  </h3>
                  <p className="text-xs text-text-muted">
                    الوحدة الأساسية المرجعية: <span className="font-bold text-primary">{selectedProduct.baseUnit}</span> (stock_base_quantity = {selectedProduct.stockBaseQuantity})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setUnitsModalOpen(false)}
                className="p-2 text-text-muted hover:text-foreground rounded-xl hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-2xl text-xs text-emerald-900 flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-emerald-700 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">مبدأ الخصم الرياضي التلقائي:</span>
                  يتم حفظ المخزون فقط بوحدة ({selectedProduct.baseUnit}). عند بيع أي وحدة كبرى، يقوم النظام بضرب الكمية في معامل التحويل وخصمها من الرصيد بدون تكرار الصنف!
                </div>
              </div>

              <div className="overflow-x-auto border border-border rounded-2xl">
                <table className="w-full text-right text-xs">
                  <thead className="bg-gray-50 text-text-muted font-bold">
                    <tr>
                      <th className="py-2.5 px-3">اسم الوحدة</th>
                      <th className="py-2.5 px-3">النوع</th>
                      <th className="py-2.5 px-3">معامل التحويل</th>
                      <th className="py-2.5 px-3">باركود الوحدة</th>
                      <th className="py-2.5 px-3">قطاعي</th>
                      <th className="py-2.5 px-3">جملة</th>
                      <th className="py-2.5 px-3">أدنى سعر</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {selectedProduct.units.map((u) => (
                      <tr key={u.id} className="hover:bg-gray-50">
                        <td className="py-2.5 px-3 font-bold text-foreground">
                          {u.name}
                          {u.isDefaultSale && <span className="mr-1 text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.2 rounded font-bold">افتراضي بيع</span>}
                          {u.isDefaultPurchase && <span className="mr-1 text-[9px] bg-emerald-100 text-emerald-700 px-1.5 py-0.2 rounded font-bold">افتراضي شراء</span>}
                        </td>
                        <td className="py-2.5 px-3 text-text-muted">
                          {u.type === "base" ? "صغرى مرجعية" : "كبرى"}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-primary">
                          {u.factor} {selectedProduct.baseUnit}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-text-muted">
                          {u.barcode}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-foreground">{u.salePriceRetail.toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-text-muted">{u.salePriceWholesale.toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-red-600 font-bold">{u.minSalePrice.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-border">
              <button
                onClick={() => setUnitsModalOpen(false)}
                className="px-5 py-2 bg-gray-100 hover:bg-gray-200 text-foreground text-xs font-bold rounded-xl"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL 2: SUPPLIERS & REORDER COMPARISON (Section 5)
          ==================================================== */}
      {suppliersModalOpen && selectedProduct && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-border animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-foreground">
                    مقارنة وسجل الموردين: {selectedProduct.name}
                  </h3>
                  <p className="text-xs text-text-muted">
                    سجل التوريدات التاريخية، المورد المفضل، وأسعار الشراء السابقة
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSuppliersModalOpen(false)}
                className="p-2 text-text-muted hover:text-foreground rounded-xl hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-4">
              <div className="overflow-x-auto border border-border rounded-2xl">
                <table className="w-full text-right text-xs">
                  <thead className="bg-gray-50 text-text-muted font-bold">
                    <tr>
                      <th className="py-2.5 px-3">اسم المورد</th>
                      <th className="py-2.5 px-3">الحالة</th>
                      <th className="py-2.5 px-3">آخر تكلفة</th>
                      <th className="py-2.5 px-3">متوسط التكلفة</th>
                      <th className="py-2.5 px-3">مدة التوريد</th>
                      <th className="py-2.5 px-3">آخر شراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {selectedProduct.suppliers.map((sup, idx) => (
                      <tr key={idx} className="hover:bg-gray-50">
                        <td className="py-2.5 px-3 font-bold text-foreground">
                          {sup.name}
                        </td>
                        <td className="py-2.5 px-3">
                          {sup.isPreferred && (
                            <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                              المفضل ⭐
                            </span>
                          )}
                          {sup.isLast && (
                            <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full mr-1">
                              آخر مورد
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-foreground">{sup.lastCost.toFixed(2)} ج.م</td>
                        <td className="py-2.5 px-3 text-text-muted">{sup.avgCost.toFixed(2)} ج.م</td>
                        <td className="py-2.5 px-3 text-text-muted">{sup.deliveryDays} أيام</td>
                        <td className="py-2.5 px-3 text-[11px] text-text-muted">{sup.lastPurchaseDate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-border">
              <button
                onClick={() => setSuppliersModalOpen(false)}
                className="px-5 py-2 bg-gray-100 hover:bg-gray-200 text-foreground text-xs font-bold rounded-xl"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL 3: SECURITY RULE 1 GUARDIAN (قواعد النظام)
          ==================================================== */}
      {deleteSecurityModalOpen && selectedProduct && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border-2 border-danger/30 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 text-danger pb-3 border-b border-border">
              <div className="p-3 bg-red-100 text-danger rounded-2xl">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-base font-black text-foreground">
                  تنبيه أمني: تعذر حذف الصنف
                </h3>
                <span className="text-xs font-bold text-danger">مخالفة قاعدة النظام رقم 1 (System Rule 1)</span>
              </div>
            </div>

            <div className="py-4 space-y-3 text-xs text-foreground leading-relaxed">
              <p className="font-bold text-gray-800">
                الصنف <span className="text-primary font-black">"{selectedProduct.name}"</span> مرتبط بفواتير مبيعات أو مشتريات أو حركات مخزنية سابقة!
              </p>
              
              <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-red-900 text-[11px] space-y-1">
                <p className="font-bold">🚫 نص القاعدة المعتمدة:</p>
                <p>"لا يمكن حذف صنف عليه حركات سابقة للحفاظ على سلامة الحسابات وميزان المراجعة وتاريخ التدقيق المالي."</p>
              </div>

              <p className="text-text-muted">
                لإخفاء الصنف ومنع التعامل عليه في الكاشير أو فواتير الشراء، يمكنك إيقافه أو أرشفته بدلاً من الحذف:
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-border">
              <button
                onClick={() => setDeleteSecurityModalOpen(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-text-muted font-bold text-xs rounded-xl"
              >
                إلغاء الأمر
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleArchiveInstead(selectedProduct.id)}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl transition-all"
                >
                  أرشفة الصنف
                </button>
                <button
                  onClick={() => handleDeactivateInstead(selectedProduct.id)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl transition-all"
                >
                  إيقاف الصنف مؤقتاً
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          MODAL 4: SHORTAGE & REORDER SHEET (كشف النواقص)
          ==================================================== */}
      {reorderSheetModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-6 shadow-2xl border border-border animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-foreground">
                    كشف النواقص وأوامر إعادة الطلب المقترحة
                  </h3>
                  <p className="text-xs text-text-muted">
                    الأصناف التي وصلت لحد إعادة الطلب مصنفة حسب المورد المعتمد
                  </p>
                </div>
              </div>
              <button
                onClick={() => setReorderSheetModalOpen(false)}
                className="p-2 text-text-muted hover:text-foreground rounded-xl hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-3">
              <div className="overflow-x-auto border border-border rounded-2xl max-h-80">
                <table className="w-full text-right text-xs">
                  <thead className="bg-gray-50 text-text-muted font-bold sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3">الصنف</th>
                      <th className="py-2.5 px-3">الرصيد الحالي</th>
                      <th className="py-2.5 px-3">الحد الأدنى</th>
                      <th className="py-2.5 px-3">الكمية المقترحة للطلب</th>
                      <th className="py-2.5 px-3">المورد المفضل</th>
                      <th className="py-2.5 px-3">التكلفة التقديرية</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border font-medium">
                    {products
                      .filter(p => p.productType !== "service" && p.stockBaseQuantity <= p.minStockLimit)
                      .map((p) => {
                        const sup = p.suppliers.find(s => s.isPreferred) || p.suppliers[0];
                        const estCost = p.reorderQuantity * p.costPrice;
                        return (
                          <tr key={p.id} className="hover:bg-gray-50">
                            <td className="py-2.5 px-3 font-bold text-foreground">{p.name}</td>
                            <td className="py-2.5 px-3 text-red-600 font-bold">{p.stockBaseQuantity} {p.baseUnit}</td>
                            <td className="py-2.5 px-3 text-text-muted">{p.minStockLimit}</td>
                            <td className="py-2.5 px-3 font-black text-primary font-mono">{p.reorderQuantity} {p.baseUnit}</td>
                            <td className="py-2.5 px-3 text-text-muted">{sup?.name || "غير محدد"}</td>
                            <td className="py-2.5 px-3 font-bold text-foreground">{estCost.toFixed(2)} ج.م</td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-border">
              <button
                onClick={() => window.print()}
                className="flex items-center gap-1.5 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-foreground font-bold text-xs rounded-xl"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة كشف النواقص للمشتريات</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setReorderSheetModalOpen(false)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-text-muted font-bold text-xs rounded-xl"
                >
                  إغلاق
                </button>
                <button
                  onClick={() => {
                    alert("تم إنشاء مسودة أمر شراء مباشر لجميع النواقص بنجاح!");
                    setReorderSheetModalOpen(false);
                  }}
                  className="px-5 py-2 bg-primary hover:bg-primary/90 text-white font-bold text-xs rounded-xl shadow-md shadow-primary/20"
                >
                  إنشاء أمر شراء مباشر (PO)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================
          DRAWER 5: QUICK PRODUCT PREVIEW & ACTIVITY LOG
          ==================================================== */}
      {previewDrawerOpen && selectedProduct && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-md h-full shadow-2xl p-6 overflow-y-auto space-y-5 animate-in slide-in-from-left duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="text-base font-black text-foreground flex items-center gap-2">
                <Eye className="w-4 h-4 text-primary" />
                <span>بطاقة الصنف الشاملة</span>
              </h3>
              <button
                onClick={() => setPreviewDrawerOpen(false)}
                className="p-1.5 text-text-muted hover:text-foreground rounded-lg hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <span className="text-[10px] text-text-muted block">اسم المنتج:</span>
                <h4 className="text-base font-black text-foreground">{selectedProduct.name}</h4>
                <p className="text-xs text-text-muted">{selectedProduct.nameEn}</p>
              </div>

              <div className="grid grid-cols-2 gap-2 bg-gray-50 p-3 rounded-2xl border border-border">
                <div>
                  <span className="text-[10px] text-text-muted block">القسم الرئيسي:</span>
                  <span className="font-bold text-foreground">{selectedProduct.category}</span>
                </div>
                <div>
                  <span className="text-[10px] text-text-muted block">العلامة التجارية:</span>
                  <span className="font-bold text-foreground">{selectedProduct.brand || "—"}</span>
                </div>
                <div>
                  <span className="text-[10px] text-text-muted block">كود SKU:</span>
                  <span className="font-mono font-bold text-foreground">{selectedProduct.sku}</span>
                </div>
                <div>
                  <span className="text-[10px] text-text-muted block">الباركود الرئيسي:</span>
                  <span className="font-mono text-foreground">{selectedProduct.barcode}</span>
                </div>
              </div>

              {/* Pricing Overview */}
              <div className="bg-emerald-50/60 border border-emerald-200 p-3.5 rounded-2xl space-y-2">
                <span className="text-xs font-bold text-emerald-900 block">هيكل التسعير:</span>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-white p-2 rounded-xl border border-emerald-100">
                    <span className="text-[10px] text-text-muted block">تكلفة</span>
                    <span className="font-bold text-foreground">{selectedProduct.costPrice.toFixed(2)}</span>
                  </div>
                  <div className="bg-white p-2 rounded-xl border border-emerald-100">
                    <span className="text-[10px] text-text-muted block">قطاعي</span>
                    <span className="font-black text-primary">{selectedProduct.retailPrice.toFixed(2)}</span>
                  </div>
                  <div className="bg-white p-2 rounded-xl border border-emerald-100">
                    <span className="text-[10px] text-text-muted block">جملة</span>
                    <span className="font-bold text-foreground">{selectedProduct.wholesalePrice.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Activity Log (Section 13) */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-foreground flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-text-muted" /> سجل النشاط والتدقيق (Audit Log):
                </span>
                <div className="bg-gray-50 p-3 rounded-2xl border border-border text-[11px] space-y-2">
                  <div className="flex justify-between text-text-muted">
                    <span>تاريخ الإنشاء:</span>
                    <span className="font-mono">{selectedProduct.createdAt}</span>
                  </div>
                  <div className="flex justify-between text-text-muted">
                    <span>آخر تعديل على الأسعار:</span>
                    <span className="font-mono">{selectedProduct.updatedAt}</span>
                  </div>
                  <div className="flex justify-between text-text-muted">
                    <span>بواسطة المستخدم:</span>
                    <span className="font-bold text-foreground">مدير النظام (Admin)</span>
                  </div>
                  <div className="flex justify-between text-text-muted">
                    <span>عنوان IP:</span>
                    <span className="font-mono">192.168.1.105</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-border flex items-center gap-2">
              <Link
                href={`/admin/products/${selectedProduct.id}/edit`}
                className="flex-1 py-2.5 bg-primary text-white text-center rounded-xl text-xs font-bold shadow-sm"
              >
                تعديل الصنف الكامل
              </Link>
              <Link
                href={`/admin/products/${selectedProduct.id}/movement`}
                className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-foreground text-center rounded-xl text-xs font-bold transition-colors"
              >
                سجل الحركة
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
