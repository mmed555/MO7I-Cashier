"use client";

import { useTheme } from "../../../providers/ThemeProvider";
import React, { useEffect, useState } from "react";
import {
  Type,
  Square,
  Settings,
  Building,
  Sparkles,
  Save,
  Undo,
  Eye,
  AlertCircle,
  CheckCircle2,
  Info,
  AlertTriangle,
  Globe,
  Paintbrush as PaintbrushIcon,
  Image as ImageIcon,
} from "lucide-react";
import Dropdown from "../../../components/Dropdown";
import Alert from "../../../components/Alert";
import { authFetch } from "@/lib/api";
import {
  SaPageHeader,
  SaPanel,
  SaPanelHeader,
  SaSection,
  SaField,
  SaInput,
  SaSelect,
  SaColorField,
  SaSectionNav,
  SaButton,
  SaChip,
} from "@/components/super-admin";
import { FaviconAssetGrid, LogoAssetGrid } from "./logo-asset-grids";

type GlobalSection = "identity" | "logos" | "colors" | "chrome";

const DEFAULT_GLOBAL = {
  systemNameAr: "مُقْتَرِن كاشير",
  systemNameEn: "MUQTAREN Cashier",
  copyright: "جميع الحقوق محفوظة © MUQTAREN 2026",
  logoLarge: "/brand/logo-horizontal.png",
  logoMedium: "/brand/logo-horizontal.png",
  logoSmall: "/brand/muqtaren-symbol.svg",
  logoHorizontal: "/brand/logo-horizontal.png",
  logoSquare: "/logo-square.png",
  fav512: "/fav-512.png",
  fav256: "/fav-256.png",
  fav128: "/fav-128.png",
  fav64: "/fav-64.png",
  fav32: "/fav-32.png",
  fav16: "/fav-16.png",
  primaryColor: "#0F4C3A",
  secondaryColor: "#DCFCE7",
  backgroundColor: "#F8FAFC",
  textColor: "#1F2937",
  fontFamily: "Tajawal",
  borderRadius: "8px",
  buttonEffect: "Flat",
  alertStyle: "Soft Bordered",
  successColor: "#22C55E",
  dangerColor: "#ef4444",
  warningColor: "#F6C667",
  infoColor: "#3b82f6",
};

export default function ThemeSettingsPage() {
  const { theme, updateTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<"global" | "tenants">("global");
  const [globalSection, setGlobalSection] = useState<GlobalSection>("identity");
  const [logoTab, setLogoTab] = useState<"logos" | "favicons">("logos");
  const [tenantLogoTab, setTenantLogoTab] = useState<"logos" | "favicons">("logos");
  const [tenants, setTenants] = useState<any[]>([]);
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [loadingTenants, setLoadingTenants] = useState(false);
  const [selectedTenant, setSelectedTenant] = useState<any>(null);
  const [savingTenant, setSavingTenant] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "danger" | "warning" | "info";
    title: string;
    description?: string;
  } | null>(null);
  const [globalSettings, setGlobalSettings] = useState(DEFAULT_GLOBAL);
  const [tenantSettings, setTenantSettings] = useState<any>({ ...DEFAULT_GLOBAL, systemNameAr: "", systemNameEn: "", copyright: "" });

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    fetchGlobalSettings();
    fetchTenants();
  }, []);

  const fetchGlobalSettings = () => {
    authFetch("/api/settings")
      .then((res) => res.json())
      .then((data) => {
        if (data && Object.keys(data).length > 0) {
          setGlobalSettings((prev) => ({ ...prev, ...data }));
          updateTheme({
            primaryColor: data.primaryColor || theme.primaryColor,
            secondaryColor: data.secondaryColor || theme.secondaryColor,
            backgroundColor: data.backgroundColor || theme.backgroundColor,
            textColor: data.textColor || theme.textColor,
            borderRadius: data.borderRadius || theme.borderRadius,
            successColor: data.successColor || theme.successColor,
            dangerColor: data.dangerColor || theme.dangerColor,
            warningColor: data.warningColor || theme.warningColor,
          });
        }
      })
      .catch((err) => console.error("Error loading settings:", err));
  };

  const fetchTenants = () => {
    setLoadingTenants(true);
    authFetch("/api/tenants")
      .then((res) => res.json())
      .then((data) => {
        setTenants(data);
        setLoadingTenants(false);
      })
      .catch((err) => {
        console.error("Error loading tenants:", err);
        setLoadingTenants(false);
      });
  };

  const handleGlobalChange = (key: string, value: string) => {
    setGlobalSettings((prev) => ({ ...prev, [key]: value }));
    const cssMappableKeys = [
      "primaryColor",
      "secondaryColor",
      "backgroundColor",
      "textColor",
      "borderRadius",
      "successColor",
      "dangerColor",
      "warningColor",
      "fontFamily",
    ];
    if (cssMappableKeys.includes(key)) {
      updateTheme({ [key]: value });
    }
  };

  const handleTenantChange = (key: string, value: string) => {
    setTenantSettings((prev: any) => ({ ...prev, [key]: value }));
  };

  const handleSaveGlobal = async () => {
    setSavingGlobal(true);
    try {
      const response = await authFetch("/api/settings", {
        method: "POST",
        body: JSON.stringify(globalSettings),
      });
      if (response.ok) {
        setToast({
          type: "success",
          title: "تم الحفظ",
          description: "تم حفظ إعدادات الهوية الافتراضية للمنصة.",
        });
      } else {
        setToast({
          type: "danger",
          title: "فشل الحفظ",
          description: "تعذر حفظ الإعدادات. حاول مرة أخرى.",
        });
      }
    } catch (e) {
      console.error(e);
      setToast({
        type: "danger",
        title: "خطأ اتصال",
        description: "تعذر الوصول إلى الخادم.",
      });
    } finally {
      setSavingGlobal(false);
    }
  };

  const handleEditTenantTheme = (tenant: any) => {
    setSelectedTenant(tenant);
    const currentSettings = tenant.theme_settings || {};
    setTenantSettings({
      systemNameAr: currentSettings.systemNameAr || tenant.name || "",
      systemNameEn: currentSettings.systemNameEn || tenant.name || "",
      copyright: currentSettings.copyright || `جميع الحقوق محفوظة © ${tenant.name} 2026`,
      logoLarge: currentSettings.logoLarge || "",
      logoMedium: currentSettings.logoMedium || "",
      logoSmall: currentSettings.logoSmall || "",
      logoHorizontal: currentSettings.logoHorizontal || "",
      logoSquare: currentSettings.logoSquare || "",
      fav512: currentSettings.fav512 || "",
      fav256: currentSettings.fav256 || "",
      fav128: currentSettings.fav128 || "",
      fav64: currentSettings.fav64 || "",
      fav32: currentSettings.fav32 || "",
      fav16: currentSettings.fav16 || "",
      primaryColor: currentSettings.primaryColor || "#0F4C3A",
      secondaryColor: currentSettings.secondaryColor || "#DCFCE7",
      backgroundColor: currentSettings.backgroundColor || "#ffffff",
      textColor: currentSettings.textColor || "#1f2937",
      borderRadius: currentSettings.borderRadius || "12px",
      buttonEffect: currentSettings.buttonEffect || "Flat",
      alertStyle: currentSettings.alertStyle || "Soft Bordered",
      successColor: currentSettings.successColor || "#10b981",
      dangerColor: currentSettings.dangerColor || "#ef4444",
      warningColor: currentSettings.warningColor || "#f59e0b",
      infoColor: currentSettings.infoColor || "#3b82f6",
    });
    setDrawerOpen(true);
  };

  const handleSaveTenantTheme = async () => {
    if (!selectedTenant) return;
    setSavingTenant(true);
    try {
      const response = await authFetch(`/api/tenants/${selectedTenant.id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: selectedTenant.name,
          theme_settings: tenantSettings,
        }),
      });
      if (response.ok) {
        setToast({
          type: "success",
          title: "تم التحديث",
          description: `تم تحديث هوية ${selectedTenant.name}.`,
        });
        setDrawerOpen(false);
        fetchTenants();
      } else {
        setToast({
          type: "danger",
          title: "فشل التحديث",
          description: "تعذر تحديث إعدادات الشركة.",
        });
      }
    } catch (e) {
      console.error(e);
      setToast({
        type: "danger",
        title: "خطأ اتصال",
        description: "تعذر الوصول إلى الخادم.",
      });
    } finally {
      setSavingTenant(false);
    }
  };

  const borderRadiusOptions = [
    { value: "0px", label: "حادة (0px)" },
    { value: "8px", label: "ناعمة (8px)" },
    { value: "12px", label: "كلاسيك (12px)" },
    { value: "50px", label: "Pill" },
  ];

  const buttonEffectOptions = [
    { value: "Flat", label: "مسطح" },
    { value: "Gradient", label: "متدرج" },
    { value: "Outline", label: "حدود فقط" },
    { value: "Shadowed", label: "بظل ناعم" },
  ];

  const alertStyleOptions = [
    { value: "Glassmorphism", label: "زجاجي" },
    { value: "Solid Flat", label: "مصمت" },
    { value: "Soft Bordered", label: "حدود ناعمة" },
  ];

  const sectionItems = [
    { id: "identity", label: "الهوية", icon: Globe },
    { id: "logos", label: "الشعارات", icon: ImageIcon },
    { id: "colors", label: "الألوان والخطوط", icon: PaintbrushIcon },
    { id: "chrome", label: "أزرار وتنبيهات", icon: Square },
  ];

  const renderDemoButton = (
    primaryColor: string,
    _secondaryColor: string,
    radius: string,
    effect: string,
    label: string,
  ) => {
    const style: React.CSSProperties = {
      borderRadius: radius,
      transition: "all 0.3s ease",
    };
    let className =
      "px-4 py-2 font-bold text-xs select-none cursor-pointer flex items-center justify-center ";

    if (effect === "Flat") {
      style.backgroundColor = primaryColor;
      style.color = "#ffffff";
    } else if (effect === "Gradient") {
      style.backgroundImage = `linear-gradient(135deg, ${primaryColor}, rgba(0, 0, 0, 0.2))`;
      style.backgroundColor = primaryColor;
      style.color = "#ffffff";
    } else if (effect === "Outline") {
      style.border = `2px solid ${primaryColor}`;
      style.color = primaryColor;
      style.backgroundColor = "transparent";
    } else {
      style.backgroundColor = primaryColor;
      style.color = "#ffffff";
      style.boxShadow = "0 8px 12px -3px rgba(0, 0, 0, 0.12)";
    }

    return (
      <button type="button" style={style} className={className}>
        {label}
      </button>
    );
  };

  const renderDemoAlert = (
    styleType: string,
    status: "success" | "danger" | "warning" | "info",
    colors: {
      success: string;
      danger: string;
      warning: string;
      info: string;
      bg: string;
      text: string;
    },
    radius: string,
  ) => {
    const activeColor = colors[status];
    const titles = {
      success: "عملية ناجحة",
      danger: "خطأ في النظام",
      warning: "تحذير هام",
      info: "تنويه",
    };
    const icons = {
      success: <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: styleType === "Solid Flat" ? "#ffffff" : activeColor }} />,
      danger: <AlertCircle className="w-4 h-4 shrink-0" style={{ color: styleType === "Solid Flat" ? "#ffffff" : activeColor }} />,
      warning: <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: styleType === "Solid Flat" ? "#ffffff" : activeColor }} />,
      info: <Info className="w-4 h-4 shrink-0" style={{ color: styleType === "Solid Flat" ? "#ffffff" : activeColor }} />,
    };

    const alertStyle: React.CSSProperties = { borderRadius: radius };
    let containerClass = "p-3 flex gap-2 items-start border text-right text-xs ";

    if (styleType === "Glassmorphism") {
      alertStyle.background = "rgba(255, 255, 255, 0.4)";
      alertStyle.backdropFilter = "blur(8px)";
      alertStyle.borderColor = "rgba(0, 0, 0, 0.08)";
      alertStyle.color = colors.text;
    } else if (styleType === "Solid Flat") {
      alertStyle.backgroundColor = activeColor;
      alertStyle.borderColor = activeColor;
      alertStyle.color = "#ffffff";
    } else {
      alertStyle.backgroundColor = "#ffffff";
      alertStyle.borderColor = "rgba(0,0,0,0.06)";
      alertStyle.color = colors.text;
      alertStyle.borderRight = `4px solid ${activeColor}`;
    }

    return (
      <div style={alertStyle} className={containerClass}>
        {icons[status]}
        <div>
          <h5 className="font-bold text-xs leading-none mb-1">{titles[status]}</h5>
          <p className={`text-[10px] ${styleType === "Solid Flat" ? "text-white/90" : "text-[var(--mq-text-muted,#4B5563)]"}`}>
            معاينة تنبيه توضيحية.
          </p>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full" dir="rtl">
      {toast && (
        <div className="fixed top-6 start-6 z-50 w-96 max-w-[calc(100vw-3rem)] shadow-lg animate-in fade-in slide-in-from-top-4 duration-300">
          <Alert type={toast.type} title={toast.title} description={toast.description} onClose={() => setToast(null)} />
        </div>
      )}

      <SaPageHeader
        icon={Settings}
        title="محرك التصاميم والهوية"
        description="هوية المنصة الافتراضية، وتخصيص سمات كل مستأجر — بنفس رموز MUQTAREN."
        actions={
          <div className="flex items-center gap-1 p-1 rounded-[var(--mq-radius,8px)] border border-[var(--mq-pine,#0F4C3A)]/15 bg-[var(--mq-canvas,#F8FAFC)]">
            <button
              type="button"
              onClick={() => setActiveTab("global")}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[var(--mq-radius,8px)] text-xs font-bold transition-colors ${
                activeTab === "global"
                  ? "bg-[var(--mq-pine,#0F4C3A)] text-white"
                  : "text-[var(--mq-text-muted,#4B5563)] hover:text-[var(--mq-pine,#0F4C3A)]"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              عام
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("tenants")}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[var(--mq-radius,8px)] text-xs font-bold transition-colors ${
                activeTab === "tenants"
                  ? "bg-[var(--mq-pine,#0F4C3A)] text-white"
                  : "text-[var(--mq-text-muted,#4B5563)] hover:text-[var(--mq-pine,#0F4C3A)]"
              }`}
            >
              <Building className="w-3.5 h-3.5" />
              مستأجرون
            </button>
          </div>
        }
      />

      {activeTab === "global" ? (
        <div className="flex flex-col md:flex-row gap-4">
          <SaSectionNav
            items={sectionItems}
            activeId={globalSection}
            onChange={(id) => setGlobalSection(id as GlobalSection)}
          />

          <SaPanel className="flex-1 min-w-0" flush>
            <SaPanelHeader
              title={sectionItems.find((s) => s.id === globalSection)?.label || "الإعدادات"}
              description="التغييرات تُحفظ عند الضغط على حفظ — المعاينة اللحظية للألوان تطبَّق على الجلسة الحالية."
              actions={
                <SaButton onClick={handleSaveGlobal} disabled={savingGlobal}>
                  <Save className="w-3.5 h-3.5" />
                  {savingGlobal ? "جاري الحفظ..." : "حفظ"}
                </SaButton>
              }
            />

            <div className="p-4 space-y-5">
              {globalSection === "identity" && (
                <SaSection title="بيانات الهوية" icon={Globe}>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <SaField label="اسم النظام (عربي)">
                      <SaInput
                        value={globalSettings.systemNameAr}
                        onChange={(e) => handleGlobalChange("systemNameAr", e.target.value)}
                      />
                    </SaField>
                    <SaField label="اسم النظام (إنجليزي)">
                      <SaInput
                        dir="ltr"
                        className="text-left font-latin"
                        value={globalSettings.systemNameEn}
                        onChange={(e) => handleGlobalChange("systemNameEn", e.target.value)}
                      />
                    </SaField>
                    <SaField label="تذييل الحقوق" className="md:col-span-2">
                      <SaInput
                        value={globalSettings.copyright}
                        onChange={(e) => handleGlobalChange("copyright", e.target.value)}
                      />
                    </SaField>
                  </div>
                </SaSection>
              )}

              {globalSection === "logos" && (
                <div className="space-y-3">
                  <div className="flex gap-1 border-b border-[var(--mq-pine,#0F4C3A)]/10">
                    {(
                      [
                        ["logos", "شعارات"],
                        ["favicons", "أيقونات"],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setLogoTab(id)}
                        className={`px-3 py-2 text-xs font-bold border-b-2 -mb-px transition-colors ${
                          logoTab === id
                            ? "border-[var(--mq-pine,#0F4C3A)] text-[var(--mq-pine,#0F4C3A)]"
                            : "border-transparent text-[var(--mq-text-muted,#4B5563)]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {logoTab === "logos" ? (
                    <LogoAssetGrid
                      idPrefix="global"
                      values={globalSettings}
                      onChange={handleGlobalChange}
                    />
                  ) : (
                    <FaviconAssetGrid
                      idPrefix="global"
                      values={globalSettings}
                      onChange={handleGlobalChange}
                    />
                  )}
                </div>
              )}

              {globalSection === "colors" && (
                <div className="space-y-5">
                  <SaSection title="لوحة الألوان" icon={PaintbrushIcon}>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <SaColorField label="أساسي" value={globalSettings.primaryColor} onChange={(v) => handleGlobalChange("primaryColor", v)} />
                      <SaColorField label="ثانوي" value={globalSettings.secondaryColor} onChange={(v) => handleGlobalChange("secondaryColor", v)} />
                      <SaColorField label="خلفية" value={globalSettings.backgroundColor} onChange={(v) => handleGlobalChange("backgroundColor", v)} />
                      <SaColorField label="نصوص" value={globalSettings.textColor} onChange={(v) => handleGlobalChange("textColor", v)} />
                    </div>
                  </SaSection>
                  <SaSection title="الخطوط" icon={Type}>
                    <SaField label="عائلة الخط" hint="Tajawal للعربية · Inter للـ LTR">
                      <SaSelect
                        value={globalSettings.fontFamily || "Tajawal"}
                        onChange={(e) => handleGlobalChange("fontFamily", e.target.value)}
                        className="md:max-w-md"
                      >
                        <option value="Tajawal">Tajawal — العربي</option>
                        <option value="Inter">Inter — الإنجليزي</option>
                      </SaSelect>
                    </SaField>
                  </SaSection>
                </div>
              )}

              {globalSection === "chrome" && (
                <div className="space-y-5">
                  <SaSection title="الأزرار" icon={Square}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <SaField label="انحناء الحواف">
                        <Dropdown
                          options={borderRadiusOptions}
                          value={globalSettings.borderRadius}
                          onChange={(val) => handleGlobalChange("borderRadius", val)}
                          globalIcon={Square}
                          buttonClassName="bg-[var(--mq-canvas,#F8FAFC)] border border-[var(--mq-pine,#0F4C3A)]/20 rounded-[var(--mq-radius,8px)]"
                        />
                      </SaField>
                      <SaField label="تأثير الزر">
                        <Dropdown
                          options={buttonEffectOptions}
                          value={globalSettings.buttonEffect}
                          onChange={(val) => handleGlobalChange("buttonEffect", val)}
                          globalIcon={Sparkles}
                          buttonClassName="bg-[var(--mq-canvas,#F8FAFC)] border border-[var(--mq-pine,#0F4C3A)]/20 rounded-[var(--mq-radius,8px)]"
                        />
                      </SaField>
                    </div>
                  </SaSection>
                  <SaSection title="التنبيهات" icon={AlertCircle}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <SaField label="شكل التنبيه" className="md:col-span-2">
                        <Dropdown
                          options={alertStyleOptions}
                          value={globalSettings.alertStyle}
                          onChange={(val) => handleGlobalChange("alertStyle", val)}
                          globalIcon={AlertCircle}
                          buttonClassName="bg-[var(--mq-canvas,#F8FAFC)] border border-[var(--mq-pine,#0F4C3A)]/20 rounded-[var(--mq-radius,8px)]"
                        />
                      </SaField>
                      <SaColorField label="نجاح" value={globalSettings.successColor} onChange={(v) => handleGlobalChange("successColor", v)} />
                      <SaColorField label="خطر" value={globalSettings.dangerColor} onChange={(v) => handleGlobalChange("dangerColor", v)} />
                      <SaColorField label="تحذير" value={globalSettings.warningColor} onChange={(v) => handleGlobalChange("warningColor", v)} />
                      <SaColorField label="معلومة" value={globalSettings.infoColor} onChange={(v) => handleGlobalChange("infoColor", v)} />
                    </div>
                  </SaSection>
                </div>
              )}
            </div>
          </SaPanel>
        </div>
      ) : (
        <TenantsThemeTabErrorBoundary>
          <SaPanel flush>
            <SaPanelHeader
              title="هويات المستأجرين"
              description="خصّص ألوان وشعارات كل شركة دون لمس الهوية العامة للمنصة."
              actions={
                <SaButton variant="secondary" onClick={fetchTenants}>
                  <Undo className="w-3.5 h-3.5" />
                  تحديث
                </SaButton>
              }
            />
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead className="bg-[var(--mq-canvas,#F8FAFC)] border-b border-[var(--mq-pine,#0F4C3A)]/10">
                  <tr>
                    {["الشركة", "النطاق", "الخطة", "الألوان", "الواجهة", "الحالة", ""].map((h) => (
                      <th key={h || "actions"} className="px-3 py-2.5 font-bold text-[var(--mq-text-muted,#4B5563)]">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--mq-pine,#0F4C3A)]/10">
                  {tenants.map((t: any) => {
                    const ts = t.theme_settings || {};
                    return (
                      <tr key={t.id} className="hover:bg-[var(--mq-canvas,#F8FAFC)]/80">
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div
                              style={{ backgroundColor: ts.primaryColor || "#0F4C3A" }}
                              className="w-8 h-8 rounded-[var(--mq-radius,8px)] flex items-center justify-center font-bold text-white text-xs uppercase"
                            >
                              {t.name?.charAt(0)}
                            </div>
                            <div>
                              <p className="font-extrabold text-[var(--mq-text,#1F2937)]">{t.name}</p>
                              <p className="text-[10px] text-[var(--mq-text-muted,#4B5563)]">
                                {ts.systemNameEn || "—"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <SaChip tone="muted" className="font-mono">
                            {t.subdomain}.muqtaren.com
                          </SaChip>
                        </td>
                        <td className="px-3 py-2.5">
                          <SaChip tone="pine">{t.subscription_plan || "—"}</SaChip>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex gap-1">
                            {[ts.primaryColor || "#0F4C3A", ts.secondaryColor || "#DCFCE7", ts.backgroundColor || "#ffffff"].map(
                              (c, i) => (
                                <span
                                  key={i}
                                  title={c}
                                  style={{ backgroundColor: c }}
                                  className="w-4 h-4 rounded-full border border-[var(--mq-pine,#0F4C3A)]/20"
                                />
                              ),
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-[10px] text-[var(--mq-text-muted,#4B5563)] space-y-0.5">
                          <p>
                            حواف: <span className="font-bold text-[var(--mq-text,#1F2937)]">{ts.borderRadius || "12px"}</span>
                          </p>
                          <p>
                            زر: <span className="font-bold text-[var(--mq-text,#1F2937)]">{ts.buttonEffect || "Flat"}</span>
                          </p>
                        </td>
                        <td className="px-3 py-2.5">
                          {t.is_active ? <SaChip tone="solidPine">نشط</SaChip> : <SaChip tone="solidDanger">موقوف</SaChip>}
                        </td>
                        <td className="px-3 py-2.5">
                          <SaButton variant="secondary" className="min-h-8" onClick={() => handleEditTenantTheme(t)}>
                            <PaintbrushIcon className="w-3.5 h-3.5" />
                            تخصيص
                          </SaButton>
                        </td>
                      </tr>
                    );
                  })}

                  {tenants.length === 0 && !loadingTenants && (
                    <tr>
                      <td colSpan={7} className="px-3 py-12 text-center text-[var(--mq-text-muted,#4B5563)] font-bold">
                        لا يوجد مستأجرون مسجّلون حالياً.
                      </td>
                    </tr>
                  )}

                  {loadingTenants && (
                    <tr>
                      <td colSpan={7} className="px-3 py-12 text-center text-[var(--mq-text-muted,#4B5563)]">
                        <div className="inline-flex items-center gap-2 font-bold">
                          <span className="w-5 h-5 border-2 border-[var(--mq-pine,#0F4C3A)]/20 border-t-[var(--mq-pine,#0F4C3A)] rounded-full animate-spin" />
                          جاري التحميل...
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </SaPanel>
        </TenantsThemeTabErrorBoundary>
      )}

      {drawerOpen && selectedTenant && (
        <div className="fixed inset-0 bg-[var(--mq-obsidian,#081B14)]/40 z-50 flex justify-end backdrop-blur-[2px]">
          <div className="w-[820px] max-w-full bg-white h-full flex flex-col overflow-hidden border-s border-[var(--mq-pine,#0F4C3A)]/10">
            <div className="px-4 py-3 border-b border-[var(--mq-pine,#0F4C3A)]/10 bg-[var(--mq-canvas,#F8FAFC)] flex justify-between items-center gap-3">
              <div className="min-w-0">
                <h4 className="text-base font-extrabold text-[var(--mq-text,#1F2937)] flex items-center gap-2">
                  <Building className="w-4.5 h-4.5 text-[var(--mq-pine,#0F4C3A)]" />
                  <span className="truncate">هوية: {selectedTenant.name}</span>
                </h4>
                <p className="text-[10px] text-[var(--mq-text-muted,#4B5563)] font-mono mt-0.5">
                  {selectedTenant.subdomain}.muqtaren.com
                </p>
              </div>
              <SaButton variant="ghost" className="min-h-8 w-8 px-0" onClick={() => setDrawerOpen(false)}>
                ×
              </SaButton>
            </div>

            <div className="flex-1 overflow-y-auto p-4 flex flex-col lg:flex-row gap-4">
              <div className="flex-1 space-y-4 min-w-0">
                <SaSection title="بيانات الشركة" icon={Building}>
                  <div className="grid grid-cols-2 gap-3">
                    <SaField label="الاسم عربي">
                      <SaInput value={tenantSettings.systemNameAr} onChange={(e) => handleTenantChange("systemNameAr", e.target.value)} />
                    </SaField>
                    <SaField label="الاسم إنجليزي">
                      <SaInput
                        dir="ltr"
                        className="text-left"
                        value={tenantSettings.systemNameEn}
                        onChange={(e) => handleTenantChange("systemNameEn", e.target.value)}
                      />
                    </SaField>
                    <SaField label="تذييل الحقوق" className="col-span-2">
                      <SaInput value={tenantSettings.copyright} onChange={(e) => handleTenantChange("copyright", e.target.value)} />
                    </SaField>
                  </div>
                </SaSection>

                <div className="space-y-3">
                  <div className="flex gap-1 border-b border-[var(--mq-pine,#0F4C3A)]/10">
                    {(
                      [
                        ["logos", "شعارات"],
                        ["favicons", "أيقونات"],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setTenantLogoTab(id)}
                        className={`px-3 py-2 text-xs font-bold border-b-2 -mb-px ${
                          tenantLogoTab === id
                            ? "border-[var(--mq-pine,#0F4C3A)] text-[var(--mq-pine,#0F4C3A)]"
                            : "border-transparent text-[var(--mq-text-muted,#4B5563)]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {tenantLogoTab === "logos" ? (
                    <LogoAssetGrid
                      idPrefix="tenant"
                      values={tenantSettings}
                      onChange={handleTenantChange}
                      compact
                    />
                  ) : (
                    <FaviconAssetGrid
                      idPrefix="tenant"
                      values={tenantSettings}
                      onChange={handleTenantChange}
                    />
                  )}
                </div>

                <SaSection title="الألوان" icon={PaintbrushIcon}>
                  <div className="grid grid-cols-2 gap-3">
                    <SaColorField label="أساسي" value={tenantSettings.primaryColor} onChange={(v) => handleTenantChange("primaryColor", v)} />
                    <SaColorField label="ثانوي" value={tenantSettings.secondaryColor} onChange={(v) => handleTenantChange("secondaryColor", v)} />
                    <SaColorField label="خلفية" value={tenantSettings.backgroundColor} onChange={(v) => handleTenantChange("backgroundColor", v)} />
                    <SaColorField label="نصوص" value={tenantSettings.textColor} onChange={(v) => handleTenantChange("textColor", v)} />
                  </div>
                </SaSection>

                <SaSection title="أزرار وتنبيهات" icon={Square}>
                  <div className="grid grid-cols-2 gap-3">
                    <SaField label="الحواف">
                      <Dropdown
                        options={borderRadiusOptions}
                        value={tenantSettings.borderRadius}
                        onChange={(val) => handleTenantChange("borderRadius", val)}
                        globalIcon={Square}
                        buttonClassName="bg-white border border-[var(--mq-pine,#0F4C3A)]/20 rounded-[var(--mq-radius,8px)] py-2 text-xs"
                      />
                    </SaField>
                    <SaField label="تأثير الزر">
                      <Dropdown
                        options={buttonEffectOptions}
                        value={tenantSettings.buttonEffect}
                        onChange={(val) => handleTenantChange("buttonEffect", val)}
                        globalIcon={Sparkles}
                        buttonClassName="bg-white border border-[var(--mq-pine,#0F4C3A)]/20 rounded-[var(--mq-radius,8px)] py-2 text-xs"
                      />
                    </SaField>
                    <SaField label="شكل التنبيه" className="col-span-2">
                      <Dropdown
                        options={alertStyleOptions}
                        value={tenantSettings.alertStyle}
                        onChange={(val) => handleTenantChange("alertStyle", val)}
                        globalIcon={AlertCircle}
                        buttonClassName="bg-white border border-[var(--mq-pine,#0F4C3A)]/20 rounded-[var(--mq-radius,8px)] py-2 text-xs"
                      />
                    </SaField>
                    <SaColorField label="نجاح" value={tenantSettings.successColor} onChange={(v) => handleTenantChange("successColor", v)} />
                    <SaColorField label="خطر" value={tenantSettings.dangerColor} onChange={(v) => handleTenantChange("dangerColor", v)} />
                    <SaColorField label="تحذير" value={tenantSettings.warningColor} onChange={(v) => handleTenantChange("warningColor", v)} />
                    <SaColorField label="معلومة" value={tenantSettings.infoColor} onChange={(v) => handleTenantChange("infoColor", v)} />
                  </div>
                </SaSection>
              </div>

              <div className="w-full lg:w-[300px] shrink-0">
                <div className="border border-[var(--mq-pine,#0F4C3A)]/10 bg-[var(--mq-canvas,#F8FAFC)] p-3 rounded-[var(--mq-radius,8px)] space-y-3 sticky top-0">
                  <h6 className="font-extrabold text-[10px] text-[var(--mq-text-muted,#4B5563)] flex items-center gap-1.5 justify-center">
                    <Eye className="w-3.5 h-3.5 text-[var(--mq-pine,#0F4C3A)]" />
                    معاينة حية
                  </h6>
                  <div
                    style={
                      {
                        "--primary-color": tenantSettings.primaryColor,
                        "--bg-color": tenantSettings.backgroundColor,
                        "--text-color": tenantSettings.textColor,
                        "--border-radius": tenantSettings.borderRadius,
                      } as React.CSSProperties
                    }
                    className="p-4 bg-[var(--bg-color)] border border-[var(--mq-pine,#0F4C3A)]/10 rounded-[var(--border-radius)] space-y-3"
                  >
                    <div className="flex justify-between items-center pb-2 border-b border-[var(--mq-pine,#0F4C3A)]/10 text-[10px]">
                      <span className="text-[var(--mq-text-muted,#4B5563)] font-mono">TENANT</span>
                      <span className="font-black text-[var(--primary-color)]">
                        {tenantSettings.systemNameAr || selectedTenant.name}
                      </span>
                    </div>
                    {renderDemoButton(
                      tenantSettings.primaryColor,
                      tenantSettings.secondaryColor,
                      tenantSettings.borderRadius,
                      tenantSettings.buttonEffect,
                      "حفظ الفاتورة",
                    )}
                    {renderDemoAlert(
                      tenantSettings.alertStyle,
                      "success",
                      {
                        success: tenantSettings.successColor,
                        danger: tenantSettings.dangerColor,
                        warning: tenantSettings.warningColor,
                        info: tenantSettings.infoColor,
                        bg: tenantSettings.backgroundColor,
                        text: tenantSettings.textColor,
                      },
                      tenantSettings.borderRadius,
                    )}
                    <p className="text-[9px] text-center text-[var(--mq-text-muted,#4B5563)]">{tenantSettings.copyright}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-4 py-3 border-t border-[var(--mq-pine,#0F4C3A)]/10 bg-[var(--mq-canvas,#F8FAFC)] flex justify-end gap-2">
              <SaButton variant="secondary" onClick={() => setDrawerOpen(false)}>
                إلغاء
              </SaButton>
              <SaButton onClick={handleSaveTenantTheme} disabled={savingTenant}>
                <Save className="w-3.5 h-3.5" />
                {savingTenant ? "جاري الحفظ..." : "حفظ الهوية"}
              </SaButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

class TenantsThemeTabErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error("Tenants theme tab render error", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-[var(--mq-radius,8px)] border border-red-200 p-8 text-center" dir="rtl">
          <AlertTriangle className="w-8 h-8 text-red-500 mx-auto mb-2" />
          <p className="font-bold text-[var(--mq-text,#1F2937)]">تعذر تحميل تبويب المستأجرين</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="mt-3 text-xs font-bold text-[var(--mq-pine,#0F4C3A)] hover:underline"
          >
            إعادة المحاولة
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
