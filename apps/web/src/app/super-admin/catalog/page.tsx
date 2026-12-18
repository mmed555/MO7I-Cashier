"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Barcode,
  BookCheck,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ImagePlus,
  Layers,
  Link2,
  Loader2,
  Package,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  UploadCloud,
  X,
  XCircle,
} from "lucide-react";
import {
  approveSuperAdminCatalogItem,
  createSuperAdminCatalogItem,
  deleteSuperAdminCatalogItem,
  fetchSuperAdminCatalogStats,
  importSuperAdminCatalogImageUrl,
  listSuperAdminCatalog,
  listTenantProductsForCatalog,
  pullTenantProductToCatalog,
  rejectSuperAdminCatalogItem,
  updateSuperAdminCatalogItem,
  uploadSuperAdminCatalogImage,
  type GlobalCatalogImage,
  type GlobalCatalogProduct,
  type GlobalCatalogStats,
  type GlobalCatalogUnit,
  type TenantProductPreview,
} from "@/lib/global-catalog-api";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import { formatArNumber } from "@/lib/store-currency";

type StatusTab = "pending_review" | "approved" | "rejected" | "all";

interface FormUnit {
  name: string;
  unit_type: "base" | "large";
  parent_unit_name: string;
  factor: string;
  barcode: string;
  suggested_selling_price: string;
}

function emptyFormUnits(): FormUnit[] {
  return [
    {
      name: "قطعة",
      unit_type: "base",
      parent_unit_name: "",
      factor: "1",
      barcode: "",
      suggested_selling_price: "",
    },
  ];
}

export default function SuperAdminGlobalCatalogPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [stats, setStats] = useState<GlobalCatalogStats>({
    pending_review: 0,
    approved: 0,
    rejected: 0,
    archived: 0,
    total_imports: 0,
  });

  const [statusTab, setStatusTab] = useState<StatusTab>("pending_review");
  const [sourceFilter, setSourceFilter] = useState<"all" | "admin" | "merchant_submission">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [items, setItems] = useState<GlobalCatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);

  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Create / Review / Edit Modal State
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<GlobalCatalogProduct | null>(null);
  const [formName, setFormName] = useState("");
  const [formNameEn, setFormNameEn] = useState("");
  const [formBrand, setFormBrand] = useState("");
  const [formCategory, setFormCategory] = useState("");
  const [formBarcode, setFormBarcode] = useState("");
  const [formUnit, setFormUnit] = useState("قطعة");
  const [formSuggestedPrice, setFormSuggestedPrice] = useState("");
  const [formScaleItem, setFormScaleItem] = useState(false);
  const [formDescription, setFormDescription] = useState("");
  const [formImages, setFormImages] = useState<GlobalCatalogImage[]>([]);
  const [formUnits, setFormUnits] = useState<FormUnit[]>(emptyFormUnits());
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingEditor, setSavingEditor] = useState(false);
  const [editorError, setEditorError] = useState("");

  // Reject Modal State
  const [rejectTarget, setRejectTarget] = useState<GlobalCatalogProduct | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejecting, setRejecting] = useState(false);

  // Pull from Merchant Stores Modal State
  const [pullModalOpen, setPullModalOpen] = useState(false);
  const [tenantSearchQuery, setTenantSearchQuery] = useState("");
  const [tenantProducts, setTenantProducts] = useState<TenantProductPreview[]>([]);
  const [loadingTenantProducts, setLoadingTenantProducts] = useState(false);
  const [pullingKey, setPullingKey] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    try {
      const s = await fetchSuperAdminCatalogStats();
      setStats(s);
    } catch {
      // Keep previous stats
    }
  }, []);

  const loadCatalogList = useCallback(
    async (targetPage = 1) => {
      setLoading(true);
      try {
        const res = await listSuperAdminCatalog({
          status: statusTab,
          source_type: sourceFilter,
          q: searchQuery.trim() || undefined,
          page: targetPage,
          per_page: 24,
        });
        setItems(Array.isArray(res?.data) ? res.data : []);
        setPage(res?.current_page ?? 1);
        setLastPage(res?.last_page ?? 1);
      } catch (err) {
        setBanner({
          type: "error",
          text: err instanceof Error ? err.message : "تعذر تحميل بيانات الكتالوج العام.",
        });
        setItems([]);
      } finally {
        setLoading(false);
      }
    },
    [statusTab, sourceFilter, searchQuery]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      void loadStats();
    }, 0);
    return () => clearTimeout(t);
  }, [loadStats]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadCatalogList(1);
    }, 220);
    return () => clearTimeout(t);
  }, [loadCatalogList]);

  const loadTenantProducts = useCallback(async (q = "") => {
    setLoadingTenantProducts(true);
    try {
      const rows = await listTenantProductsForCatalog({ q: q.trim() || undefined });
      setTenantProducts(rows);
    } catch {
      setTenantProducts([]);
    } finally {
      setLoadingTenantProducts(false);
    }
  }, []);

  useEffect(() => {
    if (!pullModalOpen) return;
    const t = setTimeout(() => {
      loadTenantProducts(tenantSearchQuery);
    }, 220);
    return () => clearTimeout(t);
  }, [pullModalOpen, tenantSearchQuery, loadTenantProducts]);

  const openCreateModal = () => {
    setEditingItem(null);
    setFormName("");
    setFormNameEn("");
    setFormBrand("");
    setFormCategory("");
    setFormBarcode("");
    setFormUnit("قطعة");
    setFormSuggestedPrice("");
    setFormScaleItem(false);
    setFormDescription("");
    setFormImages([]);
    setFormUnits(emptyFormUnits());
    setImageUrlInput("");
    setEditorError("");
    setEditorOpen(true);
  };

  const openReviewEditModal = (item: GlobalCatalogProduct) => {
    setEditingItem(item);
    setFormName(item.name || "");
    setFormNameEn(item.name_en || "");
    setFormBrand(item.brand || "");
    setFormCategory(item.category_name || "");
    setFormBarcode(item.barcode || "");
    setFormUnit(item.unit || "قطعة");
    setFormSuggestedPrice(
      item.suggested_retail_price != null ? String(item.suggested_retail_price) : ""
    );
    setFormScaleItem(Boolean(item.is_scale_item));
    setFormDescription(item.description || "");
    setFormImages(Array.isArray(item.images_json) ? item.images_json : []);
    setFormUnits(
      Array.isArray(item.units_json) && item.units_json.length > 0
        ? item.units_json.map((u: GlobalCatalogUnit) => ({
            name: u.name || "قطعة",
            unit_type: u.unit_type === "large" ? "large" : "base",
            parent_unit_name: u.parent_unit_name || "",
            factor: String(u.factor ?? 1),
            barcode: u.barcode || "",
            suggested_selling_price:
              u.suggested_selling_price != null ? String(u.suggested_selling_price) : "",
          }))
        : emptyFormUnits()
    );
    setImageUrlInput("");
    setEditorError("");
    setEditorOpen(true);
  };

  const handleUploadImageFile = async (file: File) => {
    setUploadingImage(true);
    setEditorError("");
    try {
      const uploaded = await uploadSuperAdminCatalogImage(file);
      setFormImages((prev) => {
        const next = [
          ...prev,
          {
            ...uploaded,
            is_primary: prev.length === 0,
            sort_order: prev.length,
          },
        ];
        return next;
      });
    } catch (err) {
      setEditorError(
        err instanceof Error ? err.message : "تعذر رفع الصورة للكتالوج."
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleImportImageUrl = async () => {
    const raw = imageUrlInput.trim();
    if (!raw) return;
    setUploadingImage(true);
    setEditorError("");
    try {
      const imported = await importSuperAdminCatalogImageUrl(raw, formName.trim() || undefined);
      setFormImages((prev) => [
        ...prev,
        {
          ...imported,
          is_primary: prev.length === 0,
          sort_order: prev.length,
        },
      ]);
      setImageUrlInput("");
    } catch (err) {
      setEditorError(
        err instanceof Error ? err.message : "تعذر استيراد الصورة من الرابط."
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const buildPayloadFromEditor = () => {
    const normalizedUnits = formUnits
      .filter((u) => u.name.trim() !== "")
      .map((u, idx) => ({
        name: u.name.trim(),
        unit_type: idx === 0 ? "base" : u.unit_type,
        parent_unit_name: idx === 0 ? null : (u.parent_unit_name.trim() || formUnits[0]?.name || "قطعة"),
        factor: idx === 0 ? 1 : Math.max(0.0001, Number(u.factor) || 1),
        barcode: u.barcode.trim() || (idx === 0 ? formBarcode.trim() || null : null),
        is_default_sale: idx === 0,
        is_default_purchase: idx === 0,
        show_in_store: true,
        suggested_selling_price:
          u.suggested_selling_price.trim() !== ""
            ? Math.max(0, Number(u.suggested_selling_price) || 0)
            : null,
      }));

    return {
      name: formName.trim(),
      name_en: formNameEn.trim() || null,
      brand: formBrand.trim() || null,
      category_name: formCategory.trim() || null,
      barcode: formBarcode.trim() || normalizedUnits[0]?.barcode || null,
      unit: normalizedUnits[0]?.name || formUnit.trim() || "قطعة",
      is_scale_item: formScaleItem,
      suggested_retail_price:
        formSuggestedPrice.trim() !== ""
          ? Math.max(0, Number(formSuggestedPrice) || 0)
          : null,
      description: formDescription.trim() || null,
      images_json: formImages.map((img, idx) => ({
        ...img,
        sort_order: idx,
      })),
      units_json: normalizedUnits,
    };
  };

  const handleSaveEditor = async (approveNow: boolean) => {
    if (!formName.trim()) {
      setEditorError("اسم المنتج بالعربية مطلوب.");
      return;
    }

    if (approveNow && formImages.length === 0) {
      setEditorError(
        "بوابة التحقق: لا يمكن اعتماد المنتج وإتاحته للتجار قبل إرفاق صورة واضحة ومراجعتها."
      );
      return;
    }

    setSavingEditor(true);
    setEditorError("");
    try {
      const payload = buildPayloadFromEditor();
      if (!editingItem) {
        const res = await createSuperAdminCatalogItem({
          ...payload,
          status: approveNow ? "approved" : "pending_review",
        });
        setBanner({ type: "success", text: res.message });
      } else if (approveNow) {
        const res = await approveSuperAdminCatalogItem(editingItem.id, payload);
        setBanner({ type: "success", text: res.message });
      } else {
        const res = await updateSuperAdminCatalogItem(editingItem.id, payload);
        setBanner({ type: "success", text: res.message });
      }

      setEditorOpen(false);
      await Promise.all([loadStats(), loadCatalogList(page)]);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : "تعذر حفظ بيانات الصنف.");
    } finally {
      setSavingEditor(false);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget || !rejectReason.trim() || rejecting) return;
    setRejecting(true);
    try {
      const res = await rejectSuperAdminCatalogItem(rejectTarget.id, rejectReason.trim());
      setBanner({ type: "success", text: res.message });
      setRejectTarget(null);
      setRejectReason("");
      await Promise.all([loadStats(), loadCatalogList(page)]);
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "تعذر رفض الطلب.",
      });
    } finally {
      setRejecting(false);
    }
  };

  const handleDeleteItem = async (item: GlobalCatalogProduct) => {
    if (!confirm(`هل أنت متأكد من حذف "${item.name}" من الكتالوج العام؟`)) return;
    try {
      const res = await deleteSuperAdminCatalogItem(item.id);
      setBanner({ type: "success", text: res.message });
      await Promise.all([loadStats(), loadCatalogList(page)]);
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "تعذر حذف الصنف.",
      });
    }
  };

  const handlePullTenantProduct = async (row: TenantProductPreview) => {
    const key = `${row.tenant_id}:${row.id}`;
    setPullingKey(key);
    try {
      const res = await pullTenantProductToCatalog(row.tenant_id, row.id);
      setBanner({ type: "success", text: res.message });
      setPullModalOpen(false);
      await Promise.all([loadStats(), loadCatalogList(1)]);
      openReviewEditModal(res.data);
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "تعذر سحب المنتج للمراجعة.",
      });
    } finally {
      setPullingKey(null);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#0F4C3A] text-white flex items-center justify-center shadow-sm shrink-0">
            <BookCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-foreground">
              الكتالوج العام وبوابة المراجعة والاعتماد
            </h1>
            <p className="text-xs sm:text-sm text-text-muted mt-0.5">
              مراجعة منتجات التجار وإضافة الأصناف الرسمية — لا يُتاح أي صنف للاستيراد إلا بعد التحقق من صحة بياناته وصورته
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPullModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-black hover:bg-amber-100 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>جلب من منتجات التجار</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F4C3A] text-white text-xs font-black shadow-sm hover:bg-[#0A3A2C] transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة صنف معتمد جديد</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setStatusTab("pending_review")}
          className={`text-right p-4 rounded-2xl border transition-all ${
            statusTab === "pending_review"
              ? "bg-amber-50 border-amber-300 shadow-xs"
              : "bg-white border-border hover:border-amber-200"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-amber-700 mb-1">
            <span>بانتظار المراجعة</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-amber-900">
            {formatArNumber(stats.pending_review)}
          </div>
          <div className="text-[11px] text-amber-700/80 mt-0.5">
            تحتاج تدقيق البيانات والصورة
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusTab("approved")}
          className={`text-right p-4 rounded-2xl border transition-all ${
            statusTab === "approved"
              ? "bg-emerald-50 border-emerald-300 shadow-xs"
              : "bg-white border-border hover:border-emerald-200"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700 mb-1">
            <span>أصناف معتمدة للتجار</span>
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-[#0F4C3A]">
            {formatArNumber(stats.approved)}
          </div>
          <div className="text-[11px] text-emerald-700/80 mt-0.5">
            متاحة حالياً في بحث الاستيراد
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusTab("rejected")}
          className={`text-right p-4 rounded-2xl border transition-all ${
            statusTab === "rejected"
              ? "bg-red-50 border-red-300 shadow-xs"
              : "bg-white border-border hover:border-red-200"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-red-600 mb-1">
            <span>مرفوضة / تحتاج تصحيح</span>
            <XCircle className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-red-700">
            {formatArNumber(stats.rejected)}
          </div>
          <div className="text-[11px] text-red-600/80 mt-0.5">
            مخفية عن جميع المتاجر
          </div>
        </button>

        <div className="p-4 rounded-2xl border border-border bg-white">
          <div className="flex items-center justify-between text-xs font-bold text-text-muted mb-1">
            <span>إجمالي عمليات الاستيراد</span>
            <Layers className="w-4 h-4 text-primary" />
          </div>
          <div className="text-2xl font-black text-foreground">
            {formatArNumber(stats.total_imports)}
          </div>
          <div className="text-[11px] text-text-muted mt-0.5">
            الوقت الموفّر عبر الكتالوج الموحّد
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-bold flex items-center justify-between gap-3 ${
            banner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 hover:bg-black/5 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "pending_review", label: `بانتظار المراجعة (${formatArNumber(stats.pending_review)})` },
            { id: "approved", label: `المعتمدة (${formatArNumber(stats.approved)})` },
            { id: "rejected", label: `المرفوضة (${formatArNumber(stats.rejected)})` },
            { id: "all", label: "الكل" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusTab(tab.id as StatusTab)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-colors ${
                statusTab === tab.id
                  ? "bg-[#0F4C3A] text-white"
                  : "bg-gray-100 text-text-muted hover:bg-gray-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالاسم أو الباركود..."
              className="w-60 pr-9 pl-3 py-2 rounded-xl border border-border bg-gray-50 text-xs font-semibold outline-none focus:border-primary"
            />
          </div>

          <select
            value={sourceFilter}
            onChange={(e) =>
              setSourceFilter(e.target.value as "all" | "admin" | "merchant_submission")
            }
            className="px-3 py-2 rounded-xl border border-border bg-gray-50 text-xs font-bold outline-none"
          >
            <option value="all">كل المصادر</option>
            <option value="merchant_submission">ترشيحات المتاجر</option>
            <option value="admin">إضافات الإدارة</option>
          </select>
        </div>
      </div>

      {/* Catalog Moderation Table */}
      <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-gray-50 border-b border-border text-text-muted font-bold">
              <tr>
                <th className="py-3.5 px-4">المنتج والصورة</th>
                <th className="py-3.5 px-4">المصدر</th>
                <th className="py-3.5 px-4">فحص الجودة (Gate)</th>
                <th className="py-3.5 px-4">الوحدات والباركود</th>
                <th className="py-3.5 px-4">الحالة</th>
                <th className="py-3.5 px-4 text-center">إجراءات المراجعة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-text-muted">
                    <Loader2 className="w-7 h-7 animate-spin text-primary mx-auto mb-2" />
                    <p className="font-bold">جاري تحميل الأصناف...</p>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-text-muted">
                    <Package className="w-10 h-10 mx-auto text-gray-300 mb-2" />
                    <p className="font-bold">لا توجد عناصر في هذا القسم حالياً</p>
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const thumb = resolveMediaPreviewUrl(
                    item.primary_thumbnail_url || item.primary_image_url
                  );
                  const chk = item.quality_checklist;

                  return (
                    <tr key={item.id} className="hover:bg-gray-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-xl bg-gray-100 border border-border overflow-hidden flex items-center justify-center shrink-0">
                            {thumb ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={thumb}
                                alt={item.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <ShieldAlert className="w-5 h-5 text-amber-500" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-black text-foreground truncate max-w-[240px]">
                              {item.name}
                            </div>
                            {item.name_en && (
                              <div className="text-[11px] text-text-muted truncate max-w-[240px]" dir="ltr">
                                {item.name_en}
                              </div>
                            )}
                            <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-text-muted">
                              {item.category_name && (
                                <span className="px-1.5 py-0.5 rounded bg-gray-100 font-bold">
                                  {item.category_name}
                                </span>
                              )}
                              {item.brand && (
                                <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-bold">
                                  {item.brand}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        {item.source_type === "merchant_submission" ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[10px]">
                              <Store className="w-3 h-3" />
                              ترشيح متجر
                            </span>
                            <div className="text-[11px] text-text-muted font-semibold">
                              {item.source_tenant_name || `متجر #${item.source_tenant_id ?? "-"}`}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                            <ShieldCheck className="w-3 h-3" />
                            إدارة المنصة
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1 max-w-[210px]">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              chk?.has_valid_image
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {chk?.has_valid_image ? "صورة ✓" : "بدون صورة ✗"}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              chk?.has_barcode
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {chk?.has_barcode ? "باركود ✓" : "بلا باركود"}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              chk?.has_category
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {chk?.has_category ? "تصنيف ✓" : "بلا تصنيف"}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-mono text-[11px] text-foreground">
                          {item.barcode || "—"}
                        </div>
                        <div className="text-[10px] text-text-muted mt-0.5">
                          {formatArNumber(item.units_json?.length || 1)} وحدة •{" "}
                          {formatArNumber(item.imports_count)} استيراد
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        {item.status === "approved" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-[#0F4C3A] font-bold text-[10px]">
                            <CheckCircle2 className="w-3 h-3" />
                            معتمد ومتاح
                          </span>
                        )}
                        {item.status === "pending_review" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                            <Clock className="w-3 h-3" />
                            قيد المراجعة
                          </span>
                        )}
                        {item.status === "rejected" && (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 text-red-700 font-bold text-[10px]">
                              <XCircle className="w-3 h-3" />
                              مرفوض
                            </span>
                            {item.rejection_reason && (
                              <p className="text-[10px] text-red-600 max-w-[160px] truncate" title={item.rejection_reason}>
                                {item.rejection_reason}
                              </p>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openReviewEditModal(item)}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-black transition-colors ${
                              item.status === "pending_review"
                                ? "bg-[#0F4C3A] text-white hover:bg-[#0A3A2C]"
                                : "bg-gray-100 text-foreground hover:bg-gray-200"
                            }`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>
                              {item.status === "pending_review" ? "مراجعة واعتماد" : "تعديل"}
                            </span>
                          </button>

                          {item.status !== "rejected" && (
                            <button
                              type="button"
                              onClick={() => {
                                setRejectTarget(item);
                                setRejectReason(item.rejection_reason || "");
                              }}
                              className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-50 transition-colors"
                              title="رفض وإرجاع بملاحظات"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDeleteItem(item)}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition-colors"
                            title="حذف من الكتالوج العام"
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

        {lastPage > 1 && (
          <div className="p-3 border-t border-border flex items-center justify-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => loadCatalogList(page - 1)}
              className="px-3 py-1.5 rounded-lg border border-border text-xs font-bold disabled:opacity-40"
            >
              السابق
            </button>
            <span className="text-xs font-bold text-text-muted">
              صفحة {formatArNumber(page)} من {formatArNumber(lastPage)}
            </span>
            <button
              type="button"
              disabled={page >= lastPage}
              onClick={() => loadCatalogList(page + 1)}
              className="px-3 py-1.5 rounded-lg border border-border text-xs font-bold disabled:opacity-40"
            >
              التالي
            </button>
          </div>
        )}
      </div>

      {/* ====================================================================
          MODAL: CREATE / REVIEW / EDIT & VERIFY CATALOG PRODUCT
          ==================================================================== */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl border border-border overflow-hidden">
            <div className="px-6 py-4 bg-[#0F4C3A] text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-6 h-6" />
                <div>
                  <h3 className="text-base font-black">
                    {editingItem
                      ? `مراجعة وتدقيق: ${editingItem.name}`
                      : "إضافة صنف رسمي معتمد للكتالوج العام"}
                  </h3>
                  <p className="text-[11px] text-emerald-100">
                    تأكد من دقة الاسم العربي والإنجليزي والباركود والوحدات ووضوح الصورة قبل الاعتماد
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {editorError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{editorError}</span>
                </div>
              )}

              {/* Gate Checklist Preview */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 flex flex-wrap items-center gap-3 text-xs">
                <span className="font-black text-[#0F4C3A]">قائمة التحقق قبل الاعتماد:</span>
                <span
                  className={`px-2.5 py-1 rounded-full font-bold ${
                    formName.trim()
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {formName.trim() ? "✓ اسم المنتج" : "✗ اسم المنتج مطلوب"}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-full font-bold ${
                    formImages.length > 0
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {formImages.length > 0 ? "✓ صورة محققة" : "✗ صورة واحدة على الأقل مطلوبة"}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-full font-bold ${
                    formBarcode.trim() || formUnits.some((u) => u.barcode.trim())
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {formBarcode.trim() || formUnits.some((u) => u.barcode.trim())
                    ? "✓ باركود متوفر"
                    : "⚠ يفضل إضافة باركود"}
                </span>
              </div>

              {/* Basic Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold mb-1.5 text-foreground">
                    اسم المنتج بالعربية <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="مثال: حليب المراعي كامل الدسم 1 لتر"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-gray-50 font-semibold outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1.5 text-foreground">
                    الاسم بالإنجليزية
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={formNameEn}
                    onChange={(e) => setFormNameEn(e.target.value)}
                    placeholder="Almarai Full Cream Milk 1L"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-gray-50 font-semibold outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1.5 text-foreground">العلامة التجارية (Brand)</label>
                  <input
                    type="text"
                    value={formBrand}
                    onChange={(e) => setFormBrand(e.target.value)}
                    placeholder="مثال: المراعي"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-gray-50 font-semibold outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1.5 text-foreground">التصنيف المقترح</label>
                  <input
                    type="text"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    placeholder="مثال: الألبان والمشروبات"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-gray-50 font-semibold outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1.5 text-foreground">الباركود الأساسي</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={formBarcode}
                    onChange={(e) => setFormBarcode(e.target.value)}
                    placeholder="6281007000011"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-gray-50 font-mono font-semibold outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1.5 text-foreground">
                    سعر بيع استرشادي (اختياري — للتاجر حرية تعديله)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={formSuggestedPrice}
                    onChange={(e) => setFormSuggestedPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-gray-50 font-semibold outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formScaleItem}
                    onChange={(e) => setFormScaleItem(e.target.checked)}
                    className="rounded border-gray-300 text-primary"
                  />
                  <span>صنف يباع بالوزن (ميزان باركود)</span>
                </label>
              </div>

              <div className="text-xs">
                <label className="block font-bold mb-1.5 text-foreground">وصف مختصر</label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-border bg-gray-50 font-semibold outline-none focus:border-primary"
                />
              </div>

              {/* Images Verification Section */}
              <div className="rounded-2xl border border-border p-4 space-y-3 bg-gray-50/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-black text-foreground flex items-center gap-1.5">
                      <ImagePlus className="w-4 h-4 text-primary" />
                      <span>صور المنتج المعتمدة (تُنسخ تلقائياً لمسار الكتالوج المحمي)</span>
                    </h4>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleUploadImageFile(file);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-border text-xs font-bold hover:border-primary"
                    >
                      {uploadingImage ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UploadCloud className="w-3.5 h-3.5 text-primary" />
                      )}
                      <span>رفع صورة</span>
                    </button>
                  </div>
                </div>

                {/* Import from URL */}
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Link2 className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="url"
                      dir="ltr"
                      value={imageUrlInput}
                      onChange={(e) => setImageUrlInput(e.target.value)}
                      placeholder="https://example.com/product-packshot.jpg"
                      className="w-full pr-9 pl-3 py-2 rounded-xl border border-border bg-white text-xs outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={uploadingImage || !imageUrlInput.trim()}
                    onClick={handleImportImageUrl}
                    className="px-3.5 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold disabled:opacity-40"
                  >
                    جلب الرابط
                  </button>
                </div>

                {formImages.length > 0 && (
                  <div className="flex flex-wrap gap-3 pt-1">
                    {formImages.map((img, idx) => {
                      const src = resolveMediaPreviewUrl(img.thumbnail_url || img.url);
                      return (
                        <div
                          key={`${img.url}_${idx}`}
                          className={`relative w-24 h-24 rounded-2xl border overflow-hidden bg-white ${
                            img.is_primary ? "border-primary ring-2 ring-primary/25" : "border-border"
                          }`}
                        >
                          {src && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={src} alt="" className="w-full h-full object-cover" />
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setFormImages((prev) =>
                                prev.map((it, i) => ({ ...it, is_primary: i === idx }))
                              )
                            }
                            className={`absolute top-1 right-1 p-1 rounded-full ${
                              img.is_primary
                                ? "bg-primary text-white"
                                : "bg-black/50 text-white hover:bg-primary"
                            }`}
                            title="تعيين كصورة رئيسية"
                          >
                            <Star className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setFormImages((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="absolute top-1 left-1 p-1 rounded-full bg-red-600 text-white"
                            title="حذف الصورة"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Units Manager */}
              <div className="rounded-2xl border border-border p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black text-foreground flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-primary" />
                    <span>الوحدات ومعاملات التحويل</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setFormUnits((prev) => [
                        ...prev,
                        {
                          name: "كرتونة",
                          unit_type: "large",
                          parent_unit_name: prev[0]?.name || "قطعة",
                          factor: "12",
                          barcode: "",
                          suggested_selling_price: "",
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 text-[#0F4C3A] text-xs font-bold hover:bg-emerald-100"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة وحدة كبرى</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {formUnits.map((u, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-gray-50 p-2.5 rounded-xl border border-border text-xs"
                    >
                      <div className="sm:col-span-3">
                        <input
                          type="text"
                          value={u.name}
                          onChange={(e) =>
                            setFormUnits((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, name: e.target.value } : row
                              )
                            )
                          }
                          placeholder="اسم الوحدة"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-white font-bold"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <input
                          type="number"
                          disabled={idx === 0}
                          min="0.0001"
                          step="any"
                          value={idx === 0 ? "1" : u.factor}
                          onChange={(e) =>
                            setFormUnits((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, factor: e.target.value } : row
                              )
                            )
                          }
                          placeholder="المعامل"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-white font-bold disabled:bg-gray-100"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <input
                          type="text"
                          dir="ltr"
                          value={u.barcode}
                          onChange={(e) =>
                            setFormUnits((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, barcode: e.target.value } : row
                              )
                            )
                          }
                          placeholder="باركود الوحدة"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-white font-mono"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={u.suggested_selling_price}
                          onChange={(e) =>
                            setFormUnits((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, suggested_selling_price: e.target.value }
                                  : row
                              )
                            )
                          }
                          placeholder="سعر استرشادي"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-white"
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setFormUnits((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-border bg-gray-50 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-white border border-border text-xs font-bold text-text-muted"
              >
                إلغاء
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingEditor}
                  onClick={() => handleSaveEditor(false)}
                  className="px-4 py-2.5 rounded-xl bg-white border border-border text-xs font-black text-foreground hover:bg-gray-100 disabled:opacity-50"
                >
                  {editingItem ? "حفظ التعديلات فقط" : "حفظ كمسودة للمراجعة"}
                </button>
                <button
                  type="button"
                  disabled={savingEditor}
                  onClick={() => handleSaveEditor(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F4C3A] text-white text-xs font-black hover:bg-[#0A3A2C] disabled:opacity-50"
                >
                  {savingEditor ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>اعتماد وإتاحة للاستيراد للتجار</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL: REJECT SUBMISSION
          ==================================================================== */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl border border-border">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-foreground">
                رفض الطلب: {rejectTarget.name}
              </h3>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="p-1.5 rounded-lg hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-text-muted">
              سيبقى هذا الصنف مخفياً عن جميع التجار حتى يتم تصحيح الملاحظات وإعادة اعتماده.
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="اكتب سبب الرفض بوضوح (مثال: الصورة غير واضحة أو الاسم غير مكتمل)..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-gray-50 text-xs font-semibold outline-none focus:border-red-400"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-xl border border-border text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={!rejectReason.trim() || rejecting}
                onClick={handleConfirmReject}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-black disabled:opacity-50"
              >
                {rejecting ? "جاري الرفض..." : "تأكيد الرفض"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL: PULL PRODUCT FROM MERCHANT STORES INTO REVIEW QUEUE
          ==================================================================== */}
      {pullModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-3xl max-h-[88vh] flex flex-col shadow-2xl border border-border overflow-hidden">
            <div className="px-6 py-4 bg-gray-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-black">جلب صنف من متاجر التجار للمراجعة</h3>
                <p className="text-[11px] text-gray-300">
                  يُنسخ الاسم والوحدات والصور فقط (دون أسعار الشراء أو المخزون) إلى طابور المراجعة لتفحصه قبل الاعتماد
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPullModalOpen(false)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-border bg-gray-50">
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={tenantSearchQuery}
                  onChange={(e) => setTenantSearchQuery(e.target.value)}
                  placeholder="ابحث في منتجات المتاجر بالاسم أو الباركود..."
                  className="w-full pr-10 pl-3 py-2.5 rounded-xl border border-border bg-white text-xs font-semibold outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {loadingTenantProducts ? (
                <div className="py-12 text-center text-text-muted">
                  <Loader2 className="w-7 h-7 animate-spin text-primary mx-auto mb-2" />
                  <p className="text-xs font-bold">جاري البحث...</p>
                </div>
              ) : tenantProducts.length === 0 ? (
                <div className="py-12 text-center text-xs text-text-muted font-bold">
                  لا توجد منتجات مطابقة في المتاجر حالياً
                </div>
              ) : (
                tenantProducts.map((tp) => {
                  const key = `${tp.tenant_id}:${tp.id}`;
                  const thumb = resolveMediaPreviewUrl(tp.image_url);
                  return (
                    <div
                      key={key}
                      className="p-3 rounded-2xl border border-border bg-white flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-xl bg-gray-100 border border-border overflow-hidden flex items-center justify-center shrink-0">
                          {thumb ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={thumb} alt={tp.name} className="w-full h-full object-cover" />
                          ) : (
                            <Package className="w-5 h-5 text-gray-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-black text-foreground truncate">
                            {tp.name}
                          </div>
                          <div className="text-[11px] text-text-muted flex flex-wrap items-center gap-2 mt-0.5">
                            <span className="font-bold text-indigo-700">{tp.tenant_name}</span>
                            {tp.barcode && (
                              <span className="font-mono flex items-center gap-0.5">
                                <Barcode className="w-3 h-3" /> {tp.barcode}
                              </span>
                            )}
                            <span>{formatArNumber(tp.units_count || 1)} وحدة</span>
                          </div>
                        </div>
                      </div>

                      {tp.catalog_status ? (
                        <span className="px-3 py-1 rounded-xl bg-gray-100 text-gray-700 text-[11px] font-bold shrink-0">
                          {tp.catalog_status === "approved" ? "معتمد بالفعل" : "قيد المراجعة"}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={pullingKey === key}
                          onClick={() => handlePullTenantProduct(tp)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F4C3A] text-white text-xs font-black hover:bg-[#0A3A2C] shrink-0 disabled:opacity-50"
                        >
                          {pullingKey === key ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>سحب للمراجعة</span>
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
