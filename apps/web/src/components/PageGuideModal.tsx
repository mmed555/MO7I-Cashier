"use client";

import React, { useEffect, useMemo, useState, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  X,
  Compass,
  LayoutGrid,
  ChevronRight,
  ChevronLeft,
  ZoomIn,
  ZoomOut,
  ArrowLeft,
  Keyboard,
  Info,
  Sparkles,
  Image as ImageIcon,
  CheckCircle2,
} from "lucide-react";
import {
  PAGE_GUIDES,
  QUICK_START_ROADMAP,
  resolvePageGuide,
  type PageGuide,
} from "@/lib/page-guides";

export type PageGuideTab = "current" | "quickstart" | "directory";

export const OPEN_PAGE_GUIDE_EVENT = "casher:open-page-guide";
export const PAGE_GUIDE_SEEN_KEY = "casher_page_guide_seen";

export interface OpenPageGuideDetail {
  tab?: PageGuideTab;
  guideId?: string;
  imageIndex?: number;
}

export function triggerPageGuide(detail?: OpenPageGuideDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<OpenPageGuideDetail>(OPEN_PAGE_GUIDE_EVENT, { detail }));
}

interface PageGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: PageGuideTab;
  initialGuideId?: string;
  initialImageIndex?: number;
  isCashier?: boolean;
}

const CASHIER_GUIDE_IDS = new Set(["pos", "sales"]);

function formatGuidePartsCount(count: number, withAdjective = false): string {
  if (count <= 1) return withAdjective ? "جزء مشروح" : "جزء واحد";
  if (count === 2) return withAdjective ? "جزآن مشروحان" : "جزآن";
  if (count <= 10) return withAdjective ? `${count} أجزاء مشروحة` : `${count} أجزاء`;
  return withAdjective ? `${count} جزءاً مشروحاً` : `${count} جزءاً`;
}

function formatPointsCount(count: number): string {
  if (count <= 1) return "نقطة واحدة";
  if (count === 2) return "نقطتان";
  if (count <= 10) return `${count} نقاط`;
  return `${count} نقطة`;
}

export function PageGuideModal(props: PageGuideModalProps) {
  if (!props.isOpen) return null;
  return <PageGuideModalContent {...props} />;
}

function PageGuideModalContent({
  onClose,
  initialTab = "current",
  initialGuideId,
  initialImageIndex,
  isCashier = false,
}: PageGuideModalProps) {
  const pathname = usePathname() || "/admin";
  const router = useRouter();

  const currentRouteGuide = useMemo(() => resolvePageGuide(pathname), [pathname]);

  const initialResolvedGuide =
    initialGuideId && PAGE_GUIDES[initialGuideId]
      ? PAGE_GUIDES[initialGuideId]
      : currentRouteGuide;

  const [activeTab, setActiveTab] = useState<PageGuideTab>(initialTab);
  const [selectedGuideId, setSelectedGuideId] = useState<string | null>(
    initialGuideId && PAGE_GUIDES[initialGuideId] ? initialGuideId : null,
  );
  const [activeImageIndex, setActiveImageIndex] = useState<number>(() => {
    if (typeof initialImageIndex === "number") {
      return Math.max(0, Math.min(initialImageIndex, initialResolvedGuide.images.length - 1));
    }
    return initialResolvedGuide.defaultImageIndex ?? 0;
  });
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);

  const activeGuide: PageGuide = useMemo(() => {
    if (selectedGuideId && PAGE_GUIDES[selectedGuideId]) {
      return PAGE_GUIDES[selectedGuideId];
    }
    return currentRouteGuide;
  }, [selectedGuideId, currentRouteGuide]);

  const isViewingCurrentRouteGuide = !selectedGuideId || selectedGuideId === currentRouteGuide.id;

  const directoryGuides = useMemo(() => {
    const all = Object.values(PAGE_GUIDES);
    return isCashier ? all.filter((g) => CASHIER_GUIDE_IDS.has(g.id)) : all;
  }, [isCashier]);

  const visibleRoadmap = useMemo(() => {
    return isCashier
      ? QUICK_START_ROADMAP.filter((s) => CASHIER_GUIDE_IDS.has(s.guideId))
      : QUICK_START_ROADMAP;
  }, [isCashier]);

  // Mark guide as seen and lock background scroll while open
  useEffect(() => {
    try {
      localStorage.setItem(PAGE_GUIDE_SEEN_KEY, "1");
    } catch {
      // ignore storage errors
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const safeImageIndex = Math.min(activeImageIndex, Math.max(0, activeGuide.images.length - 1));
  const activeImage = activeGuide.images[safeImageIndex] ?? activeGuide.images[0];
  const hasMultipleImages = activeGuide.images.length > 1;

  const goPrevImage = useCallback(() => {
    if (!hasMultipleImages) return;
    setActiveImageIndex((prev) => (prev === 0 ? activeGuide.images.length - 1 : prev - 1));
    setLightboxZoomed(false);
  }, [hasMultipleImages, activeGuide.images.length]);

  const goNextImage = useCallback(() => {
    if (!hasMultipleImages) return;
    setActiveImageIndex((prev) => (prev + 1) % activeGuide.images.length);
    setLightboxZoomed(false);
  }, [hasMultipleImages, activeGuide.images.length]);

  // Keyboard navigation: Escape closes lightbox then modal; Arrows flip between 2 images
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isLightboxOpen) {
          setIsLightboxOpen(false);
          setLightboxZoomed(false);
        } else {
          onClose();
        }
      } else if (activeTab === "current" && hasMultipleImages) {
        if (e.key === "ArrowLeft") {
          goNextImage();
        } else if (e.key === "ArrowRight") {
          goPrevImage();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isLightboxOpen, onClose, activeTab, hasMultipleImages, goNextImage, goPrevImage]);

  const openSpecificGuide = useCallback((guideId: string) => {
    const target = PAGE_GUIDES[guideId];
    if (!target) return;
    setSelectedGuideId(guideId);
    setActiveImageIndex(target.defaultImageIndex ?? 0);
    setActiveTab("current");
  }, []);

  const resetToCurrentPageGuide = useCallback(() => {
    setSelectedGuideId(null);
    setActiveImageIndex(currentRouteGuide.defaultImageIndex ?? 0);
    setActiveTab("current");
  }, [currentRouteGuide]);

  const navigateAndClose = useCallback(
    (href: string) => {
      onClose();
      router.push(href);
    },
    [onClose, router],
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#081B14]/75 backdrop-blur-xs p-2 sm:p-4 print:hidden"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="page-guide-modal-title"
      onClick={onClose}
    >
      <div
        className="relative flex flex-col w-full max-w-6xl max-h-[94vh] rounded-2xl bg-[#F8FAFC] border border-[#0F4C3A]/20 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Branded Header */}
        <div className="shrink-0 bg-gradient-to-l from-[#0F4C3A] via-[#0B3A2C] to-[#081B14] text-white px-4 py-3.5 sm:px-6 sm:py-4 border-b border-white/10">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            {/* Title & Category */}
            <div className="flex items-start gap-3 min-w-0">
              <div className="shrink-0 flex items-center justify-center size-10 rounded-xl bg-[#F6C667]/15 border border-[#F6C667]/35 text-[#F6C667] mt-0.5">
                <BookOpen className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F6C667]/20 border border-[#F6C667]/35 px-2.5 py-0.5 text-[11px] font-bold text-[#F6C667]">
                    {activeTab === "current"
                      ? activeGuide.category
                      : activeTab === "quickstart"
                        ? "خريطة البداية السريعة"
                        : "الدليل المرئي الكامل"}
                  </span>
                  {activeTab === "current" && hasMultipleImages && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
                      <ImageIcon className="size-3" />
                      <span>
                        الجزء {safeImageIndex + 1} من {activeGuide.images.length}
                      </span>
                    </span>
                  )}
                  {activeTab === "current" && !isViewingCurrentRouteGuide && (
                    <button
                      type="button"
                      onClick={resetToCurrentPageGuide}
                      className="inline-flex items-center gap-1 rounded-full bg-[#22C55E]/20 hover:bg-[#22C55E]/30 border border-[#22C55E]/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100 transition-colors cursor-pointer"
                    >
                      <span>العودة لشرح الصفحة الحالية</span>
                    </button>
                  )}
                </div>
                <h2
                  id="page-guide-modal-title"
                  className="text-base sm:text-lg font-extrabold text-white mt-1 leading-snug"
                >
                  {activeTab === "current"
                    ? activeGuide.title
                    : activeTab === "quickstart"
                      ? "من أين أبدأ؟ — تشغيل متجرك في 5 خطوات واضحة"
                      : "فهرس شروحات شاشات النظام بالصور"}
                </h2>
              </div>
            </div>

            {/* Mode Switcher + Close Button */}
            <div className="flex items-center justify-between lg:justify-end gap-2 shrink-0">
              <div className="inline-flex items-center rounded-xl bg-black/25 p-1 border border-white/10">
                <button
                  type="button"
                  onClick={() => setActiveTab("current")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "current"
                      ? "bg-[#22C55E] text-[#081B14] shadow-xs"
                      : "text-emerald-100/85 hover:text-white hover:bg-white/10"
                  }`}
                >
                  <BookOpen className="size-3.5" />
                  <span>شرح الصفحة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("quickstart")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "quickstart"
                      ? "bg-[#F6C667] text-[#081B14] shadow-xs"
                      : "text-emerald-100/85 hover:text-white hover:bg-white/10"
                  }`}
                >
                  <Compass className="size-3.5" />
                  <span>من أين أبدأ؟</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("directory")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "directory"
                      ? "bg-white text-[#081B14] shadow-xs"
                      : "text-emerald-100/85 hover:text-white hover:bg-white/10"
                  }`}
                >
                  <LayoutGrid className="size-3.5" />
                  <span>كل الشاشات ({directoryGuides.length})</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق الدليل"
                className="flex items-center justify-center size-9 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-colors cursor-pointer shrink-0"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* TAB 1: CURRENT PAGE ANNOTATED GUIDE */}
          {activeTab === "current" && activeImage && (
            <>
              {/* Context Strip: When to use + Sub-route hint */}
              <div className="grid grid-cols-1 gap-3">
                <div className="flex items-start gap-3 rounded-xl bg-[#ECFDF5] border border-[#0F4C3A]/15 px-4 py-3">
                  <Info className="size-4 text-[#0F4C3A] shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm text-[#1F2937] leading-relaxed">
                    <span className="font-extrabold text-[#0F4C3A] ml-1.5">متى أستخدم هذه الشاشة؟</span>
                    <span>{activeGuide.whenToUse}</span>
                  </div>
                </div>

                {isViewingCurrentRouteGuide && activeGuide.subRouteHint && (
                  <div className="flex items-start gap-3 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3">
                    <Sparkles className="size-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="text-xs sm:text-sm text-amber-950 leading-relaxed">
                      <span className="font-extrabold text-amber-900 ml-1.5">توضيح خاص بهذه الشاشة الفرعية:</span>
                      <span>{activeGuide.subRouteHint}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Multi-image Segmented Switcher (for pages with 2 annotated screenshots) */}
              {hasMultipleImages && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white rounded-xl border border-slate-200 p-2 shadow-2xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    {activeGuide.images.map((img, idx) => {
                      const isSelected = idx === safeImageIndex;
                      return (
                        <button
                          key={img.id}
                          type="button"
                          onClick={() => setActiveImageIndex(idx)}
                          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-extrabold transition-all cursor-pointer ${
                            isSelected
                              ? "bg-[#0F4C3A] text-white shadow-sm"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                          }`}
                        >
                          <span
                            className={`flex items-center justify-center size-5 rounded-full text-[11px] font-black ${
                              isSelected ? "bg-[#F6C667] text-[#081B14]" : "bg-white text-slate-700"
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <span>{img.tabLabel}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={goPrevImage}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
                      title="الجزء السابق"
                    >
                      <ChevronRight className="size-4" />
                      <span>السابق</span>
                    </button>
                    <button
                      type="button"
                      onClick={goNextImage}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
                      title="الجزء التالي"
                    >
                      <span>التالي</span>
                      <ChevronLeft className="size-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Annotated Screenshot Card */}
              <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 bg-slate-50/90 border-b border-slate-200/80">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#1F2937]">{activeImage.title}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">{activeImage.subtitle}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsLightboxOpen(true);
                      setLightboxZoomed(false);
                    }}
                    className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white px-3 py-1.5 text-xs font-bold shadow-2xs transition-colors cursor-pointer shrink-0"
                  >
                    <ZoomIn className="size-3.5" />
                    <span>تكبير الصورة بملء الشاشة</span>
                  </button>
                </div>

                <div
                  className="relative bg-[#0E261D] p-2 sm:p-3 cursor-zoom-in group"
                  onClick={() => {
                    setIsLightboxOpen(true);
                    setLightboxZoomed(false);
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeImage.src}
                    alt={activeImage.title}
                    className="w-full h-auto max-h-[60vh] object-contain mx-auto rounded-xl shadow-lg border border-white/10 transition-transform duration-200 group-hover:scale-[1.005]"
                  />
                  <div className="pointer-events-none absolute bottom-4 left-4 hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#081B14]/85 text-white px-3 py-1 text-[11px] font-bold border border-white/15 opacity-85 group-hover:opacity-100 transition-opacity">
                    <ZoomIn className="size-3.5 text-[#F6C667]" />
                    <span>اضغط على الصورة للتكبير</span>
                  </div>
                </div>
              </div>

              {/* Numbered Steps Matching the Annotated Callouts */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-extrabold text-[#1F2937] flex items-center gap-2">
                    <span className="inline-block size-2 rounded-full bg-[#22C55E]" />
                    <span>
                      شرح النقاط المرقمة على هذا الجزء ({formatPointsCount(activeImage.steps.length)})
                    </span>
                  </h4>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {activeImage.steps.map((step) => (
                    <div
                      key={`${activeImage.id}-${step.n}`}
                      className="flex items-start gap-3 rounded-xl bg-white border border-slate-200/90 p-3.5 shadow-2xs hover:border-[#0F4C3A]/35 transition-colors"
                    >
                      <span
                        className="shrink-0 flex items-center justify-center size-7 rounded-full text-xs font-black text-white shadow-xs mt-0.5"
                        style={{ backgroundColor: step.color }}
                      >
                        {step.n}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-extrabold text-[#1F2937] leading-snug">
                          {step.title}
                        </p>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{step.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Shortcuts & Next Step Footer */}
              {(activeGuide.shortcuts?.length || activeGuide.nextStep) && (
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl bg-white border border-slate-200 p-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    {activeGuide.shortcuts && activeGuide.shortcuts.length > 0 && (
                      <>
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-700 ml-1">
                          <Keyboard className="size-4 text-[#0F4C3A]" />
                          <span>اختصارات لوحة المفاتيح:</span>
                        </span>
                        {activeGuide.shortcuts.map((shortcut) => (
                          <span
                            key={shortcut}
                            className="inline-flex items-center rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-800"
                          >
                            {shortcut}
                          </span>
                        ))}
                      </>
                    )}
                  </div>

                  {activeGuide.nextStep && (!isCashier || activeGuide.nextStep.href.startsWith("/admin/pos") || activeGuide.nextStep.href.startsWith("/admin/sales")) && (
                    <button
                      type="button"
                      onClick={() => navigateAndClose(activeGuide.nextStep!.href)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white px-4 py-2.5 text-xs font-extrabold shadow-sm transition-colors cursor-pointer shrink-0"
                    >
                      <span>الخطوة التالية: {activeGuide.nextStep.label}</span>
                      <ArrowLeft className="size-4" />
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {/* TAB 2: QUICK START ROADMAP (WHERE DO I START?) */}
          {activeTab === "quickstart" && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-gradient-to-l from-[#ECFDF5] to-white border border-[#0F4C3A]/15 p-4 sm:p-5">
                <h3 className="text-sm sm:text-base font-extrabold text-[#0F4C3A]">
                  أول مرة تدخل النظام؟ لا تقلق — ابدأ بهذه الخطوات بالترتيب
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  اتبع الخطوات الخمس التالية مرة واحدة لتأسيس متجرك، وبعدها يمكنك الضغط على زر{" "}
                  <span className="font-extrabold text-[#0F4C3A]">«دليل الصفحة»</span> في الشريط العلوي داخل أي شاشة لعرض صورة مشروحة لها فوراً.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {visibleRoadmap.map((item) => {
                  const targetGuide = PAGE_GUIDES[item.guideId];
                  const isCurrentStep = currentRouteGuide.id === item.guideId;
                  return (
                    <div
                      key={item.step}
                      className={`flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border p-4 bg-white transition-all ${
                        isCurrentStep
                          ? "border-[#22C55E] ring-2 ring-[#22C55E]/20 shadow-sm"
                          : "border-slate-200 hover:border-[#0F4C3A]/35 shadow-2xs"
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="shrink-0 flex items-center justify-center size-10 rounded-xl bg-[#0F4C3A] text-[#F6C667] text-base font-black shadow-xs">
                          {item.step}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-sm sm:text-base font-extrabold text-[#1F2937]">
                              {item.title}
                            </h4>
                            {isCurrentStep && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] text-[#0F4C3A] border border-[#BBF7D0] px-2 py-0.5 text-[11px] font-bold">
                                <CheckCircle2 className="size-3 text-[#16A34A]" />
                                <span>أنت هنا الآن</span>
                              </span>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                        {targetGuide && (
                          <button
                            type="button"
                            onClick={() => openSpecificGuide(item.guideId)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 px-3.5 py-2 text-xs font-extrabold transition-colors cursor-pointer"
                          >
                            <ImageIcon className="size-3.5 text-[#0F4C3A]" />
                            <span>
                              الشرح المصور ({formatGuidePartsCount(targetGuide.images.length)})
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => navigateAndClose(item.href)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white px-3.5 py-2 text-xs font-extrabold shadow-2xs transition-colors cursor-pointer"
                        >
                          <span>{item.actionLabel}</span>
                          <ArrowLeft className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: FULL DIRECTORY OF ALL VISUAL GUIDES */}
          {activeTab === "directory" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {directoryGuides.map((guide) => {
                const isCurrent = guide.id === currentRouteGuide.id;
                const thumb = guide.images[0];
                return (
                  <button
                    key={guide.id}
                    type="button"
                    onClick={() => openSpecificGuide(guide.id)}
                    className={`group text-right flex flex-col rounded-2xl border bg-white overflow-hidden transition-all hover:shadow-md hover:-translate-y-0.5 cursor-pointer ${
                      isCurrent
                        ? "border-[#22C55E] ring-2 ring-[#22C55E]/20"
                        : "border-slate-200 hover:border-[#0F4C3A]/40"
                    }`}
                  >
                    <div className="relative aspect-[16/10] w-full bg-[#0E261D] overflow-hidden border-b border-slate-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={thumb.src}
                        alt={guide.title}
                        loading="lazy"
                        className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                        <span className="rounded-full bg-[#081B14]/85 text-[#F6C667] px-2.5 py-0.5 text-[10px] font-bold border border-white/15">
                          {guide.category}
                        </span>
                        {isCurrent && (
                          <span className="rounded-full bg-[#22C55E] text-[#081B14] px-2 py-0.5 text-[10px] font-black">
                            صفحتك الحالية
                          </span>
                        )}
                      </div>
                      <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-[#081B14]/85 text-white px-2.5 py-0.5 text-[10px] font-bold border border-white/15">
                        <ImageIcon className="size-3 text-[#22C55E]" />
                        <span>{formatGuidePartsCount(guide.images.length, true)}</span>
                      </span>
                    </div>

                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-extrabold text-[#1F2937] group-hover:text-[#0F4C3A] transition-colors leading-snug">
                          {guide.title}
                        </h4>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                          {guide.whenToUse}
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#0F4C3A] pt-2 border-t border-slate-100">
                        <span>عرض الشرح بالتفصيل</span>
                        <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-1" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Full-Screen Zoomable Lightbox */}
      {isLightboxOpen && activeImage && (
        <div
          className="fixed inset-0 z-[60] flex flex-col bg-[#081B14]/95 backdrop-blur-sm"
          onClick={(e) => {
            e.stopPropagation();
            setIsLightboxOpen(false);
            setLightboxZoomed(false);
          }}
        >
          {/* Lightbox Top Bar */}
          <div
            className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 bg-[#081B14] border-b border-white/10 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold truncate">{activeImage.title}</p>
              <p className="text-[11px] text-emerald-200/80 truncate">{activeImage.subtitle}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {hasMultipleImages && (
                <div className="flex items-center gap-1 bg-white/10 rounded-lg p-1 border border-white/10">
                  <button
                    type="button"
                    onClick={goPrevImage}
                    className="p-1.5 rounded-md hover:bg-white/15 cursor-pointer"
                    title="الصورة السابقة"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                  <span className="text-xs font-bold px-2">
                    {safeImageIndex + 1} / {activeGuide.images.length}
                  </span>
                  <button
                    type="button"
                    onClick={goNextImage}
                    className="p-1.5 rounded-md hover:bg-white/15 cursor-pointer"
                    title="الصورة التالية"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setLightboxZoomed((z) => !z)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-bold border border-white/15 cursor-pointer"
              >
                {lightboxZoomed ? (
                  <>
                    <ZoomOut className="size-4 text-[#F6C667]" />
                    <span>ملاءمة الشاشة</span>
                  </>
                ) : (
                  <>
                    <ZoomIn className="size-4 text-[#F6C667]" />
                    <span>تكبير 150%</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsLightboxOpen(false);
                  setLightboxZoomed(false);
                }}
                aria-label="إغلاق التكبير"
                className="flex items-center justify-center size-9 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white border border-white/15 transition-colors cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          {/* Lightbox Image Canvas */}
          <div
            className="flex-1 overflow-auto p-4 flex items-start justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeImage.src}
              alt={activeImage.title}
              onClick={() => setLightboxZoomed((z) => !z)}
              className={`rounded-xl shadow-2xl border border-white/15 transition-all ${
                lightboxZoomed
                  ? "w-[150%] max-w-none cursor-zoom-out"
                  : "max-w-full max-h-[84vh] w-auto h-auto object-contain cursor-zoom-in my-auto"
              }`}
            />
          </div>
        </div>
      )}
    </div>
  );
}

interface PageGuideFloatingTriggerProps {
  className?: string;
  label?: string;
  initialTab?: PageGuideTab;
}

/**
 * Self-contained trigger button + modal for pages outside AdminLayout
 * (e.g. /delivery/driver and /onboarding).
 */
export function PageGuideFloatingTrigger({
  className = "fixed bottom-4 left-4 z-40",
  label = "دليل الصفحة",
  initialTab = "current",
}: PageGuideFloatingTriggerProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${className} inline-flex items-center gap-2 rounded-full bg-[#0F4C3A] hover:bg-[#0B3A2C] text-white px-4 py-2.5 text-xs font-extrabold shadow-lg shadow-[#0F4C3A]/30 border border-[#F6C667]/50 transition-all active:scale-95 cursor-pointer print:hidden`}
        title="عرض شرح الصفحة بالصور"
      >
        <BookOpen className="size-4 text-[#F6C667]" />
        <span>{label}</span>
      </button>

      <PageGuideModal
        isOpen={open}
        onClose={() => setOpen(false)}
        initialTab={initialTab}
      />
    </>
  );
}
