"use client";

import { useEffect, useState } from "react";
import { 
  Palette, 
  Plus, 
  Check, 
  Edit, 
  Trash2, 
  Sparkles, 
  RefreshCw,
  Sun,
  Moon,
  Eye
} from "lucide-react";
import { 
  superAdminApi, 
  type ThemeRecord, 
  type UpsertThemeDto 
} from "@/lib/super-admin-api";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

export default function ThemesPage() {
  const [themes, setThemes] = useState<ThemeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeThemeId, setActiveThemeId] = useState<number | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingTheme, setEditingTheme] = useState<ThemeRecord | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Form state
  const [formData, setFormData] = useState<{
    name: string;
    slug: string;
    is_default: boolean;
    primaryColor: string;
    secondaryColor: string;
    surfaceColor: string;
    textColor: string;
    radius: string;
  }>({
    name: "",
    slug: "",
    is_default: false,
    primaryColor: "#0F4C3A",
    secondaryColor: "#ff8c00",
    surfaceColor: "#ffffff",
    textColor: "#111827",
    radius: "0.75rem",
  });

  const loadThemes = async () => {
    setLoading(true);
    try {
      const [listRes, activeRes] = await Promise.allSettled([
        superAdminApi.listThemes(),
        superAdminApi.getActiveTheme(),
      ]);

      if (listRes.status === "fulfilled") {
        setThemes(Array.isArray(listRes.value) ? listRes.value : []);
      }
      if (activeRes.status === "fulfilled" && activeRes.value) {
        setActiveThemeId(activeRes.value.id);
      }
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل تحميل الثيمات" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadThemes();
  }, []);

  const openCreateModal = () => {
    setEditingTheme(null);
    setFormData({
      name: "",
      slug: "",
      is_default: false,
      primaryColor: "#0F4C3A",
      secondaryColor: "#ff8c00",
      surfaceColor: "#ffffff",
      textColor: "#111827",
      radius: "0.75rem",
    });
    setShowModal(true);
  };

  const openEditModal = (theme: ThemeRecord) => {
    setEditingTheme(theme);
    setFormData({
      name: theme.name,
      slug: theme.slug || "",
      is_default: theme.is_default || false,
      primaryColor: String(theme.properties?.primaryColor || "#0F4C3A"),
      secondaryColor: String(theme.properties?.secondaryColor || "#ff8c00"),
      surfaceColor: String(theme.properties?.surfaceColor || "#ffffff"),
      textColor: String(theme.properties?.textColor || "#111827"),
      radius: String(theme.properties?.radius || "0.75rem"),
    });
    setShowModal(true);
  };

  const handleSaveTheme = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) return;

    setSubmitting(true);
    try {
      const payload: UpsertThemeDto = {
        name: formData.name,
        slug: formData.slug || formData.name.toLowerCase().replace(/\s+/g, "-"),
        is_default: formData.is_default,
        properties: {
          primaryColor: formData.primaryColor,
          secondaryColor: formData.secondaryColor,
          surfaceColor: formData.surfaceColor,
          textColor: formData.textColor,
          radius: formData.radius,
        },
      };

      if (editingTheme) {
        await superAdminApi.updateTheme(editingTheme.id, payload);
        setToast({ type: "success", message: "تم تحديث الثيم بنجاح!" });
      } else {
        await superAdminApi.createTheme(payload);
        setToast({ type: "success", message: "تم إنشاء الثيم الجديد بنجاح!" });
      }

      setShowModal(false);
      loadThemes();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل حفظ الثيم" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleActivate = async (id: number) => {
    try {
      await superAdminApi.activateTheme(id);
      setActiveThemeId(id);
      setToast({ type: "success", message: "تم تفعيل الثيم في كامل المنصة بنجاح!" });
      loadThemes();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل تفعيل الثيم" });
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("هل أنت متأكد من حذف هذا الثيم؟")) return;
    try {
      await superAdminApi.deleteTheme(id);
      setToast({ type: "success", message: "تم حذف الثيم بنجاح" });
      loadThemes();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل حذف الثيم" });
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-gray-900 flex items-center gap-3">
            <Palette className="w-8 h-8 text-primary" />
            محرك الثيمات والتصميم (Theme Engine)
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            إدارة وتخصيص أنماط العرض، الألوان الأساسية، الحواف وهوية النظام العامة.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadThemes}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 font-bold text-gray-700 text-sm transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            تحديث
          </button>
          <button
            onClick={openCreateModal}
            className="flex items-center gap-2 bg-primary hover:bg-primary/90 text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            إنشاء ثيم جديد
          </button>
        </div>
      </div>

      {/* Toast Alert */}
      {toast && (
        <div
          className={`p-4 rounded-xl text-sm font-bold flex items-center justify-between ${
            toast.type === "success"
              ? "bg-green-50 text-green-800 border border-green-200"
              : "bg-red-50 text-red-800 border border-red-200"
          }`}
        >
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="text-xs underline mr-4">
            إغلاق
          </button>
        </div>
      )}

      {/* Themes Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {themes.map((theme) => {
          const isActive = theme.id === activeThemeId || theme.is_default;
          const pCol = String(theme.properties?.primaryColor || "#0F4C3A");
          const sCol = String(theme.properties?.secondaryColor || "#ff8c00");

          return (
            <div
              key={theme.id}
              className={`bg-white rounded-2xl border transition-all overflow-hidden flex flex-col shadow-sm ${
                isActive ? "border-primary ring-2 ring-primary/20" : "border-gray-200 hover:border-gray-300"
              }`}
            >
              {/* Theme Preview Banner */}
              <div
                className="h-28 p-4 flex items-center justify-between"
                style={{
                  background: `linear-gradient(135deg, ${pCol} 0%, ${sCol} 100%)`,
                }}
              >
                <div className="bg-white/90 backdrop-blur-sm px-3 py-1 rounded-full text-xs font-bold text-gray-900 shadow-sm flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" style={{ color: pCol }} />
                  {theme.name}
                </div>
                {isActive && (
                  <span className="bg-white text-primary text-xs font-black px-3 py-1 rounded-full shadow-sm flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> مفعّل حالياً
                  </span>
                )}
              </div>

              {/* Theme details */}
              <div className="p-5 flex-1 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-gray-900 text-lg">{theme.name}</h3>
                  <span className="font-mono text-xs text-gray-400">{theme.slug}</span>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500">اللون الرئيسي:</span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-4 h-4 rounded-full border border-gray-200 shadow-xs"
                        style={{ backgroundColor: pCol }}
                      />
                      <span className="font-mono text-gray-700 font-bold">{pCol}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-gray-500">اللون الثانوي:</span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-4 h-4 rounded-full border border-gray-200 shadow-xs"
                        style={{ backgroundColor: sCol }}
                      />
                      <span className="font-mono text-gray-700 font-bold">{sCol}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-gray-500">حواف العناصر (Radius):</span>
                    <span className="font-mono text-gray-700 font-bold">
                      {String(theme.properties?.radius || "0.75rem")}
                    </span>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="p-4 bg-gray-50/70 border-t border-gray-100 flex items-center gap-2">
                {!isActive ? (
                  <button
                    onClick={() => handleActivate(theme.id)}
                    className="flex-1 bg-primary hover:bg-primary/90 text-white py-2 rounded-xl text-xs font-bold transition-colors shadow-xs"
                  >
                    تفعيل كافتراضي
                  </button>
                ) : (
                  <div className="flex-1 text-center py-2 text-xs font-bold text-green-700 bg-green-50 rounded-xl">
                    الثيم النشط
                  </div>
                )}

                <button
                  onClick={() => openEditModal(theme)}
                  className="p-2 border border-gray-200 hover:bg-white text-gray-700 rounded-xl transition-colors"
                  title="تعديل الثيم"
                >
                  <Edit className="w-4 h-4" />
                </button>

                <button
                  onClick={() => handleDelete(theme.id)}
                  className="p-2 border border-red-200 hover:bg-red-50 text-red-600 rounded-xl transition-colors"
                  title="حذف الثيم"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}

        {loading && themes.length === 0 && (
          <div className="col-span-3 grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-48 w-full rounded-2xl" />
            ))}
          </div>
        )}
        {themes.length === 0 && !loading && (
          <div className="col-span-3 border-2 border-dashed border-gray-200 rounded-2xl">
            <EmptyState
              icon={Palette}
              title="لا توجد ثيمات بعد"
              description="أنشئ ثيمك الأول لتعريف الألوان والهوية، ثم فعّله ليُطبَّق على المنصة والمشتركين الجدد."
              actionLabel="إنشاء ثيم جديد"
              onAction={() => {
                setEditingTheme(null);
                setShowModal(true);
              }}
            />
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <h2 className="text-xl font-black text-gray-900 mb-4">
              {editingTheme ? "تعديل الثيم" : "إنشاء ثيم جديد"}
            </h2>

            <form onSubmit={handleSaveTheme} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">اسم الثيم *</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: الثيم الزمردي الحديث"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">المعرف (Slug)</label>
                <input
                  type="text"
                  placeholder="emerald-modern"
                  value={formData.slug}
                  onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl font-mono text-xs focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">اللون الرئيسي</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={formData.primaryColor}
                      onChange={(e) => setFormData({ ...formData, primaryColor: e.target.value })}
                      className="w-10 h-10 border border-gray-200 rounded-xl cursor-pointer"
                    />
                    <input
                      type="text"
                      value={formData.primaryColor}
                      onChange={(e) => setFormData({ ...formData, primaryColor: e.target.value })}
                      className="flex-1 px-2 py-2 border border-gray-200 rounded-xl font-mono text-xs text-center"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">اللون الثانوي</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={formData.secondaryColor}
                      onChange={(e) => setFormData({ ...formData, secondaryColor: e.target.value })}
                      className="w-10 h-10 border border-gray-200 rounded-xl cursor-pointer"
                    />
                    <input
                      type="text"
                      value={formData.secondaryColor}
                      onChange={(e) => setFormData({ ...formData, secondaryColor: e.target.value })}
                      className="flex-1 px-2 py-2 border border-gray-200 rounded-xl font-mono text-xs text-center"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">استدارة الحواف (Radius)</label>
                <select
                  value={formData.radius}
                  onChange={(e) => setFormData({ ...formData, radius: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary/20 focus:outline-none"
                >
                  <option value="0.25rem">صغيرة (0.25rem)</option>
                  <option value="0.5rem">متوسطة (0.5rem)</option>
                  <option value="0.75rem">كبيرة (0.75rem)</option>
                  <option value="1rem">دائرية حديثة (1rem)</option>
                  <option value="9999px">كاملة الاستدارة (Pill)</option>
                </select>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="is_default"
                  checked={formData.is_default}
                  onChange={(e) => setFormData({ ...formData, is_default: e.target.checked })}
                  className="rounded border-gray-300 text-primary focus:ring-primary"
                />
                <label htmlFor="is_default" className="text-xs font-bold text-gray-700 cursor-pointer">
                  تعيين كثيم افتراضي لكافة المستخدمين الجدد
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-gray-700 text-xs font-bold hover:bg-gray-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-bold shadow-xs disabled:opacity-50"
                >
                  {submitting ? "جاري الحفظ..." : "حفظ الثيم"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
