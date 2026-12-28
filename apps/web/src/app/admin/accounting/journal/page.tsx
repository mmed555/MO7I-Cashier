"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  BookOpen,
  Plus,
  Search,
  Printer,
  Scale,
  CheckCircle2,
  AlertCircle,
  X,
  FileText,
  Calendar,
  Layers,
  ArrowRightLeft,
  Trash2,
  FolderTree,
  Eye,
  Check,
  Building2
} from "lucide-react";
import { authFetch, getStoredUser } from "@/lib/api";
import { formatCurrency, formatArDate, formatArNumber, useStoreCurrency } from "@/lib/store-currency";

export default function JournalEntriesPage() {
  const { currencyCode } = useStoreCurrency();
  const storedUser = getStoredUser() as { tenant?: { name?: string } } | null;
  const storeName = storedUser?.tenant?.name || "المنشأة التجارية";
  const [entries, setEntries] = useState<any[]>([]);
  const [leafAccounts, setLeafAccounts] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // Modals
  const [newEntryModalOpen, setNewEntryModalOpen] = useState(false);
  const [viewEntryModalOpen, setViewEntryModalOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<any | null>(null);

  // New Entry Form State
  const [entryForm, setEntryForm] = useState({
    entry_date: new Date().toISOString().split("T")[0],
    notes: "",
    lines: [
      { account_id: "", debit: "", credit: "", description: "" },
      { account_id: "", debit: "", credit: "", description: "" },
    ],
  });

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const fetchEntries = async () => {
    setIsLoading(true);
    try {
      let url = "/api/accounting/journal-entries";
      const params = new URLSearchParams();
      if (typeFilter !== "all") params.append("type", typeFilter);
      if (searchQuery) params.append("search", searchQuery);
      if (fromDate) params.append("from_date", fromDate);
      if (toDate) params.append("to_date", toDate);
      if (params.toString()) url += `?${params.toString()}`;

      const res = await authFetch(url).then((r) => r.json());
      if (res.success) {
        setEntries(res.data.data || res.data || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchLeafAccounts = async () => {
    try {
      const res = await authFetch("/api/accounting/chart-of-accounts?is_leaf=true").then((r) => r.json());
      if (res.success) {
        setLeafAccounts(res.data.accounts || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchEntries();
    fetchLeafAccounts();
  }, [typeFilter, fromDate, toDate]);

  // Handle dynamic lines
  const addLine = () => {
    setEntryForm({
      ...entryForm,
      lines: [...entryForm.lines, { account_id: "", debit: "", credit: "", description: "" }],
    });
  };

  const removeLine = (index: number) => {
    if (entryForm.lines.length <= 2) {
      showToast("error", "يجب أن يحتوي القيد على طرفين محاسبيين على الأقل");
      return;
    }
    const newLines = entryForm.lines.filter((_, i) => i !== index);
    setEntryForm({ ...entryForm, lines: newLines });
  };

  const updateLine = (index: number, field: string, value: string) => {
    const newLines = [...entryForm.lines];
    newLines[index] = { ...newLines[index], [field]: value };
    // If user enters debit, clear credit on the same line to avoid confusion
    if (field === "debit" && value && parseFloat(value) > 0) {
      newLines[index].credit = "0";
    } else if (field === "credit" && value && parseFloat(value) > 0) {
      newLines[index].debit = "0";
    }
    setEntryForm({ ...entryForm, lines: newLines });
  };

  // Real-time Balance Check
  const totalDebit = entryForm.lines.reduce((acc, l) => acc + (parseFloat(l.debit || "0") || 0), 0);
  const totalCredit = entryForm.lines.reduce((acc, l) => acc + (parseFloat(l.credit || "0") || 0), 0);
  const diff = Math.abs(totalDebit - totalCredit);
  const isBalanced = totalDebit > 0 && diff < 0.01;

  const handleSubmitEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isBalanced) {
      showToast("error", "لا يمكن حفظ القيد! يجب أن يتساوى إجمالي المدين مع إجمالي الدائن.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        entry_date: entryForm.entry_date,
        notes: entryForm.notes,
        lines: entryForm.lines.map((l) => ({
          account_id: parseInt(l.account_id),
          debit: parseFloat(l.debit || "0") || 0,
          credit: parseFloat(l.credit || "0") || 0,
          description: l.description || entryForm.notes,
        })),
      };

      const res = await authFetch("/api/accounting/journal-entries", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        showToast("success", data.message || "تم ترحيل القيد بنجاح ✅");
        setNewEntryModalOpen(false);
        setEntryForm({
          entry_date: new Date().toISOString().split("T")[0],
          notes: "",
          lines: [
            { account_id: "", debit: "", credit: "", description: "" },
            { account_id: "", debit: "", credit: "", description: "" },
          ],
        });
        fetchEntries();
      } else {
        showToast("error", data.message || "فشلت العملية");
      }
    } catch {
      showToast("error", "حدث خطأ أثناء الاتصال بالخادم");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast */}
      {feedback && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl border text-xs font-black flex items-center gap-2 animate-in fade-in zoom-in-95 duration-200 ${
            feedback.type === "success"
              ? "bg-primary text-white border-[#22C55E] shadow-[#22C55E]/20"
              : "bg-red-600 text-white border-red-500 shadow-red-500/20"
          }`}
        >
          {feedback.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl lg:text-2xl font-black text-slate-900 tracking-tight">دفتر اليومية العامة والقيود المحاسبية (Journal Entries)</h1>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-100 text-indigo-900 border border-indigo-300">
              القيد المزدوج الآلي واليدوي
            </span>
          </div>
          <p className="text-xs font-semibold text-slate-500 mt-1">
            سجل القيود المحاسبية اليومية المتزنة، ترحيل المعاملات، وقيود التسوية الختامية والإهلاك.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/admin/accounting/chart-of-accounts"
            className="px-3.5 py-2 bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 rounded-xl text-xs font-extrabold shadow-2xs flex items-center gap-2 transition-colors"
          >
            <FolderTree className="size-4 text-indigo-600" />
            <span>شجرة الحسابات</span>
          </Link>
          <button
            onClick={() => setNewEntryModalOpen(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black shadow-md flex items-center gap-2 transition-all cursor-pointer"
          >
            <Plus className="size-4" />
            <span>+ تسجيل قيد يدوي متزن</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs font-bold">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[240px]">
            <Search className="size-3.5 text-slate-400 absolute right-3 top-2.5" />
            <input
              type="text"
              placeholder="بحث برقم القيد، البيان، أو رقم المستند..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchEntries()}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl pr-8 pl-3 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:border-indigo-600 focus:bg-white"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="bg-gray-50 border border-border text-foreground rounded-xl text-xs px-3 py-1.5 font-bold cursor-pointer focus:outline-none focus:border-indigo-600"
          >
            <option value="all">جميع أنواع القيود</option>
            <option value="manual">قيود يدوية وتسويات</option>
            <option value="automated">قيود آلية من النظام</option>
            <option value="adjustment">قيود تسوية الزكاة والضرائب</option>
            <option value="opening">قيود افتتاحية</option>
          </select>

          <div className="flex items-center gap-1">
            <span className="text-[11px] text-text-muted">من:</span>
            <input
              type="date"
              dir="ltr"
              lang="en"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="bg-gray-50 border border-border text-foreground rounded-xl text-xs px-2.5 py-1.5 font-mono cursor-pointer focus:outline-none focus:border-indigo-600"
            />
          </div>

          <div className="flex items-center gap-1">
            <span className="text-[11px] text-text-muted">إلى:</span>
            <input
              type="date"
              dir="ltr"
              lang="en"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="bg-gray-50 border border-border text-foreground rounded-xl text-xs px-2.5 py-1.5 font-mono cursor-pointer focus:outline-none focus:border-indigo-600"
            />
          </div>

          {(searchQuery || typeFilter !== "all" || fromDate || toDate) && (
            <button
              onClick={() => {
                setSearchQuery("");
                setTypeFilter("all");
                setFromDate("");
                setToDate("");
              }}
              className="text-indigo-600 hover:underline px-2 py-1 cursor-pointer"
            >
              إلغاء الفلاتر
            </button>
          )}
        </div>

        <span className="text-text-muted text-[11px]">
          إجمالي القيود المعروضة: <strong className="text-slate-900">{entries.length}</strong> قيد
        </span>
      </div>

      {/* Entries Table */}
      <div className="bg-white rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-gray-50/80 text-text-muted font-bold border-b border-border">
              <tr>
                <th className="p-3.5">رقم القيد (Entry #)</th>
                <th className="p-3.5">تاريخ الاستحقاق</th>
                <th className="p-3.5">نوع القيد</th>
                <th className="p-3.5">المستند المصدري</th>
                <th className="p-3.5 text-left font-mono">إجمالي القيد (المدين والدائن)</th>
                <th className="p-3.5">البيان والشرح</th>
                <th className="p-3.5">حالة الاتزان</th>
                <th className="p-3.5 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-medium">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-text-muted">
                    جاري تحميل دفتر اليومية العامة...
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-text-muted">
                    لا توجد قيود يومية مسجلة بعد
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-indigo-50/20 transition-colors">
                    <td className="p-3.5 font-mono font-bold text-indigo-700">{entry.entry_number}</td>
                    <td className="p-3.5 font-mono text-text-muted">
                      {formatArDate(entry.entry_date)}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          entry.type === "automated"
                            ? "bg-blue-50 text-blue-700 border border-blue-200"
                            : entry.type === "manual"
                            ? "bg-purple-50 text-purple-700 border border-purple-200"
                            : "bg-amber-50 text-amber-700 border border-amber-200"
                        }`}
                      >
                        {entry.type === "automated" && "آلي (من الفواتير)"}
                        {entry.type === "manual" && "يدوي (تسوية)"}
                        {entry.type === "adjustment" && "تسوية زكاة/ضريبة"}
                        {entry.type === "opening" && "قيد افتتاحي"}
                      </span>
                    </td>
                    <td className="p-3.5 text-text-muted">
                      {entry.source_document_type ? (
                        <span className="font-mono text-[11px] bg-gray-100 px-1.5 py-0.5 rounded">
                          {entry.source_document_number || entry.source_document_type}
                        </span>
                      ) : (
                        <span className="text-slate-400">قيد مباشر</span>
                      )}
                    </td>
                    <td className="p-3.5 text-left font-mono font-black text-sm text-slate-900">
                      {formatCurrency(entry.total_debit, currencyCode)}
                    </td>
                    <td className="p-3.5 text-text-muted max-w-xs truncate" title={entry.notes}>
                      {entry.notes || "قيد محاسبي"}
                    </td>
                    <td className="p-3.5">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECFDF5] text-[#0A3A2C] border border-[#BBF7D0] flex items-center gap-1 w-max">
                        <Check className="w-3 h-3" /> متزن ومرحل
                      </span>
                    </td>
                    <td className="p-3.5 text-center">
                      <button
                        onClick={() => {
                          setSelectedEntry(entry);
                          setViewEntryModalOpen(true);
                        }}
                        className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-bold flex items-center gap-1 mx-auto cursor-pointer transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>معاينة وتفاصيل</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: CREATE MANUAL BALANCED JOURNAL ENTRY */}
      {newEntryModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-border shadow-2xl w-full max-w-4xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 flex items-center justify-between border-b bg-indigo-50 text-indigo-950 border-indigo-100">
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-indigo-600" />
                <div>
                  <h3 className="font-black text-sm">تسجيل قيد يومية يدوي متزن (New Journal Entry)</h3>
                  <p className="text-[11px] text-text-muted">
                    وفق مبدأ القيد المزدوج: إجمالي المبالغ المدينة يجب أن يتطابق تماماً مع إجمالي المبالغ الدائنة.
                  </p>
                </div>
              </div>
              <button onClick={() => setNewEntryModalOpen(false)} className="text-text-muted hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitEntry} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">تاريخ استحقاق القيد</label>
                  <input
                    type="date"
                    dir="ltr"
                    lang="en"
                    required
                    value={entryForm.entry_date}
                    onChange={(e) => setEntryForm({ ...entryForm, entry_date: e.target.value })}
                    className="w-full p-2 bg-gray-50 border border-border rounded-xl text-xs font-mono text-foreground focus:outline-none focus:border-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1">البيان والشرح العام للقيد</label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: إثبات تسوية إهلاك ثلاجات العرض لشهر أكتوبر..."
                    value={entryForm.notes}
                    onChange={(e) => setEntryForm({ ...entryForm, notes: e.target.value })}
                    className="w-full p-2 bg-gray-50 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

              {/* Lines Table */}
              <div className="border border-border rounded-xl overflow-x-auto">
                <table className="w-full min-w-[640px] text-right text-xs">
                  <thead className="bg-gray-50 text-text-muted font-bold border-b border-border">
                    <tr>
                      <th className="p-2.5">الحساب المحاسبي (من الشجرة)</th>
                      <th className="p-2.5">البيان المخصص للسطر</th>
                      <th className="p-2.5 w-32">مدين (+) Debit</th>
                      <th className="p-2.5 w-32">دائن (-) Credit</th>
                      <th className="p-2.5 w-10 text-center">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {entryForm.lines.map((line, idx) => (
                      <tr key={idx} className="hover:bg-gray-50/50">
                        <td className="p-2">
                          <select
                            required
                            value={line.account_id}
                            onChange={(e) => updateLine(idx, "account_id", e.target.value)}
                            className="w-full p-1.5 bg-gray-50 border border-border rounded-lg text-xs font-bold text-foreground focus:outline-none focus:border-indigo-600"
                          >
                            <option value="">-- اختر الحساب المحاسبي --</option>
                            {leafAccounts.map((acc) => (
                              <option key={acc.id} value={acc.id}>
                                {acc.code} - {acc.name_ar} ({acc.nature === "debit" ? "طبيعته مدين" : "طبيعته دائن"})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            placeholder="بيان اختياري لهذا الحساب..."
                            value={line.description}
                            onChange={(e) => updateLine(idx, "description", e.target.value)}
                            className="w-full p-1.5 bg-gray-50 border border-border rounded-lg text-xs text-foreground focus:outline-none focus:border-indigo-600"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0"
                            placeholder="0.00"
                            value={line.debit}
                            onChange={(e) => updateLine(idx, "debit", e.target.value)}
                            className="w-full p-1.5 bg-gray-50 border border-border rounded-lg text-xs font-mono font-bold text-blue-700 text-left focus:outline-none focus:border-indigo-600"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0"
                            placeholder="0.00"
                            value={line.credit}
                            onChange={(e) => updateLine(idx, "credit", e.target.value)}
                            className="w-full p-1.5 bg-gray-50 border border-border rounded-lg text-xs font-mono font-bold text-rose-700 text-left focus:outline-none focus:border-indigo-600"
                          />
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeLine(idx)}
                            className="text-slate-400 hover:text-red-600 p-1 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={addLine}
                  className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ إضافة طرف محاسبي جديد</span>
                </button>

                {/* Balance Verification Box */}
                <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs font-bold font-mono">
                  <div>
                    <span className="text-text-muted">إجمالي المدين: </span>
                    <span className="text-blue-700 font-black">{formatCurrency(totalDebit, currencyCode)}</span>
                  </div>
                  <div>
                    <span className="text-text-muted">إجمالي الدائن: </span>
                    <span className="text-rose-700 font-black">{formatCurrency(totalCredit, currencyCode)}</span>
                  </div>
                  <div>
                    <span className="text-text-muted">الفارق: </span>
                    <span className={diff > 0.001 ? "text-red-600 font-black" : "text-[#0A3A2C] font-black"}>
                      {formatCurrency(diff, currencyCode)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Real-time Status Alert */}
              {isBalanced ? (
                <div className="p-3 bg-[#ECFDF5] border border-[#BBF7D0] rounded-xl text-[#0F4C3A] text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                  <span>✅ القيد متزن محاسبياً تماماً وجاهز للترحيل واعتماد التأثير على شجرة الحسابات.</span>
                </div>
              ) : (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>
                    🚫 القيد غير متزن! الفارق بين المدين والدائن ({formatCurrency(diff, currencyCode)}). لن يتم تفعيل زر الحفظ حتى يتساوى الطرفان.
                  </span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setNewEntryModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-text-muted hover:bg-gray-100 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting || !isBalanced}
                  className="px-6 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? "جاري الترحيل..." : "ترحيل واعتماد القيد المحاسبي"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: VIEW & PRINT JOURNAL ENTRY */}
      {viewEntryModalOpen && selectedEntry && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-border shadow-2xl w-full max-w-2xl max-h-[90dvh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-2 border-b bg-indigo-50 text-indigo-950 border-indigo-100 print:hidden sticky top-0 z-10">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-600" />
                <span className="font-black text-sm">سند القيد المحاسبي رقم: {selectedEntry.entry_number}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1.5 bg-indigo-600 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer shadow-xs hover:bg-indigo-700"
                >
                  <Printer className="w-3.5 h-3.5" />
                  طباعة سند القيد
                </button>
                <button onClick={() => setViewEntryModalOpen(false)} className="text-text-muted hover:text-foreground">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Document Body */}
            <div className="p-4 sm:p-6 space-y-4 text-right font-sans">
              <div className="border-b-2 border-slate-900 pb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-black text-slate-900">{storeName}</h2>
                  <p className="text-[11px] text-slate-500 font-bold">الإدارة المالية - دفتر اليومية العامة</p>
                </div>
                <div className="text-left font-mono">
                  <div className="text-xs font-black text-slate-900">{selectedEntry.entry_number}</div>
                  <div className="text-[10px] text-slate-500">
                    {formatArDate(selectedEntry.entry_date)}
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-slate-500 block text-[10px]">البيان العام:</span>
                  <span className="font-black text-slate-900">{selectedEntry.notes || "قيد محاسبي معتمد"}</span>
                </div>
                <div className="text-left font-mono">
                  <span className="text-slate-500 block text-[10px]">إجمالي القيد:</span>
                  <span className="font-black text-slate-900 text-sm">
                    {formatCurrency(selectedEntry.total_debit, currencyCode)}
                  </span>
                </div>
              </div>

              {/* Lines Table */}
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full min-w-[540px] text-right text-xs">
                  <thead className="bg-slate-100 font-bold text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="p-2.5">كود الحساب</th>
                      <th className="p-2.5">اسم الحساب</th>
                      <th className="p-2.5">البيان</th>
                      <th className="p-2.5 text-left font-mono">مدين (+)</th>
                      <th className="p-2.5 text-left font-mono">دائن (-)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {selectedEntry.lines?.map((line: any) => (
                      <tr key={line.id} className="font-medium">
                        <td className="p-2.5 font-mono text-slate-600">{line.account?.code}</td>
                        <td className="p-2.5 font-bold text-slate-900">{line.account?.name_ar}</td>
                        <td className="p-2.5 text-slate-600">{line.description}</td>
                        <td className="p-2.5 text-left font-mono font-bold text-blue-800">
                          {Number(line.debit) > 0 ? formatArNumber(line.debit) : "-"}
                        </td>
                        <td className="p-2.5 text-left font-mono font-bold text-rose-800">
                          {Number(line.credit) > 0 ? formatArNumber(line.credit) : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 font-black text-slate-900 border-t-2 border-slate-300 font-mono">
                    <tr>
                      <td colSpan={3} className="p-2.5 text-right font-sans">
                        الإجمالي المتزن:
                      </td>
                      <td className="p-2.5 text-left text-blue-800">
                        {formatCurrency(selectedEntry.total_debit, currencyCode)}
                      </td>
                      <td className="p-2.5 text-left text-rose-800">
                        {formatCurrency(selectedEntry.total_credit, currencyCode)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Signatures */}
              <div className="pt-6 border-t border-slate-200 grid grid-cols-3 gap-2 text-center text-xs">
                <div>
                  <span className="text-slate-500 font-bold text-[10px] block mb-6">المحاسب المسؤول</span>
                  <div className="border-b border-dotted border-slate-400 w-24 mx-auto"></div>
                </div>
                <div>
                  <span className="text-slate-500 font-bold text-[10px] block mb-6">المراجع الداخلي</span>
                  <div className="border-b border-dotted border-slate-400 w-24 mx-auto"></div>
                </div>
                <div>
                  <span className="text-slate-500 font-bold text-[10px] block mb-6">اعتماد المدير المالي</span>
                  <div className="border-b border-dotted border-slate-400 w-24 mx-auto"></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
