"use client";

import { useTheme, ThemeProperties } from "../../../providers/ThemeProvider";
import React, { useState, useEffect } from "react";
import { 
  Type, 
  Square, 
  Settings, 
  Building, 
  Sparkles, 
  Check, 
  Save, 
  Undo, 
  Eye, 
  AlertCircle,
  CheckCircle2, 
  Info, 
  AlertTriangle,
  Layout,
  Globe,
  Upload,
  UserCheck,
  Image as ImageIcon,
  Paintbrush as PaintbrushIcon,
} from "lucide-react";
import Dropdown from "../../../components/Dropdown";
import Alert from "../../../components/Alert";
import LogoUploadZone from "../../../components/LogoUploadZone";

export default function ThemeSettingsPage() {
  const { theme, updateTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<"global" | "tenants">("global");
  const [logoTab, setLogoTab] = useState<"logos" | "favicons">("logos");
  const [tenantLogoTab, setTenantLogoTab] = useState<"logos" | "favicons">("logos");
  const [tenants, setTenants] = useState<any[]>([]);
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [loadingTenants, setLoadingTenants] = useState(false);
  
  // Selected tenant for editing
  const [selectedTenant, setSelectedTenant] = useState<any>(null);
  const [savingTenant, setSavingTenant] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Toast notification system
  const [toast, setToast] = useState<{ type: "success" | "danger" | "warning" | "info"; title: string; description?: string } | null>(null);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Global system settings state with 11 logo sizes
  const [globalSettings, setGlobalSettings] = useState({
    systemNameAr: "مقترن كاشير",
    systemNameEn: "MUQTARIN-Cashier",
    copyright: "جميع الحقوق محفوظة © MUQTARIN-Cashier 2026",
    
    // Logos
    logoLarge: "/logo-large.png",
    logoMedium: "/logo-medium.png",
    logoSmall: "/logo-small.png",
    logoHorizontal: "/logo-horizontal.png",
    logoSquare: "/logo-square.png",
    
    // Favicons
    fav512: "/fav-512.png",
    fav256: "/fav-256.png",
    fav128: "/fav-128.png",
    fav64: "/fav-64.png",
    fav32: "/fav-32.png",
    fav16: "/fav-16.png",

    // Color Theme variables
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
    infoColor: "#3b82f6"
  });

  // Tenant customization state with 11 logo sizes
  const [tenantSettings, setTenantSettings] = useState<any>({
    systemNameAr: "",
    systemNameEn: "",
    copyright: "",
    
    // Logos
    logoLarge: "",
    logoMedium: "",
    logoSmall: "",
    logoHorizontal: "",
    logoSquare: "",
    
    // Favicons
    fav512: "",
    fav256: "",
    fav128: "",
    fav64: "",
    fav32: "",
    fav16: "",

    // Colors & Styles
    primaryColor: "#0F4C3A",
    secondaryColor: "#DCFCE7",
    backgroundColor: "#F8FAFC",
    textColor: "#1F2937",
    borderRadius: "12px",
    buttonEffect: "Flat",
    alertStyle: "Soft Bordered",
    successColor: "#22C55E",
    dangerColor: "#ef4444",
    warningColor: "#F6C667",
    infoColor: "#3b82f6"
  });

  // Load Tenants & Global settings
  useEffect(() => {
    fetchGlobalSettings();
    fetchTenants();
  }, []);

  const fetchGlobalSettings = () => {
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => {
        if (data && Object.keys(data).length > 0) {
          setGlobalSettings((prev) => ({ ...prev, ...data }));
          // Sync with the context theme so the super admin dashboard visual changes match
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
    fetch("/api/tenants")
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

  // Handle local state changes for Global setting customizer
  const handleGlobalChange = (key: string, value: string) => {
    setGlobalSettings((prev) => ({ ...prev, [key]: value }));
    // Instantly update the current UI for live preview if it affects global CSS
    const cssMappableKeys = [
      "primaryColor", "secondaryColor", "backgroundColor",
      "textColor", "borderRadius", "successColor", "dangerColor", "warningColor",
      "fontFamily",
    ];
    if (cssMappableKeys.includes(key)) {
      updateTheme({ [key]: value });
    }
  };

  // Handle local state changes for Tenant customizer
  const handleTenantChange = (key: string, value: string) => {
    setTenantSettings((prev: any) => ({ ...prev, [key]: value }));
  };

  const handleSaveGlobal = async () => {
    setSavingGlobal(true);
    try {
      const response = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(globalSettings),
      });
      if (response.ok) {
        setToast({ 
          type: "success", 
          title: "عملية ناجحة", 
          description: "تم حفظ إعدادات النظام والهوية الافتراضية بنجاح!" 
        });
      } else {
        setToast({ 
          type: "danger", 
          title: "فشل الحفظ", 
          description: "فشل حفظ الإعدادات، يرجى المحاولة مرة أخرى." 
        });
      }
    } catch (e) {
      console.error(e);
      setToast({ 
        type: "danger", 
        title: "خطأ في الاتصال", 
        description: "حدث خطأ في الاتصال بالخادم." 
      });
    } finally {
      setSavingGlobal(false);
    }
  };

  const handleEditTenantTheme = (tenant: any) => {
    setSelectedTenant(tenant);
    // Fill the inputs from the tenant's current theme_settings or fallback to global defaults
    const currentSettings = tenant.theme_settings || {};
    setTenantSettings({
      systemNameAr: currentSettings.systemNameAr || tenant.name || "",
      systemNameEn: currentSettings.systemNameEn || tenant.name || "",
      copyright: currentSettings.copyright || `جميع الحقوق محفوظة © ${tenant.name} 2026`,
      
      // Logos
      logoLarge: currentSettings.logoLarge || "",
      logoMedium: currentSettings.logoMedium || "",
      logoSmall: currentSettings.logoSmall || "",
      logoHorizontal: currentSettings.logoHorizontal || "",
      logoSquare: currentSettings.logoSquare || "",
      
      // Favicons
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
      infoColor: currentSettings.infoColor || "#3b82f6"
    });
    setDrawerOpen(true);
  };

  const handleSaveTenantTheme = async () => {
    if (!selectedTenant) return;
    setSavingTenant(true);
    try {
      const response = await fetch(`/api/tenants/${selectedTenant.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: selectedTenant.name,
          theme_settings: tenantSettings
        }),
      });
      if (response.ok) {
        setToast({ 
          type: "success", 
          title: "تم التحديث بنجاح", 
          description: `تم تحديث الهوية البصرية لـ ${selectedTenant.name} بنجاح!` 
        });
        setDrawerOpen(false);
        fetchTenants(); // reload table
      } else {
        setToast({ 
          type: "danger", 
          title: "فشل التحديث", 
          description: "فشل تحديث إعدادات الشركة، يرجى المحاولة مرة أخرى." 
        });
      }
    } catch (e) {
      console.error(e);
      setToast({ 
        type: "danger", 
        title: "خطأ في الاتصال", 
        description: "حدث خطأ في الاتصال بالخادم." 
      });
    } finally {
      setSavingTenant(false);
    }
  };

  // Dropdown options
  const borderRadiusOptions = [
    { value: "0px", label: "حادة (0px)" },
    { value: "8px", label: "دائرية ناعمة (8px)" },
    { value: "12px", label: "دائرية كلاسيك (12px)" },
    { value: "50px", label: "دائرية بالكامل (Pill)" },
  ];

  const buttonEffectOptions = [
    { value: "Flat", label: "مسطح (Flat)" },
    { value: "Gradient", label: "متدرج (Gradient)" },
    { value: "Outline", label: "حدود فقط (Outline)" },
    { value: "Shadowed", label: "مع ظل ناعم (Shadowed)" },
  ];

  const alertStyleOptions = [
    { value: "Glassmorphism", label: "تأثير زجاجي (Glass)" },
    { value: "Solid Flat", label: "ألوان مصمتة (Solid)" },
    { value: "Soft Bordered", label: "حدود ناعمة وجانبية" },
  ];

  // Helper render for live button styling based on parameters
  const renderDemoButton = (primaryColor: string, secondaryColor: string, radius: string, effect: string, label: string) => {
    let style: React.CSSProperties = {
      borderRadius: radius,
      transition: "all 0.3s ease",
    };

    let className = "px-6 py-2.5 font-bold text-sm select-none cursor-pointer flex items-center justify-center ";

    if (effect === "Flat") {
      style.backgroundColor = primaryColor;
      style.color = "#ffffff";
      className += "hover:brightness-95";
    } else if (effect === "Gradient") {
      // simulate nice linear-gradient by using a dark overlay
      style.backgroundImage = `linear-gradient(135deg, ${primaryColor}, rgba(0, 0, 0, 0.2))`;
      style.backgroundColor = primaryColor;
      style.color = "#ffffff";
      className += "hover:brightness-105 shadow-sm";
    } else if (effect === "Outline") {
      style.border = `2px solid ${primaryColor}`;
      style.color = primaryColor;
      style.backgroundColor = "transparent";
      className += "hover:bg-gray-50";
    } else if (effect === "Shadowed") {
      style.backgroundColor = primaryColor;
      style.color = "#ffffff";
      style.boxShadow = `0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)`;
      className += "hover:translate-y-[-1px] active:translate-y-[0px]";
    }

    return (
      <button style={style} className={className}>
        {label}
      </button>
    );
  };

  // Helper render for live alert styling based on parameters
  const renderDemoAlert = (
    styleType: string, 
    status: "success" | "danger" | "warning" | "info", 
    colors: { success: string; danger: string; warning: string; info: string; bg: string; text: string },
    radius: string
  ) => {
    const statusColors = {
      success: colors.success,
      danger: colors.danger,
      warning: colors.warning,
      info: colors.info
    };
    
    const activeColor = statusColors[status];
    const titles = {
      success: "عملية ناجحة",
      danger: "خطأ في النظام",
      warning: "تحذير هام",
      info: "تنويه معلوماتي"
    };
    
    const descriptions = {
      success: "تم حفظ وتخزين البيانات في السيرفر بنجاح.",
      danger: "فشل الاتصال بالخادم، يرجى إعادة المحاولة.",
      warning: "الاشتراك الحالي للشركة يشارف على الانتهاء.",
      info: "هناك تحديثات جديدة متوفرة للنظام الليلة."
    };

    const icons = {
      success: <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: styleType === 'Solid Flat' ? '#ffffff' : activeColor }} />,
      danger: <AlertCircle className="w-5 h-5 shrink-0" style={{ color: styleType === 'Solid Flat' ? '#ffffff' : activeColor }} />,
      warning: <AlertTriangle className="w-5 h-5 shrink-0" style={{ color: styleType === 'Solid Flat' ? '#ffffff' : activeColor }} />,
      info: <Info className="w-5 h-5 shrink-0" style={{ color: styleType === 'Solid Flat' ? '#ffffff' : activeColor }} />
    };

    let alertStyle: React.CSSProperties = {
      borderRadius: radius,
      transition: "all 0.3s ease",
    };
    
    let containerClass = "p-4 flex gap-3 items-start border text-right font-sans ";

    if (styleType === "Glassmorphism") {
      alertStyle.background = "rgba(255, 255, 255, 0.4)";
      alertStyle.backdropFilter = "blur(8px)";
      alertStyle.borderColor = "rgba(0, 0, 0, 0.08)";
      alertStyle.color = colors.text;
      alertStyle.boxShadow = "0 8px 32px 0 rgba(0, 0, 0, 0.04)";
    } else if (styleType === "Solid Flat") {
      alertStyle.backgroundColor = activeColor;
      alertStyle.borderColor = activeColor;
      alertStyle.color = "#ffffff";
    } else if (styleType === "Soft Bordered") {
      alertStyle.backgroundColor = "#ffffff";
      alertStyle.borderColor = "rgba(0,0,0,0.06)";
      alertStyle.color = colors.text;
      alertStyle.borderRight = `4px solid ${activeColor}`; // Arabic RTL accent border
    }

    return (
      <div style={alertStyle} className={containerClass}>
        {icons[status]}
        <div>
          <h5 className="font-bold text-sm leading-none mb-1">{titles[status]}</h5>
          <p className={`text-xs ${styleType === 'Solid Flat' ? 'text-white/90' : 'text-gray-500'}`}>{descriptions[status]}</p>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full p-2" dir="rtl">
      {/* Navigation Headers */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
        <div>
          <h2 className="text-3xl font-black text-foreground flex items-center gap-3">
            <Settings className="w-8 h-8 text-primary" />
            <span>محرك التصاميم وتخصيص النظام (Theme Engine)</span>
          </h2>
          <p className="text-text-muted mt-2 text-sm">
            تحكم كامل في مظهر وألوان المنصة للسوبر أدمن، وإضفاء الهويات المستقلة لكل شركة مشتركة بشكل مرن.
          </p>
        </div>

        {/* Tab Controls */}
        <div className="flex bg-gray-100 p-1.5 rounded-xl border border-gray-200">
          <button 
            onClick={() => setActiveTab("global")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-bold text-sm transition-all duration-300 ${
              activeTab === "global" 
                ? "bg-white text-primary shadow-sm" 
                : "text-text-muted hover:text-foreground"
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>الهوية والسمات العامة للسوبر أدمن</span>
          </button>
          <button 
            onClick={() => setActiveTab("tenants")}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-bold text-sm transition-all duration-300 ${
              activeTab === "tenants" 
                ? "bg-white text-primary shadow-sm" 
                : "text-text-muted hover:text-foreground"
            }`}
          >
            <Building className="w-4 h-4" />
            <span>تخصيص سمات الشركات (Tenants)</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      {activeTab === "global" ? (
        <div className="w-full animate-in fade-in slide-in-from-bottom-2 duration-300">
          {/* Settings Inputs Form */}
          <div className="w-full bg-white p-8 rounded-2xl border border-border shadow-sm space-y-8">
            <div className="flex justify-between items-center border-b border-border pb-4">
              <h3 className="font-extrabold text-xl text-foreground flex items-center gap-2">
                <Layout className="w-5 h-5 text-primary" />
                <span>إعدادات مظهر منصة السوبر أدمن</span>
              </h3>
              <button 
                onClick={handleSaveGlobal}
                disabled={savingGlobal}
                className="bg-primary text-white px-6 py-2.5 rounded-[var(--radius)] font-bold hover:bg-primary/95 transition-all flex items-center gap-2 shadow-md hover:shadow-lg disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{savingGlobal ? "جاري الحفظ..." : "حفظ الإعدادات الفيدرالية"}</span>
              </button>
            </div>

            {/* Part 1: Branding Fields */}
            <div className="space-y-6">
              <h4 className="font-bold text-base text-gray-700 flex items-center gap-2 border-b border-gray-100 pb-2">
                <Globe className="w-4.5 h-4.5 text-primary" />
                <span>بيانات الهوية والروابط (Branding & Identity)</span>
              </h4>
              
              {/* Basic Names & Copyright */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-text-muted font-bold mb-1.5">اسم النظام (بالعربية)</label>
                  <input 
                    type="text" 
                    value={globalSettings.systemNameAr} 
                    onChange={(e) => handleGlobalChange("systemNameAr", e.target.value)}
                    className="w-full border border-border rounded-[var(--radius)] px-4 py-2.5 font-bold text-sm focus:border-primary outline-none bg-gray-50" 
                  />
                </div>
                <div>
                  <label className="block text-sm text-text-muted font-bold mb-1.5">اسم النظام (بالإنجليزية)</label>
                  <input 
                    type="text" 
                    value={globalSettings.systemNameEn} 
                    onChange={(e) => handleGlobalChange("systemNameEn", e.target.value)}
                    className="w-full border border-border rounded-[var(--radius)] px-4 py-2.5 font-bold text-sm focus:border-primary outline-none bg-gray-50 text-left font-latin" dir="ltr" 
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm text-text-muted font-bold mb-1.5">حقوق الملكية في التذييل (Footer Copyright)</label>
                  <input 
                    type="text" 
                    value={globalSettings.copyright} 
                    onChange={(e) => handleGlobalChange("copyright", e.target.value)}
                    className="w-full border border-border rounded-[var(--radius)] px-4 py-2.5 font-bold text-sm focus:border-primary outline-none bg-gray-50" 
                  />
                </div>
              </div>

              {/* Advanced Asset Managers (Logos & Favicons with custom Sub-tabs) */}
              <div className="space-y-4 pt-2">
                <div className="flex border-b border-border">
                  <button
                    type="button"
                    onClick={() => setLogoTab("logos")}
                    className={`pb-2 px-4 font-bold text-sm border-b-2 transition-colors ${
                      logoTab === "logos" 
                        ? "border-primary text-primary" 
                        : "border-transparent text-text-muted hover:text-foreground"
                    }`}
                  >
                    أحجام الشعارات المتعددة (Logo Variations)
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogoTab("favicons")}
                    className={`pb-2 px-4 font-bold text-sm border-b-2 transition-colors ${
                      logoTab === "favicons" 
                        ? "border-primary text-primary" 
                        : "border-transparent text-text-muted hover:text-foreground"
                    }`}
                  >
                    أحجام الأيقونة والمفضلة (Favicons / App Icons)
                  </button>
                </div>

                {logoTab === "logos" ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in duration-200">
                    <LogoUploadZone 
                      id="global-logoLarge"
                      label="الشعار الكامل الحجم الكبير (Full Logo Large)"
                      dimensions="1200 x 600 px"
                      description="للاستخدام في الهيدر الرئيسي والشاشات الكبيرة."
                      value={globalSettings.logoLarge}
                      onChange={(val) => handleGlobalChange("logoLarge", val)}
                    />
                    <LogoUploadZone 
                      id="global-logoMedium"
                      label="الشعار الكامل الحجم المتوسط (Full Logo Medium)"
                      dimensions="800 x 400 px"
                      description="للاستخدام في أجهزة التابلت والشاشات متوسطة الحجم."
                      value={globalSettings.logoMedium}
                      onChange={(val) => handleGlobalChange("logoMedium", val)}
                    />
                    <LogoUploadZone 
                      id="global-logoSmall"
                      label="الشعار الكامل الحجم الصغير (Full Logo Small)"
                      dimensions="400 x 200 px"
                      description="للاستخدام في شاشات الموبايل والمساحات الصغيرة جداً."
                      value={globalSettings.logoSmall}
                      onChange={(val) => handleGlobalChange("logoSmall", val)}
                    />
                    <LogoUploadZone 
                      id="global-logoHorizontal"
                      label="الشعار الأفقي المدمج (Horizontal Logo)"
                      dimensions="1000 x 300 px"
                      description="للاستخدام في الأشرطة الجانبية والمساحات الأفقية الضيقة."
                      value={globalSettings.logoHorizontal}
                      onChange={(val) => handleGlobalChange("logoHorizontal", val)}
                    />
                    <LogoUploadZone 
                      id="global-logoSquare"
                      className="md:col-span-2"
                      label="أيقونة الشعار المربعة (Logo Icon Only)"
                      dimensions="512 x 512 px"
                      description="أيقونة الشعار منفصلة بدون اسم المتجر، وتصلح للأماكن الضيقة والأزرار."
                      value={globalSettings.logoSquare}
                      onChange={(val) => handleGlobalChange("logoSquare", val)}
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4 animate-in fade-in duration-200">
                    <LogoUploadZone 
                      id="global-fav512"
                      label="أيقونة PWA / جوال (أعلى دقة)"
                      dimensions="512 x 512 px"
                      description="لشاشات الجوال الرئيسية وتطبيقات الويب التقدمية."
                      value={globalSettings.fav512}
                      onChange={(val) => handleGlobalChange("fav512", val)}
                    />
                    <LogoUploadZone 
                      id="global-fav256"
                      label="أيقونة جوال (دقة عالية)"
                      dimensions="256 x 256 px"
                      description="للشاشات عالية الدقة وحفظ التطبيق بالجوال."
                      value={globalSettings.fav256}
                      onChange={(val) => handleGlobalChange("fav256", val)}
                    />
                    <LogoUploadZone 
                      id="global-fav128"
                      label="أيقونة جوال (دقة متوسطة)"
                      dimensions="128 x 128 px"
                      description="حجم متوسط متناسق مع شاشات الجوال القديمة."
                      value={globalSettings.fav128}
                      onChange={(val) => handleGlobalChange("fav128", val)}
                    />
                    <LogoUploadZone 
                      id="global-fav64"
                      label="أيقونة شاشة صغيرة"
                      dimensions="64 x 64 px"
                      description="للاستخدام مع الشاشات والأيقونات المصغرة للملفات."
                      value={globalSettings.fav64}
                      onChange={(val) => handleGlobalChange("fav64", val)}
                    />
                    <LogoUploadZone 
                      id="global-fav32"
                      label="أيقونة المتصفح الأكثر شيوعاً"
                      dimensions="32 x 32 px"
                      description="تظهر في تبويب المتصفح بجانب العنوان (شائعة الاستخدام)."
                      value={globalSettings.fav32}
                      onChange={(val) => handleGlobalChange("fav32", val)}
                    />
                    <LogoUploadZone 
                      id="global-fav16"
                      label="أيقونة تبويب المتصفح (أصغر حجم)"
                      dimensions="16 x 16 px"
                      description="أصغر مقاس أيقونة معتمد، يظهر في شريط تبويبات المتصفح الضيقة."
                      value={globalSettings.fav16}
                      onChange={(val) => handleGlobalChange("fav16", val)}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Part 2: Palettes */}
            <div className="space-y-4">
              <h4 className="font-bold text-base text-gray-700 flex items-center gap-2">
                <PaintbrushIcon className="w-4.5 h-4.5 text-primary" />
                <span>منظومة ألوان الواجهات (Color Palette)</span>
              </h4>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs text-text-muted font-bold mb-1">اللون الأساسي</label>
                  <div className="flex gap-2">
                    <input type="color" value={globalSettings.primaryColor} onChange={(e) => handleGlobalChange("primaryColor", e.target.value)} className="w-10 h-10 p-0 border border-border rounded-lg cursor-pointer" />
                    <input type="text" value={globalSettings.primaryColor} onChange={(e) => handleGlobalChange("primaryColor", e.target.value)} className="border border-border rounded-lg px-2 flex-1 text-xs outline-none uppercase font-mono text-center" />
                  </div>
                </div>
                
                <div>
                  <label className="block text-xs text-text-muted font-bold mb-1">اللون الثانوي</label>
                  <div className="flex gap-2">
                    <input type="color" value={globalSettings.secondaryColor} onChange={(e) => handleGlobalChange("secondaryColor", e.target.value)} className="w-10 h-10 p-0 border border-border rounded-lg cursor-pointer" />
                    <input type="text" value={globalSettings.secondaryColor} onChange={(e) => handleGlobalChange("secondaryColor", e.target.value)} className="border border-border rounded-lg px-2 flex-1 text-xs outline-none uppercase font-mono text-center" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-text-muted font-bold mb-1">لون الخلفية العامة</label>
                  <div className="flex gap-2">
                    <input type="color" value={globalSettings.backgroundColor} onChange={(e) => handleGlobalChange("backgroundColor", e.target.value)} className="w-10 h-10 p-0 border border-border rounded-lg cursor-pointer" />
                    <input type="text" value={globalSettings.backgroundColor} onChange={(e) => handleGlobalChange("backgroundColor", e.target.value)} className="border border-border rounded-lg px-2 flex-1 text-xs outline-none uppercase font-mono text-center" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-text-muted font-bold mb-1">لون النصوص الأساسي</label>
                  <div className="flex gap-2">
                    <input type="color" value={globalSettings.textColor} onChange={(e) => handleGlobalChange("textColor", e.target.value)} className="w-10 h-10 p-0 border border-border rounded-lg cursor-pointer" />
                    <input type="text" value={globalSettings.textColor} onChange={(e) => handleGlobalChange("textColor", e.target.value)} className="border border-border rounded-lg px-2 flex-1 text-xs outline-none uppercase font-mono text-center" />
                  </div>
                </div>
              </div>
            </div>

            {/* Part 2b: Typography */}
            <div className="space-y-4">
              <h4 className="font-bold text-base text-gray-700 flex items-center gap-2">
                <Type className="w-4.5 h-4.5 text-primary" />
                <span>الخطوط (Typography)</span>
              </h4>
              <div>
                <label className="block text-sm text-text-muted font-bold mb-2">عائلة الخط الافتراضية</label>
                <select
                  value={globalSettings.fontFamily || "Tajawal"}
                  onChange={(e) => handleGlobalChange("fontFamily", e.target.value)}
                  className="w-full md:max-w-md border border-border rounded-[var(--radius)] px-4 py-2.5 font-bold text-sm focus:border-primary outline-none bg-gray-50"
                >
                  <option value="Tajawal">Tajawal — العربي (افتراضي MUQTARIN)</option>
                  <option value="Inter">Inter — الإنجليزي / LTR</option>
                </select>
                <p className="text-[11px] text-text-muted mt-1.5">
                  العربي بدون letter-spacing مع liga/calt. الإنجليزي عبر Inter عند اختياره أو على عناصر LTR.
                </p>
              </div>
            </div>

            {/* Part 3: Button Style Customizer */}
            <div className="space-y-4">
              <h4 className="font-bold text-base text-gray-700 flex items-center gap-2">
                <Square className="w-4.5 h-4.5 text-primary" />
                <span>مظهر وتأثير الأزرار (Buttons Engine)</span>
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-text-muted font-bold mb-2">انحناء الحواف (Border Radius)</label>
                  <Dropdown 
                    options={borderRadiusOptions} 
                    value={globalSettings.borderRadius}
                    onChange={(val) => handleGlobalChange("borderRadius", val)}
                    globalIcon={Square}
                    buttonClassName="bg-gray-50 border border-border rounded-[var(--radius)] hover:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm text-text-muted font-bold mb-2">تأثير الزر (Button Effect)</label>
                  <Dropdown 
                    options={buttonEffectOptions} 
                    value={globalSettings.buttonEffect}
                    onChange={(val) => handleGlobalChange("buttonEffect", val)}
                    globalIcon={Sparkles}
                    buttonClassName="bg-gray-50 border border-border rounded-[var(--radius)] hover:border-primary"
                  />
                </div>
              </div>
            </div>

            {/* Part 4: Alert Customizer */}
            <div className="space-y-4">
              <h4 className="font-bold text-base text-gray-700 flex items-center gap-2">
                <AlertCircle className="w-4.5 h-4.5 text-primary" />
                <span>تصميم رسائل التنبيه والاشعارات (Alerts Engine)</span>
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-sm text-text-muted font-bold mb-2">ستايل وشكل التنبيه (Alert Style)</label>
                  <Dropdown 
                    options={alertStyleOptions} 
                    value={globalSettings.alertStyle}
                    onChange={(val) => handleGlobalChange("alertStyle", val)}
                    globalIcon={AlertCircle}
                    buttonClassName="bg-gray-50 border border-border rounded-[var(--radius)] hover:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs text-text-muted font-bold mb-1">لون النجاح (Success)</label>
                  <div className="flex gap-2">
                    <input type="color" value={globalSettings.successColor} onChange={(e) => handleGlobalChange("successColor", e.target.value)} className="w-8 h-8 p-0 border border-border rounded-lg cursor-pointer" />
                    <input type="text" value={globalSettings.successColor} onChange={(e) => handleGlobalChange("successColor", e.target.value)} className="border border-border rounded-lg px-2 flex-1 text-xs outline-none uppercase font-mono text-center" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-text-muted font-bold mb-1">لون الخطأ/الخطر (Danger)</label>
                  <div className="flex gap-2">
                    <input type="color" value={globalSettings.dangerColor} onChange={(e) => handleGlobalChange("dangerColor", e.target.value)} className="w-8 h-8 p-0 border border-border rounded-lg cursor-pointer" />
                    <input type="text" value={globalSettings.dangerColor} onChange={(e) => handleGlobalChange("dangerColor", e.target.value)} className="border border-border rounded-lg px-2 flex-1 text-xs outline-none uppercase font-mono text-center" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-text-muted font-bold mb-1">لون التحذير (Warning)</label>
                  <div className="flex gap-2">
                    <input type="color" value={globalSettings.warningColor} onChange={(e) => handleGlobalChange("warningColor", e.target.value)} className="w-8 h-8 p-0 border border-border rounded-lg cursor-pointer" />
                    <input type="text" value={globalSettings.warningColor} onChange={(e) => handleGlobalChange("warningColor", e.target.value)} className="border border-border rounded-lg px-2 flex-1 text-xs outline-none uppercase font-mono text-center" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-text-muted font-bold mb-1">لون المعلومات (Info)</label>
                  <div className="flex gap-2">
                    <input type="color" value={globalSettings.infoColor} onChange={(e) => handleGlobalChange("infoColor", e.target.value)} className="w-8 h-8 p-0 border border-border rounded-lg cursor-pointer" />
                    <input type="text" value={globalSettings.infoColor} onChange={(e) => handleGlobalChange("infoColor", e.target.value)} className="border border-border rounded-lg px-2 flex-1 text-xs outline-none uppercase font-mono text-center" />
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
      ) : (
        <TenantsThemeTabErrorBoundary>
        <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="p-6 border-b border-border flex justify-between items-center bg-gray-50/50">
            <div>
              <h3 className="font-extrabold text-lg text-foreground">إدارة الهويات البصرية للشركات والمستأجرين</h3>
              <p className="text-text-muted text-xs mt-1">
                اضغط على تعديل لتخصيص محرك الألوان، الخطوط، ونمط الأزرار والتنبيهات الخاص بكل شركة بشكل منفصل.
              </p>
            </div>
            <button onClick={fetchTenants} className="border border-border text-xs px-4 py-2 rounded-lg font-bold hover:bg-white transition-colors bg-gray-50 flex items-center gap-1.5">
              <Undo className="w-3.5 h-3.5" />
              تحديث الجدول
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead className="bg-gray-50 border-b border-border">
                <tr>
                  <th className="p-5 text-sm font-bold text-text-muted">الشركة</th>
                  <th className="p-5 text-sm font-bold text-text-muted">الدومين الفرعي</th>
                  <th className="p-5 text-sm font-bold text-text-muted">الاشتراك</th>
                  <th className="p-5 text-sm font-bold text-text-muted">باليت الألوان الفعالة</th>
                  <th className="p-5 text-sm font-bold text-text-muted">شكل الأزرار والتنبيهات</th>
                  <th className="p-5 text-sm font-bold text-text-muted">الحالة</th>
                  <th className="p-5 text-sm font-bold text-text-muted">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {tenants.map((t: any) => {
                  const ts = t.theme_settings || {};
                  return (
                    <tr key={t.id} className="hover:bg-gray-50/70 transition-colors">
                      <td className="p-5">
                        <div className="flex items-center gap-3">
                          <div 
                            style={{ backgroundColor: ts.primaryColor || '#0F4C3A' }}
                            className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-white shadow-inner uppercase"
                          >
                            {t.name?.charAt(0)}
                          </div>
                          <div>
                            <p className="font-extrabold text-foreground">{t.name}</p>
                            <p className="text-text-muted text-xs mt-0.5">{ts.systemNameEn || 'غير محدد بالإنجليزية'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-5">
                        <span className="font-mono text-sm bg-gray-100 text-gray-600 px-2.5 py-1 rounded-md border border-gray-200">
                          {t.subdomain}.casher.app
                        </span>
                      </td>
                      <td className="p-5">
                        <span className="bg-blue-50 text-blue-700 border border-blue-100 text-xs px-3 py-1.5 rounded-full font-extrabold uppercase">
                          {t.subscription_plan === 'basic' ? 'الأساسية' : t.subscription_plan}
                        </span>
                      </td>
                      <td className="p-5">
                        {/* Render dots representing theme colors */}
                        <div className="flex gap-2">
                          <span 
                            title={`الأساسي: ${ts.primaryColor || '#0F4C3A'}`} 
                            style={{ backgroundColor: ts.primaryColor || '#0F4C3A' }} 
                            className="w-5 h-5 rounded-full border border-gray-300 shadow-sm block"
                          />
                          <span 
                            title={`الثانوي: ${ts.secondaryColor || '#DCFCE7'}`} 
                            style={{ backgroundColor: ts.secondaryColor || '#DCFCE7' }} 
                            className="w-5 h-5 rounded-full border border-gray-300 shadow-sm block"
                          />
                          <span 
                            title={`الخلفية: ${ts.backgroundColor || '#ffffff'}`} 
                            style={{ backgroundColor: ts.backgroundColor || '#ffffff' }} 
                            className="w-5 h-5 rounded-full border border-gray-300 shadow-sm block"
                          />
                        </div>
                      </td>
                      <td className="p-5">
                        <div className="text-xs text-gray-500 space-y-1">
                          <p>حواف الأزرار: <span className="font-bold text-foreground">{ts.borderRadius || '12px'}</span></p>
                          <p>تأثير الزر: <span className="font-bold text-foreground">{ts.buttonEffect || 'Flat'}</span></p>
                          <p>شكل التنبيهات: <span className="font-bold text-foreground">{ts.alertStyle || 'Soft Bordered'}</span></p>
                        </div>
                      </td>
                      <td className="p-5">
                        {t.is_active ? (
                          <span className="bg-[var(--success-color,#10b981)] text-white text-xs px-3 py-1 rounded-full font-bold">نشط</span>
                        ) : (
                          <span className="bg-[var(--danger-color,#ef4444)] text-white text-xs px-3 py-1 rounded-full font-bold">موقوف</span>
                        )}
                      </td>
                      <td className="p-5">
                        <button 
                          onClick={() => handleEditTenantTheme(t)}
                          className="bg-white border border-border text-primary hover:bg-primary hover:text-white px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm"
                        >
                          <PaintbrushIcon className="w-3.5 h-3.5" />
                          تخصيص الهوية البصرية
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {tenants.length === 0 && !loadingTenants && (
                  <tr>
                    <td colSpan={7} className="p-16 text-center text-gray-500 font-bold">
                      لا يوجد أي شركات مسجلة في قاعدة البيانات حالياً.
                    </td>
                  </tr>
                )}

                {loadingTenants && (
                  <tr>
                    <td colSpan={7} className="p-16 text-center text-gray-500">
                      <div className="animate-pulse flex flex-col items-center">
                        <div className="w-10 h-10 border-4 border-gray-200 border-t-primary rounded-full animate-spin mb-3"></div>
                        جاري تحميل بيانات الشركات المشتركة...
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        </TenantsThemeTabErrorBoundary>
      )}

      {/* Drawer Overlay for Editing Tenant Theme */}
      {drawerOpen && selectedTenant && (
        <div className="fixed inset-0 bg-black/40 z-50 flex justify-end backdrop-blur-xs transition-opacity animate-in fade-in duration-300">
          {/* Drawer Wrapper */}
          <div className="w-[850px] max-w-full bg-white h-full shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-left duration-300">
            {/* Header */}
            <div className="p-6 border-b border-border bg-gray-50/50 flex justify-between items-center">
              <div>
                <h4 className="text-xl font-extrabold text-foreground flex items-center gap-2">
                  <Building className="w-6 h-6 text-primary" />
                  <span>تخصيص هوية: {selectedTenant.name}</span>
                </h4>
                <p className="text-text-muted text-xs mt-1 font-mono">
                  {selectedTenant.subdomain}.casher.app
                </p>
              </div>
              <button 
                onClick={() => setDrawerOpen(false)}
                className="w-10 h-10 border border-border bg-white rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:border-gray-300 transition-colors shadow-xs"
              >
                <span className="text-lg font-bold">×</span>
              </button>
            </div>

            {/* Scrollable Form Body */}
            <div className="flex-1 overflow-y-auto p-8 flex gap-8">
              {/* Form Controls (Left column in RTL layout, right-hand scroll) */}
              <div className="flex-1 space-y-6">
                
                {/* Section A: Branding */}
                <div className="space-y-4">
                  <h5 className="font-extrabold text-sm text-gray-700 border-b border-gray-100 pb-2">الهوية الأساسية للشركة (Tenant Info)</h5>
                  
                  {/* Basic Text Inputs */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-text-muted font-bold mb-1">الاسم بالعربية</label>
                      <input 
                        type="text" 
                        value={tenantSettings.systemNameAr} 
                        onChange={(e) => handleTenantChange("systemNameAr", e.target.value)}
                        className="w-full border border-border rounded-xl px-3 py-2 text-xs font-bold focus:border-primary outline-none bg-gray-50" 
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-text-muted font-bold mb-1">الاسم بالإنجليزية</label>
                      <input 
                        type="text" 
                        value={tenantSettings.systemNameEn} 
                        onChange={(e) => handleTenantChange("systemNameEn", e.target.value)}
                        className="w-full border border-border rounded-xl px-3 py-2 text-xs font-bold focus:border-primary outline-none text-left bg-gray-50" 
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs text-text-muted font-bold mb-1">تذييل الحقوق المخصص (Footer Copyright)</label>
                      <input 
                        type="text" 
                        value={tenantSettings.copyright} 
                        onChange={(e) => handleTenantChange("copyright", e.target.value)}
                        className="w-full border border-border rounded-xl px-3 py-2 text-xs font-bold focus:border-primary outline-none bg-gray-50" 
                      />
                    </div>
                  </div>

                  {/* Multi-logos Uploaders */}
                  <div className="space-y-4 pt-3">
                    <div className="flex border-b border-border">
                      <button
                        type="button"
                        onClick={() => setTenantLogoTab("logos")}
                        className={`pb-2 px-3 font-bold text-xs border-b-2 transition-colors ${
                          tenantLogoTab === "logos" 
                            ? "border-primary text-primary" 
                            : "border-transparent text-text-muted hover:text-foreground"
                        }`}
                      >
                        أحجام الشعارات المتعددة
                      </button>
                      <button
                        type="button"
                        onClick={() => setTenantLogoTab("favicons")}
                        className={`pb-2 px-3 font-bold text-xs border-b-2 transition-colors ${
                          tenantLogoTab === "favicons" 
                            ? "border-primary text-primary" 
                            : "border-transparent text-text-muted hover:text-foreground"
                        }`}
                      >
                        أيقونة المتصفح والتطبيق (Favicons)
                      </button>
                    </div>

                    {tenantLogoTab === "logos" ? (
                      <div className="space-y-4 animate-in fade-in duration-200">
                        <LogoUploadZone 
                          id="tenant-logoLarge"
                          label="الشعار الكامل الحجم الكبير (1200x600)"
                          dimensions="1200 x 600 px"
                          description="للاستخدام في الهيدر الرئيسي والشاشات الكبيرة."
                          value={tenantSettings.logoLarge}
                          onChange={(val) => handleTenantChange("logoLarge", val)}
                        />
                        <LogoUploadZone 
                          id="tenant-logoMedium"
                          label="الشعار الكامل الحجم المتوسط (800x400)"
                          dimensions="800 x 400 px"
                          description="للاستخدام في أجهزة التابلت والشاشات متوسطة الحجم."
                          value={tenantSettings.logoMedium}
                          onChange={(val) => handleTenantChange("logoMedium", val)}
                        />
                        <LogoUploadZone 
                          id="tenant-logoSmall"
                          label="الشعار الكامل الحجم الصغير (400x200)"
                          dimensions="400 x 200 px"
                          description="للاستخدام في شاشات الموبايل والمساحات الصغيرة جداً."
                          value={tenantSettings.logoSmall}
                          onChange={(val) => handleTenantChange("logoSmall", val)}
                        />
                        <LogoUploadZone 
                          id="tenant-logoHorizontal"
                          label="الشعار الأفقي المدمج (1000x300)"
                          dimensions="1000 x 300 px"
                          description="للوحات الجانبية والمساحات الأفقية الضيقة."
                          value={tenantSettings.logoHorizontal}
                          onChange={(val) => handleTenantChange("logoHorizontal", val)}
                        />
                        <LogoUploadZone 
                          id="tenant-logoSquare"
                          label="أيقونة الشعار المربعة (512x512)"
                          dimensions="512 x 512 px"
                          description="أيقونة الشعار منفصلة وتصلح للأماكن الضيقة والأزرار."
                          value={tenantSettings.logoSquare}
                          onChange={(val) => handleTenantChange("logoSquare", val)}
                        />
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-4 animate-in fade-in duration-200">
                        <LogoUploadZone 
                          id="tenant-fav512"
                          label="أيقونة دقة أعلى"
                          dimensions="512 x 512 px"
                          description="أيقونة الهواتف والـ PWA."
                          value={tenantSettings.fav512}
                          onChange={(val) => handleTenantChange("fav512", val)}
                        />
                        <LogoUploadZone 
                          id="tenant-fav256"
                          label="أيقونة دقة عالية"
                          dimensions="256 x 256 px"
                          description="للشاشات العالية ومميزة بجودتها."
                          value={tenantSettings.fav256}
                          onChange={(val) => handleTenantChange("fav256", val)}
                        />
                        <LogoUploadZone 
                          id="tenant-fav128"
                          label="أيقونة دقة متوسطة"
                          dimensions="128 x 128 px"
                          description="أيقونة متوسطة متوافقة للجوال."
                          value={tenantSettings.fav128}
                          onChange={(val) => handleTenantChange("fav128", val)}
                        />
                        <LogoUploadZone 
                          id="tenant-fav64"
                          label="أيقونة شاشة صغيرة"
                          dimensions="64 x 64 px"
                          description="أيقونة مصغرة للملفات والأنظمة."
                          value={tenantSettings.fav64}
                          onChange={(val) => handleTenantChange("fav64", val)}
                        />
                        <LogoUploadZone 
                          id="tenant-fav32"
                          label="أيقونة تبويب المتصفح"
                          dimensions="32 x 32 px"
                          description="تظهر في تبويب المتصفح (شائعة الاستخدام)."
                          value={tenantSettings.fav32}
                          onChange={(val) => handleTenantChange("fav32", val)}
                        />
                        <LogoUploadZone 
                          id="tenant-fav16"
                          label="أيقونة المتصفح (أصغر حجم)"
                          dimensions="16 x 16 px"
                          description="تظهر في تبويبات المتصفح الضيقة."
                          value={tenantSettings.fav16}
                          onChange={(val) => handleTenantChange("fav16", val)}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Section B: Theme Colors */}
                <div className="space-y-4">
                  <h5 className="font-extrabold text-sm text-gray-700 border-b border-gray-100 pb-2">منظومة الألوان الخاصة بالشركة</h5>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-text-muted font-bold mb-1">اللون الأساسي (Primary)</label>
                      <div className="flex gap-2">
                        <input type="color" value={tenantSettings.primaryColor} onChange={(e) => handleTenantChange("primaryColor", e.target.value)} className="w-8 h-8 p-0 border border-border rounded cursor-pointer shrink-0" />
                        <input type="text" value={tenantSettings.primaryColor} onChange={(e) => handleTenantChange("primaryColor", e.target.value)} className="border border-border rounded px-2 flex-1 text-xs outline-none uppercase font-mono" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-text-muted font-bold mb-1">اللون الثانوي (Secondary)</label>
                      <div className="flex gap-2">
                        <input type="color" value={tenantSettings.secondaryColor} onChange={(e) => handleTenantChange("secondaryColor", e.target.value)} className="w-8 h-8 p-0 border border-border rounded cursor-pointer shrink-0" />
                        <input type="text" value={tenantSettings.secondaryColor} onChange={(e) => handleTenantChange("secondaryColor", e.target.value)} className="border border-border rounded px-2 flex-1 text-xs outline-none uppercase font-mono" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-text-muted font-bold mb-1">لون الخلفية (Background)</label>
                      <div className="flex gap-2">
                        <input type="color" value={tenantSettings.backgroundColor} onChange={(e) => handleTenantChange("backgroundColor", e.target.value)} className="w-8 h-8 p-0 border border-border rounded cursor-pointer shrink-0" />
                        <input type="text" value={tenantSettings.backgroundColor} onChange={(e) => handleTenantChange("backgroundColor", e.target.value)} className="border border-border rounded px-2 flex-1 text-xs outline-none uppercase font-mono" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-text-muted font-bold mb-1">لون النصوص (Text Color)</label>
                      <div className="flex gap-2">
                        <input type="color" value={tenantSettings.textColor} onChange={(e) => handleTenantChange("textColor", e.target.value)} className="w-8 h-8 p-0 border border-border rounded cursor-pointer shrink-0" />
                        <input type="text" value={tenantSettings.textColor} onChange={(e) => handleTenantChange("textColor", e.target.value)} className="border border-border rounded px-2 flex-1 text-xs outline-none uppercase font-mono" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section C: Button style & effects */}
                <div className="space-y-4">
                  <h5 className="font-extrabold text-sm text-gray-700 border-b border-gray-100 pb-2">أزرار وتنبيهات الشركة</h5>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-text-muted font-bold mb-2">مدى انحناء الحواف</label>
                      <Dropdown 
                        options={borderRadiusOptions} 
                        value={tenantSettings.borderRadius}
                        onChange={(val) => handleTenantChange("borderRadius", val)}
                        globalIcon={Square}
                        buttonClassName="bg-white border border-border rounded-xl hover:border-primary py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-text-muted font-bold mb-2">تأثير مظهر الأزرار</label>
                      <Dropdown 
                        options={buttonEffectOptions} 
                        value={tenantSettings.buttonEffect}
                        onChange={(val) => handleTenantChange("buttonEffect", val)}
                        globalIcon={Sparkles}
                        buttonClassName="bg-white border border-border rounded-xl hover:border-primary py-2 text-xs"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs text-text-muted font-bold mb-2">ستايل وأسلوب التنبيهات</label>
                      <Dropdown 
                        options={alertStyleOptions} 
                        value={tenantSettings.alertStyle}
                        onChange={(val) => handleTenantChange("alertStyle", val)}
                        globalIcon={AlertCircle}
                        buttonClassName="bg-white border border-border rounded-xl hover:border-primary py-2 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Section D: Feedback Status Colors */}
                <div className="space-y-4">
                  <h5 className="font-extrabold text-sm text-gray-700 border-b border-gray-100 pb-2">ألوان الحالات للتغذية الراجعة (Feedback Statuses)</h5>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-gray-400 font-bold mb-1">النجاح (Success)</label>
                      <div className="flex gap-2">
                        <input type="color" value={tenantSettings.successColor} onChange={(e) => handleTenantChange("successColor", e.target.value)} className="w-8 h-8 p-0 border border-border rounded cursor-pointer" />
                        <input type="text" value={tenantSettings.successColor} onChange={(e) => handleTenantChange("successColor", e.target.value)} className="border border-border rounded px-2 flex-1 text-xs outline-none uppercase font-mono" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-400 font-bold mb-1">الخطأ/الخطر (Danger)</label>
                      <div className="flex gap-2">
                        <input type="color" value={tenantSettings.dangerColor} onChange={(e) => handleTenantChange("dangerColor", e.target.value)} className="w-8 h-8 p-0 border border-border rounded cursor-pointer" />
                        <input type="text" value={tenantSettings.dangerColor} onChange={(e) => handleTenantChange("dangerColor", e.target.value)} className="border border-border rounded px-2 flex-1 text-xs outline-none uppercase font-mono" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-400 font-bold mb-1">التحذير (Warning)</label>
                      <div className="flex gap-2">
                        <input type="color" value={tenantSettings.warningColor} onChange={(e) => handleTenantChange("warningColor", e.target.value)} className="w-8 h-8 p-0 border border-border rounded cursor-pointer" />
                        <input type="text" value={tenantSettings.warningColor} onChange={(e) => handleTenantChange("warningColor", e.target.value)} className="border border-border rounded px-2 flex-1 text-xs outline-none uppercase font-mono" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-400 font-bold mb-1">المعلومات (Info)</label>
                      <div className="flex gap-2">
                        <input type="color" value={tenantSettings.infoColor} onChange={(e) => handleTenantChange("infoColor", e.target.value)} className="w-8 h-8 p-0 border border-border rounded cursor-pointer" />
                        <input type="text" value={tenantSettings.infoColor} onChange={(e) => handleTenantChange("infoColor", e.target.value)} className="border border-border rounded px-2 flex-1 text-xs outline-none uppercase font-mono" />
                      </div>
                    </div>
                  </div>
                </div>

              </div>

              {/* Tenant Dynamic Live Preview (Right column, fixed preview panel) */}
              <div className="w-[340px] shrink-0 space-y-4">
                <div className="border border-border bg-gray-50/50 p-4 rounded-xl space-y-4">
                  <h6 className="font-extrabold text-xs text-gray-400 flex items-center gap-1.5 justify-center">
                    <Eye className="w-4 h-4 text-primary" />
                    <span>المعاينة الحية الخاصة بالشركة</span>
                  </h6>

                  {/* Isolated dynamic style wrapper using local custom properties */}
                  <div 
                    style={{
                      '--primary-color': tenantSettings.primaryColor,
                      '--secondary-color': tenantSettings.secondaryColor,
                      '--bg-color': tenantSettings.backgroundColor,
                      '--text-color': tenantSettings.textColor,
                      '--border-radius': tenantSettings.borderRadius,
                      '--success-color': tenantSettings.successColor,
                      '--danger-color': tenantSettings.dangerColor,
                      '--warning-color': tenantSettings.warningColor,
                      '--info-color': tenantSettings.infoColor,
                    } as React.CSSProperties}
                    className="p-5 bg-[var(--bg-color)] border border-border shadow-md rounded-[var(--border-radius)] space-y-5 text-right overflow-hidden"
                  >
                    <div className="flex justify-between items-center pb-3 border-b border-border/80 text-[10px]">
                      <span className="text-gray-400 font-bold font-mono">TENANT VIEW</span>
                      <span className="font-black text-[var(--primary-color)]">{tenantSettings.systemNameAr || selectedTenant.name}</span>
                    </div>

                    {/* Logo Preview inside Tenant Preview */}
                    <div className="flex flex-col items-center justify-center py-2.5 bg-gray-50/30 rounded-lg border border-border/40">
                      <p className="text-[9px] text-gray-400 font-bold mb-1">الشعار المفعّل للشركة</p>
                      <div className="w-36 h-10 flex items-center justify-center overflow-hidden">
                        <img 
                          src={tenantSettings.logoLarge || "/logo-light.svg"} 
                          alt="Tenant Logo" 
                          className="max-w-full max-h-full object-contain"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = "none";
                          }}
                        />
                        <span className="font-extrabold text-sm text-[var(--primary-color)]">
                          {tenantSettings.systemNameAr || selectedTenant.name}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <h6 className="font-black text-[var(--primary-color)] text-sm">أهلاً بك في متجرنا</h6>
                      <p className="text-[var(--text-color)] text-[10px] leading-relaxed opacity-80">
                        معاينة توضيحية لتنسيقات الخط والألوان المحددة لهذه المنشأة.
                      </p>
                    </div>

                    {/* Button Render */}
                    <div className="pt-1">
                      {renderDemoButton(
                        tenantSettings.primaryColor, 
                        tenantSettings.secondaryColor, 
                        tenantSettings.borderRadius, 
                        tenantSettings.buttonEffect, 
                        "حفظ الفاتورة"
                      )}
                    </div>

                    {/* Alerts Render */}
                    <div className="space-y-2 pt-1">
                      {renderDemoAlert(
                        tenantSettings.alertStyle, 
                        "success", 
                        { 
                          success: tenantSettings.successColor, 
                          danger: tenantSettings.dangerColor, 
                          warning: tenantSettings.warningColor, 
                          info: tenantSettings.infoColor, 
                          bg: tenantSettings.backgroundColor, 
                          text: tenantSettings.textColor 
                        },
                        tenantSettings.borderRadius
                      )}
                      {renderDemoAlert(
                        tenantSettings.alertStyle, 
                        "warning", 
                        { 
                          success: tenantSettings.successColor, 
                          danger: tenantSettings.dangerColor, 
                          warning: tenantSettings.warningColor, 
                          info: tenantSettings.infoColor, 
                          bg: tenantSettings.backgroundColor, 
                          text: tenantSettings.textColor 
                        },
                        tenantSettings.borderRadius
                      )}
                    </div>

                    <div className="pt-3 border-t border-border/80 text-center text-[9px] text-gray-400 leading-none">
                      {tenantSettings.copyright}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="p-6 border-t border-border bg-gray-50 flex justify-end gap-3 shadow-inner">
              <button 
                onClick={() => setDrawerOpen(false)}
                className="bg-white border border-border text-gray-700 px-6 py-2.5 rounded-xl font-bold text-sm hover:bg-gray-100 transition-colors"
              >
                إلغاء
              </button>
              <button 
                onClick={handleSaveTenantTheme}
                disabled={savingTenant}
                className="bg-primary text-white px-8 py-2.5 rounded-xl font-bold text-sm hover:bg-primary/95 transition-all shadow-md hover:shadow-lg flex items-center gap-2 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{savingTenant ? "جاري التحديث..." : "حفظ التغييرات وتطبيق الهوية"}</span>
              </button>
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
        <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center" dir="rtl">
          <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <p className="font-bold text-foreground">تعذر تحميل تبويب المستأجرين</p>
          <p className="text-sm text-text-muted mt-2">حدّث الصفحة أو عد إلى إعدادات النظام العامة.</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="mt-4 text-sm font-bold text-primary hover:underline"
          >
            إعادة المحاولة
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
