"use client";

import { useEffect, useState } from "react";
import { 
  Folder, 
  File, 
  Plus, 
  Edit, 
  Trash2, 
  Settings, 
  ChevronDown, 
  ChevronRight, 
  Save, 
  Check, 
  X,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Shield,
  LayoutDashboard,
  ShoppingCart,
  ReceiptText,
  Undo2,
  Package,
  List,
  BarChart3,
  TrendingUp,
  CreditCard,
  MessageSquare,
  Users,
  Lock,
  ShieldAlert,
  Wrench,
  Globe,
  Layers,
} from "lucide-react";
import Dropdown from "../../../components/Dropdown";
import Alert from "../../../components/Alert";
import { EmptyState } from "@/components/ui/empty-state";

// Map string icon names to Lucide icon components
const iconComponentMap: any = {
  LayoutDashboard,
  ShoppingCart,
  ReceiptText,
  Undo2,
  Package,
  List,
  BarChart3,
  TrendingUp,
  Settings,
  Users,
  CreditCard,
  MessageSquare,
  Folder,
  Lock,
  ShieldAlert,
  Wrench
};

const iconOptions = [
  { value: "LayoutDashboard", label: "لوحة التحكم", icon: LayoutDashboard },
  { value: "ShoppingCart", label: "كاشير/سلة مبيعات", icon: ShoppingCart },
  { value: "ReceiptText", label: "فاتورة/دفع", icon: ReceiptText },
  { value: "Undo2", label: "مرتجعات", icon: Undo2 },
  { value: "Package", label: "مخزن/منتج", icon: Package },
  { value: "List", label: "قائمة", icon: List },
  { value: "BarChart3", label: "مخططات بيانية", icon: BarChart3 },
  { value: "TrendingUp", label: "تقارير أداء", icon: TrendingUp },
  { value: "Users", label: "عملاء/مستخدمين", icon: Users },
  { value: "CreditCard", label: "باقات/دفع", icon: CreditCard },
  { value: "MessageSquare", label: "مقترحات/محادثة", icon: MessageSquare },
  { value: "Folder", label: "مجلد/تصنيف", icon: Folder },
  { value: "Lock", label: "أمان/قفل", icon: Lock },
  { value: "ShieldAlert", label: "صلاحيات/حماية", icon: ShieldAlert },
  { value: "Wrench", label: "إعدادات/صيانة", icon: Wrench },
];

export default function PagesManagementPage() {
  const [pages, setPages] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedNodes, setExpandedNodes] = useState<Record<number, boolean>>({});
  
  // Form Drawer states
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingPage, setEditingPage] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  // Form input fields
  const [parentId, setParentId] = useState<string>("null");
  const [pageKey, setPageKey] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [routePath, setRoutePath] = useState("");
  const [iconClass, setIconClass] = useState("Folder");
  const [sortOrder, setSortOrder] = useState(0);
  const [isMenuItem, setIsMenuItem] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [status, setStatus] = useState<"active" | "maintenance" | "disabled" | "coming_soon">("active");
  const [statusMessage, setStatusMessage] = useState("");
  const [requiredFeature, setRequiredFeature] = useState("");
  
  // Actions Meta Editor
  const [actions, setActions] = useState<any[]>([]);
  const [newActionKey, setNewActionKey] = useState("");
  const [newActionAr, setNewActionAr] = useState("");
  const [newActionEn, setNewActionEn] = useState("");

  // Toast System
  const [toast, setToast] = useState<{ type: "success" | "danger" | "warning" | "info"; title: string; description?: string } | null>(null);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Load Pages Hierarchical Tree
  const fetchTree = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/system-pages?tree=true");
      if (res.ok) {
        const data = await res.json();
        setPages(data);
        // Expand folders by default
        const initExpanded: Record<number, boolean> = {};
        data.forEach((p: any) => {
          if (p.children && p.children.length > 0) {
            initExpanded[p.id] = true;
          }
        });
        setExpandedNodes(initExpanded);
      }
    } catch (err) {
      console.error(err);
      setToast({ type: "danger", title: "خطأ في الاتصال", description: "فشل تحميل شجرة الصفحات." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTree();
  }, []);

  const toggleExpand = (id: number) => {
    setExpandedNodes(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleOpenAddForm = (parentVal: string = "null") => {
    setEditingPage(null);
    setParentId(parentVal);
    setPageKey("");
    setNameAr("");
    setNameEn("");
    setRoutePath("");
    setIconClass(parentVal === "null" ? "Folder" : "ReceiptText");
    setSortOrder(pages.length + 1);
    setIsMenuItem(true);
    setIsActive(true);
    setStatus("active");
    setStatusMessage("");
    setRequiredFeature("");
    setActions([]);
    setNewActionKey("");
    setNewActionAr("");
    setNewActionEn("");
    setDrawerOpen(true);
  };

  const handleOpenEditForm = (page: any) => {
    setEditingPage(page);
    setParentId(page.parent_id ? String(page.parent_id) : "null");
    setPageKey(page.page_key);
    setNameAr(page.name_ar);
    setNameEn(page.name_en);
    setRoutePath(page.route_path || "");
    setIconClass(page.icon_class || "Folder");
    setSortOrder(page.sort_order || 0);
    setIsMenuItem(page.is_menu_item);
    setIsActive(page.is_active);
    setStatus(page.status || "active");
    setStatusMessage(page.status_message || "");
    setRequiredFeature(page.required_feature || "");
    setActions(page.actions || []);
    setNewActionKey("");
    setNewActionAr("");
    setNewActionEn("");
    setDrawerOpen(true);
  };

  // Add sub-action local state helper
  const handleAddActionRow = () => {
    if (!newActionKey.trim() || !newActionAr.trim() || !newActionEn.trim()) {
      setToast({ type: "warning", title: "بيانات ناقصة", description: "يرجى تعبئة كافة حقول العملية الفرعية." });
      return;
    }
    const exists = actions.some(act => act.action_key === newActionKey);
    if (exists) {
      setToast({ type: "warning", title: "المعرف مكرر", description: "معرف العملية الفرعية مسجل مسبقاً لهذه الصفحة." });
      return;
    }
    setActions(prev => [
      ...prev,
      {
        action_key: newActionKey.trim(),
        name_ar: newActionAr.trim(),
        name_en: newActionEn.trim()
      }
    ]);
    setNewActionKey("");
    setNewActionAr("");
    setNewActionEn("");
  };

  const handleRemoveActionRow = (key: string) => {
    setActions(prev => prev.filter(act => act.action_key !== key));
  };

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pageKey.trim() || !nameAr.trim() || !nameEn.trim()) {
      setToast({ type: "warning", title: "حقول مطلوبة", description: "يرجى تعبئة الاسم بالعربية والإنجليزية ومعرف الصفحة." });
      return;
    }

    setSaving(true);
    const bodyData = {
      parent_id: parentId === "null" ? null : Number(parentId),
      page_key: pageKey.trim(),
      name_ar: nameAr.trim(),
      name_en: nameEn.trim(),
      route_path: routePath.trim() || null,
      icon_class: iconClass,
      sort_order: Number(sortOrder),
      is_menu_item: isMenuItem,
      is_active: isActive,
      status: status,
      status_message: statusMessage.trim() || null,
      required_feature: requiredFeature.trim() || null,
      actions: actions
    };

    try {
      const url = editingPage 
        ? `/api/system-pages/${editingPage.id}` 
        : "/api/system-pages";
      const method = editingPage ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyData)
      });

      if (res.ok) {
        setToast({ 
          type: "success", 
          title: "عملية ناجحة", 
          description: editingPage ? "تم تحديث الصفحة بنجاح!" : "تم إضافة الصفحة بنجاح!" 
        });
        setDrawerOpen(false);
        fetchTree();
      } else {
        const errData = await res.json();
        setToast({ 
          type: "danger", 
          title: "فشل الحفظ", 
          description: errData.message || "حدث خطأ أثناء الاتصال بقاعدة البيانات." 
        });
      }
    } catch (err) {
      console.error(err);
      setToast({ type: "danger", title: "خطأ برمي", description: "فشل الاتصال بالخادم." });
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePage = async (id: number, name: string) => {
    if (!confirm(`هل أنت متأكد من حذف صفحة "${name}" بالكامل؟ سيتم حذف جميع الصفحات الفرعية والعمليات التابعة لها!`)) {
      return;
    }

    try {
      const res = await fetch(`/api/system-pages/${id}`, {
        method: "DELETE"
      });
      if (res.ok) {
        setToast({ type: "success", title: "تم الحذف", description: "تم مسح الصفحة وتوابعها بنجاح." });
        fetchTree();
      } else {
        setToast({ type: "danger", title: "فشل الحذف", description: "لم نتمكن من حذف الصفحة، يرجى المحاولة لاحقاً." });
      }
    } catch (err) {
      console.error(err);
      setToast({ type: "danger", title: "خطأ في الاتصال", description: "فشل الوصول للسيرفر لإكمال الحذف." });
    }
  };

  // Build parent options for dropdown selections
  const parentDropdownOptions = [
    { value: "null", label: "مجلد رئيسي (بدون أب)", icon: Folder },
    ...pages
      .filter((p: any) => !p.parent_id) // only root pages can be parents
      .map((p: any) => ({
        value: String(p.id),
        label: `${p.name_ar} (${p.name_en})`,
        icon: iconComponentMap[p.icon_class] || Folder
      }))
  ];

  // Render a row in the tree view (recursive)
  const renderTreeNode = (page: any, depth = 0) => {
    const IconComponent = iconComponentMap[page.icon_class] || File;
    const hasChildren = page.children && page.children.length > 0;
    const isExpanded = !!expandedNodes[page.id];

    return (
      <div key={page.id} className="w-full">
        {/* Node Bar */}
        <div 
          style={{ paddingRight: `${depth * 2}rem` }}
          className={`flex items-center justify-between p-4 border-b border-border hover:bg-gray-50/50 transition-colors ${
            depth === 0 ? "bg-white font-extrabold" : "bg-gray-50/20 font-bold"
          }`}
        >
          {/* Right info (Title, collapse toggler, icons) */}
          <div className="flex items-center gap-3">
            {depth === 0 && (
              <button 
                onClick={() => toggleExpand(page.id)}
                className={`p-1 rounded hover:bg-gray-200 text-gray-400 cursor-pointer ${
                  hasChildren ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
              >
                {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            )}
            
            <div className={`p-2 rounded-lg ${depth === 0 ? "bg-primary/10 text-primary" : "bg-gray-100 text-gray-500"}`}>
              <IconComponent className="w-4.5 h-4.5" />
            </div>

            <div>
              <span className="text-foreground text-sm">{page.name_ar}</span>
              <span className="text-text-muted text-xs mr-2 font-mono">({page.name_en})</span>
            </div>
            
            {/* Slug Tag */}
            <span className="text-[10px] font-mono font-black bg-gray-100 text-gray-500 border border-gray-200 px-2 py-0.5 rounded">
              {page.page_key}
            </span>

            {/* Path Tag if available */}
            {page.route_path && (
              <span className="text-[10px] font-mono font-bold bg-blue-50 text-blue-600 border border-blue-100 px-2 py-0.5 rounded">
                {page.route_path}
              </span>
            )}
          </div>

          {/* Left details (Switches, Sort order, Actions) */}
          <div className="flex items-center gap-6">
            
            {/* Sort order badge */}
            <div className="text-xs text-text-muted">
              الترتيب: <span className="font-bold text-foreground font-mono">{page.sort_order}</span>
            </div>

            {/* Menu item toggle state badge */}
            <div>
              {page.is_menu_item ? (
                <span className="bg-purple-50 text-purple-600 border border-purple-100 text-[10px] px-2.5 py-1 rounded-full font-bold">
                  في القائمة
                </span>
              ) : (
                <span className="bg-gray-100 text-gray-500 text-[10px] px-2.5 py-1 rounded-full font-bold">
                  فرعي داخلي
                </span>
              )}
            </div>

            {/* Active Status Badge */}
            <div>
              {page.is_active ? (
                <span className="bg-[var(--success-color,#10b981)] text-white text-[10px] px-2.5 py-1 rounded-full font-bold">
                  نشط
                </span>
              ) : (
                <span className="bg-[var(--danger-color,#ef4444)] text-white text-[10px] px-2.5 py-1 rounded-full font-bold">
                  معطل
                </span>
              )}
            </div>

            {/* Inner Actions Count */}
            <div>
              <span className="bg-orange-50 text-orange-700 border border-orange-200 text-[10px] px-2.5 py-1 rounded-full font-black flex items-center gap-1">
                <Shield className="w-3 h-3" />
                {page.actions?.length || 0} عمليات
              </span>
            </div>

            {/* Operations buttons */}
            <div className="flex gap-2">
              {depth === 0 && (
                <button 
                  onClick={() => handleOpenAddForm(String(page.id))}
                  className="bg-white border border-border hover:bg-gray-50 text-primary p-2 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5"
                  title="إضافة صفحة فرعية"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة فرع</span>
                </button>
              )}
              <button 
                onClick={() => handleOpenEditForm(page)}
                className="bg-white border border-border hover:bg-gray-50 text-gray-600 p-2 rounded-xl text-xs font-bold transition-all shadow-xs"
                title="تعديل الصفحة"
              >
                <Edit className="w-3.5 h-3.5" />
              </button>
              <button 
                onClick={() => handleDeletePage(page.id, page.name_ar)}
                className="bg-white border border-[var(--danger-color,#ef4444)] text-[var(--danger-color,#ef4444)] hover:bg-[var(--danger-color,#ef4444)] hover:text-white p-2 rounded-xl text-xs font-bold transition-all shadow-xs"
                title="حذف الصفحة"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

          </div>
        </div>

        {/* Children Render */}
        {hasChildren && isExpanded && (
          <div className="w-full bg-gray-50/20 animate-in fade-in duration-200">
            {page.children.map((child: any) => renderTreeNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full p-2 text-right" dir="rtl">
      
      {/* Toast Notification Container */}
      {toast && (
        <div className="fixed top-6 left-6 z-50 w-96 max-w-[calc(100vw-3rem)] shadow-2xl animate-in fade-in slide-in-from-top-4 duration-300">
          <Alert 
            type={toast.type}
            title={toast.title}
            description={toast.description}
            onClose={() => setToast(null)}
          />
        </div>
      )}

      {/* Navigation Headers */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
        <div>
          <h2 className="text-3xl font-black text-foreground flex items-center gap-3">
            <Settings className="w-8 h-8 text-primary" />
            <span>إدارة وتأمين صفحات النظام (Pages Manager)</span>
          </h2>
          <p className="text-text-muted mt-2 text-sm">
            تنظيم شجرة التنقل الجانبية والأزرار الداخلية وتعيين مفاتيح الصلاحيات ديناميكياً للشركات والوظائف.
          </p>
        </div>

        <button 
          onClick={() => handleOpenAddForm("null")}
          className="bg-primary text-white px-6 py-2.5 rounded-xl font-bold text-sm hover:bg-primary/95 transition-all flex items-center gap-2 shadow-md hover:shadow-lg"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة مجلد / صفحة رئيسية</span>
        </button>
      </div>

      {/* Main Pages List */}
      <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden min-h-[500px]">
        <div className="p-5 border-b border-border bg-gray-50/50 flex justify-between items-center">
          <h3 className="font-extrabold text-base text-foreground">شجرة شاشات وصفحات منصة MUQTARIN-Cashier</h3>
          <span className="text-xs text-text-muted">يتم بناء السايد بار للكاشير والمدير آلياً وفقاً لهيكلة هذه الشجرة.</span>
        </div>

        {/* Tree List */}
        <div className="w-full divide-y divide-border">
          {pages.map((p: any) => renderTreeNode(p))}
          
          {pages.length === 0 && !loading && (
            <EmptyState
              icon={Layers}
              title="شجرة الصفحات فارغة"
              description="أضف أول صفحة أو قسم في الشجرة ليبني النظام القائمة الجانبية للتاجر والكاشير تلقائياً."
              actionLabel="إضافة صفحة جديدة"
              onAction={() => handleOpenAddForm()}
            />
          )}

          {loading && (
            <div className="p-16 text-center text-gray-500">
              <div className="animate-pulse flex flex-col items-center">
                <div className="w-10 h-10 border-4 border-gray-200 border-t-primary rounded-full animate-spin mb-3"></div>
                جاري تحميل شجرة صفحات النظام...
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Drawer Overlay */}
      {drawerOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex justify-end backdrop-blur-xs transition-opacity animate-in fade-in duration-300">
          
          {/* Form Panel Container */}
          <form 
            onSubmit={handleSavePage}
            className="w-[700px] max-w-full bg-white h-full shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-left duration-300"
          >
            {/* Drawer Header */}
            <div className="p-6 border-b border-border bg-gray-50/50 flex justify-between items-center">
              <div>
                <h4 className="text-xl font-extrabold text-foreground flex items-center gap-2">
                  <Sparkles className="w-6 h-6 text-primary" />
                  <span>{editingPage ? "تعديل صفحة النظام" : "إضافة صفحة/مجلد جديد"}</span>
                </h4>
                <p className="text-text-muted text-xs mt-1">
                  قم بتعيين الهيكل الشجري ومعرفات الصلاحيات الخاصة بالصفحة.
                </p>
              </div>
              <button 
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-10 h-10 border border-border bg-white rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:border-gray-300 transition-colors shadow-xs"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-8 space-y-6">
              
              {/* Parent Category & Sorting */}
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-xs text-text-muted font-bold mb-2">المجلد الأب / القسم الرئيسي</label>
                  <Dropdown 
                    options={parentDropdownOptions}
                    value={parentId}
                    onChange={(val) => {
                      setParentId(val);
                      if (val === "null") setIconClass("Folder");
                    }}
                    buttonClassName="bg-gray-50 border border-border rounded-xl hover:border-primary py-2.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs text-text-muted font-bold mb-1.5">أيقونة الصفحة</label>
                  <Dropdown 
                    options={iconOptions}
                    value={iconClass}
                    onChange={(val) => setIconClass(val)}
                    buttonClassName="bg-gray-50 border border-border rounded-xl hover:border-primary py-2.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs text-text-muted font-bold mb-1.5">ترتيب العرض (تصاعدياً)</label>
                  <input 
                    type="number" 
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value))}
                    className="w-full border border-border rounded-xl px-4 py-2.5 text-xs font-bold focus:border-primary outline-none bg-gray-50" 
                  />
                </div>
              </div>

              {/* AR/EN Titles & route key */}
              <div className="space-y-4">
                <h5 className="font-extrabold text-sm text-gray-700 border-b border-gray-100 pb-2">بيانات التعريف والروابط</h5>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-text-muted font-bold mb-1.5">الاسم بالعربية</label>
                    <input 
                      type="text" 
                      value={nameAr}
                      onChange={(e) => setNameAr(e.target.value)}
                      placeholder="مثال: فاتورة مبيعات جديدة"
                      className="w-full border border-border rounded-xl px-4 py-2.5 text-xs font-bold focus:border-primary outline-none bg-gray-50" 
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-text-muted font-bold mb-1.5">الاسم بالإنجليزية</label>
                    <input 
                      type="text" 
                      value={nameEn}
                      onChange={(e) => setNameEn(e.target.value)}
                      placeholder="e.g. Sales Invoice"
                      className="w-full border border-border rounded-xl px-4 py-2.5 text-xs font-bold focus:border-primary outline-none bg-gray-50 text-left" 
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-text-muted font-bold mb-1.5">المعرف الفرعي البرمجي (Page Slug / Key)</label>
                    <input 
                      type="text" 
                      value={pageKey}
                      onChange={(e) => setPageKey(e.target.value)}
                      placeholder="مثال: sales_invoice"
                      disabled={!!editingPage} // immutable keys to prevent code breakage
                      className="w-full border border-border rounded-xl px-4 py-2.5 text-xs font-mono font-bold focus:border-primary outline-none bg-gray-50 disabled:opacity-50" 
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-text-muted font-bold mb-1.5">مسار الرابط (URL Path)</label>
                    <input 
                      type="text" 
                      value={routePath}
                      onChange={(e) => setRoutePath(e.target.value)}
                      placeholder="مثال: /sales/invoice (اختياري للمجلدات)"
                      className="w-full border border-border rounded-xl px-4 py-2.5 text-xs font-mono font-bold focus:border-primary outline-none bg-gray-50 text-left" 
                    />
                  </div>
                </div>
              </div>

              {/* Toggles (Active state / menu state) */}
              <div className="grid grid-cols-2 gap-4 bg-gray-50 p-4 rounded-xl border border-border">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-gray-700">تنشيط وتشغيل الصفحة</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">تعطيل الصفحة يحجبها عن كافة المنشآت.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsActive(!isActive)}
                    className="text-primary hover:opacity-90"
                  >
                    {isActive ? (
                      <ToggleRight className="w-12 h-8 text-primary" />
                    ) : (
                      <ToggleLeft className="w-12 h-8 text-gray-400" />
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between border-r border-border pr-4">
                  <div>
                    <p className="text-xs font-bold text-gray-700">ظهور في القائمة الجانبية</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">الصفحات الداخلية لا تظهر بالسايد بار.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMenuItem(!isMenuItem)}
                    className="text-primary hover:opacity-90"
                  >
                    {isMenuItem ? (
                      <ToggleRight className="w-12 h-8 text-primary" />
                    ) : (
                      <ToggleLeft className="w-12 h-8 text-gray-400" />
                    )}
                  </button>
                </div>
              </div>

              {/* Status & Plan-Gating (Required Feature) */}
              <div className="space-y-4 bg-gray-50/80 p-4 rounded-xl border border-border">
                <h5 className="font-extrabold text-sm text-gray-700 border-b border-gray-200 pb-2">
                  حالة التشغيل وربط ميزات الباقات (Plan-Gating)
                </h5>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-text-muted font-bold mb-1.5">حالة تشغيل الصفحة</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as any)}
                      className="w-full border border-border rounded-xl px-3 py-2 text-xs font-bold bg-white focus:border-primary outline-none"
                    >
                      <option value="active">نشطة ومتاحة (Active)</option>
                      <option value="maintenance">تحت الصيانة (Maintenance)</option>
                      <option value="disabled">معطلة تماماً (Disabled)</option>
                      <option value="coming_soon">قريباً (Coming Soon)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-text-muted font-bold mb-1.5">الميزة المشروطة في الباقة (Required Feature)</label>
                    <select
                      value={requiredFeature}
                      onChange={(e) => setRequiredFeature(e.target.value)}
                      className="w-full border border-border rounded-xl px-3 py-2 text-xs font-bold bg-white focus:border-primary outline-none"
                    >
                      <option value="">متاحة للجميع (بدون قيد)</option>
                      <option value="whatsapp">واتساب ذكي (whatsapp)</option>
                      <option value="ai">مساعد الذكاء الاصطناعي (ai)</option>
                      <option value="kds">شاشات المطبخ (kds)</option>
                      <option value="delivery">مناديب التوصيل (delivery)</option>
                      <option value="maintenance">الصيانة والضمان (maintenance)</option>
                      <option value="loyalty">برامج الولاء (loyalty)</option>
                      <option value="multi_warehouse">المخازن المتعددة (multi_warehouse)</option>
                      <option value="reports">التقارير المتقدمة (reports)</option>
                    </select>
                  </div>
                </div>

                {status !== "active" && (
                  <div>
                    <label className="block text-xs text-text-muted font-bold mb-1.5">رسالة مخصصة تظهر للمستخدمين عند الحجب</label>
                    <input
                      type="text"
                      placeholder="هذه الصفحة تخضع لأعمال التطوير وسنعود قريباً..."
                      value={statusMessage}
                      onChange={(e) => setStatusMessage(e.target.value)}
                      className="w-full border border-border rounded-xl px-3 py-2 text-xs font-medium bg-white focus:border-primary outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Actions Meta Manager (Nested operations) */}
              <div className="space-y-4">
                <h5 className="font-extrabold text-sm text-gray-700 border-b border-gray-100 pb-2 flex items-center gap-1.5">
                  <Shield className="w-4.5 h-4.5 text-primary" />
                  <span>العمليات الخاصة والصلاحيات المتقدمة بالصفحة (Actions Meta)</span>
                </h5>
                
                {/* Seeded/Added actions list */}
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {actions.map((act) => (
                    <div key={act.action_key} className="flex justify-between items-center bg-gray-50 border border-border p-3 rounded-lg text-xs">
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-black text-gray-500 bg-gray-200 px-2 py-0.5 rounded border border-gray-300">
                          {act.action_key}
                        </span>
                        <span className="font-bold text-gray-700">{act.name_ar}</span>
                        <span className="text-[10px] text-gray-400 font-mono">({act.name_en})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveActionRow(act.action_key)}
                        className="text-gray-400 hover:text-[var(--danger-color,#ef4444)] p-1 rounded hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {actions.length === 0 && (
                    <p className="text-[10px] text-gray-400 text-center py-2 italic">
                      لا يوجد أي عمليات فرعية لهذه الشاشة حالياً.
                    </p>
                  )}
                </div>

                {/* Inline form to add new action */}
                <div className="bg-gray-50/50 p-4 border border-dashed border-gray-200 rounded-xl space-y-3">
                  <p className="text-[10px] text-gray-400 font-bold">إضافة عملية فرعية جديدة:</p>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <input 
                        type="text" 
                        placeholder="كود الإجراء: edit_price"
                        value={newActionKey}
                        onChange={(e) => setNewActionKey(e.target.value)}
                        className="w-full border border-border rounded-lg px-2.5 py-1.5 text-[11px] font-mono outline-none focus:border-primary"
                      />
                    </div>
                    <div>
                      <input 
                        type="text" 
                        placeholder="الاسم بالعربية: تعديل سعر"
                        value={newActionAr}
                        onChange={(e) => setNewActionAr(e.target.value)}
                        className="w-full border border-border rounded-lg px-2.5 py-1.5 text-[11px] font-bold outline-none focus:border-primary"
                      />
                    </div>
                    <div className="flex gap-2">
                      <input 
                        type="text" 
                        placeholder="الاسم بالإنجليزية"
                        value={newActionEn}
                        onChange={(e) => setNewActionEn(e.target.value)}
                        className="w-full border border-border rounded-lg px-2.5 py-1.5 text-[11px] font-bold outline-none focus:border-primary text-left"
                      />
                      <button
                        type="button"
                        onClick={handleAddActionRow}
                        className="bg-primary/10 hover:bg-primary hover:text-white text-primary p-2 rounded-lg transition-colors border border-primary/20 shrink-0"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

              </div>

            </div>

            {/* Drawer Actions footer */}
            <div className="p-6 border-t border-border bg-gray-50 flex justify-end gap-3 shadow-inner">
              <button 
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="bg-white border border-border text-gray-700 px-6 py-2.5 rounded-xl font-bold text-sm hover:bg-gray-100 transition-colors"
              >
                إلغاء
              </button>
              <button 
                type="submit"
                disabled={saving}
                className="bg-primary text-white px-8 py-2.5 rounded-xl font-bold text-sm hover:bg-primary/95 transition-all shadow-md hover:shadow-lg flex items-center gap-2 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? "جاري الحفظ..." : "حفظ صفحة النظام"}</span>
              </button>
            </div>

          </form>

        </div>
      )}

    </div>
  );
}
