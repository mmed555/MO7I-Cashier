"use client";

import { Fragment, useState, useEffect, useCallback, useMemo } from "react";
import { authFetch } from "@/lib/api";
import { useStoreCurrency, formatArNumber } from "@/lib/store-currency";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import type { UploadedGalleryImage } from "@/lib/image-compression";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Package,
  Search,
  Plus,
  Barcode,
  Edit2,
  Trash2,
  AlertCircle,
  X,
  Sparkles,
  FolderTree,
  History,
  Printer,
  Calendar,
  Layers,
  ArrowUpRight,
  TrendingUp,
  Scale,
  ShieldAlert,
  Globe,
  Truck,
  Coins,
  Boxes,
  Eye,
  FileSpreadsheet,
  RefreshCw,
  Clock,
  SlidersHorizontal,
  BookOpen,
  ImagePlus,
  BookCheck,
  Share2,
  ChevronDown,
  ChevronLeft,
  Tag,
} from "lucide-react";
import GlobalCatalogImportModal from "@/components/GlobalCatalogImportModal";
import BulkPriceByAttributeModal, {
  type ProductFamilySummary,
} from "@/components/products/BulkPriceByAttributeModal";
import type { BrandOption } from "@/components/products/BrandCombobox";
import { nominateProductForCatalog } from "@/lib/global-catalog-api";

export interface ProductUnit {
  id: string;
  name: string;
  type: "base" | "large";
  parentUnit: string;
  factor: number;
  barcode: string;
  isDefaultSale: boolean;
  isDefaultPurchase: boolean;
  showInStore: boolean;
  costPrice: number;
  salePriceRetail: number;
  salePriceSemiWholesale: number;
  salePriceWholesale: number;
  minSalePrice: number;
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
  images: UploadedGalleryImage[];
  availableStock?: number;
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
  brandId: number | null;
  productFamilyId: number | null;
  productType: "standard" | "weighted" | "expiry" | "weighted_expiry" | "service";
  stockBaseQuantity: number;
  baseUnit: string;
  minStockLimit: number;
  reorderQuantity: number;
  initialStock: number;
  status: "active" | "inactive" | "archived";
  hasMovements: boolean;
  costPrice: number;
  retailPrice: number;
  semiWholesalePrice: number;
  wholesalePrice: number;
  minSalePrice: number;
  taxRate: number;
  allowBelowMinPrice: boolean;
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
  images: UploadedGalleryImage[];
  units: ProductUnit[];
  smartStockDisplay: string;
  suppliers: ProductSupplier[];
  batchNumber?: string;
  productionDate?: string;
  expiryDate?: string;
  showInStore: boolean;
  allowDelivery: boolean;
  allowPickup: boolean;
  shortDesc: string;
  slug: string;
  createdAt: string;
  updatedAt: string;
}

function mapApiProduct(raw: Record<string, unknown>): FullProduct {
  const price = Number(raw.sale_price ?? raw.selling_price ?? raw.price ?? 0);
  const cost = Number(raw.purchase_price ?? raw.cost_price ?? 0);
  const stock = Number(raw.stock_quantity ?? raw.quantity ?? raw.stock ?? 0);
  const barcode = String(raw.barcode ?? "");
  const category = String(raw.category ?? "غير مصنف");
  const unit = String(raw.unit ?? "قطعة");
  const id = Number(raw.id ?? 0);

  const rawImages = Array.isArray(raw.images)
    ? (raw.images as UploadedGalleryImage[])
    : [];
  const rawUnits = Array.isArray(raw.units)
    ? (raw.units as Array<Record<string, unknown>>)
    : [];

  const mappedUnits: ProductUnit[] =
    rawUnits.length > 0
      ? rawUnits.map((u, idx) => {
          const factor = Math.max(0.0001, Number(u.factor ?? 1) || 1);
          const uImgs = Array.isArray(u.images)
            ? (u.images as UploadedGalleryImage[])
            : [];
          return {
            id: u.id ? String(u.id) : `u_${idx}`,
            name: String(u.name ?? (idx === 0 ? unit : `وحدة ${idx + 1}`)),
            type: u.unit_type === "base" || idx === 0 ? "base" : "large",
            parentUnit: String(u.parent_unit_name ?? ""),
            factor,
            barcode: String(u.barcode ?? ""),
            isDefaultSale: Boolean(u.is_default_sale ?? idx === 0),
            isDefaultPurchase: Boolean(u.is_default_purchase ?? idx === 0),
            showInStore: u.show_in_store !== false,
            costPrice: Number(u.purchase_price ?? cost),
            salePriceRetail: Number(u.selling_price ?? price),
            salePriceSemiWholesale: Number(u.half_wholesale_price ?? u.selling_price ?? price),
            salePriceWholesale: Number(u.wholesale_price ?? u.selling_price ?? price),
            minSalePrice: Number(u.min_price ?? u.selling_price ?? price),
            imageUrl: typeof u.image_url === "string" ? u.image_url : (typeof u.image === "string" ? u.image : null),
            thumbnailUrl: typeof u.thumbnail_url === "string" ? u.thumbnail_url : null,
            images: uImgs,
            availableStock:
              typeof u.available_stock === "number"
                ? u.available_stock
                : Number((stock / factor).toFixed(2)),
          };
        })
      : [
          {
            id: "u1",
            name: unit,
            type: "base",
            parentUnit: "",
            factor: 1,
            barcode,
            isDefaultSale: true,
            isDefaultPurchase: true,
            showInStore: true,
            costPrice: cost,
            salePriceRetail: price,
            salePriceSemiWholesale: Number(raw.half_wholesale_price ?? raw.semi_wholesale_price ?? price),
            salePriceWholesale: Number(raw.wholesale_price ?? price),
            minSalePrice: Number(raw.min_price ?? raw.min_sale_price ?? price),
            imageUrl: typeof raw.image_url === "string" ? raw.image_url : (typeof raw.image === "string" ? raw.image : null),
            thumbnailUrl: typeof raw.thumbnail_url === "string" ? raw.thumbnail_url : null,
            images: [],
            availableStock: stock,
          },
        ];

  const baseUnitObj = mappedUnits.find((u) => u.type === "base") ?? mappedUnits[0];
  const largerUnitObj = mappedUnits.find((u) => u.factor > 1);
  const smartStock = largerUnitObj
    ? `${formatArNumber(Math.floor(stock / largerUnitObj.factor))} ${largerUnitObj.name} + ${formatArNumber(Number((stock % largerUnitObj.factor).toFixed(2)))} ${baseUnitObj.name}`
    : `${formatArNumber(stock)} ${baseUnitObj?.name || unit}`;

  const imageUrl =
    (typeof raw.image_url === "string" ? raw.image_url : null) ??
    (typeof raw.image === "string" ? raw.image : null) ??
    rawImages.find((i) => i.is_primary)?.url ??
    rawImages[0]?.url ??
    mappedUnits.find((u) => u.imageUrl)?.imageUrl ??
    null;

  const thumbnailUrl =
    (typeof raw.thumbnail_url === "string" ? raw.thumbnail_url : null) ??
    rawImages.find((i) => i.is_primary)?.thumbnail_url ??
    imageUrl;

  return {
    id,
    name: String(raw.name ?? ""),
    nameEn: String(raw.name_en ?? raw.english_name ?? ""),
    sku: String(raw.sku ?? raw.code ?? `PRD-${String(id).padStart(4, "0")}`),
    barcode,
    category,
    subCategory: String(raw.sub_category ?? ""),
    brand:
      typeof raw.brand === "string"
        ? raw.brand
        : raw.brand && typeof raw.brand === "object" && "name" in raw.brand
        ? String((raw.brand as { name?: unknown }).name ?? "")
        : "",
    brandId:
      raw.brand_id !== null && raw.brand_id !== undefined && raw.brand_id !== ""
        ? Number(raw.brand_id)
        : raw.brand && typeof raw.brand === "object" && "id" in raw.brand
        ? Number((raw.brand as { id?: unknown }).id) || null
        : null,
    productFamilyId:
      raw.product_family_id !== null &&
      raw.product_family_id !== undefined &&
      raw.product_family_id !== ""
        ? Number(raw.product_family_id)
        : null,
    productType: (raw.product_type as FullProduct["productType"]) ?? "standard",
    stockBaseQuantity: stock,
    baseUnit: baseUnitObj?.name || unit,
    minStockLimit: Number(raw.min_stock ?? raw.min_stock_level ?? raw.reorder_level ?? 0),
    reorderQuantity: Number(raw.reorder_quantity ?? 0),
    initialStock: stock,
    status: raw.status === "archived"
      ? "archived"
      : raw.status === "inactive" || raw.is_active === false
      ? "inactive"
      : "active",
    hasMovements: Boolean(raw.has_movements),
    costPrice: cost,
    retailPrice: price,
    semiWholesalePrice: Number(raw.half_wholesale_price ?? raw.semi_wholesale_price ?? price),
    wholesalePrice: Number(raw.wholesale_price ?? price),
    minSalePrice: Number(raw.min_price ?? raw.min_sale_price ?? price),
    taxRate: Number(raw.tax_rate ?? 0),
    allowBelowMinPrice: false,
    imageUrl,
    thumbnailUrl,
    images: rawImages,
    units: mappedUnits,
    smartStockDisplay: smartStock,
    suppliers: [],
    showInStore: raw.show_in_store !== false,
    allowDelivery: true,
    allowPickup: true,
    shortDesc: String(raw.description ?? ""),
    slug: String(raw.slug ?? `product-${id}`),
    createdAt: String(raw.created_at ?? "").slice(0, 10),
    updatedAt: String(raw.updated_at ?? "").slice(0, 10),
  };
}

export default function ProductsDirectoryPage() {
  const router = useRouter();
  const { symbol: currencySymbol } = useStoreCurrency();
  const [products, setProducts] = useState<FullProduct[]>([]);
  const [families, setFamilies] = useState<ProductFamilySummary[]>([]);
  const [apiBrands, setApiBrands] = useState<BrandOption[]>([]);
  const [apiCategories, setApiCategories] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionBanner, setActionBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "standard" | "weighted" | "expiry" | "weighted_expiry" | "service">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive" | "archived">("all");
  const [stockLevelFilter, setStockLevelFilter] = useState<"all" | "available" | "low" | "out">("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [brandFilter, setBrandFilter] = useState("all");
  const [storefrontFilter, setStorefrontFilter] = useState<"all" | "online" | "offline">("all");
  const [groupByFamily, setGroupByFamily] = useState(true);
  const [expandedFamilyIds, setExpandedFamilyIds] = useState<Record<number, boolean>>({});
  const [bulkPriceFamily, setBulkPriceFamily] = useState<ProductFamilySummary | null>(null);

  const [selectedProduct, setSelectedProduct] = useState<FullProduct | null>(null);
  const [unitsModalOpen, setUnitsModalOpen] = useState(false);
  const [suppliersModalOpen, setSuppliersModalOpen] = useState(false);
  const [deleteSecurityModalOpen, setDeleteSecurityModalOpen] = useState(false);
  const [reorderSheetModalOpen, setReorderSheetModalOpen] = useState(false);
  const [previewDrawerOpen, setPreviewDrawerOpen] = useState(false);
  const [previewUnitId, setPreviewUnitId] = useState<string>("all");
  const [catalogImportModalOpen, setCatalogImportModalOpen] = useState(false);
  const [nominatingProductId, setNominatingProductId] = useState<number | null>(null);

  const handleNominateProduct = async (item: FullProduct) => {
    if (nominatingProductId !== null) return;
    setNominatingProductId(item.id);
    try {
      const res = await nominateProductForCatalog(item.id);
      setActionBanner({ type: "success", text: res.message });
    } catch (err) {
      setActionBanner({
        type: "error",
        text: err instanceof Error ? err.message : "تعذر ترشيح الصنف للكتالوج العام.",
      });
    } finally {
      setNominatingProductId(null);
    }
  };

  const fetchProducts = useCallback(async () => {
    setIsLoading(true);
    try {
      const [prodRes, catRes, brandRes] = await Promise.all([
        authFetch("/api/products?group_by_family=1&per_page=500"),
        authFetch("/api/product-categories").catch(() => null),
        authFetch("/api/brands").catch(() => null),
      ]);
      const data = await prodRes.json();
      if (data.status === "success") {
        const rows = (data.data?.data ?? data.data ?? []) as Record<string, unknown>[];
        const famRows = Array.isArray(data.data?.families)
          ? (data.data.families as ProductFamilySummary[])
          : [];
        setProducts(rows.map(mapApiProduct));
        setFamilies(famRows);
      } else {
        setProducts([]);
        setFamilies([]);
      }
      if (catRes) {
        const catJson = await catRes.json().catch(() => null);
        const catRows = (catJson?.data ?? []) as Array<{ name?: string }>;
        if (Array.isArray(catRows)) {
          setApiCategories(catRows.map((c) => String(c.name ?? "").trim()).filter(Boolean));
        }
      }
      if (brandRes) {
        const brandJson = await brandRes.json().catch(() => null);
        const brandRows = Array.isArray(brandJson?.data)
          ? (brandJson.data as BrandOption[])
          : [];
        setApiBrands(brandRows);
      }
    } catch (err) {
      console.error("Error fetching products:", err);
      setProducts([]);
      setFamilies([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const filteredProducts = products.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      q === "" ||
      p.name.toLowerCase().includes(q) ||
      p.nameEn.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.barcode.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      p.units.some((u) => u.barcode.toLowerCase().includes(q));

    const matchesCategory = categoryFilter === "all" || p.category === categoryFilter;
    const matchesType = typeFilter === "all" || p.productType === typeFilter;
    const matchesStatus = statusFilter === "all" || p.status === statusFilter;

    let matchesStock = true;
    if (p.productType !== "service") {
      if (stockLevelFilter === "available") matchesStock = p.stockBaseQuantity > p.minStockLimit;
      if (stockLevelFilter === "low") matchesStock = p.stockBaseQuantity <= p.minStockLimit && p.stockBaseQuantity > 0;
      if (stockLevelFilter === "out") matchesStock = p.stockBaseQuantity <= 0;
    }

    const matchesSupplier = supplierFilter === "all" || p.suppliers.some((s) => s.name === supplierFilter);
    const matchesBrand =
      brandFilter === "all" ||
      (p.brandId !== null && String(p.brandId) === brandFilter);
    const matchesStorefront =
      storefrontFilter === "all" ||
      (storefrontFilter === "online" && p.showInStore) ||
      (storefrontFilter === "offline" && !p.showInStore);

    return matchesSearch && matchesCategory && matchesType && matchesStatus && matchesStock && matchesSupplier && matchesBrand && matchesStorefront;
  });

  const groupedView = useMemo(() => {
    if (!groupByFamily || families.length === 0) {
      return {
        active: false,
        familyGroups: [] as Array<{ family: ProductFamilySummary; items: FullProduct[] }>,
        standaloneItems: filteredProducts,
      };
    }

    const itemsByFamily = new Map<number, FullProduct[]>();
    const standaloneItems: FullProduct[] = [];

    for (const p of filteredProducts) {
      if (p.productFamilyId !== null) {
        const list = itemsByFamily.get(p.productFamilyId) ?? [];
        list.push(p);
        itemsByFamily.set(p.productFamilyId, list);
      } else {
        standaloneItems.push(p);
      }
    }

    const familyGroups: Array<{ family: ProductFamilySummary; items: FullProduct[] }> = [];
    for (const fam of families) {
      const items = itemsByFamily.get(fam.id);
      if (items && items.length > 0) {
        familyGroups.push({ family: fam, items });
      }
    }

    return {
      active: true,
      familyGroups,
      standaloneItems,
    };
  }, [groupByFamily, families, filteredProducts]);

  const toggleFamilyExpanded = (familyId: number) => {
    setExpandedFamilyIds((prev) => ({ ...prev, [familyId]: !prev[familyId] }));
  };

  const categoriesList = Array.from(new Set([...apiCategories, ...products.map((p) => p.category).filter(Boolean)]));
  const suppliersList = Array.from(new Set(products.flatMap((p) => p.suppliers.map((s) => s.name))));

  const totalItemsCount = products.length;
  const lowStockCount = products.filter((p) => p.productType !== "service" && p.stockBaseQuantity <= p.minStockLimit && p.stockBaseQuantity > 0).length;
  const outOfStockCount = products.filter((p) => p.productType !== "service" && p.stockBaseQuantity <= 0).length;
  const totalInventoryCostValue = products.reduce((acc, p) => (p.productType !== "service" ? acc + p.stockBaseQuantity * p.costPrice : acc), 0);
  const totalInventoryRetailValue = products.reduce((acc, p) => (p.productType !== "service" ? acc + p.stockBaseQuantity * p.retailPrice : acc), 0);

  const handleDeleteAttempt = async (product: FullProduct) => {
    setSelectedProduct(product);
    if (product.hasMovements) {
      setDeleteSecurityModalOpen(true);
      return;
    }
    if (!confirm(`هل أنت متأكد من حذف الصنف "${product.name}" نهائياً من النظام؟`)) {
      return;
    }
    try {
      const res = await authFetch(`/api/products/${product.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 409 || res.status === 422) {
          setDeleteSecurityModalOpen(true);
          return;
        }
        throw new Error(json?.message || "تعذر حذف الصنف");
      }
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      setActionBanner({ type: "success", text: `تم حذف الصنف "${product.name}" بنجاح.` });
    } catch (err) {
      setActionBanner({ type: "error", text: err instanceof Error ? err.message : "تعذر حذف الصنف." });
    }
  };

  const handleDeactivateInstead = async (productId: number) => {
    try {
      const res = await authFetch(`/api/products/${productId}`, {
        method: "PUT",
        body: JSON.stringify({ is_active: false }),
      });
      if (!res.ok) throw new Error("تعذر إيقاف الصنف");
      setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, status: "inactive" } : p)));
      setDeleteSecurityModalOpen(false);
      setActionBanner({ type: "success", text: "تم إيقاف الصنف مؤقتاً." });
    } catch (err) {
      setActionBanner({ type: "error", text: err instanceof Error ? err.message : "تعذر تحديث الصنف." });
    }
  };

  const handleArchiveInstead = async (productId: number) => {
    try {
      const res = await authFetch(`/api/products/${productId}`, {
        method: "PUT",
        body: JSON.stringify({ is_active: false }),
      });
      if (!res.ok) throw new Error("تعذر أرشفة الصنف");
      setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, status: "archived" } : p)));
      setDeleteSecurityModalOpen(false);
      setActionBanner({ type: "success", text: "تم أرشفة الصنف بنجاح." });
    } catch (err) {
      setActionBanner({ type: "error", text: err instanceof Error ? err.message : "تعذر تحديث الصنف." });
    }
  };

  const handleExportCsv = () => {
    const header = "الكود,الباركود,اسم الصنف,القسم,الرصيد,الوحدة,سعر التكلفة,سعر البيع\n";
    const rows = filteredProducts
      .map((p) =>
        [
          p.sku,
          p.barcode,
          `"${p.name.replace(/"/g, '""')}"`,
          `"${p.category.replace(/"/g, '""')}"`,
          p.stockBaseQuantity,
          `"${p.baseUnit.replace(/"/g, '""')}"`,
          p.costPrice,
          p.retailPrice,
        ].join(","),
      )
      .join("\n");
    const blob = new Blob(["\uFEFF" + header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "products-catalog.csv";
    a.click();
    URL.revokeObjectURL(url);
    setActionBanner({ type: "success", text: `تم تصدير ${formatArNumber(filteredProducts.length)} صنفًا إلى ملف CSV بنجاح.` });
  };

  return (
    <div className="space-y-6">
      {actionBanner && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-bold flex items-center justify-between ${
            actionBanner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <span>{actionBanner.text}</span>
          <button type="button" onClick={() => setActionBanner(null)} className="hover:underline">
            إغلاق
          </button>
        </div>
      )}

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
          </div>
          <p className="text-xs text-text-muted mt-1">
            إدارة المخزون بالوحدة الأساسية، الوحدات والباركود، مصفوفة التسعير، وتنبيهات حد الطلب
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => setReorderSheetModalOpen(true)}
            className="flex items-center gap-1.5 bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 px-4 py-2.5 rounded-xl text-xs font-bold transition-all"
          >
            <AlertCircle className="w-4 h-4 text-amber-600 animate-pulse" />
            <span>كشف النواقص ({formatArNumber(lowStockCount + outOfStockCount)})</span>
          </button>

          <button
            type="button"
            data-tour="products-catalog-import-btn"
            onClick={() => setCatalogImportModalOpen(true)}
            className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-[#0F4C3A] px-4 py-2.5 rounded-xl text-xs font-black hover:bg-emerald-100 transition-colors"
          >
            <BookCheck className="w-4 h-4" />
            <span>استيراد من الكتالوج الموحّد</span>
          </button>

          <Link
            href="/admin/products/new"
            data-tour="products-add-btn"
            className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-black shadow-md shadow-primary/20 hover:bg-primary/90 transition-all hover:scale-105"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة صنف جديد</span>
          </Link>
        </div>
      </div>

      {/* 2. SUB-MODULE QUICK NAVIGATION BAR */}
      <div data-tour="products-subnav" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Link
          href="/admin/products/categories"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all group"
        >
          <div className="p-2.5 bg-[#ECFDF5] text-primary rounded-xl group-hover:bg-primary group-hover:text-white transition-colors">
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
            <p className="text-[10px] text-text-muted">طباعة لكل وحدة وباركود الميزان</p>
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
            <h4 className="text-xs font-bold text-foreground">متابعة الصلاحيات</h4>
            <p className="text-[10px] text-text-muted">تواريخ الانتهاء والتنبيهات</p>
          </div>
        </Link>

        <Link
          href="/admin/products/catalog"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all group"
        >
          <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-xl group-hover:bg-primary group-hover:text-white transition-colors">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="text-right">
            <h4 className="text-xs font-bold text-foreground">كتالوج PDF وواتساب</h4>
            <p className="text-[10px] text-text-muted">تصدير ومشاركة أسعار التجار</p>
          </div>
        </Link>

        <Link
          href="/admin/products/bulk-media"
          className="flex items-center gap-3 p-3.5 bg-white border border-border rounded-2xl shadow-sm hover:border-primary hover:shadow-md transition-all group"
        >
          <div className="p-2.5 bg-teal-50 text-teal-700 rounded-xl group-hover:bg-primary group-hover:text-white transition-colors">
            <ImagePlus className="w-5 h-5" />
          </div>
          <div className="text-right">
            <h4 className="text-xs font-bold text-foreground">استيراد الصور الجماعي</h4>
            <p className="text-[10px] text-text-muted">ربط أرشيف ZIP / CSV تلقائيًا</p>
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
          <div className="text-xl font-black text-foreground">{formatArNumber(totalItemsCount)} صنف</div>
          <div className="text-[10px] text-text-muted mt-1 flex items-center gap-1">
            <span>{formatArNumber(products.filter((p) => p.status === "active").length)} نشط</span> •
            <span>{formatArNumber(products.filter((p) => p.showInStore).length)} بالمتجر</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>قيمة المخزون (بالتكلفة)</span>
            <Coins className="w-4 h-4 text-primary" />
          </div>
          <div className="text-xl font-black text-[#0A3A2C]">
            {formatArNumber(totalInventoryCostValue, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} {currencySymbol}
          </div>
          <div className="text-[10px] text-text-muted mt-1">
            رأس المال المتاح بالمخازن
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>القيمة التقديرية (بالبيع)</span>
            <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-black text-blue-700">
            {formatArNumber(totalInventoryRetailValue, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} {currencySymbol}
          </div>
          <div className="text-[10px] text-primary font-bold mt-1">
            ربح متوقع: +{formatArNumber(totalInventoryRetailValue - totalInventoryCostValue, { maximumFractionDigits: 0 })} {currencySymbol}
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>نواقص حد الطلب</span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-black text-amber-600">{formatArNumber(lowStockCount)} أصناف</div>
          <div className="text-[10px] text-amber-700 mt-1">
            تحتاج لإعادة التوريد
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-border shadow-xs">
          <div className="flex items-center justify-between text-text-muted text-xs mb-1 font-bold">
            <span>أصناف نفذ رصيدها</span>
            <X className="w-4 h-4 text-red-500" />
          </div>
          <div className="text-xl font-black text-red-600">{formatArNumber(outOfStockCount)} صنف</div>
          <div className="text-[10px] text-red-700 mt-1">
            رصيد المخزن 0
          </div>
        </div>
      </div>

      {/* 4. ADVANCED 6-DIMENSION FILTER BAR (Section 11) */}
      <div data-tour="products-search-bar" className="bg-white p-4 rounded-2xl border border-border shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Main Search Input */}
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-text-muted absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="بحث بالاسم، الباركود، رمز الصنف، العلامة التجارية، أو باركود أي وحدة..."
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

          {/* Product Type Filter */}
          <div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as any)}
              className="w-full bg-gray-50 border border-border rounded-xl px-3 py-2.5 text-xs font-semibold outline-none focus:border-primary text-foreground"
            >
              <option value="all">📦 جميع أنواع الأصناف</option>
              <option value="standard">📦 منتج مخزني قياسي</option>
              <option value="weighted">⚖️ منتج موزون (ميزان)</option>
              <option value="expiry">📅 منتج ذو صلاحية</option>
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

          {/* Brand, Supplier & Storefront Quick Select */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              data-tour="products-brand-filter"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              aria-label="تصفية حسب العلامة التجارية"
              className="bg-gray-50 dark:bg-[#081b14] border border-border dark:border-emerald-900/50 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-foreground dark:text-slate-100 outline-none focus-visible:border-[#0F4C3A]"
            >
              <option value="all">كل الشركات والعلامات</option>
              {apiBrands.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name}
                </option>
              ))}
            </select>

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

            {(searchQuery || categoryFilter !== "all" || typeFilter !== "all" || statusFilter !== "all" || stockLevelFilter !== "all" || supplierFilter !== "all" || brandFilter !== "all" || storefrontFilter !== "all") && (
              <button
                onClick={() => {
                  setSearchQuery("");
                  setCategoryFilter("all");
                  setTypeFilter("all");
                  setStatusFilter("all");
                  setStockLevelFilter("all");
                  setSupplierFilter("all");
                  setBrandFilter("all");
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
        <div className="p-4 border-b border-border bg-gray-50/70 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-black text-foreground">
            قائمة الأصناف المعروضة ({formatArNumber(filteredProducts.length)} من أصل {formatArNumber(products.length)})
            {groupedView.active && (
              <span className="ms-2 inline-flex items-center gap-1 rounded-full bg-[#0F4C3A]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#0F4C3A] dark:bg-[#22C55E]/15 dark:text-[#22C55E]">
                {formatArNumber(groupedView.familyGroups.length)} عائلات
              </span>
            )}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-tour="products-group-family-btn"
              onClick={() => setGroupByFamily((prev) => !prev)}
              className={`flex items-center gap-1.5 px-3 h-9 rounded-lg border text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[#22C55E] ${
                groupByFamily
                  ? "bg-[#0F4C3A] border-[#0F4C3A] text-white"
                  : "bg-white border-border text-text-muted hover:text-foreground dark:bg-[#133327] dark:border-emerald-900/50 dark:text-slate-200"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>تجميع حسب العائلة</span>
              {families.length > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    groupByFamily
                      ? "bg-white/20 text-white"
                      : "bg-gray-100 text-text-muted dark:bg-[#081b14] dark:text-slate-300"
                  }`}
                >
                  {formatArNumber(families.length)}
                </span>
              )}
            </button>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-border hover:bg-gray-100 text-text-muted hover:text-foreground rounded-xl text-xs font-bold transition-all"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة القائمة</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-border hover:bg-gray-100 text-text-muted hover:text-foreground rounded-xl text-xs font-bold transition-all"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-primary" />
              <span>تصدير CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-gray-50 text-text-muted font-bold border-b border-border">
              <tr>
                <th className="py-3.5 px-4">الصنف والباركود</th>
                <th className="py-3.5 px-4">النوع والقسم</th>
                <th className="py-3.5 px-4">الرصيد المتاح</th>
                <th className="py-3.5 px-4">الوحدات والتحويلات</th>
                <th className="py-3.5 px-4">هيكل التسعير (قطاعي/جملة/تكلفة)</th>
                <th className="py-3.5 px-4">المورد المفضل</th>
                <th className="py-3.5 px-4">المتجر والحالة</th>
                <th className="py-3.5 px-4 text-center">إجراءات التحكم</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-medium">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-text-muted">
                    <RefreshCw className="w-8 h-8 mx-auto text-primary animate-spin mb-2" />
                    <p className="font-bold">جاري تحميل الأصناف...</p>
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-text-muted">
                    <Package className="w-10 h-10 mx-auto text-gray-300 mb-2" />
                    <p className="font-bold">
                      {products.length === 0
                        ? "لا توجد أصناف مسجلة بعد"
                        : "لا توجد أصناف مطابقة لمعايير البحث الحالية"}
                    </p>
                    <p className="text-[11px] mt-1">جرب تغيير كلمات البحث أو إعادة ضبط الفلاتر</p>
                  </td>
                </tr>
              ) : (() => {
                const renderProductRow = (item: FullProduct, isNested = false) => {
                  const profitMargin = item.retailPrice - item.costPrice;
                  const profitPercent = item.costPrice > 0 ? formatArNumber((profitMargin / item.costPrice) * 100, { maximumFractionDigits: 0 }) : formatArNumber(0);
                  const preferredSupplier = item.suppliers.find(s => s.isPreferred) || item.suppliers[0];

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isNested
                          ? "bg-emerald-50/20 hover:bg-emerald-50/50 dark:bg-[#133327]/25 dark:hover:bg-[#133327]/50 border-s-4 border-s-[#0F4C3A] dark:border-s-[#22C55E]"
                          : "hover:bg-gray-50/80 dark:hover:bg-[#133327]/35"
                      }`}
                    >
                      {/* Product Name & Identifiers */}
                      <td className={`py-3 ${isNested ? "ps-8 pe-4" : "px-4"}`}>
                        <div className="flex items-start gap-2.5">
                          <div className="w-11 h-11 rounded-xl bg-gray-100 border border-border flex items-center justify-center text-text-muted flex-shrink-0 overflow-hidden">
                            {resolveMediaPreviewUrl(item.thumbnailUrl || item.imageUrl) ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={resolveMediaPreviewUrl(item.thumbnailUrl || item.imageUrl) || ""}
                                alt={item.name}
                                className="w-full h-full object-cover"
                                loading="lazy"
                              />
                            ) : item.productType === "weighted" || item.productType === "weighted_expiry" ? (
                              <Scale className="w-5 h-5 text-purple-600" />
                            ) : item.productType === "service" ? (
                              <Truck className="w-5 h-5 text-blue-600" />
                            ) : (
                              <Package className="w-5 h-5 text-primary" />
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
                              <span className="text-[10px] font-bold text-[#0A3A2C] bg-[#ECFDF5] px-1.5 py-0.5 rounded border border-[#BBF7D0]">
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
                                📅 حسب الصلاحية (الأقدم أولاً)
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
                                {formatArNumber(item.stockBaseQuantity)} {item.baseUnit}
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
                              حد الطلب: {formatArNumber(item.minStockLimit)} • المقترح: {formatArNumber(item.reorderQuantity)}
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
                          className="flex items-center gap-1.5 px-2.5 py-1.5 bg-gray-50 hover:bg-[#ECFDF5] text-text-muted hover:text-[#0A3A2C] border border-border rounded-xl transition-all text-[11px] font-bold"
                        >
                          <Layers className="w-3.5 h-3.5 text-primary" />
                          <span>{formatArNumber(item.units.length)} وحدات مسجلة</span>
                        </button>
                        <span className="text-[10px] text-text-muted block mt-1">
                          البيع: {item.units.find(u => u.isDefaultSale)?.name || item.baseUnit}
                        </span>
                      </td>

                      {/* Pricing Matrix Breakdown (Section 4) */}
                      <td className="py-3 px-4">
                        <div>
                          <div className="flex items-baseline gap-1">
                            <span className="text-sm font-black text-foreground">{formatArNumber(item.retailPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</span>
                            <span className="text-[10px] text-text-muted">قطاعي</span>
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-text-muted mt-0.5">
                            <span>جملة: <b className="text-foreground">{formatArNumber(item.wholesalePrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b></span>
                            <span>|</span>
                            <span>تكلفة: <b className="text-foreground">{formatArNumber(item.costPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b></span>
                          </div>
                          <span className="text-[10px] text-primary font-bold block mt-0.5">
                            هامش الربح: +{formatArNumber(profitMargin, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol} ({profitPercent}%)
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
                              آخر تكلفة: {formatArNumber(preferredSupplier.lastCost, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol} ({formatArNumber(preferredSupplier.deliveryDays)} يوم)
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
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0] block w-fit">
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
                            <span className="text-[10px] text-primary flex items-center gap-1 font-semibold">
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
                              setPreviewUnitId("all");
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
                            className="p-1.5 text-text-muted hover:text-primary hover:bg-[#ECFDF5] rounded-lg transition-colors"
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

                          {/* Nominate to Global Catalog */}
                          <button
                            type="button"
                            title="ترشيح الصنف للكتالوج العام (للمراجعة والاعتماد)"
                            disabled={nominatingProductId === item.id}
                            onClick={() => handleNominateProduct(item)}
                            className="p-1.5 text-text-muted hover:text-[#0F4C3A] hover:bg-emerald-50 rounded-lg transition-colors disabled:opacity-50"
                          >
                            <Share2 className="w-4 h-4" />
                          </button>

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
                };

                if (!groupedView.active) {
                  return filteredProducts.map((item) => renderProductRow(item, false));
                }

                return (
                  <>
                    {groupedView.familyGroups.map(({ family, items }) => {
                      const isExpanded = Boolean(expandedFamilyIds[family.id]);
                      const priceMin = family.price_min;
                      const priceMax = family.price_max;
                      const hasPriceRange =
                        priceMin !== null &&
                        priceMin !== undefined &&
                        priceMax !== null &&
                        priceMax !== undefined;
                      const priceLabel = hasPriceRange
                        ? priceMin === priceMax
                          ? `${formatArNumber(priceMin, { maximumFractionDigits: 2 })} ${currencySymbol}`
                          : `من ${formatArNumber(priceMin, { maximumFractionDigits: 2 })} إلى ${formatArNumber(priceMax, { maximumFractionDigits: 2 })} ${currencySymbol}`
                        : "—";

                      return (
                        <Fragment key={`family-${family.id}`}>
                          <tr className="bg-emerald-50/70 hover:bg-emerald-50 dark:bg-[#133327]/70 dark:hover:bg-[#164233]/70 border-y border-emerald-200/80 dark:border-emerald-900/60 transition-colors">
                            <td colSpan={8} className="px-4 py-3.5">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => toggleFamilyExpanded(family.id)}
                                    aria-expanded={isExpanded}
                                    aria-label={isExpanded ? `طي ${family.name}` : `توسيع ${family.name}`}
                                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-white text-[#0F4C3A] transition-colors hover:bg-[#0F4C3A] hover:text-white focus-visible:outline-2 focus-visible:outline-[#22C55E] dark:border-emerald-800 dark:bg-[#081b14] dark:text-[#22C55E]"
                                  >
                                    {isExpanded ? (
                                      <ChevronDown className="h-4 w-4" />
                                    ) : (
                                      <ChevronLeft className="h-4 w-4" />
                                    )}
                                  </button>

                                  <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-emerald-200 bg-white flex items-center justify-center dark:border-emerald-800 dark:bg-[#081b14]">
                                    {resolveMediaPreviewUrl(family.primary_image_url) ? (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={resolveMediaPreviewUrl(family.primary_image_url) || ""}
                                        alt={family.name}
                                        className="h-full w-full object-cover"
                                        loading="lazy"
                                      />
                                    ) : (
                                      <Layers className="h-5 w-5 text-[#0F4C3A] dark:text-[#22C55E]" />
                                    )}
                                  </div>

                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => toggleFamilyExpanded(family.id)}
                                        className="text-sm font-black text-foreground hover:text-[#0F4C3A] dark:text-slate-100 dark:hover:text-[#22C55E] text-start"
                                      >
                                        {family.name} — {formatArNumber(family.members_count)} متغيرات
                                      </button>
                                      {family.brand?.name && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#0F4C3A] border border-emerald-200 dark:bg-[#081b14] dark:border-emerald-800 dark:text-[#22C55E]">
                                          <Tag className="h-3 w-3" />
                                          {family.brand.name}
                                        </span>
                                      )}
                                      {family.category?.name && (
                                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-[#081b14]/70 dark:text-slate-300">
                                          {family.category.name}
                                        </span>
                                      )}
                                    </div>
                                    <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                      <span>
                                        إجمالي الرصيد الأساسي:{" "}
                                        <strong className="text-foreground dark:text-white">
                                          {formatArNumber(family.total_stock_quantity)}
                                        </strong>
                                      </span>
                                      <span>•</span>
                                      <span>
                                        نطاق السعر:{" "}
                                        <strong className="text-[#0F4C3A] dark:text-[#22C55E]">
                                          {priceLabel}
                                        </strong>
                                      </span>
                                      {items.length !== family.members_count && (
                                        <>
                                          <span>•</span>
                                          <span className="text-amber-700 dark:text-amber-300">
                                            المطابق للتصفية: {formatArNumber(items.length)}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <Link
                                    href={`/admin/products/families/${family.id}/edit`}
                                    className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3.5 text-xs font-bold text-[#0F4C3A] transition-colors hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-[#22C55E] dark:border-emerald-700 dark:bg-[#081b14] dark:text-[#22C55E] dark:hover:bg-emerald-950/60"
                                  >
                                    <SlidersHorizontal className="h-4 w-4" />
                                    <span>تعديل العائلة والمتغيرات</span>
                                  </Link>
                                  <button
                                    type="button"
                                    onClick={() => setBulkPriceFamily(family)}
                                    className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-[#0F4C3A] px-4 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#0c3f30] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
                                  >
                                    <Coins className="h-4 w-4" />
                                    <span>تعديل أسعار جماعي بالحجم</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleFamilyExpanded(family.id)}
                                    className="inline-flex h-11 items-center gap-1 rounded-lg border border-emerald-200 bg-white px-3.5 text-xs font-bold text-[#0F4C3A] transition-colors hover:bg-emerald-100/70 focus-visible:outline-2 focus-visible:outline-[#22C55E] dark:border-emerald-800 dark:bg-[#081b14] dark:text-[#22C55E]"
                                  >
                                    <span>{isExpanded ? "إخفاء المتغيرات" : `عرض المتغيرات (${formatArNumber(items.length)})`}</span>
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                          {isExpanded && items.map((member) => renderProductRow(member, true))}
                        </Fragment>
                      );
                    })}
                    {groupedView.standaloneItems.map((item) => renderProductRow(item, false))}
                  </>
                );
              })()}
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
                    الوحدة الأساسية المرجعية: <span className="font-bold text-primary">{selectedProduct.baseUnit}</span> (الرصيد الحالي: {formatArNumber(selectedProduct.stockBaseQuantity)})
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
              <div className="bg-[#ECFDF5] border border-[#BBF7D0] p-3.5 rounded-2xl text-xs text-[#052E1C] flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[#0A3A2C] flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">مبدأ الخصم الرياضي التلقائي:</span>
                  يتم حفظ المخزون فقط بوحدة ({selectedProduct.baseUnit}). عند بيع أي وحدة كبرى، يقوم النظام بضرب الكمية في معامل التحويل وخصمها من الرصيد بدون تكرار الصنف!
                </div>
              </div>

              <div className="overflow-x-auto border border-border rounded-2xl">
                <table className="w-full text-right text-xs">
                  <thead className="bg-gray-50 text-text-muted font-bold">
                    <tr>
                      <th className="py-2.5 px-3">الصورة</th>
                      <th className="py-2.5 px-3">اسم الوحدة</th>
                      <th className="py-2.5 px-3">النوع</th>
                      <th className="py-2.5 px-3">معامل التحويل</th>
                      <th className="py-2.5 px-3">الرصيد بالوحدة</th>
                      <th className="py-2.5 px-3">باركود الوحدة</th>
                      <th className="py-2.5 px-3">قطاعي</th>
                      <th className="py-2.5 px-3">جملة</th>
                      <th className="py-2.5 px-3">أدنى سعر</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {selectedProduct.units.map((u) => {
                      const uImg = resolveMediaPreviewUrl(
                        u.thumbnailUrl || u.imageUrl || u.images[0]?.thumbnail_url || u.images[0]?.url
                      );
                      return (
                        <tr key={u.id} className="hover:bg-gray-50">
                          <td className="py-2 px-3">
                            <div className="w-10 h-10 rounded-lg border border-border bg-gray-100 overflow-hidden flex items-center justify-center relative">
                              {uImg ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={uImg} alt={u.name} className="w-full h-full object-cover" />
                              ) : (
                                <Package className="w-4 h-4 text-gray-400" />
                              )}
                              {u.images.length > 0 && (
                                <span className="absolute bottom-0 left-0 bg-black/70 text-white text-[9px] font-bold px-1 rounded-tr">
                                  {u.images.length}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-bold text-foreground">
                            {u.name}
                            {u.isDefaultSale && <span className="mr-1 text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.2 rounded font-bold">افتراضي بيع</span>}
                            {u.isDefaultPurchase && <span className="mr-1 text-[9px] bg-[#DCFCE7] text-[#0A3A2C] px-1.5 py-0.2 rounded font-bold">افتراضي شراء</span>}
                          </td>
                          <td className="py-2.5 px-3 text-text-muted">
                            {u.type === "base" ? "صغرى مرجعية" : "كبرى"}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-primary">
                            {formatArNumber(u.factor)} {selectedProduct.baseUnit}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-foreground">
                            {formatArNumber(u.availableStock ?? Number((selectedProduct.stockBaseQuantity / Math.max(0.0001, u.factor)).toFixed(2)))} {u.name}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-text-muted">
                            {u.barcode || "—"}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-foreground">{formatArNumber(u.salePriceRetail, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          <td className="py-2.5 px-3 text-text-muted">{formatArNumber(u.salePriceWholesale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          <td className="py-2.5 px-3 text-red-600 font-bold">{formatArNumber(u.minSalePrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        </tr>
                      );
                    })}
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
                            <span className="text-[10px] font-bold bg-[#DCFCE7] text-[#0F4C3A] px-2 py-0.5 rounded-full">
                              المفضل ⭐
                            </span>
                          )}
                          {sup.isLast && (
                            <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full mr-1">
                              آخر مورد
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-foreground">{formatArNumber(sup.lastCost, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</td>
                        <td className="py-2.5 px-3 text-text-muted">{formatArNumber(sup.avgCost, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</td>
                        <td className="py-2.5 px-3 text-text-muted">{formatArNumber(sup.deliveryDays)} أيام</td>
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
                            <td className="py-2.5 px-3 text-red-600 font-bold">{formatArNumber(p.stockBaseQuantity)} {p.baseUnit}</td>
                            <td className="py-2.5 px-3 text-text-muted">{formatArNumber(p.minStockLimit)}</td>
                            <td className="py-2.5 px-3 font-black text-primary font-mono">{formatArNumber(p.reorderQuantity)} {p.baseUnit}</td>
                            <td className="py-2.5 px-3 text-text-muted">{sup?.name || "غير محدد"}</td>
                            <td className="py-2.5 px-3 font-bold text-foreground">{formatArNumber(estCost, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</td>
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
                  type="button"
                  onClick={() => {
                    setReorderSheetModalOpen(false);
                    router.push("/admin/purchases/new");
                  }}
                  className="px-5 py-2 bg-primary hover:bg-primary/90 text-white font-bold text-xs rounded-xl shadow-md shadow-primary/20"
                >
                  إنشاء أمر شراء مباشر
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

              {/* Product & Per-Unit Image Gallery */}
              {(() => {
                const generalImgs = selectedProduct.images.map((img) => ({
                  ...img,
                  label: "عام",
                }));
                const unitImgsMap = selectedProduct.units.map((u) => ({
                  unitId: u.id,
                  unitName: u.name,
                  price: u.salePriceRetail,
                  stock: u.availableStock ?? Number((selectedProduct.stockBaseQuantity / Math.max(0.0001, u.factor)).toFixed(2)),
                  imgs:
                    u.images.length > 0
                      ? u.images.map((img) => ({ ...img, label: u.name }))
                      : u.imageUrl
                        ? [{ url: u.imageUrl, thumbnail_url: u.thumbnailUrl || u.imageUrl, label: u.name }]
                        : [],
                }));

                const visibleImgs =
                  previewUnitId === "all"
                    ? [
                        ...generalImgs,
                        ...unitImgsMap.flatMap((m) => m.imgs),
                      ]
                    : previewUnitId === "general"
                      ? generalImgs
                      : unitImgsMap.find((m) => m.unitId === previewUnitId)?.imgs ?? [];

                const activeUnit =
                  previewUnitId !== "all" && previewUnitId !== "general"
                    ? selectedProduct.units.find((u) => u.id === previewUnitId)
                    : null;

                return (
                  <div className="bg-gray-50 p-3 rounded-2xl border border-border space-y-2.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setPreviewUnitId("all")}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                          previewUnitId === "all"
                            ? "bg-primary text-white"
                            : "bg-white border border-border text-text-muted hover:text-foreground"
                        }`}
                      >
                        الكل
                      </button>
                      {generalImgs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPreviewUnitId("general")}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                            previewUnitId === "general"
                              ? "bg-primary text-white"
                              : "bg-white border border-border text-text-muted hover:text-foreground"
                          }`}
                        >
                          عام ({generalImgs.length})
                        </button>
                      )}
                      {selectedProduct.units.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => setPreviewUnitId(u.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                            previewUnitId === u.id
                              ? "bg-primary text-white"
                              : "bg-white border border-border text-text-muted hover:text-foreground"
                          }`}
                        >
                          {u.name} ({u.images.length || (u.imageUrl ? 1 : 0)})
                        </button>
                      ))}
                    </div>

                    {activeUnit && (
                      <div className="flex items-center justify-between text-[11px] bg-white px-2.5 py-1.5 rounded-xl border border-border">
                        <span className="font-bold text-foreground">
                          سعر {activeUnit.name}: {formatArNumber(activeUnit.salePriceRetail, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                        </span>
                        <span className="text-text-muted">
                          المتاح: {formatArNumber(activeUnit.availableStock ?? 0)} {activeUnit.name}
                        </span>
                      </div>
                    )}

                    {visibleImgs.length > 0 ? (
                      <div className="grid grid-cols-3 gap-2">
                        {visibleImgs.map((img, i) => {
                          const src = resolveMediaPreviewUrl(img.thumbnail_url || img.url) || img.url;
                          return (
                            <div
                              key={`${img.url}-${i}`}
                              className="relative aspect-square rounded-xl overflow-hidden border border-border bg-white"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={src} alt={img.label} className="w-full h-full object-cover" />
                              <span className="absolute bottom-1 right-1 bg-black/65 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                                {img.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="py-4 text-center text-[11px] text-text-muted bg-white rounded-xl border border-dashed border-border">
                        لا توجد صور مضافة لهذا الاختيار بعد
                      </div>
                    )}
                  </div>
                );
              })()}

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
                  <span className="text-[10px] text-text-muted block">رمز الصنف:</span>
                  <span className="font-mono font-bold text-foreground">{selectedProduct.sku}</span>
                </div>
                <div>
                  <span className="text-[10px] text-text-muted block">الباركود الرئيسي:</span>
                  <span className="font-mono text-foreground">{selectedProduct.barcode || "—"}</span>
                </div>
              </div>

              {/* Pricing Overview */}
              <div className="bg-[#ECFDF5]/60 border border-[#BBF7D0] p-3.5 rounded-2xl space-y-2">
                <span className="text-xs font-bold text-[#052E1C] block">هيكل التسعير:</span>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-white p-2 rounded-xl border border-[#DCFCE7]">
                    <span className="text-[10px] text-text-muted block">تكلفة</span>
                    <span className="font-bold text-foreground">{formatArNumber(selectedProduct.costPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</span>
                  </div>
                  <div className="bg-white p-2 rounded-xl border border-[#DCFCE7]">
                    <span className="text-[10px] text-text-muted block">قطاعي</span>
                    <span className="font-black text-primary">{formatArNumber(selectedProduct.retailPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</span>
                  </div>
                  <div className="bg-white p-2 rounded-xl border border-[#DCFCE7]">
                    <span className="text-[10px] text-text-muted block">جملة</span>
                    <span className="font-bold text-foreground">{formatArNumber(selectedProduct.wholesalePrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}</span>
                  </div>
                </div>
              </div>

              {/* Activity Log */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-foreground flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-text-muted" /> سجل النشاط:
                </span>
                <div className="bg-gray-50 p-3 rounded-2xl border border-border text-[11px] space-y-2">
                  <div className="flex justify-between text-text-muted">
                    <span>تاريخ الإنشاء:</span>
                    <span className="font-mono">{selectedProduct.createdAt || "—"}</span>
                  </div>
                  <div className="flex justify-between text-text-muted">
                    <span>آخر تعديل على البيانات:</span>
                    <span className="font-mono">{selectedProduct.updatedAt || "—"}</span>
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
      <GlobalCatalogImportModal
        open={catalogImportModalOpen}
        onClose={() => setCatalogImportModalOpen(false)}
        mode="bulk_import"
        onBulkImported={(result) => {
          if (result.imported_count > 0) {
            fetchProducts();
            setActionBanner({
              type: "success",
              text: `تم استيراد ${result.imported_count} صنف من الكتالوج المعتمد إلى متجرك بنجاح.`,
            });
          }
        }}
      />
      {bulkPriceFamily && (
        <BulkPriceByAttributeModal
          open={true}
          family={bulkPriceFamily}
          onClose={() => setBulkPriceFamily(null)}
          onUpdated={() => {
            setActionBanner({
              type: "success",
              text: `تم تحديث أسعار عائلة "${bulkPriceFamily.name}" بنجاح.`,
            });
            fetchProducts();
          }}
        />
      )}
    </div>
  );
}
