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
import { authFetch } from "@/lib/api";
import {
  SaPageHeader,
  SaPanel,
  SaPanelHeader,
  SaSection,
  SaField,
  SaInput,
  SaSelect,
  SaChip,
  SaButton,
} from "@/components/super-admin";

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
      const res = await authFetch("/api/system-pages?tree=true");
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

      const res = await authFetch(url, {
        method,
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
      const res = await authFetch(`/api/system-pages/${id}`, {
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
          style={{ paddingRight: `${depth * 1.5}rem` }}
          className={`flex flex-wrap items-center justify-between gap-2 py-2 px-3 border-b border-[var(--mq-pine,#0F4C3A)]/10 hover:bg-[var(--mq-canvas,#F8FAFC)] transition-colors ${
            depth === 0 ? "bg-white font-extrabold" : "bg-[var(--mq-canvas,#F8FAFC)]/50 font-bold"
          }`}
        >
          {/* Right info (Title, collapse toggler, icons) */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {depth === 0 && (
              <button 
                type="button"
                onClick={() => toggleExpand(page.id)}
                className={`p-0.5 rounded-[var(--mq-radius,8px)] hover:bg-[var(--mq-pine,#0F4C3A)]/10 text-[var(--mq-text-muted,#4B5563)] cursor-pointer ${
                  hasChildren ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
              >
                {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </button>
            )}
            
            <div className={`p-1.5 rounded-[var(--mq-radius,8px)] ${depth === 0 ? "bg-[var(--mq-pine,#0F4C3A)]/10 text-[var(--mq-pine,#0F4C3A)]" : "bg-[var(--mq-canvas,#F8FAFC)] text-[var(--mq-text-muted,#4B5563)] border border-[var(--mq-pine,#0F4C3A)]/10"}`}>
              <IconComponent className="w-4 h-4" />
            </div>

            <div className="min-w-0">
              <span className="text-[var(--mq-text,#1F2937)] text-xs">{page.name_ar}</span>
              <span className="text-[var(--mq-text-muted,#4B5563)] text-[10px] ms-1.5 font-mono">({page.name_en})</span>
            </div>
            
            <SaChip tone="muted" className="font-mono font-black">
              {page.page_key}
            </SaChip>

            {page.route_path && (
              <SaChip tone="pine" className="font-mono">
                {page.route_path}
              </SaChip>
            )}
          </div>

          {/* Left details (Switches, Sort order, Actions) */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 shrink-0">
            <div className="text-[10px] text-[var(--mq-text-muted,#4B5563)]">
              الترتيب: <span className="font-bold text-[var(--mq-text,#1F2937)] font-mono">{page.sort_order}</span>
            </div>

            {page.is_menu_item ? (
              <SaChip tone="pine">في القائمة</SaChip>
            ) : (
              <SaChip tone="muted">فرعي داخلي</SaChip>
            )}

            {page.is_active ? (
              <SaChip tone="solidPine">نشط</SaChip>
            ) : (
              <SaChip tone="solidDanger">معطل</SaChip>
            )}

            <SaChip tone="gold">
              <Shield className="w-3 h-3" />
              {page.actions?.length || 0} عمليات
            </SaChip>

            <div className="flex gap-1">
              {depth === 0 && (
                <SaButton
                  type="button"
                  variant="secondary"
                  className="min-h-8 px-2 py-1.5"
                  onClick={() => handleOpenAddForm(String(page.id))}
                  title="إضافة صفحة فرعية"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة فرع</span>
                </SaButton>
              )}
              <SaButton
                type="button"
                variant="secondary"
                className="min-h-8 w-8 px-0"
                onClick={() => handleOpenEditForm(page)}
                title="تعديل الصفحة"
              >
                <Edit className="w-3.5 h-3.5" />
              </SaButton>
              <SaButton
                type="button"
                variant="danger"
                className="min-h-8 w-8 px-0"
                onClick={() => handleDeletePage(page.id, page.name_ar)}
                title="حذف الصفحة"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </SaButton>
            </div>
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="w-full bg-[var(--mq-canvas,#F8FAFC)]/40 animate-in fade-in duration-200">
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

      <SaPageHeader
        icon={Settings}
        title="إدارة صفحات النظام"
        description="تنظيم شجرة التنقل والصلاحيات الداخلية للشركات والوظائف."
        actions={
          <SaButton type="button" onClick={() => handleOpenAddForm("null")}>
            <Plus className="w-4 h-4" />
            <span>إضافة مجلد / صفحة رئيسية</span>
          </SaButton>
        }
      />

      <SaPanel flush className="min-h-[500px]">
        <SaPanelHeader
          title="شجرة صفحات MUQTAREN Cashier"
          description="يُبنى السايد بار للكاشير والمدير آلياً من هذه الشجرة."
        />

        <div className="w-full">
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
            <div className="py-12 text-center text-[var(--mq-text-muted,#4B5563)] text-sm">
              <div className="flex flex-col items-center gap-2">
                <div className="w-8 h-8 border-2 border-[var(--mq-pine,#0F4C3A)]/15 border-t-[var(--mq-pine,#0F4C3A)] rounded-full animate-spin" />
                جاري تحميل شجرة صفحات النظام...
              </div>
            </div>
          )}
        </div>
      </SaPanel>

      {/* Add/Edit Drawer Overlay */}
      {drawerOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex justify-end backdrop-blur-xs transition-opacity animate-in fade-in duration-300">
          
          {/* Form Panel Container */}
          <form 
            onSubmit={handleSavePage}
            className="w-[min(700px,100%)] bg-white h-full shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-left duration-300 border-s border-[var(--mq-pine,#0F4C3A)]/10"
          >
            <div className="px-5 py-3.5 border-b border-[var(--mq-pine,#0F4C3A)]/10 bg-[var(--mq-canvas,#F8FAFC)] flex justify-between items-start gap-3">
              <div className="min-w-0">
                <h4 className="text-base font-extrabold text-[var(--mq-text,#1F2937)] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--mq-pine,#0F4C3A)] shrink-0" />
                  <span>{editingPage ? "تعديل صفحة النظام" : "إضافة صفحة/مجلد"}</span>
                </h4>
                <p className="text-[var(--mq-text-muted,#4B5563)] text-[11px] mt-0.5">
                  الهيكل الشجري ومعرفات الصلاحيات.
                </p>
              </div>
              <SaButton
                type="button"
                variant="ghost"
                className="min-h-8 w-8 px-0 shrink-0"
                onClick={() => setDrawerOpen(false)}
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </SaButton>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <SaField label="المجلد الأب / القسم الرئيسي" className="col-span-2">
                  <Dropdown 
                    options={parentDropdownOptions}
                    value={parentId}
                    onChange={(val) => {
                      setParentId(val);
                      if (val === "null") setIconClass("Folder");
                    }}
                    buttonClassName="bg-[var(--mq-canvas,#F8FAFC)] border border-[var(--mq-pine,#0F4C3A)]/20 rounded-[var(--mq-radius,8px)] hover:border-[var(--mq-emerald,#22C55E)] py-2 text-xs font-bold w-full"
                  />
                </SaField>
                <SaField label="أيقونة الصفحة">
                  <Dropdown 
                    options={iconOptions}
                    value={iconClass}
                    onChange={(val) => setIconClass(val)}
                    buttonClassName="bg-[var(--mq-canvas,#F8FAFC)] border border-[var(--mq-pine,#0F4C3A)]/20 rounded-[var(--mq-radius,8px)] hover:border-[var(--mq-emerald,#22C55E)] py-2 text-xs font-bold w-full"
                  />
                </SaField>
                <SaField label="ترتيب العرض (تصاعدياً)">
                  <SaInput 
                    type="number" 
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value))}
                  />
                </SaField>
              </div>

              <SaSection title="بيانات التعريف والروابط">
                <div className="grid grid-cols-2 gap-3">
                  <SaField label="الاسم بالعربية">
                    <SaInput 
                      type="text" 
                      value={nameAr}
                      onChange={(e) => setNameAr(e.target.value)}
                      placeholder="مثال: فاتورة مبيعات جديدة"
                    />
                  </SaField>
                  <SaField label="الاسم بالإنجليزية">
                    <SaInput 
                      type="text" 
                      value={nameEn}
                      onChange={(e) => setNameEn(e.target.value)}
                      placeholder="e.g. Sales Invoice"
                      className="text-left"
                      dir="ltr"
                    />
                  </SaField>
                  <SaField label="المعرف البرمجي (Page Key)">
                    <SaInput 
                      type="text" 
                      value={pageKey}
                      onChange={(e) => setPageKey(e.target.value)}
                      placeholder="مثال: sales_invoice"
                      disabled={!!editingPage}
                      className="font-mono disabled:opacity-50"
                    />
                  </SaField>
                  <SaField label="مسار الرابط (URL Path)">
                    <SaInput 
                      type="text" 
                      value={routePath}
                      onChange={(e) => setRoutePath(e.target.value)}
                      placeholder="مثال: /sales/invoice"
                      className="font-mono text-left"
                      dir="ltr"
                    />
                  </SaField>
                </div>
              </SaSection>

              <div className="grid grid-cols-2 gap-3 bg-[var(--mq-canvas,#F8FAFC)] p-3 rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/10">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-[var(--mq-text,#1F2937)]">تنشيط الصفحة</p>
                    <p className="text-[10px] text-[var(--mq-text-muted,#4B5563)]">تعطيلها يحجبها عن المنشآت.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsActive(!isActive)}
                    className="shrink-0"
                  >
                    {isActive ? (
                      <ToggleRight className="w-10 h-6 text-[var(--mq-emerald,#22C55E)]" />
                    ) : (
                      <ToggleLeft className="w-10 h-6 text-[var(--mq-text-muted,#4B5563)]" />
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 border-s border-[var(--mq-pine,#0F4C3A)]/10 ps-3">
                  <div>
                    <p className="text-[11px] font-bold text-[var(--mq-text,#1F2937)]">ظهور في القائمة</p>
                    <p className="text-[10px] text-[var(--mq-text-muted,#4B5563)]">الصفحات الداخلية لا تظهر بالسايد بار.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMenuItem(!isMenuItem)}
                    className="shrink-0"
                  >
                    {isMenuItem ? (
                      <ToggleRight className="w-10 h-6 text-[var(--mq-emerald,#22C55E)]" />
                    ) : (
                      <ToggleLeft className="w-10 h-6 text-[var(--mq-text-muted,#4B5563)]" />
                    )}
                  </button>
                </div>
              </div>

              <SaSection title="حالة التشغيل وربط الباقات (Plan-Gating)">
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <SaField label="حالة تشغيل الصفحة">
                      <SaSelect
                        value={status}
                        onChange={(e) => setStatus(e.target.value as typeof status)}
                      >
                        <option value="active">نشطة ومتاحة (Active)</option>
                        <option value="maintenance">تحت الصيانة (Maintenance)</option>
                        <option value="disabled">معطلة تماماً (Disabled)</option>
                        <option value="coming_soon">قريباً (Coming Soon)</option>
                      </SaSelect>
                    </SaField>
                    <SaField label="الميزة المشروطة (Required Feature)">
                      <SaSelect
                        value={requiredFeature}
                        onChange={(e) => setRequiredFeature(e.target.value)}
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
                      </SaSelect>
                    </SaField>
                  </div>

                  {status !== "active" && (
                    <SaField label="رسالة عند الحجب">
                      <SaInput
                        type="text"
                        placeholder="هذه الصفحة تخضع لأعمال التطوير..."
                        value={statusMessage}
                        onChange={(e) => setStatusMessage(e.target.value)}
                        className="font-medium"
                      />
                    </SaField>
                  )}
                </div>
              </SaSection>

              <SaSection title="العمليات والصلاحيات (Actions Meta)" icon={Shield}>
                <div className="space-y-2 max-h-40 overflow-y-auto pe-0.5">
                  {actions.map((act) => (
                    <div key={act.action_key} className="flex justify-between items-center gap-2 bg-[var(--mq-canvas,#F8FAFC)] border border-[var(--mq-pine,#0F4C3A)]/10 px-2.5 py-2 rounded-[var(--mq-radius,8px)] text-[11px]">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <SaChip tone="muted" className="font-mono font-black">
                          {act.action_key}
                        </SaChip>
                        <span className="font-bold text-[var(--mq-text,#1F2937)]">{act.name_ar}</span>
                        <span className="text-[10px] text-[var(--mq-text-muted,#4B5563)] font-mono">({act.name_en})</span>
                      </div>
                      <SaButton
                        type="button"
                        variant="ghost"
                        className="min-h-7 w-7 px-0 shrink-0"
                        onClick={() => handleRemoveActionRow(act.action_key)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </SaButton>
                    </div>
                  ))}

                  {actions.length === 0 && (
                    <p className="text-[10px] text-[var(--mq-text-muted,#4B5563)] text-center py-1.5 italic">
                      لا توجد عمليات فرعية لهذه الشاشة.
                    </p>
                  )}
                </div>

                <div className="mt-3 bg-[var(--mq-canvas,#F8FAFC)] p-3 border border-dashed border-[var(--mq-pine,#0F4C3A)]/20 rounded-[var(--mq-radius,8px)] space-y-2">
                  <p className="text-[10px] font-bold text-[var(--mq-text-muted,#4B5563)]">إضافة عملية فرعية:</p>
                  <div className="grid grid-cols-3 gap-2">
                    <SaInput 
                      type="text" 
                      placeholder="edit_price"
                      value={newActionKey}
                      onChange={(e) => setNewActionKey(e.target.value)}
                      className="font-mono text-[11px] py-1.5"
                    />
                    <SaInput 
                      type="text" 
                      placeholder="تعديل سعر"
                      value={newActionAr}
                      onChange={(e) => setNewActionAr(e.target.value)}
                      className="text-[11px] py-1.5"
                    />
                    <div className="flex gap-1.5">
                      <SaInput 
                        type="text" 
                        placeholder="Edit price"
                        value={newActionEn}
                        onChange={(e) => setNewActionEn(e.target.value)}
                        className="text-[11px] py-1.5 text-left"
                        dir="ltr"
                      />
                      <SaButton
                        type="button"
                        variant="secondary"
                        className="min-h-8 w-8 px-0 shrink-0"
                        onClick={handleAddActionRow}
                      >
                        <Check className="w-4 h-4" />
                      </SaButton>
                    </div>
                  </div>
                </div>
              </SaSection>
            </div>

            <div className="px-5 py-3 border-t border-[var(--mq-pine,#0F4C3A)]/10 bg-[var(--mq-canvas,#F8FAFC)] flex justify-end gap-2">
              <SaButton 
                type="button"
                variant="secondary"
                onClick={() => setDrawerOpen(false)}
              >
                إلغاء
              </SaButton>
              <SaButton 
                type="submit"
                disabled={saving}
              >
                <Save className="w-4 h-4" />
                <span>{saving ? "جاري الحفظ..." : "حفظ صفحة النظام"}</span>
              </SaButton>
            </div>

          </form>

        </div>
      )}

    </div>
  );
}
