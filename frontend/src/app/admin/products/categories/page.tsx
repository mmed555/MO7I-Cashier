"use client";

import { useState } from "react";
import Link from "next/link";
import {
  FolderTree,
  Plus,
  Search,
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  Edit2,
  Trash2,
  Package,
  Layers,
  Sparkles,
  ShoppingBag,
  Eye,
  CheckCircle2,
  X,
  ArrowRight,
  Globe,
  Tag,
  Boxes,
  AlertCircle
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

const INITIAL_CATEGORIES: Category[] = [
  {
    id: 1,
    code: "CAT-001",
    nameAr: "البقالة والأغذية الأساسية",
    nameEn: "Groceries & Staples",
    parentId: null,
    icon: "🌾",
    color: "#10b981",
    sortOrder: 1,
    isActive: true,
    showInStore: true,
    slug: "groceries",
    productsCount: 145,
    inventoryValue: 128500,
    children: [
      {
        id: 11,
        code: "CAT-001-1",
        nameAr: "الأرز والحبوب",
        nameEn: "Rice & Grains",
        parentId: 1,
        icon: "🍚",
        color: "#10b981",
        sortOrder: 1,
        isActive: true,
        showInStore: true,
        slug: "rice-grains",
        productsCount: 42,
        inventoryValue: 48000,
        children: [
          {
            id: 111,
            code: "CAT-001-1-1",
            nameAr: "أرز بسمتي",
            nameEn: "Basmati Rice",
            parentId: 11,
            icon: "🌾",
            color: "#10b981",
            sortOrder: 1,
            isActive: true,
            showInStore: true,
            slug: "basmati-rice",
            productsCount: 18,
            inventoryValue: 24000,
          },
          {
            id: 112,
            code: "CAT-001-1-2",
            nameAr: "أرز مصري",
            nameEn: "Egyptian Rice",
            parentId: 11,
            icon: "🌾",
            color: "#10b981",
            sortOrder: 2,
            isActive: true,
            showInStore: true,
            slug: "egyptian-rice",
            productsCount: 24,
            inventoryValue: 24000,
          },
        ],
      },
      {
        id: 12,
        code: "CAT-001-2",
        nameAr: "المكرونة والمعجنات",
        nameEn: "Pasta & Noodles",
        parentId: 1,
        icon: "🍝",
        color: "#10b981",
        sortOrder: 2,
        isActive: true,
        showInStore: true,
        slug: "pasta",
        productsCount: 38,
        inventoryValue: 22500,
      },
      {
        id: 13,
        code: "CAT-001-3",
        nameAr: "السكر والمحليات",
        nameEn: "Sugar & Sweeteners",
        parentId: 1,
        icon: "🍬",
        color: "#10b981",
        sortOrder: 3,
        isActive: true,
        showInStore: true,
        slug: "sugar",
        productsCount: 20,
        inventoryValue: 35000,
      },
    ],
  },
  {
    id: 2,
    code: "CAT-002",
    nameAr: "الألبان والأجبان والبيض",
    nameEn: "Dairy, Cheese & Eggs",
    parentId: null,
    icon: "🥛",
    color: "#3b82f6",
    sortOrder: 2,
    isActive: true,
    showInStore: true,
    slug: "dairy-eggs",
    productsCount: 88,
    inventoryValue: 84200,
    children: [
      {
        id: 21,
        code: "CAT-002-1",
        nameAr: "حليب طازج ومعبأ",
        nameEn: "Milk",
        parentId: 2,
        icon: "🥛",
        color: "#3b82f6",
        sortOrder: 1,
        isActive: true,
        showInStore: true,
        slug: "milk",
        productsCount: 30,
        inventoryValue: 28000,
      },
      {
        id: 22,
        code: "CAT-002-2",
        nameAr: "أجبان متنوعة",
        nameEn: "Cheese",
        parentId: 2,
        icon: "🧀",
        color: "#3b82f6",
        sortOrder: 2,
        isActive: true,
        showInStore: true,
        slug: "cheese",
        productsCount: 45,
        inventoryValue: 45000,
      },
    ],
  },
  {
    id: 3,
    code: "CAT-003",
    nameAr: "الزيوت والدهون والصلصات",
    nameEn: "Oils, Fats & Sauces",
    parentId: null,
    icon: "🫒",
    color: "#f59e0b",
    sortOrder: 3,
    isActive: true,
    showInStore: true,
    slug: "oils-sauces",
    productsCount: 65,
    inventoryValue: 92000,
  },
  {
    id: 4,
    code: "CAT-004",
    nameAr: "المشروبات والعصائر",
    nameEn: "Beverages & Drinks",
    parentId: null,
    icon: "🧃",
    color: "#8b5cf6",
    sortOrder: 4,
    isActive: true,
    showInStore: true,
    slug: "beverages",
    productsCount: 110,
    inventoryValue: 56000,
  },
];

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [search, setSearch] = useState("");
  const [expandedNodes, setExpandedNodes] = useState<Record<number, boolean>>({
    1: true,
    11: true,
    2: true,
  });
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(INITIAL_CATEGORIES[0]);
  const [modalOpen, setModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // Form State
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

  const toggleExpand = (id: number) => {
    setExpandedNodes((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleOpenAdd = (parentId: number | null = null) => {
    setIsEditing(false);
    setFormData({
      nameAr: "",
      nameEn: "",
      code: `CAT-${Math.floor(100 + Math.random() * 900)}`,
      parentId: parentId ? parentId.toString() : "",
      icon: "📦",
      color: "#10b981",
      sortOrder: "1",
      isActive: true,
      showInStore: true,
      slug: "",
      description: "",
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (cat: Category) => {
    setIsEditing(true);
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

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const newCat: Category = {
      id: isEditing && selectedCategory ? selectedCategory.id : Date.now(),
      code: formData.code,
      nameAr: formData.nameAr,
      nameEn: formData.nameEn,
      parentId: formData.parentId ? parseInt(formData.parentId) : null,
      icon: formData.icon,
      color: formData.color,
      sortOrder: parseInt(formData.sortOrder) || 1,
      isActive: formData.isActive,
      showInStore: formData.showInStore,
      slug: formData.slug || formData.nameAr.toLowerCase().replace(/\s+/g, "-"),
      productsCount: 0,
      inventoryValue: 0,
    };

    if (isEditing) {
      // In real app, update in tree
      setCategories((prev) =>
        prev.map((c) => (c.id === newCat.id ? { ...c, ...newCat } : c))
      );
      setSelectedCategory(newCat);
    } else {
      if (newCat.parentId) {
        // Add to parent children
        setCategories((prev) =>
          prev.map((c) => {
            if (c.id === newCat.parentId) {
              return { ...c, children: [...(c.children || []), newCat] };
            }
            return c;
          })
        );
      } else {
        setCategories([...categories, newCat]);
      }
      setSelectedCategory(newCat);
    }

    setModalOpen(false);
  };

  // Render Tree Node Recursively
  const renderTreeNode = (node: Category, level: number = 0) => {
    const hasChildren = node.children && node.children.length > 0;
    const isExpanded = expandedNodes[node.id];
    const isSelected = selectedCategory?.id === node.id;

    return (
      <div key={node.id} className="select-none">
        <div
          onClick={() => setSelectedCategory(node)}
          className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-all ${isSelected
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
                className={`p-1 rounded-md ${isSelected ? "text-white hover:bg-white/20" : "text-text-muted hover:bg-gray-200"}`}
              >
                {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            ) : (
              <span className="w-6" />
            )}

            <span className="text-base">{node.icon}</span>
            <span className="text-xs truncate">{node.nameAr}</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${isSelected ? "bg-white/20 text-white" : "bg-gray-200 text-text-muted"
                }`}
            >
              {node.productsCount}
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
            {node.children!.map((child) => renderTreeNode(child, level + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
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
              تنظيم شجري غير محدود للأصناف، تخصيص الأيقونات، والربط بالمتجر الإلكتروني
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

      {/* Main Grid: Tree View (Left) & Category Details / Stats (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* TREE VIEW PANEL (1 Col) */}
        <div className="bg-white rounded-2xl border border-border shadow-sm p-4 flex flex-col h-[650px]">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-border">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <FolderTree className="w-4 h-4 text-primary" /> هيكل الأقسام
            </h3>
            <span className="text-[11px] text-text-muted">انقر لعرض التفاصيل</span>
          </div>

          {/* Search in Tree */}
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

          {/* Tree Scrollable */}
          <div className="flex-1 overflow-y-auto space-y-1 pr-1">
            {categories.map((rootNode) => renderTreeNode(rootNode, 0))}
          </div>
        </div>

        {/* SELECTED CATEGORY DETAILS & ACTIONS (2 Cols) */}
        <div className="lg:col-span-2 space-y-6">
          {selectedCategory ? (
            <>
              {/* Category Info Header Card */}
              <div className="bg-white rounded-2xl border border-border shadow-sm p-6">
                <div className="flex items-start justify-between">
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
                      <p className="text-xs text-text-muted font-medium mt-0.5">{selectedCategory.nameEn || "No English Name"}</p>
                      <div className="flex items-center gap-2 mt-2">
                        {selectedCategory.isActive ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            نشط ويعمل
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-text-muted">
                            موقوف
                          </span>
                        )}
                        {selectedCategory.showInStore && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                            <Globe className="w-3 h-3" /> متاح بالمتجر أونلاين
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
                  </div>
                </div>

                {/* Metrics for this Category */}
                <div className="grid grid-cols-3 gap-4 mt-6 pt-5 border-t border-border">
                  <div className="p-3.5 bg-gray-50 rounded-xl border border-border text-right">
                    <span className="text-[11px] font-bold text-text-muted block">عدد الأصناف التابعة</span>
                    <span className="text-xl font-black text-foreground mt-1 block">
                      {selectedCategory.productsCount} صنف
                    </span>
                  </div>

                  <div className="p-3.5 bg-gray-50 rounded-xl border border-border text-right">
                    <span className="text-[11px] font-bold text-text-muted block">قيمة المخزون الحالي</span>
                    <span className="text-xl font-black text-primary mt-1 block">
                      {selectedCategory.inventoryValue.toLocaleString()} ج.م
                    </span>
                  </div>

                  <div className="p-3.5 bg-gray-50 rounded-xl border border-border text-right">
                    <span className="text-[11px] font-bold text-text-muted block">رابط المتجر (Slug)</span>
                    <span className="text-xs font-mono font-bold text-text-muted mt-2 block truncate">
                      /{selectedCategory.slug}
                    </span>
                  </div>
                </div>
              </div>

              {/* Category Rules & Guidelines Box */}
              <div className="bg-amber-50/60 border border-amber-200/80 rounded-2xl p-5 text-amber-900 text-xs space-y-2">
                <h4 className="font-bold flex items-center gap-1.5 text-amber-800">
                  <AlertCircle className="w-4 h-4 text-amber-600" /> قواعد الحماية الصارمة للأقسام:
                </h4>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-amber-800/90 leading-relaxed">
                  <li>لا يمكن حذف أي قسم يحتوي على أصناف مسجلة حتى يتم نقل الأصناف لقسم آخر.</li>
                  <li>لا يمكن حذف قسم رئيسي إذا كان متفرعاً منه أقسام فرعية أخرى.</li>
                  <li>جميع الأقسام الفرعية ترث خصائص الفلترة السريعة في شاشة الكاشير (POS).</li>
                </ul>
              </div>
            </>
          ) : (
            <div className="h-64 bg-white rounded-2xl border border-border flex items-center justify-center text-text-muted text-xs">
              اختر قسماً من الشجرة لعرض التفاصيل
            </div>
          )}
        </div>
      </div>

      {/* ADD / EDIT CATEGORY MODAL */}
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
                    placeholder="مثال: البقالة والأغذية"
                    value={formData.nameAr}
                    onChange={(e) => setFormData({ ...formData, nameAr: e.target.value })}
                    className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">الاسم بالإنجليزية</label>
                  <input
                    type="text"
                    placeholder="e.g. Groceries"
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
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-mono font-semibold outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">الأيقونة (Emoji)</label>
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
                <label className="block text-xs font-bold mb-1">القسم الأب (Parent Category)</label>
                <select
                  value={formData.parentId}
                  onChange={(e) => setFormData({ ...formData, parentId: e.target.value })}
                  className="w-full bg-gray-50 border border-border rounded-xl p-2.5 text-xs font-semibold outline-none focus:border-primary"
                >
                  <option value="">بدون (قسم رئيسي Level 1)</option>
                  {categories.map((cat) => (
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
                  <span>إظهار في متجر العملاء أونلاين</span>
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
                  className="flex-2 py-2.5 bg-primary hover:bg-primary/90 text-white font-black rounded-xl text-xs shadow-md shadow-primary/20 flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isEditing ? "تحديث القسم" : "إضافة إلى الشجرة"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
