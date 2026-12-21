"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Edit2,
  ExternalLink,
  ImagePlus,
  Layers,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { uploadProductImageFile } from "@/lib/image-compression";
import {
  extractImageFileFromTransfer,
  extractImageUrlFromTransfer,
  importImageFromRemoteUrl,
  isLocalMediaUrl,
  isRemoteHttpUrl,
} from "@/lib/image-drop-paste";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import { formatArNumber } from "@/lib/store-currency";

interface BrandRecord {
  id: number;
  name: string;
  name_en: string | null;
  slug: string;
  logo_url: string | null;
  sort_order: number;
  is_active: boolean;
  products_count: number;
  families_count: number;
}

interface BarcodeConflictRecord {
  id: number;
  product_id: number | null;
  product_name: string | null;
  product_unit_id: number | null;
  unit_name: string | null;
  barcode: string;
  reason?: string | null;
  created_at?: string | null;
}

function getBrandInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "؟";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
}

function BrandLogoCell({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  const [imgError, setImgError] = useState(false);
  const src = useMemo(() => resolveMediaPreviewUrl(logoUrl), [logoUrl]);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setImgError(true)}
        className="w-10 h-10 rounded-lg object-contain bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
      />
    );
  }

  return (
    <div
      className="w-10 h-10 rounded-lg bg-[#0F4C3A]/10 dark:bg-[#22C55E]/15 text-[#0F4C3A] dark:text-[#4ADE80] border border-[#0F4C3A]/15 dark:border-[#22C55E]/25 flex items-center justify-center text-xs font-black shrink-0"
      aria-hidden="true"
    >
      {getBrandInitials(name)}
    </div>
  );
}

export default function BrandsPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [brands, setBrands] = useState<BrandRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  // Barcode conflicts
  const [conflicts, setConflicts] = useState<BarcodeConflictRecord[]>([]);
  const [showAllConflicts, setShowAllConflicts] = useState(false);

  // Add/Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<BrandRecord | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isImportingLogo, setIsImportingLogo] = useState(false);
  const [isDraggingLogo, setIsDraggingLogo] = useState(false);
  const [logoStatusNote, setLogoStatusNote] = useState("");
  const [formError, setFormError] = useState("");
  const [formData, setFormData] = useState({
    name: "",
    name_en: "",
    slug: "",
    logo_url: "",
    sort_order: "0",
    is_active: true,
  });

  // Delete modal (including 409 BRAND_IN_USE handling)
  const [deleteTarget, setDeleteTarget] = useState<{
    brand: BrandRecord;
    inUse?: { productsCount: number; familiesCount: number };
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const fetchBrands = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ status?: string; data?: Array<Record<string, unknown>> }>(
        "/api/brands"
      );
      const rows = Array.isArray(res?.data) ? res.data : [];
      setBrands(
        rows.map((r) => ({
          id: Number(r.id ?? 0),
          name: String(r.name ?? ""),
          name_en: r.name_en ? String(r.name_en) : null,
          slug: String(r.slug ?? ""),
          logo_url: r.logo_url ? String(r.logo_url) : null,
          sort_order: Number(r.sort_order ?? 0),
          is_active: r.is_active !== false,
          products_count: Number(r.products_count ?? 0),
          families_count: Number(r.families_count ?? 0),
        }))
      );
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "تعذر تحميل قائمة العلامات التجارية.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchConflicts = useCallback(async () => {
    try {
      const res = await apiFetch<{ status?: string; data?: BarcodeConflictRecord[] }>(
        "/api/barcodes/conflicts"
      );
      setConflicts(Array.isArray(res?.data) ? res.data : []);
    } catch {
      // Silently ignore if endpoint unavailable for this role
      setConflicts([]);
    }
  }, []);

  useEffect(() => {
    void fetchBrands();
    void fetchConflicts();
  }, [fetchBrands, fetchConflicts]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (deleteTarget && !isDeleting) setDeleteTarget(null);
        else if (modalOpen && !isSaving) setModalOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [deleteTarget, isDeleting, modalOpen, isSaving]);

  const kpis = useMemo(() => {
    const total = brands.length;
    const active = brands.filter((b) => b.is_active).length;
    const linkedProducts = brands.reduce((acc, b) => acc + b.products_count, 0);
    const linkedFamilies = brands.reduce((acc, b) => acc + b.families_count, 0);
    return { total, active, linkedProducts, linkedFamilies };
  }, [brands]);

  const filteredBrands = useMemo(() => {
    const q = search.trim().toLowerCase();
    return brands.filter((b) => {
      if (statusFilter === "active" && !b.is_active) return false;
      if (statusFilter === "inactive" && b.is_active) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        (b.name_en || "").toLowerCase().includes(q) ||
        b.slug.toLowerCase().includes(q)
      );
    });
  }, [brands, search, statusFilter]);

  const openAddModal = (presetName = "", presetNameEn = "") => {
    setEditingBrand(null);
    setFormError("");
    setLogoStatusNote("");
    setIsDraggingLogo(false);
    setFormData({
      name: presetName,
      name_en: presetNameEn,
      slug: "",
      logo_url: "",
      sort_order: String(brands.length),
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (brand: BrandRecord) => {
    setEditingBrand(brand);
    setFormError("");
    setLogoStatusNote("");
    setIsDraggingLogo(false);
    setFormData({
      name: brand.name,
      name_en: brand.name_en || "",
      slug: brand.slug,
      logo_url: brand.logo_url || "",
      sort_order: String(brand.sort_order),
      is_active: brand.is_active,
    });
    setModalOpen(true);
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    setIsUploadingLogo(true);
    setFormError("");
    setLogoStatusNote("");
    try {
      const uploaded = await uploadProductImageFile(file, "logos");
      setFormData((prev) => ({ ...prev, logo_url: uploaded.url }));
      setLogoStatusNote("تم رفع الصورة وحفظها على السيرفر.");
    } catch (err) {
      setFormError(
        err instanceof Error
          ? `${err.message} (يمكنك لصق رابط الشعار مباشرة أدناه)`
          : "تعذر رفع الشعار، يمكنك لصق رابط الشعار مباشرة أدناه."
      );
    } finally {
      setIsUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleImportLogoUrl = async (urlOverride?: string) => {
    const targetUrl = (urlOverride ?? formData.logo_url).trim();
    if (!isRemoteHttpUrl(targetUrl)) return;
    setIsImportingLogo(true);
    setFormError("");
    setLogoStatusNote("");
    try {
      const savedUrl = await importImageFromRemoteUrl(targetUrl, "logos", formData.name || "brand-logo");
      setFormData((prev) => ({ ...prev, logo_url: savedUrl }));
      setLogoStatusNote("تم تنزيل الشعار وحفظه على السيرفر بنجاح.");
    } catch (err) {
      setFormError(
        err instanceof Error
          ? `${err.message} — سيُعرض الشعار مؤقتاً من الرابط المباشر حتى ترفع ملفاً.`
          : "تعذر تنزيل الشعار من الرابط الخارجي؛ سيُعرض من الرابط المباشر."
      );
    } finally {
      setIsImportingLogo(false);
    }
  };

  const handleLogoPaste = (e: React.ClipboardEvent) => {
    const file = extractImageFileFromTransfer(e.clipboardData);
    if (file) {
      e.preventDefault();
      void handleLogoUpload(file);
      return;
    }
    const pastedText = e.clipboardData.getData("text/plain")?.trim() ?? "";
    if (isRemoteHttpUrl(pastedText)) {
      const target = e.target as HTMLElement | null;
      const isTextInput = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA";
      if (!isTextInput) {
        e.preventDefault();
        setFormData((prev) => ({ ...prev, logo_url: pastedText }));
        void handleImportLogoUrl(pastedText);
      }
    }
  };

  const handleLogoDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingLogo(false);
    const file = extractImageFileFromTransfer(e.dataTransfer);
    if (file) {
      void handleLogoUpload(file);
      return;
    }
    const droppedUrl = extractImageUrlFromTransfer(e.dataTransfer);
    if (droppedUrl) {
      setFormData((prev) => ({ ...prev, logo_url: droppedUrl }));
      void handleImportLogoUrl(droppedUrl);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formData.name.trim();
    if (!trimmedName) {
      setFormError("يرجى إدخال اسم العلامة التجارية بالعربية.");
      return;
    }

    setIsSaving(true);
    setFormError("");
    try {
      const payload = {
        name: trimmedName,
        name_en: formData.name_en.trim() || null,
        slug: formData.slug.trim() || undefined,
        logo_url: formData.logo_url.trim() || null,
        sort_order: parseInt(formData.sort_order, 10) || 0,
        is_active: formData.is_active,
      };

      const res = await apiFetch<{ status?: string; message?: string; data?: BrandRecord }>(
        editingBrand ? `/api/brands/${editingBrand.id}` : "/api/brands",
        {
          method: editingBrand ? "PUT" : "POST",
          body: payload,
        }
      );

      setModalOpen(false);
      setFeedback({
        type: "success",
        message:
          res?.message ||
          (editingBrand ? "تم تحديث العلامة التجارية بنجاح." : "تم إضافة العلامة التجارية بنجاح."),
      });
      await fetchBrands();
    } catch (err) {
      if (err instanceof ApiError) {
        const firstFieldError = err.errors
          ? Object.values(err.errors).flat().find(Boolean)
          : undefined;
        setFormError(firstFieldError || err.message || "تعذر حفظ العلامة التجارية.");
      } else {
        setFormError(err instanceof Error ? err.message : "تعذر حفظ العلامة التجارية.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (brand: BrandRecord) => {
    const nextActive = !brand.is_active;
    setTogglingId(brand.id);
    setBrands((prev) =>
      prev.map((b) => (b.id === brand.id ? { ...b, is_active: nextActive } : b))
    );
    try {
      await apiFetch(`/api/brands/${brand.id}`, {
        method: "PUT",
        body: { is_active: nextActive },
      });
      setFeedback({
        type: "success",
        message: nextActive
          ? `تم تفعيل العلامة "${brand.name}".`
          : `تم تعطيل العلامة "${brand.name}".`,
      });
    } catch (err) {
      setBrands((prev) =>
        prev.map((b) => (b.id === brand.id ? { ...b, is_active: brand.is_active } : b))
      );
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "تعذر تحديث حالة العلامة التجارية.",
      });
    } finally {
      setTogglingId(null);
    }
  };

  const openDeleteModal = (brand: BrandRecord) => {
    setDeleteError("");
    if (brand.products_count > 0 || brand.families_count > 0) {
      setDeleteTarget({
        brand,
        inUse: {
          productsCount: brand.products_count,
          familiesCount: brand.families_count,
        },
      });
    } else {
      setDeleteTarget({ brand });
    }
  };

  const handleConfirmDelete = async (force = false) => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError("");
    try {
      const res = await apiFetch<{ status?: string; message?: string }>(
        `/api/brands/${deleteTarget.brand.id}${force ? "?force=1" : ""}`,
        { method: "DELETE" }
      );
      setDeleteTarget(null);
      setFeedback({
        type: "success",
        message: res?.message || "تم حذف العلامة التجارية بنجاح.",
      });
      await fetchBrands();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.code === "BRAND_IN_USE") {
        const raw = err.data && typeof err.data === "object" ? (err.data as Record<string, unknown>) : {};
        setDeleteTarget({
          brand: deleteTarget.brand,
          inUse: {
            productsCount: Number(raw.products_count ?? deleteTarget.brand.products_count),
            familiesCount: Number(raw.families_count ?? deleteTarget.brand.families_count),
          },
        });
        setDeleteError(
          err.message || "العلامة مرتبطة بأصناف أو عائلات. يمكنك فك الارتباط ثم الحذف."
        );
      } else {
        setDeleteError(err instanceof Error ? err.message : "تعذر حذف العلامة التجارية.");
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const visibleConflicts = showAllConflicts ? conflicts : conflicts.slice(0, 5);
  const previewLogoUrl = resolveMediaPreviewUrl(formData.logo_url);

  return (
    <div dir="rtl" className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-start sm:items-center gap-3">
          <Link
            href="/admin/products"
            aria-label="العودة إلى دليل الأصناف"
            className="h-11 w-11 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#334155] dark:text-slate-300 flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40"
          >
            <ArrowRight className="w-4 h-4" />
          </Link>
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-lg bg-[#0F4C3A] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-black text-[#1F2937] dark:text-slate-100 leading-tight">
                العلامات التجارية والشركات
              </h1>
              <p className="text-xs text-[#334155] dark:text-slate-400 mt-0.5">
                إدارة موحّدة لأسماء الشركات وشعاراتها وربطها بالأصناف والعائلات ونقطة البيع والمتجر
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          data-tour="brands-add-btn"
          onClick={() => openAddModal()}
          className="h-11 px-5 rounded-lg bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white text-xs font-black flex items-center justify-center gap-2 shrink-0 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]/60"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة علامة تجارية</span>
        </button>
      </div>

      {/* Feedback alert */}
      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-xs font-bold flex items-center justify-between gap-3 ${
            feedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-[#0F4C3A] dark:text-[#4ADE80]"
              : "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-[#ef4444]"
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] dark:text-[#22C55E] shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="إغلاق التنبيه"
            className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Barcode conflicts banner (shown only when conflicts exist) */}
      {conflicts.length > 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#f59e0b]/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-black text-amber-900 dark:text-amber-200">
                  تعارضات باركود بحاجة للمراجعة ({formatArNumber(conflicts.length)})
                </h2>
                <p className="text-xs text-amber-800/90 dark:text-amber-300/80 mt-0.5">
                  تم رصد باركودات مكررة أثناء توحيد سجل الباركود. راجع الأصناف التالية وعدّل الباركود لضمان دقة الماسح الضوئي.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAllConflicts((prev) => !prev)}
              className="h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 hover:bg-amber-100/60 dark:hover:bg-amber-900/30 transition-colors"
            >
              <span>{showAllConflicts ? "إخفاء التفاصيل" : `عرض (${formatArNumber(conflicts.length)})`}</span>
              {showAllConflicts ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-amber-200 dark:border-amber-900/60 bg-white dark:bg-slate-900">
            <table className="w-full text-start text-xs">
              <thead className="bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 font-bold">
                <tr>
                  <th className="py-2 px-3 text-start">الباركود</th>
                  <th className="py-2 px-3 text-start">الصنف</th>
                  <th className="py-2 px-3 text-start">الوحدة</th>
                  <th className="py-2 px-3 text-start">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-100 dark:divide-amber-900/40">
                {visibleConflicts.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 px-3 font-mono font-bold text-[#ef4444]">
                      <span dir="ltr">{c.barcode}</span>
                    </td>
                    <td className="py-2 px-3 font-semibold text-[#1F2937] dark:text-slate-100">
                      {c.product_name || `صنف #${c.product_id ?? "-"}`}
                    </td>
                    <td className="py-2 px-3 text-[#334155] dark:text-slate-400">
                      {c.unit_name || "—"}
                    </td>
                    <td className="py-2 px-3">
                      {c.product_id ? (
                        <Link
                          href={`/admin/products/${c.product_id}/edit`}
                          className="inline-flex items-center gap-1 text-[#0F4C3A] dark:text-[#4ADE80] font-bold hover:underline"
                        >
                          <span>تعديل الصنف</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div data-tour="brands-kpis" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3 shadow-xs">
          <div className="w-11 h-11 rounded-lg bg-[#0F4C3A]/10 dark:bg-[#22C55E]/15 text-[#0F4C3A] dark:text-[#4ADE80] flex items-center justify-center shrink-0">
            <Tag className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#334155] dark:text-slate-400 truncate">
              إجمالي العلامات
            </p>
            <p className="text-2xl font-black text-[#1F2937] dark:text-slate-100 tabular-nums leading-tight mt-0.5">
              {loading ? "—" : formatArNumber(kpis.total)}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3 shadow-xs">
          <div className="w-11 h-11 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[#16A34A] dark:text-[#22C55E] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#334155] dark:text-slate-400 truncate">
              العلامات النشطة
            </p>
            <p className="text-2xl font-black text-[#16A34A] dark:text-[#22C55E] tabular-nums leading-tight mt-0.5">
              {loading ? "—" : formatArNumber(kpis.active)}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3 shadow-xs">
          <div className="w-11 h-11 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#3b82f6] flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#334155] dark:text-slate-400 truncate">
              الأصناف المرتبطة (SKU)
            </p>
            <p className="text-2xl font-black text-[#1F2937] dark:text-slate-100 tabular-nums leading-tight mt-0.5">
              {loading ? "—" : formatArNumber(kpis.linkedProducts)}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3 shadow-xs">
          <div className="w-11 h-11 rounded-lg bg-[#F6C667]/20 text-amber-700 dark:text-[#F6C667] flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#334155] dark:text-slate-400 truncate">
              العائلات المرتبطة
            </p>
            <p className="text-2xl font-black text-[#1F2937] dark:text-slate-100 tabular-nums leading-tight mt-0.5">
              {loading ? "—" : formatArNumber(kpis.linkedFamilies)}
            </p>
          </div>
        </div>
      </div>

      {/* Main Card: Search + Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div data-tour="brands-search-bar" className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث بالاسم العربي أو الإنجليزي أو المعرّف..."
              className="w-full h-11 ps-9 pe-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-[#1F2937] dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 dark:focus-visible:ring-[#22C55E]/40"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="مسح البحث"
                className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-1">
              {[
                { id: "all", label: "الكل" },
                { id: "active", label: "نشطة" },
                { id: "inactive", label: "غير نشطة" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id as typeof statusFilter)}
                  className={`h-9 px-3 rounded-md text-xs font-bold transition-colors ${
                    statusFilter === opt.id
                      ? "bg-[#0F4C3A] text-white shadow-xs"
                      : "text-[#334155] dark:text-slate-300 hover:text-[#1F2937] dark:hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                void fetchBrands();
                void fetchConflicts();
              }}
              aria-label="تحديث القائمة"
              title="تحديث"
              className="h-11 w-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[#334155] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Table / Loading / Empty states */}
        {loading ? (
          <div className="p-4 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="flex items-center gap-4 p-3 rounded-lg border border-slate-100 dark:border-slate-800"
              >
                <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-36 rounded bg-slate-100 dark:bg-slate-800 animate-pulse" />
                  <div className="h-3 w-24 rounded bg-slate-100 dark:bg-slate-800 animate-pulse" />
                </div>
                <div className="h-6 w-16 rounded-full bg-slate-100 dark:bg-slate-800 animate-pulse hidden sm:block" />
                <div className="h-8 w-20 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
              </div>
            ))}
          </div>
        ) : brands.length === 0 ? (
          <div className="p-10 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#0F4C3A]/10 dark:bg-[#22C55E]/15 text-[#0F4C3A] dark:text-[#4ADE80] mx-auto flex items-center justify-center">
              <Tag className="w-7 h-7" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="text-base font-black text-[#1F2937] dark:text-slate-100">
                لا توجد علامات تجارية بعد
              </h2>
              <p className="text-xs text-[#334155] dark:text-slate-400 leading-relaxed">
                ابدأ بإضافة الشركات والعلامات التجارية لتوحيد أسمائها وإظهار شعاراتها في الكتالوج، الكاشير، والمتجر الإلكتروني.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => openAddModal("تايجر", "Tiger")}
                className="h-11 px-4 rounded-lg border border-[#0F4C3A]/25 dark:border-[#22C55E]/35 bg-[#0F4C3A]/5 dark:bg-[#22C55E]/10 text-[#0F4C3A] dark:text-[#4ADE80] text-xs font-bold hover:bg-[#0F4C3A]/10 dark:hover:bg-[#22C55E]/20 transition-colors"
              >
                + إضافة مثال: تايجر
              </button>
              <button
                type="button"
                onClick={() => openAddModal("بيج شيبس", "Big Chips")}
                className="h-11 px-4 rounded-lg border border-[#0F4C3A]/25 dark:border-[#22C55E]/35 bg-[#0F4C3A]/5 dark:bg-[#22C55E]/10 text-[#0F4C3A] dark:text-[#4ADE80] text-xs font-bold hover:bg-[#0F4C3A]/10 dark:hover:bg-[#22C55E]/20 transition-colors"
              >
                + إضافة مثال: بيج شيبس
              </button>
              <button
                type="button"
                onClick={() => openAddModal()}
                className="h-11 px-5 rounded-lg bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white text-xs font-black flex items-center gap-2 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة علامة تجارية</span>
              </button>
            </div>
          </div>
        ) : filteredBrands.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Search className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-xs font-bold text-[#334155] dark:text-slate-400">
              لا توجد علامات تجارية مطابقة للبحث أو الفلتر المحدد.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
              }}
              className="h-10 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0F4C3A] dark:text-[#4ADE80] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              إعادة ضبط الفلاتر
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs min-w-[760px]">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-[#334155] dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 text-start">العلامة التجارية</th>
                  <th className="py-3 px-4 text-start">المعرّف (Slug)</th>
                  <th className="py-3 px-4 text-center">الأصناف</th>
                  <th className="py-3 px-4 text-center">العائلات</th>
                  <th className="py-3 px-4 text-center">الترتيب</th>
                  <th className="py-3 px-4 text-center">الحالة</th>
                  <th className="py-3 px-4 text-end">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredBrands.map((brand) => (
                  <tr
                    key={brand.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <BrandLogoCell name={brand.name} logoUrl={brand.logo_url} />
                        <div className="min-w-0">
                          <div className="font-black text-[#1F2937] dark:text-slate-100 truncate">
                            {brand.name}
                          </div>
                          {brand.name_en && (
                            <div
                              dir="ltr"
                              className="text-[11px] font-medium text-[#334155] dark:text-slate-400 truncate text-end"
                            >
                              {brand.name_en}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        dir="ltr"
                        className="inline-block font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#334155] dark:text-slate-300"
                      >
                        {brand.slug}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center tabular-nums">
                      <Link
                        href={`/admin/products?brand_id=${brand.id}`}
                        className="inline-flex items-center justify-center px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-bold hover:underline"
                      >
                        {formatArNumber(brand.products_count)}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-center tabular-nums">
                      <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-[#334155] dark:text-slate-300 font-bold">
                        {formatArNumber(brand.families_count)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-bold text-[#334155] dark:text-slate-300 tabular-nums">
                      {formatArNumber(brand.sort_order)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={brand.is_active}
                        disabled={togglingId === brand.id}
                        onClick={() => void handleToggleActive(brand)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 disabled:opacity-60 ${
                          brand.is_active
                            ? "bg-emerald-50 dark:bg-emerald-950/50 text-[#16A34A] dark:text-[#22C55E] border border-emerald-200 dark:border-emerald-900/60"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            brand.is_active ? "bg-[#22C55E]" : "bg-slate-400"
                          }`}
                        />
                        <span>{brand.is_active ? "نشطة" : "معطلة"}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(brand)}
                          aria-label={`تعديل ${brand.name}`}
                          className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[#1F2937] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1 font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openDeleteModal(brand)}
                          aria-label={`حذف ${brand.name}`}
                          className="h-9 w-9 rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-800 text-[#ef4444] hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444]/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[1px] p-4"
          onClick={() => {
            if (!isSaving) setModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="brand-modal-title"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#0F4C3A] text-white flex items-center justify-center shrink-0">
                  <Tag className="w-4 h-4" />
                </div>
                <div>
                  <h2 id="brand-modal-title" className="text-sm font-black text-[#1F2937] dark:text-slate-100">
                    {editingBrand ? "تعديل العلامة التجارية" : "إضافة علامة تجارية جديدة"}
                  </h2>
                  <p className="text-[11px] text-[#334155] dark:text-slate-400">
                    {editingBrand
                      ? "تعديل الاسم يُحدّث تلقائياً الأصناف المرتبطة بها"
                      : "أضف اسم الشركة وشعارها لربطها بالمنتجات والعائلات"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setModalOpen(false)}
                aria-label="إغلاق"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} onPaste={handleLogoPaste} className="p-5 space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2.5 text-xs font-bold text-[#ef4444] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Logo upload & preview */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isDraggingLogo) setIsDraggingLogo(true);
                }}
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingLogo(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setIsDraggingLogo(false);
                  }
                }}
                onDrop={handleLogoDrop}
                className={`p-3.5 rounded-lg border border-dashed transition-colors space-y-3 ${
                  isDraggingLogo
                    ? "border-[#0F4C3A] bg-emerald-50/80 dark:border-[#22C55E] dark:bg-[#22C55E]/10"
                    : "border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50"
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="block text-xs font-bold text-[#1F2937] dark:text-slate-200">
                    شعار الشركة (اختياري)
                  </label>
                  {formData.logo_url.trim() && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isLocalMediaUrl(formData.logo_url)
                          ? "bg-emerald-100 text-[#0F4C3A] dark:bg-[#22C55E]/15 dark:text-[#4ADE80]"
                          : isRemoteHttpUrl(formData.logo_url)
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                            : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                      }`}
                    >
                      {isLocalMediaUrl(formData.logo_url)
                        ? "محفوظة على السيرفر"
                        : isRemoteHttpUrl(formData.logo_url)
                          ? "رابط خارجي مباشر"
                          : "مسار محلي"}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="relative w-16 h-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
                    {previewLogoUrl ? (
                      <>
                        <img
                          src={previewLogoUrl}
                          alt="معاينة الشعار"
                          className="w-full h-full object-contain p-1"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setFormData((prev) => ({ ...prev, logo_url: "" }));
                            setLogoStatusNote("");
                          }}
                          aria-label="إزالة الشعار"
                          className="absolute top-0.5 end-0.5 w-5 h-5 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-[#ef4444] transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </>
                    ) : (
                      <ImagePlus className="w-6 h-6 text-slate-300 dark:text-slate-600" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleLogoUpload(e.target.files?.[0])}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isUploadingLogo || isImportingLogo}
                        onClick={() => fileInputRef.current?.click()}
                        className="h-10 px-3.5 rounded-lg border border-[#0F4C3A]/30 dark:border-[#22C55E]/40 bg-white dark:bg-slate-900 text-[#0F4C3A] dark:text-[#4ADE80] text-xs font-bold inline-flex items-center gap-2 hover:bg-[#0F4C3A]/5 dark:hover:bg-[#22C55E]/10 transition-colors disabled:opacity-60"
                      >
                        {isUploadingLogo ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <UploadCloud className="w-4 h-4" />
                        )}
                        <span>{isUploadingLogo ? "جاري الرفع..." : "رفع صورة الشعار"}</span>
                      </button>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isDraggingLogo ? "أفلت الصورة هنا الآن..." : "أو اسحب وأفلت / الصق بـ Ctrl+V"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={formData.logo_url}
                        onChange={(e) => {
                          setFormData((prev) => ({ ...prev, logo_url: e.target.value }));
                          setLogoStatusNote("");
                        }}
                        onPaste={(e) => {
                          const pasted = e.clipboardData.getData("text/plain")?.trim() ?? "";
                          if (isRemoteHttpUrl(pasted)) {
                            queueMicrotask(() => void handleImportLogoUrl(pasted));
                          }
                        }}
                        placeholder="https://... أو مسار الصورة"
                        className="flex-1 min-w-0 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono text-[#1F2937] dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40"
                      />
                      {isRemoteHttpUrl(formData.logo_url) && (
                        <button
                          type="button"
                          disabled={isImportingLogo || isUploadingLogo}
                          onClick={() => void handleImportLogoUrl()}
                          title="تنزيل الصورة من الرابط وحفظها على السيرفر"
                          className="h-9 px-3 shrink-0 rounded-lg bg-[#0F4C3A] text-white text-[11px] font-bold inline-flex items-center gap-1.5 hover:bg-[#0c3f30] transition-colors disabled:opacity-60"
                        >
                          {isImportingLogo ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>{isImportingLogo ? "جاري التنزيل..." : "تنزيل وحفظ"}</span>
                        </button>
                      )}
                    </div>
                    {logoStatusNote && (
                      <p className="text-[11px] font-semibold text-[#0F4C3A] dark:text-[#4ADE80]">
                        {logoStatusNote}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#1F2937] dark:text-slate-200 mb-1.5">
                    الاسم بالعربية *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="مثال: تايجر"
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-[#1F2937] dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 dark:focus-visible:ring-[#22C55E]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#1F2937] dark:text-slate-200 mb-1.5">
                    الاسم بالإنجليزية (اختياري)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={formData.name_en}
                    onChange={(e) => setFormData((prev) => ({ ...prev, name_en: e.target.value }))}
                    placeholder="e.g. Tiger"
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-[#1F2937] dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 dark:focus-visible:ring-[#22C55E]/40"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#1F2937] dark:text-slate-200 mb-1.5">
                    المعرّف (Slug) — اختياري
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={formData.slug}
                    onChange={(e) => setFormData((prev) => ({ ...prev, slug: e.target.value }))}
                    placeholder="يُولّد تلقائياً إذا تُرك فارغاً"
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-[#1F2937] dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 dark:focus-visible:ring-[#22C55E]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#1F2937] dark:text-slate-200 mb-1.5">
                    ترتيب العرض
                  </label>
                  <input
                    type="number"
                    value={formData.sort_order}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, sort_order: e.target.value }))
                    }
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-[#1F2937] dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 dark:focus-visible:ring-[#22C55E]/40"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 cursor-pointer w-fit">
                <input
                  type="checkbox"
                  checked={formData.is_active}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, is_active: e.target.checked }))
                  }
                  className="w-4 h-4 rounded accent-[#0F4C3A]"
                />
                <span className="text-xs font-bold text-[#1F2937] dark:text-slate-100">
                  علامة نشطة وظاهرة في الكاشير والمتجر
                </span>
              </label>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setModalOpen(false)}
                  className="h-11 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSaving || isUploadingLogo}
                  className="h-11 px-5 rounded-lg bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white text-xs font-black flex items-center gap-2 transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]/60"
                >
                  {isSaving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>{isSaving ? "جاري الحفظ..." : editingBrand ? "حفظ التعديلات" : "إضافة العلامة"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (handles 409 BRAND_IN_USE) */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[1px] p-4"
          onClick={() => {
            if (!isDeleting) setDeleteTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-brand-title"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    deleteTarget.inUse
                      ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                      : "bg-red-100 dark:bg-red-950/60 text-[#ef4444]"
                  }`}
                >
                  {deleteTarget.inUse ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : (
                    <Trash2 className="w-5 h-5" />
                  )}
                </div>
                <div className="space-y-1">
                  <h2 id="delete-brand-title" className="text-sm font-black text-[#1F2937] dark:text-slate-100">
                    {deleteTarget.inUse
                      ? `العلامة "${deleteTarget.brand.name}" مستخدمة حالياً`
                      : `حذف العلامة "${deleteTarget.brand.name}"؟`}
                  </h2>
                  {deleteTarget.inUse ? (
                    <p className="text-xs text-[#334155] dark:text-slate-400 leading-relaxed">
                      هذه العلامة مرتبطة بـ{" "}
                      <strong className="text-[#1F2937] dark:text-slate-100">
                        {formatArNumber(deleteTarget.inUse.productsCount)} صنف
                      </strong>{" "}
                      و{" "}
                      <strong className="text-[#1F2937] dark:text-slate-100">
                        {formatArNumber(deleteTarget.inUse.familiesCount)} عائلة منتجات
                      </strong>
                      . لن تُحذف الأصناف نفسها، بل سيُفك ارتباطها بالعلامة التجارية فقط.
                    </p>
                  ) : (
                    <p className="text-xs text-[#334155] dark:text-slate-400 leading-relaxed">
                      هل أنت متأكد من حذف هذه العلامة التجارية نهائياً؟ لا يمكن التراجع عن هذا الإجراء.
                    </p>
                  )}
                </div>
              </div>

              {deleteError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-bold text-[#ef4444]">
                  {deleteError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setDeleteTarget(null)}
                  className="h-11 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => void handleConfirmDelete(Boolean(deleteTarget.inUse))}
                  className="h-11 px-5 rounded-lg bg-[#ef4444] hover:bg-red-600 text-white text-xs font-black flex items-center gap-2 transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444]/60"
                >
                  {isDeleting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  <span>
                    {isDeleting
                      ? "جاري الحذف..."
                      : deleteTarget.inUse
                        ? "فك الارتباط والحذف"
                        : "تأكيد الحذف"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
