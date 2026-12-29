"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { authFetch } from "@/lib/api";
import { useStoreCurrency, formatArNumber } from "@/lib/store-currency";
import ProductImageGalleryUploader from "@/components/ProductImageGalleryUploader";
import BrandCombobox from "@/components/products/BrandCombobox";
import UnitBarcodesControl, { type UnitBarcodeItem } from "@/components/products/UnitBarcodesControl";
import DecimalInput from "@/components/products/DecimalInput";
import UnitPricingMatrix, { roundMoney } from "@/components/products/UnitPricingMatrix";
import type { UploadedGalleryImage } from "@/lib/image-compression";
import { nominateProductForCatalog } from "@/lib/global-catalog-api";
import {
  Package,
  Layers,
  Coins,
  Truck,
  Globe,
  Plus,
  Trash2,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Boxes,
  History,
  Loader2,
  AlertCircle,
  Share2,
} from "lucide-react";

interface ProductUnit {
  id: string;
  dbId?: number | null;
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
  salePriceSemiWholesale: string;
  salePriceWholesale: string;
  minSalePrice: string;
  images: UploadedGalleryImage[];
}

interface CategoryItem {
  id: number;
  name: string;
  parent_id: number | null;
}

export default function EditProductPage() {
  const params = useParams();
  const router = useRouter();
  const productId = String(params.id ?? "");
  const { symbol, vatRate, vatMode } = useStoreCurrency();

  const [activeTab, setActiveTab] = useState<"basic" | "units" | "pricing" | "suppliers" | "store">("basic");
  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isNominating, setIsNominating] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const handleNominate = async () => {
    const idNum = Number(productId);
    if (!idNum || isNominating) return;
    setIsNominating(true);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const res = await nominateProductForCatalog(idNum);
      setSuccessMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر ترشيح الصنف للكتالوج العام.");
    } finally {
      setIsNominating(false);
    }
  };

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [nameAr, setNameAr] = useState("");
  const [sku, setSku] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [categoryName, setCategoryName] = useState("");
  const [subCategory, setSubCategory] = useState("");
  const [brandId, setBrandId] = useState<number | null>(null);
  const [brand, setBrand] = useState("");
  const [productType, setProductType] = useState<"standard" | "weighted" | "expiry" | "weighted_expiry" | "service">("standard");
  const [stockQuantity, setStockQuantity] = useState(0);
  const [minStockLimit, setMinStockLimit] = useState(0);
  const [reorderPoint, setReorderPoint] = useState(0);
  const [expiryDate, setExpiryDate] = useState("");
  const [isScaleItem, setIsScaleItem] = useState(false);
  const [isTaxable, setIsTaxable] = useState(true);
  const [autoCalcPrices, setAutoCalcPrices] = useState(false);
  const [productImages, setProductImages] = useState<UploadedGalleryImage[]>([]);

  const [units, setUnits] = useState<ProductUnit[]>([
    {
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
      salePriceSemiWholesale: "",
      salePriceWholesale: "",
      minSalePrice: "",
      images: [],
    },
  ]);

  const [showInStore, setShowInStore] = useState(true);
  const [shortDesc, setShortDesc] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setNotFoundError("");
    try {
      const [prodRes, catRes] = await Promise.all([
        authFetch(`/api/products/${productId}`),
        authFetch("/api/product-categories"),
      ]);

      const catJson = await catRes.json().catch(() => null);
      const cats: CategoryItem[] = Array.isArray(catJson?.data) ? catJson.data : [];
      setCategories(cats);

      if (!prodRes.ok) {
        setNotFoundError("تعذر العثور على الصنف المطلوب في نطاق متجرك.");
        return;
      }

      const prodJson = await prodRes.json().catch(() => null);
      const p = prodJson?.data as Record<string, unknown> | undefined;
      if (!p) {
        setNotFoundError("بيانات الصنف غير متوفرة.");
        return;
      }

      const retail = Number(p.selling_price ?? p.sale_price ?? p.price ?? 0);
      const cost = Number(p.purchase_price ?? 0);
      const unitName = String(p.unit || "قطعة");
      const barcode = String(p.barcode ?? "");

      const rawBrandObj =
        p.brand && typeof p.brand === "object"
          ? (p.brand as Record<string, unknown>)
          : null;
      const resolvedBrandId =
        typeof p.brand_id === "number"
          ? p.brand_id
          : rawBrandObj && typeof rawBrandObj.id === "number"
            ? rawBrandObj.id
            : null;
      const resolvedBrandName =
        typeof p.brand === "string"
          ? p.brand
          : typeof rawBrandObj?.name === "string"
            ? rawBrandObj.name
            : "";

      setNameAr(String(p.name ?? ""));
      setSku(String(p.sku ?? `PRD-${String(p.id ?? productId).padStart(4, "0")}`));
      setCategoryId(p.category_id ? String(p.category_id) : "");
      setCategoryName(String(p.category ?? ""));
      setBrandId(resolvedBrandId);
      setBrand(resolvedBrandName);
      setStockQuantity(Number(p.stock_quantity ?? 0));
      setMinStockLimit(Number(p.min_stock_level ?? 0));
      setReorderPoint(Number(p.reorder_point ?? 0));
      setExpiryDate(p.expiry_date ? String(p.expiry_date).slice(0, 10) : "");
      setIsScaleItem(Boolean(p.is_scale_item));
      setIsTaxable(p.is_taxable !== false);
      setShowInStore(p.show_in_store !== false);
      setShortDesc(String(p.description ?? ""));

      if (p.is_scale_item && p.expiry_date) {
        setProductType("weighted_expiry");
      } else if (p.is_scale_item) {
        setProductType("weighted");
      } else if (p.expiry_date) {
        setProductType("expiry");
      } else {
        setProductType("standard");
      }

      const apiImages = Array.isArray(p.images)
        ? (p.images as UploadedGalleryImage[])
        : [];
      if (apiImages.length > 0) {
        setProductImages(apiImages);
      } else if (typeof p.image_url === "string" && p.image_url.trim() !== "") {
        setProductImages([
          {
            url: p.image_url,
            thumbnail_url: (typeof p.thumbnail_url === "string" ? p.thumbnail_url : null) || p.image_url,
            is_primary: true,
            sort_order: 0,
          },
        ]);
      } else {
        setProductImages([]);
      }

      const apiUnits = Array.isArray(p.units)
        ? (p.units as Array<Record<string, unknown>>)
        : [];

      if (apiUnits.length > 0) {
        setUnits(
          apiUnits.map((u, idx) => {
            const unitImgs = Array.isArray(u.images)
              ? (u.images as UploadedGalleryImage[])
              : [];
            const hydratedImgs =
              unitImgs.length > 0
                ? unitImgs
                : typeof u.image_url === "string" && u.image_url.trim() !== ""
                  ? [
                      {
                        url: u.image_url,
                        thumbnail_url:
                          (typeof u.thumbnail_url === "string" ? u.thumbnail_url : null) ||
                          u.image_url,
                        is_primary: true,
                        sort_order: 0,
                      },
                    ]
                  : [];

            const rawBarcodes = Array.isArray(u.barcodes)
              ? (u.barcodes as Array<Record<string, unknown>>)
              : [];
            const defaultBarcodeType: UnitBarcodeItem["type"] =
              u.unit_type === "large" && Number(u.factor ?? 1) > 1 ? "carton" : "manufacturer";
            const unitBarcodeStr = String(u.barcode ?? "");
            const hydratedBarcodes: UnitBarcodeItem[] =
              rawBarcodes.length > 0
                ? rawBarcodes
                    .map((bc) => {
                      const rawType = String(bc.type ?? defaultBarcodeType);
                      const validType: UnitBarcodeItem["type"] =
                        rawType === "manufacturer" ||
                        rawType === "carton" ||
                        rawType === "internal" ||
                        rawType === "alias"
                          ? rawType
                          : defaultBarcodeType;
                      return {
                        id: typeof bc.id === "number" ? bc.id : undefined,
                        barcode: String(bc.barcode ?? "").trim(),
                        type: validType,
                        is_primary: Boolean(bc.is_primary),
                      };
                    })
                    .filter((bc) => bc.barcode !== "")
                : unitBarcodeStr.trim() !== ""
                  ? [
                      {
                        barcode: unitBarcodeStr.trim(),
                        type: defaultBarcodeType,
                        is_primary: true,
                      },
                    ]
                  : [];
            const primaryBarcodeFromList =
              hydratedBarcodes.find((bc) => bc.is_primary)?.barcode ??
              hydratedBarcodes[0]?.barcode ??
              unitBarcodeStr;

            return {
              id: u.id ? `db_${u.id}` : `u_${idx}_${Date.now()}`,
              dbId: typeof u.id === "number" ? u.id : null,
              name: String(u.name || (idx === 0 ? unitName : `وحدة ${idx + 1}`)),
              type: (u.unit_type === "base" || idx === 0) ? "base" : "large",
              parentUnit: String(u.parent_unit_name || (idx === 0 ? "مرجعية أساسية" : unitName)),
              factor: Number(u.factor ?? 1) || 1,
              barcode: primaryBarcodeFromList,
              barcodes: hydratedBarcodes,
              isDefaultSale: Boolean(u.is_default_sale ?? idx === 0),
              isDefaultPurchase: Boolean(u.is_default_purchase ?? idx === 0),
              showInStore: u.show_in_store !== false,
              costPrice: Number(u.purchase_price ?? cost) || 0,
              salePriceRetail: Number(u.selling_price ?? retail) || 0,
              salePriceSemiWholesale:
                u.half_wholesale_price != null ? String(u.half_wholesale_price) : "",
              salePriceWholesale:
                u.wholesale_price != null ? String(u.wholesale_price) : "",
              minSalePrice: u.min_price != null ? String(u.min_price) : "",
              images: hydratedImgs,
            };
          })
        );
      } else {
        setUnits([
          {
            id: "u1",
            name: unitName,
            type: "base",
            parentUnit: "مرجعية أساسية",
            factor: 1,
            barcode,
            barcodes: barcode.trim()
              ? [{ barcode: barcode.trim(), type: "manufacturer", is_primary: true }]
              : [],
            isDefaultSale: true,
            isDefaultPurchase: true,
            showInStore: true,
            costPrice: cost,
            salePriceRetail: retail,
            salePriceSemiWholesale: p.half_wholesale_price != null ? String(p.half_wholesale_price) : "",
            salePriceWholesale: p.wholesale_price != null ? String(p.wholesale_price) : "",
            minSalePrice: p.min_price != null ? String(p.min_price) : "",
            images: [],
          },
        ]);
      }
    } catch {
      setNotFoundError("تعذر تحميل بيانات الصنف من الخادم.");
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    if (!productId) return;
    void Promise.resolve().then(() => loadData());
  }, [productId, loadData]);

  const rootCategories = categories.filter((c) => !c.parent_id);
  const subCategories = categoryId
    ? categories.filter((c) => String(c.parent_id ?? "") === categoryId)
    : [];

  const handleAddUnit = (presetName = "كرتونة", presetFactor = 12) => {
    const newId = `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const baseUnit = units.find((u) => u.type === "base") ?? units[0];
    const baseUnitName = baseUnit?.name || "قطعة";
    const deriveOptional = (raw?: string) => {
      const n = Number(raw);
      return raw && Number.isFinite(n) && n > 0 ? String(roundMoney(n * presetFactor)) : "";
    };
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
        salePriceSemiWholesale: deriveOptional(baseUnit?.salePriceSemiWholesale),
        salePriceWholesale: deriveOptional(baseUnit?.salePriceWholesale),
        minSalePrice: deriveOptional(baseUnit?.minSalePrice),
        images: [],
      },
    ]);
  };

  const handleRemoveUnit = (id: string) => {
    if (units.length <= 1) return;
    setUnits(units.filter((u) => u.id !== id));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    if (!nameAr.trim()) {
      setErrorMsg("اسم الصنف مطلوب.");
      setActiveTab("basic");
      return;
    }

    for (const u of units) {
      const minNum = u.minSalePrice !== "" ? Number(u.minSalePrice) : 0;
      const retailNum = Number(u.salePriceRetail) || 0;
      if (minNum > 0 && retailNum > 0 && minNum > retailNum) {
        setErrorMsg(`أقل سعر مسموح للوحدة "${u.name || "وحدة"}" لا يمكن أن يكون أكبر من سعر البيع القطاعي.`);
        setActiveTab("pricing");
        return;
      }
    }

    const baseUnit =
      units.find((u) => u.isDefaultSale) ??
      units.find((u) => u.type === "base") ??
      units[0];

    const retailPrice = Number(baseUnit?.salePriceRetail) || 0;
    const costPrice = Number(baseUnit?.costPrice) || 0;

    const primaryProductImg = productImages.find((img) => img.is_primary) ?? productImages[0];
    const primarySaleUnitImg =
      baseUnit?.images.find((img) => img.is_primary) ?? baseUnit?.images[0];
    const fallbackImgUrl = primaryProductImg?.url ?? primarySaleUnitImg?.url ?? null;

    setIsSaving(true);
    try {
      const selectedCat = categories.find((c) => String(c.id) === (subCategory || categoryId));
      const payload = {
        name: nameAr.trim(),
        sku: sku.trim() || undefined,
        barcode: baseUnit?.barcode?.trim() || null,
        category_id: selectedCat ? selectedCat.id : categoryId ? Number(categoryId) : null,
        category: selectedCat ? selectedCat.name : categoryName || null,
        brand_id: brandId,
        brand: brand.trim() || null,
        description: shortDesc.trim() || null,
        price: retailPrice,
        selling_price: retailPrice,
        sale_price: retailPrice,
        purchase_price: costPrice,
        wholesale_price: baseUnit?.salePriceWholesale !== "" ? Number(baseUnit.salePriceWholesale) : null,
        half_wholesale_price: baseUnit?.salePriceSemiWholesale !== "" ? Number(baseUnit.salePriceSemiWholesale) : null,
        min_price: baseUnit?.minSalePrice !== "" ? Number(baseUnit.minSalePrice) : null,
        stock_quantity: Number(stockQuantity) || 0,
        min_stock_level: Number(minStockLimit) || 0,
        reorder_point: Number(reorderPoint) || 0,
        unit: baseUnit?.name?.trim() || "قطعة",
        expiry_date: expiryDate || null,
        is_scale_item: productType === "weighted" || productType === "weighted_expiry" || isScaleItem,
        is_taxable: isTaxable,
        show_in_store: showInStore,
        image: fallbackImgUrl,
        image_url: fallbackImgUrl,
        images: productImages.map((img, idx) => ({
          ...img,
          sort_order: idx,
        })),
        units: units.map((u, idx) => {
          const defaultBarcodeType: UnitBarcodeItem["type"] =
            u.type === "large" && Number(u.factor) > 1 ? "carton" : "manufacturer";
          const primaryCode = u.barcode.trim();
          const existingPrimaryType =
            u.barcodes.find((bc) => bc.is_primary)?.type ?? defaultBarcodeType;
          const syncedBarcodes: Array<{
            barcode: string;
            type: UnitBarcodeItem["type"];
            is_primary: boolean;
          }> = [];
          const seenCodes = new Set<string>();

          if (primaryCode) {
            syncedBarcodes.push({
              barcode: primaryCode,
              type: existingPrimaryType,
              is_primary: true,
            });
            seenCodes.add(primaryCode);
          }

          for (const bc of u.barcodes) {
            const code = bc.barcode.trim();
            if (!code || seenCodes.has(code)) continue;
            seenCodes.add(code);
            syncedBarcodes.push({
              barcode: code,
              type: bc.type || "alias",
              is_primary: syncedBarcodes.length === 0,
            });
          }

          return {
            id: u.dbId ?? undefined,
            name: u.name.trim() || (idx === 0 ? "قطعة" : `وحدة ${idx + 1}`),
            unit_type: u.type === "base" ? "base" : "large",
            parent_unit_name: u.type === "base" ? null : (units[0]?.name || "قطعة"),
            factor: u.type === "base" ? 1 : Math.max(0.0001, Number(u.factor) || 1),
            barcode: primaryCode || null,
            barcodes: syncedBarcodes,
            is_default_sale: u.isDefaultSale,
            is_default_purchase: u.isDefaultPurchase,
            show_in_store: u.showInStore,
            purchase_price: Number(u.costPrice) || 0,
            selling_price: Number(u.salePriceRetail) || 0,
            half_wholesale_price: u.salePriceSemiWholesale !== "" ? Number(u.salePriceSemiWholesale) : null,
            wholesale_price: u.salePriceWholesale !== "" ? Number(u.salePriceWholesale) : null,
            min_price: u.minSalePrice !== "" ? Number(u.minSalePrice) : null,
            sort_order: idx,
            images: u.images.map((img, imgIdx) => ({
              ...img,
              sort_order: imgIdx,
            })),
          };
        }),
      };

      const res = await authFetch(`/api/products/${productId}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.status === "error") {
        throw new Error(data?.message || "تعذر حفظ تعديلات الصنف.");
      }

      setSuccessMsg(data?.message || "تم حفظ التعديلات بنجاح.");
      setTimeout(() => {
        router.push("/admin/products");
      }, 600);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر حفظ تعديلات الصنف.");
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="bg-white p-6 rounded-2xl border border-border animate-pulse h-24" />
        <div className="bg-white p-6 rounded-2xl border border-border animate-pulse h-80" />
      </div>
    );
  }

  if (notFoundError) {
    return (
      <div className="bg-white rounded-2xl border border-red-200 p-8 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
        <h2 className="text-lg font-black text-foreground">{notFoundError}</h2>
        <Link
          href="/admin/products"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-xl text-xs font-bold"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة إلى قائمة الأصناف</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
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
              تحديث البيانات الأساسية، الأسعار، الباركود، وحدود المخزون
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleNominate}
            disabled={isNominating}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-50 border border-emerald-200 text-[#0F4C3A] hover:bg-emerald-100 font-bold rounded-xl text-xs transition-colors disabled:opacity-60"
          >
            {isNominating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
            <span>{isNominating ? "جاري الترشيح..." : "ترشيح للكتالوج العام"}</span>
          </button>
          <Link
            href={`/admin/products/${productId}/movement`}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold rounded-xl text-xs transition-colors"
          >
            <History className="w-4 h-4" />
            <span>عرض حركة الصنف</span>
          </Link>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl text-xs font-black shadow-md shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{isSaving ? "جاري الحفظ..." : "حفظ التعديلات"}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-800">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
          {successMsg}
        </div>
      )}

      <div
        role="tablist"
        aria-label="أقسام بيانات الصنف"
        className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-[#0e261d] p-1.5 rounded-2xl border border-border dark:border-emerald-900/40 shadow-sm"
      >
        {[
          { id: "basic", name: "1. البيانات الأساسية", icon: Package },
          { id: "units", name: "2. الوحدات والباركود", icon: Layers, badge: formatArNumber(units.length) },
          { id: "pricing", name: "3. الأسعار والضرائب", icon: Coins },
          { id: "suppliers", name: "4. الرصيد والمخزون", icon: Truck },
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

      {activeTab === "basic" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-border shadow-sm p-6 space-y-5">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
              <Package className="w-4 h-4 text-primary" /> تفاصيل وهوية الصنف
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">اسم الصنف الكامل *</label>
                <input
                  type="text"
                  required
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold outline-none focus:border-primary text-foreground"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">كود الصنف الداخلي</label>
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-mono font-bold outline-none focus:border-primary text-foreground"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">القسم الرئيسي</label>
                <select
                  value={categoryId}
                  onChange={(e) => {
                    const idVal = e.target.value;
                    setCategoryId(idVal);
                    setSubCategory("");
                    const found = categories.find((c) => String(c.id) === idVal);
                    if (found) setCategoryName(found.name);
                  }}
                  className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold outline-none focus:border-primary text-foreground"
                >
                  <option value="">{categoryName ? categoryName : "بدون قسم"}</option>
                  {rootCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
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
                  <option value="">بدون قسم فرعي</option>
                  {subCategories.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1">العلامة التجارية</label>
                <BrandCombobox
                  value={brandId}
                  brandName={brand}
                  onChange={(nextBrandId, selectedBrand) => {
                    setBrandId(nextBrandId);
                    setBrand(selectedBrand?.name ?? "");
                  }}
                />
              </div>
            </div>

            {(productType === "expiry" || productType === "weighted_expiry" || expiryDate) && (
              <div>
                <label className="block text-xs font-bold text-foreground mb-1">تاريخ انتهاء الصلاحية</label>
                <input
                  type="date"
                  dir="ltr"
                  lang="en"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full sm:w-64 bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold outline-none focus:border-primary text-foreground"
                />
              </div>
            )}

            <div className="pt-2">
              <ProductImageGalleryUploader
                title="معرض الصور العام للمنتج"
                subtitle="الصورة الرئيسية تُعرض كصورة افتراضية في الكتالوج والمتجر إذا لم تُخصص صورة للوحدة"
                images={productImages}
                onChange={setProductImages}
                maxImages={10}
                defaultSearchQuery={nameAr.trim()}
                searchBarcode={units.find((u) => u.isDefaultSale)?.barcode || units[0]?.barcode || ""}
              />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-4">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
              <Boxes className="w-4 h-4 text-primary" /> نوع وطبيعة الصنف
            </h3>

            <div className="space-y-2.5">
              {[
                { id: "standard", title: "منتج مخزني قياسي", desc: "يدعم الجرد والوحدات والباركود" },
                { id: "weighted", title: "منتج موزون (ميزان)", desc: "يدعم الكيلو والجرام وكسور الوزن" },
                { id: "expiry", title: "منتج ذو تاريخ صلاحية", desc: "يدعم تتبع تواريخ انتهاء الصلاحية" },
                { id: "weighted_expiry", title: "موزون مع صلاحية", desc: "أصناف طازجة بالميزان والصلاحية" },
                { id: "service", title: "خدمة غير مخزنية", desc: "توصيل أو خدمة بدون رصيد مخزن" },
              ].map((t) => (
                <div
                  key={t.id}
                  onClick={() => setProductType(t.id as typeof productType)}
                  className={`p-3 rounded-xl border cursor-pointer transition-all ${
                    productType === t.id ? "bg-primary/10 border-primary shadow-xs" : "bg-gray-50 border-border hover:bg-gray-100"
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
          </div>
        </div>
      )}

      {activeTab === "units" && (
        <div className="space-y-6">
          <div className="bg-[#ECFDF5] border border-[#BBF7D0] rounded-2xl p-4 flex items-start gap-3">
            <div className="p-2 bg-primary text-white rounded-xl">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-[#052E1C]">وحدات الصنف والصور المنفصلة لكل وحدة</h4>
              <p className="text-[11px] text-[#0F4C3A] mt-1 leading-relaxed">
                يُحفظ رصيد المخزن بالوحدة الأساسية للصنف، ويمكنك إضافة وحدات كبرى (علبة / كرتونة) وتخصيص صور وأسعار وباركود مستقل لكل وحدة.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
              <div>
                <h3 className="text-sm font-bold text-foreground">وحدات الصنف والباركود</h3>
                <p className="text-xs text-text-muted">تعديل الوحدات ومعاملات التحويل والباركود وإظهارها في المتجر</p>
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

            <div className="overflow-x-auto border border-border rounded-2xl">
              <table className="w-full text-right text-xs">
                <thead className="bg-gray-50 text-text-muted font-bold">
                  <tr>
                    <th className="py-3 px-3">اسم الوحدة</th>
                    <th className="py-3 px-3">النوع</th>
                    <th className="py-3 px-3">معامل التحويل للأساسية</th>
                    <th className="py-3 px-3 min-w-[240px]">باركود الوحدة</th>
                    <th className="py-3 px-3 text-center">افتراضي بيع</th>
                    <th className="py-3 px-3 text-center">افتراضي شراء</th>
                    <th className="py-3 px-3 text-center">عرض بالمتجر</th>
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
                            const val = e.target.value;
                            setUnits((prev) =>
                              prev.map((u) => (u.id === unit.id ? { ...u, name: val } : u))
                            );
                          }}
                          className="w-full bg-white border border-border rounded-lg p-2 text-xs font-bold dark:bg-[#081b14] dark:border-emerald-900/50 dark:text-white"
                        />
                      </td>
                      <td className="py-3 px-3 text-text-muted">
                        {unit.type === "base" ? (
                          <span className="px-2 py-0.5 bg-[#DCFCE7] text-[#0F4C3A] rounded font-bold text-[10px]">
                            أساسية
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded font-bold text-[10px]">كبرى</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {unit.type === "base" ? (
                          <span className="font-bold text-text-muted">1 (المرجع)</span>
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
                                    const opt = (raw: string) => {
                                      const n = Number(raw);
                                      return raw !== "" && Number.isFinite(n) && n > 0
                                        ? String(roundMoney(n * val))
                                        : raw;
                                    };
                                    return {
                                      ...u,
                                      factor: val,
                                      costPrice: base.costPrice > 0 ? roundMoney(base.costPrice * val) : u.costPrice,
                                      salePriceRetail: base.salePriceRetail > 0 ? roundMoney(base.salePriceRetail * val) : u.salePriceRetail,
                                      salePriceSemiWholesale: opt(base.salePriceSemiWholesale),
                                      salePriceWholesale: opt(base.salePriceWholesale),
                                      minSalePrice: opt(base.minSalePrice),
                                    };
                                  });
                                });
                              }}
                              className="w-20 bg-white border border-border rounded-lg p-2 text-xs font-mono font-bold text-center tabular-nums outline-none focus:border-primary dark:bg-[#081b14] dark:border-emerald-900/50 dark:text-white"
                            />
                            <span>{units.find((u) => u.type === "base")?.name || "قطعة"}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 align-top">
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
                          unitId={unit.dbId ?? null}
                          defaultType={
                            unit.type === "large" && Number(unit.factor) > 1
                              ? "carton"
                              : "manufacturer"
                          }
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
                        <input
                          type="checkbox"
                          checked={unit.showInStore}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setUnits((prev) =>
                              prev.map((u) => (u.id === unit.id ? { ...u, showInStore: checked } : u))
                            );
                          }}
                          className="w-4 h-4 rounded text-primary"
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

          {/* Per-unit Image Galleries */}
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-black text-foreground">صور منفصلة لكل وحدة (قطعة / كرتونة / ...)</h3>
              <p className="text-xs text-text-muted">
                خصص معرض صور مستقل لكل وحدة ليظهر مباشرة عند التبديل بين الوحدات في الكاشير والمتجر
              </p>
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
                  defaultSearchQuery={nameAr.trim()}
                  unitName={unit.name}
                  searchBarcode={unit.barcode}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === "pricing" && (
        <UnitPricingMatrix
          units={units.map((u) => ({
            id: u.id,
            name: u.name,
            type: u.type,
            factor: u.factor,
            isDefaultSale: u.isDefaultSale,
            costPrice: Number(u.costPrice) || 0,
            salePriceRetail: Number(u.salePriceRetail) || 0,
            salePriceSemiWholesale: u.salePriceSemiWholesale !== "" ? Number(u.salePriceSemiWholesale) || 0 : 0,
            salePriceWholesale: u.salePriceWholesale !== "" ? Number(u.salePriceWholesale) || 0 : 0,
            minSalePrice: u.minSalePrice !== "" ? Number(u.minSalePrice) || 0 : 0,
          }))}
          symbol={symbol}
          vatRate={vatRate}
          vatMode={vatMode}
          isTaxable={isTaxable}
          onIsTaxableChange={setIsTaxable}
          autoCalc={autoCalcPrices}
          onAutoCalcChange={setAutoCalcPrices}
          onChangeUnitPrices={(updater) => {
            setUnits((prev) => {
              const numericPrev = prev.map((u) => ({
                id: u.id,
                name: u.name,
                type: u.type,
                factor: u.factor,
                isDefaultSale: u.isDefaultSale,
                costPrice: Number(u.costPrice) || 0,
                salePriceRetail: Number(u.salePriceRetail) || 0,
                salePriceSemiWholesale: u.salePriceSemiWholesale !== "" ? Number(u.salePriceSemiWholesale) || 0 : 0,
                salePriceWholesale: u.salePriceWholesale !== "" ? Number(u.salePriceWholesale) || 0 : 0,
                minSalePrice: u.minSalePrice !== "" ? Number(u.minSalePrice) || 0 : 0,
              }));
              const updated = updater(numericPrev);
              return prev.map((u, idx) => ({
                ...u,
                costPrice: updated[idx].costPrice,
                salePriceRetail: updated[idx].salePriceRetail,
                salePriceSemiWholesale:
                  updated[idx].salePriceSemiWholesale > 0 ? String(updated[idx].salePriceSemiWholesale) : "",
                salePriceWholesale:
                  updated[idx].salePriceWholesale > 0 ? String(updated[idx].salePriceWholesale) : "",
                minSalePrice: updated[idx].minSalePrice > 0 ? String(updated[idx].minSalePrice) : "",
              }));
            });
          }}
        />
      )}

      {activeTab === "suppliers" && (
        <div className="bg-white dark:bg-[#0e261d] rounded-2xl border border-border dark:border-emerald-900/40 shadow-sm p-6 space-y-4">
          <h3 className="text-sm font-bold text-foreground dark:text-white flex items-center gap-2 pb-2 border-b border-border dark:border-emerald-900/40">
            <Boxes className="w-4 h-4 text-[#0F4C3A] dark:text-[#22C55E]" /> الرصيد الحالي وحدود التنبيه
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-foreground dark:text-slate-200 mb-1">
                الرصيد الحالي في المخزن ({units.find((u) => u.type === "base")?.name || "قطعة"})
              </label>
              <DecimalInput
                value={stockQuantity}
                min={0}
                placeholder="0"
                onChange={(val) => setStockQuantity(val)}
                aria-label="الرصيد الحالي في المخزن"
                className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-bold tabular-nums text-foreground outline-none focus:border-primary dark:bg-[#081b14] dark:border-emerald-900/50 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground dark:text-slate-200 mb-1">
                الحد الأدنى للتنبيه بالنواقص
              </label>
              <DecimalInput
                value={minStockLimit}
                min={0}
                placeholder="0"
                onChange={(val) => setMinStockLimit(val)}
                aria-label="الحد الأدنى للتنبيه بالنواقص"
                className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-bold tabular-nums text-foreground outline-none focus:border-primary dark:bg-[#081b14] dark:border-emerald-900/50 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-foreground dark:text-slate-200 mb-1">
                نقطة إعادة الطلب (تنبيه مبكر)
              </label>
              <DecimalInput
                value={reorderPoint}
                min={0}
                placeholder="0"
                onChange={(val) => setReorderPoint(val)}
                aria-label="نقطة إعادة الطلب"
                className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-bold tabular-nums text-sky-700 outline-none focus:border-sky-500 dark:bg-[#081b14] dark:border-emerald-900/50 dark:text-sky-300"
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === "store" && (
        <div className="bg-white rounded-2xl border border-border shadow-sm p-6 space-y-5">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-2 border-b border-border">
            <Globe className="w-4 h-4 text-primary" /> إعدادات عرض الصنف بالمتجر الإلكتروني
          </h3>

          <label className="flex items-center gap-2 p-3 bg-gray-50 border border-border rounded-xl cursor-pointer w-fit">
            <input
              type="checkbox"
              checked={showInStore}
              onChange={(e) => setShowInStore(e.target.checked)}
              className="w-4 h-4 text-primary rounded"
            />
            <span className="text-xs font-bold text-foreground">إظهار الصنف في المتجر الإلكتروني</span>
          </label>

          <div>
            <label className="block text-xs font-bold text-foreground mb-1">وصف مختصر للمنتج</label>
            <textarea
              rows={3}
              value={shortDesc}
              onChange={(e) => setShortDesc(e.target.value)}
              className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-semibold"
            />
          </div>
        </div>
      )}
    </div>
  );
}
