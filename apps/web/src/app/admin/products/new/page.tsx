"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Package,
  Layers,
  Coins,
  Truck,
  Globe,
  Calendar,
  Plus,
  Trash2,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Boxes,
  Loader2,
  BookCheck,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { useStoreCurrency, formatArNumber } from "@/lib/store-currency";
import ProductImageGalleryUploader from "@/components/ProductImageGalleryUploader";
import GlobalCatalogImportModal from "@/components/GlobalCatalogImportModal";
import BrandCombobox, { type BrandOption } from "@/components/products/BrandCombobox";
import UnitBarcodesControl, { type UnitBarcodeItem } from "@/components/products/UnitBarcodesControl";
import ProductFamilyWizard from "@/components/products/ProductFamilyWizard";
import DecimalInput from "@/components/products/DecimalInput";
import UnitPricingMatrix, { roundMoney } from "@/components/products/UnitPricingMatrix";
import type { GlobalCatalogProduct } from "@/lib/global-catalog-api";
import type { UploadedGalleryImage } from "@/lib/image-compression";

interface ProductUnit {
  id: string;
  name: string;
  type: "base" | "large";
  parentUnit: string;
  factor: number;
  barcode: string;
  barcodes: UnitBarcodeItem[];
  isDefaultSale: boolean;
  isDefaultPurchase: boolean;
  showInStore: boolean;
  costPrice: number;
  salePriceRetail: number;
  salePriceSemiWholesale: number;
  salePriceWholesale: number;
  minSalePrice: number;
  images: UploadedGalleryImage[];
}

interface ApiCategory {
  id: number;
  name: string;
  parent_id?: number | null;
}

function emptyBaseUnit(): ProductUnit {
  return {
    id: "u1",
    name: "قطعة",
    type: "base",
    parentUnit: "مرجعية أساسية",
    factor: 1,
    barcode: "",
    barcodes: [],
    isDefaultSale: true,
    isDefaultPurchase: true,
    showInStore: true,
    costPrice: 0,
    salePriceRetail: 0,
    salePriceSemiWholesale: 0,
    salePriceWholesale: 0,
    minSalePrice: 0,
    images: [],
  };
}

export default function NewProductPage() {
  const router = useRouter();
  const { symbol, vatRate, vatMode } = useStoreCurrency();
  const [creationMode, setCreationMode] = useState<"standard" | "family">("standard");
  const [activeTab, setActiveTab] = useState<"basic" | "units" | "pricing" | "suppliers" | "store">("basic");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [globalCatalogProductId, setGlobalCatalogProductId] = useState<number | null>(null);
  const [importedCatalogTitle, setImportedCatalogTitle] = useState<string>("");

  const [apiCategories, setApiCategories] = useState<ApiCategory[]>([]);
  const [categoryId, setCategoryId] = useState<string>("");

  // Basic Info State
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState("");
  const [subCategory, setSubCategory] = useState("");
  const [brandId, setBrandId] = useState<number | null>(null);
  const [brand, setBrand] = useState("");
  const [productType, setProductType] = useState<"standard" | "weighted" | "expiry" | "weighted_expiry" | "service">("standard");
  const [initialStock, setInitialStock] = useState(0);
  const [minStockLimit, setMinStockLimit] = useState(0);
  const [reorderPoint, setReorderPoint] = useState(0);
  const [reorderQuantity, setReorderQuantity] = useState(0);
  const [status, setStatus] = useState<"active" | "inactive" | "archived">("active");
  const [productImages, setProductImages] = useState<UploadedGalleryImage[]>([]);
  const [isTaxable, setIsTaxable] = useState(true);
  const [autoCalcPrices, setAutoCalcPrices] = useState(true);

  // Expiry / Batch
  const [batchNumber, setBatchNumber] = useState("");
  const [productionDate, setProductionDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");

  // Multi-Units State
  const [units, setUnits] = useState<ProductUnit[]>([emptyBaseUnit()]);

  // Suppliers State
  const [suppliers, setSuppliers] = useState<
    Array<{ name: string; isPreferred: boolean; lastPrice: number; deliveryDays: number }>
  >([]);

  // Storefront State
  const [showInStore, setShowInStore] = useState(true);
  const [allowOnlineOrder, setAllowOnlineOrder] = useState(true);
  const [shortDesc, setShortDesc] = useState("");
  const [slug, setSlug] = useState("");

  useEffect(() => {
    let active = true;
    authFetch("/api/product-categories")
      .then((res) => res.json())
      .then((json) => {
        if (!active) return;
        const rows = Array.isArray(json?.data) ? (json.data as ApiCategory[]) : [];
        setApiCategories(rows);
      })
      .catch(() => {
        if (active) setApiCategories([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const topCategories = apiCategories.filter((c) => !c.parent_id);
  const subCategories = categoryId
    ? apiCategories.filter((c) => String(c.parent_id ?? "") === categoryId)
    : [];

  const handleAddUnit = (presetName = "كرتونة", presetFactor = 12) => {
    const newId = `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const baseUnit = units.find((u) => u.type === "base") ?? units[0];
    const baseUnitName = baseUnit?.name || "قطعة";
    setUnits([
      ...units,
      {
        id: newId,
        name: presetName,
        type: "large",
        parentUnit: baseUnitName,
        factor: presetFactor,
        barcode: "",
        barcodes: [],
        isDefaultSale: false,
        isDefaultPurchase: false,
        showInStore: true,
        costPrice: roundMoney((baseUnit?.costPrice || 0) * presetFactor),
        salePriceRetail: roundMoney((baseUnit?.salePriceRetail || 0) * presetFactor),
        salePriceSemiWholesale: roundMoney((baseUnit?.salePriceSemiWholesale || 0) * presetFactor),
        salePriceWholesale: roundMoney((baseUnit?.salePriceWholesale || 0) * presetFactor),
        minSalePrice: roundMoney((baseUnit?.minSalePrice || 0) * presetFactor),
        images: [],
      },
    ]);
  };

  const handleRemoveUnit = (id: string) => {
    if (units.length <= 1) return;
    setUnits(units.filter((u) => u.id !== id));
  };

  const handleApplyCatalogProduct = (item: GlobalCatalogProduct) => {
    setGlobalCatalogProductId(item.id);
    setImportedCatalogTitle(item.name);
    setNameAr(item.name || "");
    setNameEn(item.name_en || "");
    setBrandId(null);
    setBrand(item.brand || "");
    setShortDesc(item.description || "");
    setProductType(item.is_scale_item ? "weighted" : "standard");
    setInitialStock(0);

    if (item.category_name) {
      setCategory(item.category_name);
      const matchedCat = apiCategories.find(
        (c) => c.name.trim().toLowerCase() === item.category_name!.trim().toLowerCase()
      );
      if (matchedCat) {
        setCategoryId(String(matchedCat.id));
      } else {
        setCategoryId("");
      }
    }

    const mappedImages: UploadedGalleryImage[] = (item.images_json || []).map((img, idx) => ({
      disk: img.disk,
      path: img.path ?? null,
      thumbnail_path: img.thumbnail_path ?? null,
      url: img.url,
      thumbnail_url: img.thumbnail_url || img.url,
      alt_text: img.alt_text || item.name,
      mime_type: img.mime_type ?? null,
      size_bytes: img.size_bytes ?? null,
      is_primary: Boolean(img.is_primary ?? idx === 0),
      sort_order: idx,
    }));
    setProductImages(mappedImages);

    const catalogUnits = Array.isArray(item.units_json) && item.units_json.length > 0
      ? item.units_json
      : [
          {
            name: item.unit || "قطعة",
            unit_type: "base" as const,
            parent_unit_name: null,
            factor: 1,
            barcode: item.barcode || "",
            is_default_sale: true,
            is_default_purchase: true,
            show_in_store: true,
            suggested_selling_price: item.suggested_retail_price ?? 0,
            images: [],
          },
        ];

    setUnits(
      catalogUnits.map((u, idx) => ({
        id: `cat_u_${idx}_${Date.now()}`,
        name: u.name || (idx === 0 ? "قطعة" : `وحدة ${idx + 1}`),
        type: u.unit_type === "large" ? "large" : "base",
        parentUnit: u.parent_unit_name || (idx === 0 ? "مرجعية أساسية" : (catalogUnits[0]?.name || "قطعة")),
        factor: u.unit_type === "base" ? 1 : Math.max(0.0001, Number(u.factor) || 1),
        barcode: u.barcode || "",
        barcodes: u.barcode
          ? [
              {
                barcode: u.barcode,
                type: u.unit_type === "large" ? "carton" : "manufacturer",
                is_primary: true,
              },
            ]
          : [],
        isDefaultSale: Boolean(u.is_default_sale ?? idx === 0),
        isDefaultPurchase: Boolean(u.is_default_purchase ?? idx === 0),
        showInStore: u.show_in_store !== false,
        costPrice: 0,
        salePriceRetail: Number(u.suggested_selling_price ?? (idx === 0 ? item.suggested_retail_price ?? 0 : 0)) || 0,
        salePriceSemiWholesale: 0,
        salePriceWholesale: 0,
        minSalePrice: 0,
        images: (u.images || []).map((img, imgIdx) => ({
          disk: img.disk,
          path: img.path ?? null,
          thumbnail_path: img.thumbnail_path ?? null,
          url: img.url,
          thumbnail_url: img.thumbnail_url || img.url,
          alt_text: img.alt_text || `${item.name} ${u.name}`,
          is_primary: Boolean(img.is_primary ?? imgIdx === 0),
          sort_order: imgIdx,
        })),
      }))
    );

    setCatalogModalOpen(false);
    setSuccessMsg(
      `تمت تعبئة بيانات "${item.name}" وصوره من الكتالوج المعتمد — راجع السعر والرصيد ثم اضغط حفظ.`
    );
    setErrorMsg("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    const trimmedName = nameAr.trim();
    if (!trimmedName) {
      setErrorMsg("يرجى إدخال اسم الصنف بالعربية قبل الحفظ.");
      setActiveTab("basic");
      return;
    }

    const saleUnit =
      units.find((unit) => unit.isDefaultSale) ??
      units.find((unit) => unit.type === "base") ??
      units[0];
    const salePrice = Number(saleUnit?.salePriceRetail) || 0;
    const costPrice = Number(saleUnit?.costPrice) || 0;

    for (const u of units) {
      const prices = [
        Number(u.costPrice) || 0,
        Number(u.salePriceRetail) || 0,
        Number(u.salePriceSemiWholesale) || 0,
        Number(u.salePriceWholesale) || 0,
        Number(u.minSalePrice) || 0,
      ];
      if (prices.some((p) => p < 0)) {
        setErrorMsg(`أسعار الوحدة "${u.name || "وحدة"}" يجب أن تكون أرقامًا موجبة.`);
        setActiveTab("pricing");
        return;
      }
      if (
        Number(u.minSalePrice) > 0 &&
        Number(u.salePriceRetail) > 0 &&
        Number(u.minSalePrice) > Number(u.salePriceRetail)
      ) {
        setErrorMsg(`أقل سعر مسموح للوحدة "${u.name || "وحدة"}" لا يمكن أن يكون أكبر من سعر البيع القطاعي.`);
        setActiveTab("pricing");
        return;
      }
    }

    const primaryProductImg = productImages.find((img) => img.is_primary) ?? productImages[0];
    const primarySaleUnitImg =
      saleUnit?.images.find((img) => img.is_primary) ?? saleUnit?.images[0];
    const fallbackImgUrl = primaryProductImg?.url ?? primarySaleUnitImg?.url ?? null;

    setIsSubmitting(true);
    try {
      const selectedCatObj = apiCategories.find((c) => String(c.id) === categoryId);
      const resolvedCategoryName = selectedCatObj?.name || category.trim() || undefined;
      const payload = {
        name: trimmedName,
        name_en: nameEn.trim() || undefined,
        global_catalog_product_id: globalCatalogProductId ?? undefined,
        sku: sku.trim() || undefined,
        barcode: saleUnit?.barcode?.trim() || undefined,
        category_id: categoryId ? Number(categoryId) : undefined,
        category: resolvedCategoryName,
        sub_category: subCategory.trim() || undefined,
        brand_id: brandId ?? undefined,
        brand: brand.trim() || undefined,
        product_type: productType,
        description: shortDesc.trim() || undefined,
        price: salePrice,
        selling_price: salePrice,
        purchase_price: costPrice,
        wholesale_price: Number(saleUnit?.salePriceWholesale) || undefined,
        half_wholesale_price: Number(saleUnit?.salePriceSemiWholesale) || undefined,
        min_price: Number(saleUnit?.minSalePrice) || undefined,
        stock_quantity: Number(initialStock) || 0,
        min_stock_level: Number(minStockLimit) || 0,
        reorder_point: Number(reorderPoint) || 0,
        reorder_quantity: Number(reorderQuantity) || 0,
        unit: saleUnit?.name?.trim() || "قطعة",
        expiry_date: expiryDate || undefined,
        is_scale_item: productType === "weighted" || productType === "weighted_expiry",
        show_in_store: showInStore,
        allow_online_order: allowOnlineOrder,
        is_active: status === "active",
        is_taxable: isTaxable,
        image: fallbackImgUrl,
        image_url: fallbackImgUrl,
        images: productImages.map((img, idx) => ({
          ...img,
          sort_order: idx,
        })),
        units: units.map((u, idx) => {
          const primaryCode = u.barcode.trim();
          const defaultType: UnitBarcodeItem["type"] = u.type === "large" ? "carton" : "manufacturer";
          const normalizedBarcodes = u.barcodes
            .filter((b) => b.barcode.trim() !== "")
            .map((b) => ({
              barcode: b.barcode.trim(),
              type: b.type || defaultType,
              is_primary: Boolean(b.is_primary),
            }));
          if (primaryCode && !normalizedBarcodes.some((b) => b.barcode === primaryCode)) {
            normalizedBarcodes.unshift({
              barcode: primaryCode,
              type: defaultType,
              is_primary: true,
            });
          }
          if (normalizedBarcodes.length > 0 && !normalizedBarcodes.some((b) => b.is_primary)) {
            normalizedBarcodes[0].is_primary = true;
          }
          return {
            name: u.name.trim() || (idx === 0 ? "قطعة" : `وحدة ${idx + 1}`),
            unit_type: u.type === "base" ? "base" : "large",
            parent_unit_name: u.type === "base" ? null : (units[0]?.name || "قطعة"),
            factor: u.type === "base" ? 1 : Math.max(0.0001, Number(u.factor) || 1),
            barcode: primaryCode || null,
            barcodes: normalizedBarcodes,
            is_default_sale: u.isDefaultSale,
            is_default_purchase: u.isDefaultPurchase,
            show_in_store: u.showInStore,
            purchase_price: Number(u.costPrice) || 0,
            selling_price: Number(u.salePriceRetail) || 0,
            half_wholesale_price: Number(u.salePriceSemiWholesale) || null,
            wholesale_price: Number(u.salePriceWholesale) || null,
            min_price: Number(u.minSalePrice) || null,
            sort_order: idx,
            images: u.images.map((img, imgIdx) => ({
              ...img,
              sort_order: imgIdx,
            })),
          };
        }),
      };

      const res = await authFetch("/api/products", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || data?.status === "error") {
        const validation =
          data?.errors && typeof data.errors === "object"
            ? Object.values(data.errors as Record<string, string[]>).flat().join(" — ")
            : "";
        throw new Error(validation || data?.message || "تعذر حفظ الصنف. تحقق من الاتصال وحاول مرة أخرى.");
      }

      setSuccessMsg("تم حفظ الصنف بنجاح.");
      router.push("/admin/products");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر حفظ الصنف.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-[#0e261d] p-5 rounded-2xl border border-border dark:border-emerald-900/40 shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/products"
            aria-label="العودة إلى قائمة الأصناف"
            className="p-2 bg-gray-100 hover:bg-gray-200 text-text-muted hover:text-foreground rounded-xl transition-colors dark:bg-[#133327] dark:text-slate-200 dark:hover:bg-[#164233]"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div>
            <h2 className="text-xl font-black text-foreground dark:text-white flex items-center gap-2">
              {creationMode === "family"
                ? "إضافة عائلة منتجات بخيارات متعددة"
                : "إضافة صنف جديد إلى النظام"}
            </h2>
            <p className="text-xs text-text-muted dark:text-slate-300 mt-0.5">
              {creationMode === "family"
                ? "أنشئ عائلة (أطعم × أحجام) بأسعار ووحدات وباركود لكل صنف دفعة واحدة"
                : "تعريف الصنف، الوحدات والباركود، مصفوفة الأسعار والضرائب، وحدود المخزون"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {creationMode === "standard" && (
            <button
              type="button"
              onClick={() => setCatalogModalOpen(true)}
              className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-[#0F4C3A] px-4 py-2.5 rounded-xl text-xs font-black hover:bg-emerald-100 transition-colors dark:bg-[#133327] dark:border-emerald-800 dark:text-[#22C55E]"
            >
              <BookCheck className="w-4 h-4" />
              <span>استيراد من الكتالوج المعتمد</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher */}
      <div
        role="tablist"
        data-tour="products-new-mode-switcher"
        aria-label="نوع إضافة المنتج"
        className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-white dark:bg-[#0e261d] p-1.5 rounded-xl border border-border dark:border-emerald-900/40 shadow-sm"
      >
        <button
          type="button"
          role="tab"
          aria-selected={creationMode === "standard"}
          onClick={() => setCreationMode("standard")}
          className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-[#22C55E] ${
            creationMode === "standard"
              ? "bg-[#0F4C3A] text-white shadow-sm"
              : "bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-[#081b14]/60 dark:text-slate-200 dark:hover:bg-[#133327]"
          }`}
        >
          <Package className="w-4 h-4" />
          <span>منتج مخزني قياسي</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={creationMode === "family"}
          onClick={() => setCreationMode("family")}
          className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-[#22C55E] ${
            creationMode === "family"
              ? "bg-[#0F4C3A] text-white shadow-sm"
              : "bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-[#081b14]/60 dark:text-slate-200 dark:hover:bg-[#133327]"
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>منتج بعائلة / خيارات (أطعم، أحجام)</span>
        </button>
      </div>

      {creationMode === "family" ? (
        <ProductFamilyWizard
          categories={apiCategories}
          onCancel={() => router.push("/admin/products")}
          onCreated={() => router.push("/admin/products")}
        />
      ) : (
        <>

      {globalCatalogProductId && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs font-bold text-[#0F4C3A] flex items-center justify-between gap-2 dark:border-emerald-800 dark:bg-[#133327] dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <BookCheck className="w-4 h-4 text-emerald-700 dark:text-[#22C55E] shrink-0" />
            <span>
              مرتبط بصنف معتمد من الكتالوج العام: <strong>{importedCatalogTitle}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCatalogModalOpen(true)}
            className="underline text-[11px] font-black hover:text-emerald-900 dark:hover:text-white"
          >
            اختيار صنف آخر
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          {successMsg}
        </div>
      )}

      {/* Tabs Navigation */}
      <div
        role="tablist"
        aria-label="أقسام بيانات الصنف"
        className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-[#0e261d] p-1.5 rounded-2xl border border-border dark:border-emerald-900/40 shadow-sm"
      >
        {[
          { id: "basic", name: "1. البيانات الأساسية", icon: Package },
          { id: "units", name: "2. الوحدات والباركود", icon: Layers, badge: formatArNumber(units.length) },
          { id: "pricing", name: "3. الأسعار والضرائب", icon: Coins },
          { id: "suppliers", name: "4. المخزون والموردون", icon: Truck },
          { id: "store", name: "5. المتجر الإلكتروني", icon: Globe },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                isActive
                  ? "bg-[#0F4C3A] text-white shadow-sm"
                  : "text-text-muted hover:bg-gray-100 hover:text-foreground dark:text-slate-300 dark:hover:bg-[#133327] dark:hover:text-white"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.name}</span>
              {tab.badge && (
                <span
                  className={`text-[10px] min-w-[18px] px-1.5 py-0.5 rounded-full font-bold tabular-nums text-center ${
                    isActive ? "bg-white/20 text-white" : "bg-gray-200 text-text-muted dark:bg-[#081b14] dark:text-slate-300"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: BASIC INFO & TYPE */}
      {activeTab === "basic" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-border shadow-sm p-6 space-y-5">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
              <Package className="w-4 h-4 text-primary" /> تفاصيل وهوية الصنف
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">اسم الصنف الكامل (عربي) *</label>
                <input
                  type="text"
                  required
                  placeholder="أدخل اسم الصنف"
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold outline-none focus:border-primary text-foreground"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">اسم الصنف بالإنجليزية (اختياري)</label>
                <input
                  type="text"
                  placeholder="الاسم الإنجليزي للصنف"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold outline-none focus:border-primary text-foreground"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">رمز الصنف (اختياري)</label>
                <input
                  type="text"
                  placeholder="يُولّد تلقائياً عند الحفظ"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-mono font-bold outline-none focus:border-primary text-foreground"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-foreground">القسم الرئيسي</label>
                  <Link href="/admin/products/categories" className="text-[11px] font-bold text-primary hover:underline">
                    إدارة الأقسام
                  </Link>
                </div>
                <select
                  value={categoryId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setCategoryId(nextId);
                    const matched = apiCategories.find((c) => String(c.id) === nextId);
                    setCategory(matched?.name ?? "");
                    setSubCategory("");
                  }}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold outline-none focus:border-primary text-foreground"
                >
                  <option value="">غير مصنف</option>
                  {(topCategories.length > 0 ? topCategories : apiCategories).map((cat) => (
                    <option key={cat.id} value={String(cat.id)}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">القسم الفرعي</label>
                <select
                  value={subCategory}
                  onChange={(e) => setSubCategory(e.target.value)}
                  disabled={subCategories.length === 0}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold outline-none focus:border-primary text-foreground disabled:opacity-60"
                >
                  <option value="">{subCategories.length === 0 ? "لا توجد أقسام فرعية" : "اختر القسم الفرعي"}</option>
                  {subCategories.map((sub) => (
                    <option key={sub.id} value={sub.name}>
                      {sub.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-foreground">العلامة التجارية</label>
                  <Link href="/admin/products/brands" className="text-[11px] font-bold text-primary hover:underline">
                    إدارة الشركات
                  </Link>
                </div>
                <BrandCombobox
                  value={brandId}
                  brandName={brand}
                  onChange={(nextId: number | null, selected: BrandOption | null) => {
                    setBrandId(nextId);
                    setBrand(selected?.name ?? "");
                  }}
                  placeholder="ابحث أو أضف علامة تجارية..."
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">حالة الصنف</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as typeof status)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold outline-none focus:border-primary text-foreground"
                >
                  <option value="active">نشط ومتاح للبيع والشراء</option>
                  <option value="inactive">موقوف مؤقتاً</option>
                  <option value="archived">مؤرشف</option>
                </select>
              </div>
            </div>

            <div className="pt-2">
              <ProductImageGalleryUploader
                title="معرض الصور العام للمنتج"
                subtitle="الصورة الرئيسية تُعرض كصورة افتراضية في الكتالوج والمتجر إذا لم تُخصص صورة للوحدة"
                images={productImages}
                onChange={setProductImages}
                maxImages={10}
                defaultSearchQuery={nameAr.trim() || nameEn.trim()}
                searchBarcode={units.find((u) => u.isDefaultSale)?.barcode || units[0]?.barcode || ""}
              />
            </div>
          </div>

          {/* Product Type Selector (Right Col) */}
          <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-4">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
              <Boxes className="w-4 h-4 text-primary" /> نوع وطبيعة الصنف
            </h3>

            <div className="space-y-2.5">
              {[
                { id: "standard", title: "منتج مخزني قياسي", desc: "يدعم الجرد والوحدات والباركود" },
                { id: "weighted", title: "منتج موزون (ميزان)", desc: "يدعم الكيلو والجرام وكسور الوزن" },
                { id: "expiry", title: "منتج ذو تاريخ صلاحية", desc: "يدعم أرقام التشغيلات ومتابعة الصلاحية" },
                { id: "weighted_expiry", title: "موزون مع صلاحية", desc: "منتجات طازجة بالميزان وتاريخ صلاحية" },
                { id: "service", title: "خدمة غير مخزنية", desc: "خدمة أو رسوم بدون رصيد مخزني" },
              ].map((t) => (
                <div
                  key={t.id}
                  onClick={() => setProductType(t.id as typeof productType)}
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
                      onChange={() => setProductType(t.id as typeof productType)}
                      className="w-4 h-4 text-primary"
                    />
                  </div>
                  <p className="text-[11px] text-text-muted mt-1">{t.desc}</p>
                </div>
              ))}
            </div>

            {(productType === "expiry" || productType === "weighted_expiry") && (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3 mt-4 animate-in fade-in duration-200">
                <span className="text-xs font-bold text-amber-800 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> بيانات التشغيلة والصلاحية:
                </span>
                <div>
                  <label className="text-[11px] text-text-muted block">رقم التشغيلة</label>
                  <input
                    type="text"
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    className="w-full bg-white border border-border rounded-lg p-2 text-xs font-mono font-bold"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-text-muted block">تاريخ الإنتاج</label>
                    <input
                      type="date"
                      value={productionDate}
                      onChange={(e) => setProductionDate(e.target.value)}
                      className="w-full bg-white border border-border rounded-lg p-1.5 text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-text-muted block">تاريخ الانتهاء</label>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="w-full bg-white border border-border rounded-lg p-1.5 text-[11px]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SMART MULTI-UNITS SYSTEM */}
      {activeTab === "units" && (
        <div className="space-y-6">
          <div className="bg-[#ECFDF5] border border-[#BBF7D0] rounded-2xl p-4 flex items-start gap-3">
            <div className="p-2 bg-primary text-white rounded-xl">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-[#052E1C]">
                نظام الوحدات المتعددة والصور المنفصلة لكل وحدة
              </h4>
              <p className="text-[11px] text-[#0F4C3A] mt-1 leading-relaxed">
                يتم احتساب رصيد المخزون دائماً بالوحدة الأساسية الصغرى. عند البيع أو الشراء بوحدة أكبر (مثل الكرتونة أو العلبة) يقوم النظام بالتحويل التلقائي وفق معامل التحويل المحدد، مع عرض صور وأسعار وباركود كل وحدة بشكل مستقل في الكاشير والمتجر.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
              <div>
                <h3 className="text-sm font-bold text-foreground">شجرة وحدات الصنف والتحويلات</h3>
                <p className="text-xs text-text-muted">أضف الوحدات الكبرى (علبة، كرتونة، باكت) وحدد معامل التحويل والباركود المستقل</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleAddUnit("علبة", 6)}
                  className="flex items-center gap-1 bg-gray-100 hover:bg-gray-200 text-foreground px-3 py-2 rounded-xl text-xs font-bold transition-all"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ علبة</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddUnit("كرتونة", 12)}
                  className="flex items-center gap-1.5 bg-primary/10 hover:bg-primary/20 text-primary px-3.5 py-2 rounded-xl text-xs font-bold transition-all"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة وحدة كبرى (كرتونة)</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-gray-50 text-text-muted font-bold border-y border-border">
                  <tr>
                    <th className="py-3 px-3">اسم الوحدة</th>
                    <th className="py-3 px-3">نوع الوحدة</th>
                    <th className="py-3 px-3">معامل التحويل للأساسية</th>
                    <th className="py-3 px-3">باركود الوحدة المستقل</th>
                    <th className="py-3 px-3 text-center">افتراضي للبيع</th>
                    <th className="py-3 px-3 text-center">افتراضي للشراء</th>
                    <th className="py-3 px-3 text-center">عرض بالمتجر</th>
                    <th className="py-3 px-3 text-center">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-medium">
                  {units.map((unit) => (
                    <tr key={unit.id} className="hover:bg-gray-50/80">
                      <td className="py-3 px-3">
                        <input
                          type="text"
                          value={unit.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setUnits(units.map((u) => (u.id === unit.id ? { ...u, name: val } : u)));
                          }}
                          className="bg-gray-50 border border-border rounded-lg p-1.5 text-xs font-bold w-24 text-foreground"
                        />
                      </td>
                      <td className="py-3 px-3">
                        {unit.type === "base" ? (
                          <span className="px-2 py-0.5 rounded-md bg-[#ECFDF5] text-[#0A3A2C] font-bold text-[10px] border border-[#BBF7D0]">
                            الوحدة الصغرى الأساسية
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold text-[10px] border border-blue-200">
                            وحدة كبرى
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {unit.type === "base" ? (
                          <span className="font-bold text-text-muted dark:text-slate-400">1 (المرجع)</span>
                        ) : (
                          <div className="flex items-center gap-1.5 whitespace-nowrap">
                            <span>1 {unit.name} =</span>
                            <DecimalInput
                              value={unit.factor}
                              min={0.0001}
                              placeholder="1"
                              aria-label={`معامل تحويل ${unit.name}`}
                              onChange={(nextFactor) => {
                                const val = nextFactor > 0 ? nextFactor : 1;
                                setUnits((prev) => {
                                  const base = prev.find((u) => u.type === "base") ?? prev[0];
                                  return prev.map((u) => {
                                    if (u.id !== unit.id) return u;
                                    if (!autoCalcPrices || !base) return { ...u, factor: val };
                                    return {
                                      ...u,
                                      factor: val,
                                      costPrice: base.costPrice > 0 ? roundMoney(base.costPrice * val) : u.costPrice,
                                      salePriceRetail: base.salePriceRetail > 0 ? roundMoney(base.salePriceRetail * val) : u.salePriceRetail,
                                      salePriceSemiWholesale: base.salePriceSemiWholesale > 0 ? roundMoney(base.salePriceSemiWholesale * val) : u.salePriceSemiWholesale,
                                      salePriceWholesale: base.salePriceWholesale > 0 ? roundMoney(base.salePriceWholesale * val) : u.salePriceWholesale,
                                      minSalePrice: base.minSalePrice > 0 ? roundMoney(base.minSalePrice * val) : u.minSalePrice,
                                    };
                                  });
                                });
                              }}
                              className="bg-gray-50 border border-border rounded-lg px-2 py-1 text-xs font-bold w-20 text-center tabular-nums text-foreground outline-none focus:border-primary dark:bg-[#081b14] dark:border-emerald-900/50 dark:text-white"
                            />
                            <span>{units.find((u) => u.type === "base")?.name || "قطعة"}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 min-w-[220px]">
                        <UnitBarcodesControl
                          primaryBarcode={unit.barcode}
                          onPrimaryChange={(val) => {
                            setUnits((prev) =>
                              prev.map((u) => (u.id === unit.id ? { ...u, barcode: val } : u))
                            );
                          }}
                          barcodes={unit.barcodes}
                          onBarcodesChange={(nextBarcodes) => {
                            setUnits((prev) =>
                              prev.map((u) =>
                                u.id === unit.id ? { ...u, barcodes: nextBarcodes } : u
                              )
                            );
                          }}
                          defaultType={unit.type === "large" ? "carton" : "manufacturer"}
                          placeholder={unit.type === "large" ? "باركود الكرتونة" : "باركود الوحدة"}
                        />
                      </td>
                      <td className="py-3 px-3 text-center">
                        <input
                          type="radio"
                          name="defaultSale"
                          checked={unit.isDefaultSale}
                          onChange={() => {
                            setUnits(units.map((u) => ({ ...u, isDefaultSale: u.id === unit.id })));
                          }}
                          className="w-4 h-4 text-primary"
                        />
                      </td>
                      <td className="py-3 px-3 text-center">
                        <input
                          type="radio"
                          name="defaultPurchase"
                          checked={unit.isDefaultPurchase}
                          onChange={() => {
                            setUnits(units.map((u) => ({ ...u, isDefaultPurchase: u.id === unit.id })));
                          }}
                          className="w-4 h-4 text-primary"
                        />
                      </td>
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={unit.showInStore}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setUnits(units.map((u) => (u.id === unit.id ? { ...u, showInStore: checked } : u)));
                          }}
                          className="w-4 h-4 rounded text-primary"
                        />
                      </td>
                      <td className="py-3 px-3 text-center">
                        {unit.type !== "base" && (
                          <button
                            type="button"
                            onClick={() => handleRemoveUnit(unit.id)}
                            className="p-1.5 text-text-muted hover:text-danger hover:bg-red-50 rounded-lg"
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

            <div className="p-4 bg-gray-50 rounded-xl border border-border text-xs flex items-center justify-between">
              <span className="text-text-muted">معادلة الوحدات المسجلة:</span>
              <span className="font-bold text-foreground font-mono">
                {units.length <= 1
                  ? `الوحدة الأساسية: 1 ${units[0]?.name || "قطعة"}`
                  : units
                      .map((u, i) => (i === 0 ? `1 ${u.name}` : `1 ${u.name} = ${formatArNumber(u.factor)} ${units[0]?.name || "قطعة"}`))
                      .join(" • ")}
              </span>
            </div>
          </div>

          {/* Per-unit Image Galleries */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-foreground">صور منفصلة لكل وحدة (قطعة / كرتونة / ...)</h3>
                <p className="text-xs text-text-muted">
                  ارفع صوراً خاصة لكل وحدة على حدة لتظهر مباشرة في الكاشير والمتجر الإلكتروني عند اختيار الوحدة
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {units.map((unit) => (
                <ProductImageGalleryUploader
                  key={`gallery-${unit.id}`}
                  compact
                  title={`صور وحدة: ${unit.name || "وحدة"}`}
                  subtitle={
                    unit.type === "base"
                      ? "الصور الخاصة بالوحدة الأساسية (قطعة / فردي)"
                      : `1 ${unit.name} = ${formatArNumber(unit.factor)} ${units[0]?.name || "قطعة"}`
                  }
                  badgeLabel={unit.type === "base" ? "أساسية" : "وحدة كبرى"}
                  images={unit.images}
                  onChange={(nextImages) => {
                    setUnits((prev) =>
                      prev.map((u) => (u.id === unit.id ? { ...u, images: nextImages } : u))
                    );
                  }}
                  maxImages={8}
                  defaultSearchQuery={nameAr.trim() || nameEn.trim()}
                  unitName={unit.name}
                  searchBarcode={unit.barcode}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PRICING MATRIX & TAXES */}
      {activeTab === "pricing" && (
        <UnitPricingMatrix
          units={units}
          symbol={symbol}
          vatRate={vatRate}
          vatMode={vatMode}
          isTaxable={isTaxable}
          onIsTaxableChange={setIsTaxable}
          autoCalc={autoCalcPrices}
          onAutoCalcChange={setAutoCalcPrices}
          onChangeUnitPrices={(updater) => {
            setUnits((prev) => {
              const updated = updater(prev);
              return prev.map((u, idx) => ({
                ...u,
                costPrice: updated[idx].costPrice,
                salePriceRetail: updated[idx].salePriceRetail,
                salePriceSemiWholesale: updated[idx].salePriceSemiWholesale,
                salePriceWholesale: updated[idx].salePriceWholesale,
                minSalePrice: updated[idx].minSalePrice,
              }));
            });
          }}
        />
      )}

      {/* TAB 4: SUPPLIERS & STOCK LIMITS */}
      {activeTab === "suppliers" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Stock Limits Card */}
          <div className="bg-white dark:bg-[#0e261d] rounded-2xl border border-border dark:border-emerald-900/40 shadow-sm p-6 space-y-4">
            <h3 className="text-sm font-bold text-foreground dark:text-white flex items-center gap-2 pb-2 border-b border-border dark:border-emerald-900/40">
              <Boxes className="w-4 h-4 text-[#0F4C3A] dark:text-[#22C55E]" /> حدود المخزون والتنبيهات
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1 text-foreground dark:text-slate-200">
                  الرصيد الافتتاحي ({units[0]?.name || "قطعة"})
                </label>
                <DecimalInput
                  value={initialStock}
                  min={0}
                  placeholder="0"
                  onChange={(val) => setInitialStock(val)}
                  aria-label="الرصيد الافتتاحي"
                  className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-bold tabular-nums text-foreground outline-none focus:border-primary dark:bg-[#081b14] dark:border-emerald-900/50 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1 text-foreground dark:text-slate-200">
                  الحد الأدنى للتنبيه
                </label>
                <DecimalInput
                  value={minStockLimit}
                  min={0}
                  placeholder="0"
                  onChange={(val) => setMinStockLimit(val)}
                  aria-label="الحد الأدنى للتنبيه"
                  className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-bold tabular-nums text-amber-700 outline-none focus:border-amber-500 dark:bg-[#081b14] dark:border-emerald-900/50 dark:text-amber-300"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1 text-foreground dark:text-slate-200">
                  نقطة إعادة الطلب (تنبيه مبكر)
                </label>
                <DecimalInput
                  value={reorderPoint}
                  min={0}
                  placeholder="0"
                  onChange={(val) => setReorderPoint(val)}
                  aria-label="نقطة إعادة الطلب"
                  className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-bold tabular-nums text-sky-700 outline-none focus:border-sky-500 dark:bg-[#081b14] dark:border-emerald-900/50 dark:text-sky-300"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1 text-foreground dark:text-slate-200">
                  كمية إعادة الطلب
                </label>
                <DecimalInput
                  value={reorderQuantity}
                  min={0}
                  placeholder="0"
                  onChange={(val) => setReorderQuantity(val)}
                  aria-label="كمية إعادة الطلب"
                  className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-bold tabular-nums text-[#0F4C3A] outline-none focus:border-primary dark:bg-[#081b14] dark:border-emerald-900/50 dark:text-[#22C55E]"
                />
              </div>
            </div>
          </div>

          {/* Suppliers Card */}
          <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-4">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
              <Truck className="w-4 h-4 text-primary" /> الموردين المرتبطين بالصنف
            </h3>

            <div className="space-y-3">
              {suppliers.length === 0 ? (
                <p className="text-xs text-text-muted bg-gray-50 border border-dashed border-border rounded-xl p-4">
                  لا يوجد موردون مرتبطون بهذا الصنف بعد. يمكن ربط الموردين لاحقًا من وحدة المشتريات.
                </p>
              ) : (
                suppliers.map((s, i) => (
                  <div key={i} className="flex items-center justify-between p-3 bg-gray-50 border border-border rounded-xl">
                    <div>
                      <span className="text-xs font-bold text-foreground block">{s.name}</span>
                      <span className="text-[11px] text-text-muted">
                        آخر سعر شراء: {formatArNumber(s.lastPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol} | مدة التوريد: {formatArNumber(s.deliveryDays)} أيام
                      </span>
                    </div>
                    <div>
                      {s.isPreferred ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]">
                          المورد المفضل
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSuppliers(suppliers.map((sup, idx) => ({ ...sup, isPreferred: idx === i })));
                          }}
                          className="text-[10px] text-primary hover:underline font-bold"
                        >
                          تعيين كمفضل
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: STOREFRONT */}
      {activeTab === "store" && (
        <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-5">
          <div className="pb-3 border-b border-border">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Globe className="w-4 h-4 text-primary" /> إعدادات عرض الصنف بالمتجر الإلكتروني
            </h3>
            <p className="text-xs text-text-muted">تحكم في ظهور الصنف بالمتجر الإلكتروني ووصف المنتج للعملاء</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex items-center gap-2 p-3 rounded-xl border border-border bg-gray-50 cursor-pointer text-xs font-bold">
              <input
                type="checkbox"
                checked={showInStore}
                onChange={(e) => setShowInStore(e.target.checked)}
                className="w-4 h-4 rounded text-primary"
              />
              <span>إظهار الصنف في متجر العملاء الإلكتروني</span>
            </label>

            <label className="flex items-center gap-2 p-3 rounded-xl border border-border bg-gray-50 cursor-pointer text-xs font-bold">
              <input
                type="checkbox"
                checked={allowOnlineOrder}
                onChange={(e) => setAllowOnlineOrder(e.target.checked)}
                className="w-4 h-4 rounded text-primary"
              />
              <span>متاح للشراء والتوصيل الفوري أونلاين</span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">اسم الرابط المخصص للصنف</label>
            <div className="flex items-center gap-2 bg-gray-50 border border-border rounded-xl px-3 py-2 text-xs font-mono">
              <span className="text-text-muted">/shop/</span>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="product-name"
                className="flex-1 bg-transparent outline-none font-bold text-foreground"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">وصف الصنف المختصر للمتجر</label>
            <textarea
              rows={3}
              value={shortDesc}
              onChange={(e) => setShortDesc(e.target.value)}
              className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold outline-none focus:border-primary text-foreground"
            />
          </div>
        </div>
      )}

      {/* Sticky Action Footer */}
      <div className="sticky bottom-3 z-20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border bg-white/95 backdrop-blur-md px-5 py-3.5 shadow-lg dark:border-emerald-900/50 dark:bg-[#0e261d]/95">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-bold text-text-muted dark:text-slate-300">
            الوحدات:{" "}
            <strong className="text-foreground dark:text-white tabular-nums">
              {formatArNumber(units.length)}
            </strong>
          </span>
          <span className="text-border dark:text-emerald-900">|</span>
          {(() => {
            const saleU =
              units.find((u) => u.isDefaultSale) ??
              units.find((u) => u.type === "base") ??
              units[0];
            return (
              <span className="font-bold text-text-muted dark:text-slate-300">
                سعر البيع ({saleU?.name || "قطعة"}):{" "}
                <strong
                  dir="ltr"
                  className="inline-block text-[#0F4C3A] dark:text-[#22C55E] tabular-nums"
                >
                  {formatArNumber(Number(saleU?.salePriceRetail) || 0, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{" "}
                  {symbol}
                </strong>
              </span>
            );
          })()}
        </div>

        <div className="flex items-center justify-end gap-2.5">
          <Link
            href="/admin/products"
            className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-text-muted hover:text-foreground font-bold rounded-xl text-xs transition-colors dark:bg-[#133327] dark:text-slate-200 dark:hover:bg-[#164233]"
          >
            إلغاء والعودة
          </Link>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="flex items-center gap-2 bg-[#0F4C3A] hover:bg-[#0c3f30] text-white px-6 py-2.5 rounded-xl text-xs font-black shadow-md shadow-[#0F4C3A]/20 transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22C55E]"
          >
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{isSubmitting ? "جاري الحفظ..." : "حفظ واعتماد الصنف"}</span>
          </button>
        </div>
      </div>
        </>
      )}
      <GlobalCatalogImportModal
        open={catalogModalOpen}
        onClose={() => setCatalogModalOpen(false)}
        mode="select_single"
        onSelectSingle={handleApplyCatalogProduct}
      />
    </div>
  );
}
