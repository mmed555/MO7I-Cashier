"use client";

import { useState, useEffect, useCallback } from "react";
import { authFetch } from "@/lib/api";
import { useStoreCurrency, formatArNumber } from "@/lib/store-currency";
import Link from "next/link";
import {
  FolderTree,
  Plus,
  Search,
  ChevronRight,
  ChevronDown,
  Edit2,
  Trash2,
  CheckCircle2,
  X,
  ArrowRight,
  Globe,
  AlertCircle,
  Loader2,
} from "lucide-react";

interface Category {
  id: number;
  code: string;
  nameAr: string;
  nameEn: string;
  parentId: number | null;
  icon: string;
  color: string;
  sortOrder: number;
  isActive: boolean;
  showInStore: boolean;
  slug: string;
  productsCount: number;
  inventoryValue: number;
  children?: Category[];
}

function mapApiCategory(raw: Record<string, unknown>): Category {
  const id = Number(raw.id ?? 0);
  return {
    id,
    code: String(raw.code || `CAT-${String(id).padStart(3, "0")}`),
    nameAr: String(raw.name ?? raw.name_ar ?? ""),
    nameEn: String(raw.name_en ?? ""),
    parentId: raw.parent_id !== null && raw.parent_id !== undefined ? Number(raw.parent_id) : null,
    icon: "📦",
    color: "#10b981",
    sortOrder: Number(raw.sort_order ?? 0),
    isActive: raw.is_active !== false,
    showInStore: true,
    slug: String(raw.slug ?? `cat-${id}`),
    productsCount: Number(raw.products_count ?? 0),
    inventoryValue: Number(raw.inventory_value ?? 0),
  };
}

function buildCategoryTree(flat: Category[]): Category[] {
  const byId = new Map<number, Category>();
  for (const item of flat) {
    byId.set(item.id, { ...item, children: [] });
  }
  const roots: Category[] = [];
  for (const node of byId.values()) {
    if (node.parentId && byId.has(node.parentId)) {
      byId.get(node.parentId)!.children!.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export function CategoriesManager() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [flatCategories, setFlatCategories] = useState<Category[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [expandedNodes, setExpandedNodes] = useState<Record<number, boolean>>({});
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [formData, setFormData] = useState({
    nameAr: "",
    nameEn: "",
    code: "",
    parentId: "",
    icon: "📦",
    color: "#10b981",
    sortOrder: "1",
    isActive: true,
    showInStore: true,
    slug: "",
    description: "",
  });

  const fetchCategories = useCallback(async (selectId?: number) => {
    setIsLoading(true);
    try {
      const res = await authFetch("/api/product-categories");
      const data = await res.json().catch(() => null);
      if (res.ok && data?.status === "success" && Array.isArray(data.data)) {
        const flat = (data.data as Array<Record<string, unknown>>).map(mapApiCategory);
        const tree = buildCategoryTree(flat);
        setFlatCategories(flat);
        setCategories(tree);
        if (selectId) {
          const found = flat.find((c) => c.id === selectId) ?? null;
          setSelectedCategory(found);
        } else if (flat.length > 0) {
          setSelectedCategory((prev) => (prev ? flat.find((c) => c.id === prev.id) ?? flat[0] : flat[0]));
        } else {
          setSelectedCategory(null);
        }
        return;
      }
      setFlatCategories([]);
      setCategories([]);
    } catch (err) {
      console.error("Error loading categories:", err);
      setFlatCategories([]);
      setCategories([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const toggleExpand = (id: number) => {
    setExpandedNodes((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleOpenAdd = (parentId: number | null = null) => {
    setIsEditing(false);
    setFormData({
      nameAr: "",
      nameEn: "",
      code: "",
      parentId: parentId ? parentId.toString() : "",
      icon: "📦",
      color: "#10b981",
      sortOrder: String(flatCategories.length + 1),
      isActive: true,
      showInStore: true,
      slug: "",
      description: "",
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (cat: Category) => {
    setIsEditing(true);
    setSelectedCategory(cat);
    setFormData({
      nameAr: cat.nameAr,
      nameEn: cat.nameEn,
      code: cat.code,
      parentId: cat.parentId ? cat.parentId.toString() : "",
      icon: cat.icon || "📦",
      color: cat.color || "#10b981",
      sortOrder: cat.sortOrder.toString(),
      isActive: cat.isActive,
      showInStore: cat.showInStore,
      slug: cat.slug,
      description: "",
    });
    setModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formData.nameAr.trim();
    if (!trimmedName) {
      setFeedback({ type: "error", message: "يرجى إدخال اسم التصنيف بالعربية" });
      return;
    }

    setIsSaving(true);
    setFeedback(null);
    try {
      const payload = {
        name: trimmedName,
        name_en: formData.nameEn.trim() || null,
        code: formData.code.trim() || null,
        parent_id: formData.parentId ? parseInt(formData.parentId, 10) : null,
        sort_order: parseInt(formData.sortOrder, 10) || 0,
        is_active: formData.isActive,
      };

      const isEditMode = isEditing && selectedCategory;
      const res = await authFetch(
        isEditMode ? `/api/product-categories/${selectedCategory.id}` : "/api/product-categories",
        {
          method: isEditMode ? "PUT" : "POST",
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.status === "error") {
        throw new Error(data?.message || "تعذر حفظ التصنيف");
      }

      const savedId = Number(data?.data?.id ?? selectedCategory?.id ?? 0);
      if (payload.parent_id) {
        setExpandedNodes((prev) => ({ ...prev, [payload.parent_id!]: true }));
      }
      setModalOpen(false);
      setIsSaving(false);
      setFeedback({
        type: "success",
        message: data?.message || (isEditMode ? "تم تحديث التصنيف بنجاح." : "تم إنشاء التصنيف بنجاح."),
      });
      void fetchCategories(savedId || undefined);
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "تعذر حفظ التصنيف.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    if (cat.productsCount > 0 || (cat.children && cat.children.length > 0)) {
      setFeedback({
        type: "error",
        message: "لا يمكن حذف قسم يحتوي على أصناف أو أقسام فرعية.",
      });
      return;
    }
    if (!confirm(`هل أنت متأكد من حذف التصنيف "${cat.nameAr}"؟`)) return;
    try {
      const res = await authFetch(`/api/product-categories/${cat.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.message || "تعذر حذف التصنيف");
      }
      await fetchCategories();
      setFeedback({ type: "success", message: data?.message || "تم حذف التصنيف بنجاح." });
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "تعذر حذف التصنيف.",
      });
    }
  };

  const normalizedSearch = search.trim().toLowerCase();
  const matchesTreeSearch = (node: Category): boolean => {
    if (!normalizedSearch) return true;
    if (
      node.nameAr.toLowerCase().includes(normalizedSearch) ||
      node.nameEn.toLowerCase().includes(normalizedSearch) ||
      node.code.toLowerCase().includes(normalizedSearch)
    ) {
      return true;
    }
    return (node.children || []).some(matchesTreeSearch);
  };

  const visibleRoots = categories.filter(matchesTreeSearch);

  const renderTreeNode = (node: Category, level: number = 0) => {
    const visibleChildren = (node.children || []).filter(matchesTreeSearch);
    const hasChildren = visibleChildren.length > 0;
    const isExpanded = expandedNodes[node.id] || Boolean(normalizedSearch);
    const isSelected = selectedCategory?.id === node.id;

    return (
      <div key={node.id} className="select-none">
        <div
          onClick={() => setSelectedCategory(node)}
          className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-all ${
            isSelected
              ? "bg-primary text-white font-bold shadow-md shadow-primary/20"
              : "hover:bg-gray-100 text-foreground"
          }`}
          style={{ paddingRight: `${level * 18 + 10}px` }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {hasChildren ? (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleExpand(node.id);
                }}
                className={`p-1 rounded-md ${
                  isSelected ? "text-white hover:bg-white/20" : "text-text-muted hover:bg-gray-200"
                }`}
              >
                {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            ) : (
              <span className="w-6" />
            )}

            <span className="text-base">{node.icon}</span>
            <span className="text-xs truncate">{node.nameAr}</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
                isSelected ? "bg-white/20 text-white" : "bg-gray-200 text-text-muted"
              }`}
            >
              {formatArNumber(node.productsCount, { maximumFractionDigits: 0 })}
            </span>
          </div>

          <div className="flex items-center gap-1 opacity-80 hover:opacity-100">
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleOpenAdd(node.id);
              }}
              title="إضافة قسم فرعي هنا"
              className={`p-1 rounded-lg ${isSelected ? "hover:bg-white/20" : "hover:bg-gray-200 text-text-muted"}`}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="border-r border-gray-200 mr-4 my-0.5 space-y-0.5">
            {visibleChildren.map((child) => renderTreeNode(child, level + 1))}
          </div>
        )}
      </div>
    );
  };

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
              شجرة الأقسام والتصنيفات
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              تنظيم شجري للأصناف والأقسام الفرعية والربط الفوري مع نموذج الأصناف والمتجر الإلكتروني
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => handleOpenAdd(null)}
            className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة قسم رئيسي جديد</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-bold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-border shadow-sm p-4 flex flex-col h-[650px]">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-border">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <FolderTree className="w-4 h-4 text-primary" /> هيكل الأقسام ({formatArNumber(flatCategories.length, { maximumFractionDigits: 0 })})
            </h3>
            <span className="text-[11px] text-text-muted">انقر لعرض التفاصيل</span>
          </div>

          <div className="relative mb-3">
            <Search className="w-4 h-4 text-text-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="بحث في شجرة الأقسام..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-gray-50 border border-border rounded-xl pr-9 pl-3 py-2 text-xs font-semibold outline-none focus:border-primary focus:bg-white text-foreground"
            />
          </div>

          <div className="flex-1 overflow-y-auto space-y-1 pr-1">
            {isLoading ? (
              <p className="text-center text-xs text-text-muted py-8 font-bold">جاري تحميل التصنيفات...</p>
            ) : visibleRoots.length === 0 ? (
              <div className="text-center text-text-muted py-8">
                <FolderTree className="w-8 h-8 mx-auto text-border mb-2" />
                <p className="font-bold text-xs">لا توجد تصنيفات مسجلة بعد</p>
                <p className="text-[10px] mt-1">اضغط على «إضافة قسم رئيسي جديد» لإنشاء أول تصنيف لمتجرك</p>
              </div>
            ) : (
              visibleRoots.map((rootNode) => renderTreeNode(rootNode, 0))
            )}
          </div>
        </div>

        <div className="lg:col-span-2 space-y-6">
          {selectedCategory ? (
            <>
              <div className="bg-white rounded-2xl border border-border shadow-sm p-6">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-4">
                    <div
                      className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl shadow-sm border border-border"
                      style={{ backgroundColor: `${selectedCategory.color}15` }}
                    >
                      {selectedCategory.icon}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-black text-foreground">{selectedCategory.nameAr}</h3>
                        <span className="text-xs text-text-muted font-mono bg-gray-100 px-2 py-0.5 rounded-md">
                          {selectedCategory.code}
                        </span>
                      </div>
                      <p className="text-xs text-text-muted font-medium mt-0.5">
                        {selectedCategory.nameEn || "بدون اسم إنجليزي"}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        {selectedCategory.isActive ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0]">
                            نشط ويعمل
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-text-muted">
                            موقوف
                          </span>
                        )}
                        {selectedCategory.showInStore && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                            <Globe className="w-3 h-3" /> متاح بالمتجر الإلكتروني
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleOpenEdit(selectedCategory)}
                      className="flex items-center gap-1.5 px-3 py-2 bg-gray-100 hover:bg-gray-200 text-foreground rounded-xl text-xs font-bold transition-all"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>تعديل</span>
                    </button>
                    <button
                      onClick={() => handleOpenAdd(selectedCategory.id)}
                      className="flex items-center gap-1.5 px-3 py-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-xs font-bold transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة فرعي</span>
                    </button>
                    <button
                      onClick={() => handleDeleteCategory(selectedCategory)}
                      className="flex items-center gap-1.5 px-3 py-2 bg-red-50 hover:bg-red-100 text-red-700 rounded-xl text-xs font-bold transition-all"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4 mt-6 pt-5 border-t border-border">
                  <div className="p-3.5 bg-gray-50 rounded-xl border border-border text-right">
                    <span className="text-[11px] font-bold text-text-muted block">عدد الأصناف التابعة</span>
                    <span className="text-xl font-black text-foreground mt-1 block">
                      {formatArNumber(selectedCategory.productsCount, { maximumFractionDigits: 0 })} صنف
                    </span>
                  </div>

                  <div className="p-3.5 bg-gray-50 rounded-xl border border-border text-right">
                    <span className="text-[11px] font-bold text-text-muted block">قيمة المخزون الحالي</span>
                    <span className="text-xl font-black text-primary mt-1 block">
                      {formatArNumber(selectedCategory.inventoryValue, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currencySymbol}
                    </span>
                  </div>

                  <div className="p-3.5 bg-gray-50 rounded-xl border border-border text-right">
                    <span className="text-[11px] font-bold text-text-muted block">رابط القسم بالمتجر</span>
                    <span className="text-xs font-mono font-bold text-text-muted mt-2 block truncate" dir="ltr">
                      /{selectedCategory.slug}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-amber-50/60 border border-amber-200/80 rounded-2xl p-5 text-amber-900 text-xs space-y-2">
                <h4 className="font-bold flex items-center gap-1.5 text-amber-800">
                  <AlertCircle className="w-4 h-4 text-amber-600" /> قواعد الحماية للأقسام:
                </h4>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-amber-800/90 leading-relaxed">
                  <li>لا يمكن حذف أي قسم يحتوي على أصناف مسجلة حتى يتم نقل الأصناف لقسم آخر.</li>
                  <li>لا يمكن حذف قسم رئيسي إذا كان متفرعاً منه أقسام فرعية أخرى.</li>
                  <li>جميع التصنيفات المضافة هنا تظهر مباشرة في نموذج إضافة وتعديل الأصناف وفي شاشة الكاشير.</li>
                </ul>
              </div>
            </>
          ) : (
            <div className="h-64 bg-white rounded-2xl border border-border flex items-center justify-center text-text-muted text-xs">
              اختر قسماً من الشجرة أو أضف قسماً جديداً لعرض التفاصيل
            </div>
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-border shadow-2xl w-full max-w-lg p-6 animate-in fade-in zoom-in-95 duration-200 text-foreground">
            <div className="flex items-center justify-between pb-4 border-b border-border">
              <div>
                <h3 className="text-lg font-black">
                  {isEditing ? "تعديل بيانات القسم" : "إضافة قسم جديد إلى الشجرة"}
                </h3>
                <p className="text-xs text-text-muted">حدد بيانات وتصنيف ومظهر القسم</p>
              </div>
              <button onClick={() => setModalOpen(false)} className="p-2 rounded-xl text-text-muted hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="space-y-4 my-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">اسم القسم (عربي) *</label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: المشروبات والقهوة"
                    value={formData.nameAr}
                    onChange={(e) => setFormData({ ...formData, nameAr: e.target.value })}
                    className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">الاسم بالإنجليزية (اختياري)</label>
                  <input
                    type="text"
                    placeholder="e.g. Beverages"
                    value={formData.nameEn}
                    onChange={(e) => setFormData({ ...formData, nameEn: e.target.value })}
                    className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">كود القسم</label>
                  <input
                    type="text"
                    placeholder="يُولّد تلقائياً"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-mono font-semibold outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">الأيقونة</label>
                  <input
                    type="text"
                    value={formData.icon}
                    onChange={(e) => setFormData({ ...formData, icon: e.target.value })}
                    className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs text-center font-semibold outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">ترتيب العرض</label>
                  <input
                    type="number"
                    value={formData.sortOrder}
                    onChange={(e) => setFormData({ ...formData, sortOrder: e.target.value })}
                    className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">القسم الأب (اختياري)</label>
                <select
                  value={formData.parentId}
                  onChange={(e) => setFormData({ ...formData, parentId: e.target.value })}
                  className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary"
                >
                  <option value="">بدون (قسم رئيسي)</option>
                  {flatCategories
                    .filter((cat) => !isEditing || cat.id !== selectedCategory?.id)
                    .map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.nameAr} ({cat.code})
                      </option>
                    ))}
                </select>
              </div>

              <div className="pt-2 border-t border-border flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={formData.showInStore}
                    onChange={(e) => setFormData({ ...formData, showInStore: e.target.checked })}
                    className="w-4 h-4 rounded text-primary focus:ring-primary"
                  />
                  <span>إظهار في متجر العملاء الإلكتروني</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                    className="w-4 h-4 rounded text-primary focus:ring-primary"
                  />
                  <span>حالة القسم نشط</span>
                </label>
              </div>

              <div className="flex gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 py-2.5 bg-gray-100 text-text-muted font-bold rounded-xl text-xs hover:bg-gray-200"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex-2 py-2.5 bg-primary hover:bg-primary/90 text-white font-black rounded-xl text-xs shadow-md shadow-primary/20 flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>{isSaving ? "جاري الحفظ..." : isEditing ? "تحديث القسم" : "حفظ وإضافة القسم"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
