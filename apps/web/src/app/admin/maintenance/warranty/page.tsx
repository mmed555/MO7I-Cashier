"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Plus,
  ArrowRight,
  Barcode,
  Calendar,
  FileText,
  User,
  Smartphone,
  Layers,
  Wrench,
  Shield,
  HelpCircle,
} from "lucide-react";
import type {
  ProductWarranty,
  WarrantyPolicy,
  WarrantyCheckResult,
  WarrantyStatus,
} from "@mo7i/shared-types";
import { API_BASE, getAuthHeaders } from "@/lib/api";

const MOCK_WARRANTIES: ProductWarranty[] = [
  {
    id: 1,
    tenant_id: 1,
    serial_number: "IMEI356789123456789",
    invoice_barcode: "INV-2026-0089",
    product_name: "iPhone 14 Pro Max 256GB",
    customer_name: "محمد عبد الرحمن",
    customer_phone: "0551234567",
    start_date: "2026-09-01",
    end_date: "2027-09-01",
    status: "active",
    claims_count: 0,
    terms: "ضمان أجهزة جديدة شامل العيوب المصنعية لمدة عام كامل.",
    policy: {
      id: 1,
      tenant_id: 1,
      name: "ضمان الأجهزة الجديدة (سنة كاملة)",
      duration_days: 365,
      coverage_type: "full",
      is_active: true,
    },
  },
  {
    id: 2,
    tenant_id: 1,
    serial_number: "DLXPS987456",
    invoice_barcode: "MT-20261015-0004",
    product_name: "صيانة دورية وتنظيف مروحة Dell XPS",
    customer_name: "سارة عبد الله",
    customer_phone: "0509876543",
    start_date: "2026-10-15",
    end_date: "2026-11-15",
    status: "expired",
    claims_count: 0,
    terms: "ضمان صيانة الورشة على المعجون الحراري والتنظيف 30 يوم.",
    policy: {
      id: 2,
      tenant_id: 1,
      name: "ضمان أعمال الصيانة المعتمدة (30 يوم)",
      duration_days: 30,
      coverage_type: "labor_only",
      is_active: true,
    },
  },
];

const MOCK_POLICIES: WarrantyPolicy[] = [
  {
    id: 1,
    tenant_id: 1,
    name: "ضمان الأجهزة الإلكترونية الجديدة (سنة)",
    code: "WAR-DEV-1Y",
    duration_days: 365,
    coverage_type: "full",
    terms_conditions: "يشمل قطع الغيار وأجور اليد، لا يشمل الكسر أو السوائل أو الفتح خارج المركز.",
    is_active: true,
    warranties_count: 14,
  },
  {
    id: 2,
    tenant_id: 1,
    name: "ضمان استبدال الشاشات الأصلية (90 يوم)",
    code: "WAR-SCR-90D",
    duration_days: 90,
    coverage_type: "parts_only",
    terms_conditions: "ضمان ضد عيوب اللمس والألوان والخطوط المصنعية فقط.",
    is_active: true,
    warranties_count: 28,
  },
  {
    id: 3,
    tenant_id: 1,
    name: "ضمان أعمال الإصلاح واللحام (30 يوم)",
    code: "WAR-SRV-30D",
    duration_days: 30,
    coverage_type: "labor_only",
    terms_conditions: "ضمان على نفس العطل الذي تم إصلاحه.",
    is_active: true,
    warranties_count: 45,
  },
];

export default function WarrantyManagementPage() {
  const [activeTab, setActiveTab] = useState<"check" | "list" | "policies">("check");
  const [warranties, setWarranties] = useState<ProductWarranty[]>(MOCK_WARRANTIES);
  const [policies, setPolicies] = useState<WarrantyPolicy[]>(MOCK_POLICIES);

  // Fast Check State
  const [searchSerial, setSearchSerial] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<WarrantyCheckResult | null>(null);

  // New Policy Modal
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);
  const [policyName, setPolicyName] = useState("");
  const [policyCode, setPolicyCode] = useState("");
  const [policyDuration, setPolicyDuration] = useState("30");
  const [policyCoverage, setPolicyCoverage] = useState<"full" | "parts_only" | "labor_only">("full");
  const [policyTerms, setPolicyTerms] = useState("");

  const fetchWarrantiesAndPolicies = async () => {
    try {
      const [warRes, polRes] = await Promise.all([
        fetch(`${API_BASE}/warranties`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/warranties/policies`, { headers: getAuthHeaders() }),
      ]);

      if (warRes.ok) {
        const json = await warRes.json();
        if (json.data && Array.isArray(json.data) && json.data.length > 0) {
          setWarranties(json.data);
        }
      }

      if (polRes.ok) {
        const json = await polRes.json();
        if (json.data && Array.isArray(json.data) && json.data.length > 0) {
          setPolicies(json.data);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchWarrantiesAndPolicies();
  }, []);

  const handleWarrantyCheck = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchSerial.trim()) return;

    setIsChecking(true);
    setCheckResult(null);

    try {
      const res = await fetch(
        `${API_BASE}/warranties/check?query=${encodeURIComponent(searchSerial.trim())}`,
        { headers: getAuthHeaders() }
      );
      const json = await res.json();
      if (res.ok) {
        setCheckResult(json);
      } else {
        setCheckResult({
          found: false,
          is_valid: false,
          message: json.message || "حدث خطأ أثناء فحص الضمان",
        });
      }
    } catch (e) {
      console.error(e);
      // Fallback local match test
      const found = warranties.find(
        (w) =>
          w.serial_number.toLowerCase() === searchSerial.toLowerCase().trim() ||
          (w.invoice_barcode && w.invoice_barcode.toLowerCase() === searchSerial.toLowerCase().trim())
      );

      if (found) {
        const isExp = new Date(found.end_date) < new Date();
        const days = Math.max(
          0,
          Math.ceil((new Date(found.end_date).getTime() - new Date().getTime()) / 86400000)
        );
        setCheckResult({
          found: true,
          is_valid: !isExp && found.status === "active",
          status: isExp ? "expired" : found.status,
          days_remaining: days,
          message: isExp ? "الضمان منتهي الصلاحية" : `الضمان سارٍ ومتبقي ${days} يوم`,
          data: found,
        });
      } else {
        setCheckResult({
          found: false,
          is_valid: false,
          message: "لم يتم العثور على شهادة ضمان مسجلة بهذا الرقم التسلسلي أو الباركود.",
        });
      }
    } finally {
      setIsChecking(false);
    }
  };

  const handleCreatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyName.trim()) return;

    try {
      const res = await fetch(`${API_BASE}/warranties/policies`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name: policyName.trim(),
          code: policyCode.trim() || null,
          duration_days: parseInt(policyDuration, 10) || 30,
          coverage_type: policyCoverage,
          terms_conditions: policyTerms.trim() || null,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setPolicies([...policies, json.data]);
        setIsPolicyModalOpen(false);
        setPolicyName("");
        setPolicyCode("");
        setPolicyTerms("");
      } else {
        const dummy: WarrantyPolicy = {
          id: Date.now(),
          tenant_id: 1,
          name: policyName,
          code: policyCode || undefined,
          duration_days: parseInt(policyDuration, 10) || 30,
          coverage_type: policyCoverage,
          terms_conditions: policyTerms,
          is_active: true,
          warranties_count: 0,
        };
        setPolicies([...policies, dummy]);
        setIsPolicyModalOpen(false);
      }
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-8" dir="rtl">
      {/* Top Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/maintenance"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
          >
            <ArrowRight className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-xl font-black text-neutral-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              إدارة الضمانات والتحقق بالرقم التسلسلي
            </h1>
            <p className="text-xs text-neutral-500">
              فحص فوري لسريان الضمان بالرقم التسلسلي (IMEI) أو باركود الفاتورة وإدارة سياسات الضمان
            </p>
          </div>
        </div>

        {/* Tab Buttons */}
        <div className="flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-100/70 p-1 dark:border-neutral-800 dark:bg-neutral-800/60 text-xs font-bold">
          <button
            onClick={() => setActiveTab("check")}
            className={`rounded-lg px-3.5 py-1.5 transition-all ${
              activeTab === "check"
                ? "bg-white text-blue-700 shadow-xs dark:bg-neutral-900 dark:text-blue-400"
                : "text-neutral-600 hover:text-neutral-900 dark:text-neutral-400"
            }`}
          >
            الفحص السريع للضمان
          </button>
          <button
            onClick={() => setActiveTab("list")}
            className={`rounded-lg px-3.5 py-1.5 transition-all ${
              activeTab === "list"
                ? "bg-white text-blue-700 shadow-xs dark:bg-neutral-900 dark:text-blue-400"
                : "text-neutral-600 hover:text-neutral-900 dark:text-neutral-400"
            }`}
          >
            سجل الضمانات ({warranties.length})
          </button>
          <button
            onClick={() => setActiveTab("policies")}
            className={`rounded-lg px-3.5 py-1.5 transition-all ${
              activeTab === "policies"
                ? "bg-white text-blue-700 shadow-xs dark:bg-neutral-900 dark:text-blue-400"
                : "text-neutral-600 hover:text-neutral-900 dark:text-neutral-400"
            }`}
          >
            سياسات وشروط الضمان
          </button>
        </div>
      </div>

      {/* Tab 1: Fast Serial / Barcode Warranty Checker */}
      {activeTab === "check" && (
        <div className="mx-auto max-w-2xl space-y-6">
          <div className="rounded-2xl border border-blue-200 bg-linear-to-b from-blue-50/50 to-white p-6 shadow-sm dark:border-blue-900/30 dark:from-blue-950/20 dark:to-neutral-900 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md">
              <Barcode className="h-6 w-6" />
            </div>

            <h2 className="mt-3 text-lg font-black text-neutral-900 dark:text-white">
              فحص حالة الضمان بالرقم التسلسلي أو الفاتورة
            </h2>
            <p className="mt-1 text-xs text-neutral-500">
              أدخل الرقم التسلسلي للجهاز (Serial Number / IMEI) أو باركود فاتورة المبيعات للتحقق الفوري
            </p>

            <form onSubmit={handleWarrantyCheck} className="mt-5 flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  value={searchSerial}
                  onChange={(e) => setSearchSerial(e.target.value)}
                  placeholder="مثال: IMEI356789123456789 أو INV-2026-0089..."
                  dir="ltr"
                  className="w-full rounded-xl border border-neutral-300 bg-white pr-10 pl-4 py-2.5 text-xs font-mono font-bold text-neutral-900 focus:border-blue-500 focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isChecking}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700 active:scale-95 transition-all"
              >
                <ShieldCheck className="h-4 w-4" />
                {isChecking ? "جاري الفحص..." : "فحص الضمان"}
              </button>
            </form>
          </div>

          {/* Result Presentation Card */}
          {checkResult && (
            <div
              className={`rounded-2xl border p-5 shadow-sm transition-all ${
                checkResult.is_valid
                  ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/40 dark:bg-emerald-950/20"
                  : "border-rose-200 bg-rose-50/40 dark:border-rose-900/40 dark:bg-rose-950/20"
              }`}
            >
              <div className="flex items-start gap-4">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                    checkResult.is_valid
                      ? "bg-emerald-600 text-white"
                      : "bg-rose-600 text-white"
                  }`}
                >
                  {checkResult.is_valid ? (
                    <CheckCircle2 className="h-6 w-6" />
                  ) : (
                    <XCircle className="h-6 w-6" />
                  )}
                </div>

                <div className="flex-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-block rounded-md px-2.5 py-0.5 text-xs font-bold ${
                        checkResult.is_valid
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300"
                          : "bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300"
                      }`}
                    >
                      {checkResult.is_valid ? "الضمان سارٍ وصالح" : "الضمان غير صالح أو منتهي"}
                    </span>

                    {checkResult.days_remaining !== undefined && checkResult.days_remaining > 0 && (
                      <span className="font-bold text-emerald-700 dark:text-emerald-300">
                        متبقي {checkResult.days_remaining} يوم
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-sm font-bold text-neutral-900 dark:text-white">
                    {checkResult.message}
                  </p>

                  {checkResult.data && (
                    <div className="mt-4 rounded-xl border border-neutral-200/80 bg-white/80 p-3.5 space-y-2 text-[11px] dark:border-neutral-700/80 dark:bg-neutral-800/80">
                      <div className="flex justify-between">
                        <span className="text-neutral-500">الجهاز / الصنف:</span>
                        <span className="font-bold text-neutral-900 dark:text-white">
                          {(checkResult.data as any).product_name || (checkResult.data as any).device}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-neutral-500">الرقم التسلسلي:</span>
                        <span className="font-mono font-bold text-neutral-800 dark:text-neutral-200">
                          {(checkResult.data as any).serial_number}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-neutral-500">تاريخ انتهاء الضمان:</span>
                        <span className="font-sans font-bold">
                          {(checkResult.data as any).end_date || (checkResult.data as any).warranty_expires_at}
                        </span>
                      </div>
                      {(checkResult.data as any).customer_name && (
                        <div className="flex justify-between">
                          <span className="text-neutral-500">العميل المسجل:</span>
                          <span>{(checkResult.data as any).customer_name}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Open Ticket Button */}
                  <div className="mt-4 flex justify-end">
                    <Link
                      href="/admin/maintenance/new"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white hover:bg-amber-600"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      فتح تذكرة صيانة تحت الضمان
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Warranties List */}
      {activeTab === "list" && (
        <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xs dark:border-neutral-800 dark:bg-neutral-900">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-neutral-200 bg-neutral-50/75 text-neutral-600 dark:border-neutral-800 dark:bg-neutral-800/50 dark:text-neutral-400">
                <tr>
                  <th className="py-3 px-4 font-bold">الرقم التسلسلي / IMEI</th>
                  <th className="py-3 px-4 font-bold">الصنف / الجهاز</th>
                  <th className="py-3 px-4 font-bold">العميل</th>
                  <th className="py-3 px-4 font-bold">تاريخ البداية</th>
                  <th className="py-3 px-4 font-bold">تاريخ الانتهاء</th>
                  <th className="py-3 px-4 font-bold">الحالة</th>
                  <th className="py-3 px-4 font-bold">المطالبات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {warranties.map((w) => (
                  <tr key={w.id} className="hover:bg-neutral-50/50 dark:hover:bg-neutral-800/40">
                    <td className="py-3 px-4 font-mono font-bold text-neutral-800 dark:text-neutral-200">
                      {w.serial_number}
                      {w.invoice_barcode && (
                        <span className="block text-[10px] text-neutral-400 font-sans mt-0.5">
                          فاتورة: {w.invoice_barcode}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-semibold text-neutral-900 dark:text-white">
                      {w.product_name}
                    </td>
                    <td className="py-3 px-4">
                      {w.customer_name || "عميل عام"}
                      {w.customer_phone && (
                        <span className="block text-[10px] text-neutral-400 font-sans" dir="ltr">
                          {w.customer_phone}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-sans text-neutral-600 dark:text-neutral-300">
                      {w.start_date}
                    </td>
                    <td className="py-3 px-4 font-sans font-bold">
                      {w.end_date}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          w.status === "active"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                            : "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400"
                        }`}
                      >
                        {w.status === "active" ? "سارٍ" : "منتهي"}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-sans text-neutral-500">
                      {w.claims_count} مطالبة
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Warranty Policies */}
      {activeTab === "policies" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() => setIsPolicyModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              إضافة سياسة ضمان جديدة
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {policies.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-neutral-900"
              >
                <div className="flex items-start justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                    <Shield className="h-5 w-5" />
                  </div>
                  <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-[10px] font-mono text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">
                    {p.code || "STD"}
                  </span>
                </div>

                <h3 className="mt-3 text-sm font-bold text-neutral-900 dark:text-white">
                  {p.name}
                </h3>

                <div className="mt-2 flex items-center gap-3 text-xs text-neutral-500">
                  <span className="font-bold text-blue-600 dark:text-blue-400">
                    {p.duration_days} يوم
                  </span>
                  <span>•</span>
                  <span>
                    تغطية: {p.coverage_type === "full" ? "شاملة" : p.coverage_type === "parts_only" ? "قطع غيار فقط" : "أجور يد فقط"}
                  </span>
                </div>

                {p.terms_conditions && (
                  <p className="mt-3 text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed bg-neutral-50 p-2.5 rounded-xl dark:bg-neutral-800/40">
                    {p.terms_conditions}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* New Policy Modal */}
      {isPolicyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-neutral-900">
            <h3 className="text-base font-bold text-neutral-900 dark:text-white mb-4">
              إضافة سياسة ضمان جديدة
            </h3>
            <form onSubmit={handleCreatePolicy} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  اسم السياسة <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={policyName}
                  onChange={(e) => setPolicyName(e.target.value)}
                  placeholder="مثال: ضمان الشاشات 90 يوم"
                  className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs focus:border-blue-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    كود السياسة
                  </label>
                  <input
                    type="text"
                    value={policyCode}
                    onChange={(e) => setPolicyCode(e.target.value)}
                    placeholder="WAR-SCR-90"
                    dir="ltr"
                    className="w-full text-right rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-mono focus:border-blue-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    المدة بالأيام <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={policyDuration}
                    onChange={(e) => setPolicyDuration(e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-sans focus:border-blue-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  نوع التغطية
                </label>
                <select
                  value={policyCoverage}
                  onChange={(e) => setPolicyCoverage(e.target.value as any)}
                  className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs focus:border-blue-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                >
                  <option value="full">شامل (قطع غيار + أجور يد)</option>
                  <option value="parts_only">قطع الغيار فقط</option>
                  <option value="labor_only">أجور اليد فقط</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  الشروط والأحكام والاستثناءات
                </label>
                <textarea
                  rows={3}
                  value={policyTerms}
                  onChange={(e) => setPolicyTerms(e.target.value)}
                  placeholder="اكتب الشروط المطبوعة على شهادة الضمان..."
                  className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-2.5 text-xs focus:border-blue-500 focus:bg-white focus:outline-hidden dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setIsPolicyModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700"
                >
                  حفظ السياسة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
