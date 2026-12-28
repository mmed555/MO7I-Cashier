"use client";

import { useEffect, useState } from "react";
import { 
  MessageSquare, 
  CheckCircle2, 
  Clock, 
  PlayCircle, 
  ShieldAlert, 
  Bug, 
  Lightbulb, 
  RefreshCw,
  Send,
  ThumbsUp,
  X,
  Building
} from "lucide-react";
import { 
  superAdminApi, 
  type CustomerFeedbackRecord, 
  type FeedbackStatus, 
  type FeedbackType 
} from "@/lib/super-admin-api";

export default function FeedbacksPage() {
  const [feedbacks, setFeedbacks] = useState<CustomerFeedbackRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [selectedFeedback, setSelectedFeedback] = useState<CustomerFeedbackRecord | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyStatus, setReplyStatus] = useState<FeedbackStatus>("reviewed");
  const [submittingReply, setSubmittingReply] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const loadFeedbacks = async () => {
    setLoading(true);
    try {
      const res = await superAdminApi.listFeedbacks();
      setFeedbacks(Array.isArray(res) ? res : []);
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل تحميل المقترحات" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeedbacks();
  }, []);

  const handleUpdateStatus = async (id: number, status: FeedbackStatus) => {
    try {
      await superAdminApi.updateFeedback(id, { status });
      setToast({ type: "success", message: "تم تحديث حالة المقترح بنجاح" });
      setFeedbacks(feedbacks.map((f) => (f.id === id ? { ...f, status } : f)));
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل التحديث" });
    }
  };

  const openReplyModal = (f: CustomerFeedbackRecord) => {
    setSelectedFeedback(f);
    setReplyText(f.admin_reply || "");
    setReplyStatus(f.status || "reviewed");
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFeedback) return;

    setSubmittingReply(true);
    try {
      await superAdminApi.replyFeedback(selectedFeedback.id, replyText, replyStatus);
      setToast({ type: "success", message: "تم إرسال رد الإدارة للعميل بنجاح!" });
      setSelectedFeedback(null);
      loadFeedbacks();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل إرسال الرد" });
    } finally {
      setSubmittingReply(false);
    }
  };

  const getStatusBadge = (status: FeedbackStatus) => {
    const badges: Record<string, string> = {
      pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
      reviewed: "bg-blue-100 text-blue-800 border-blue-200",
      in_progress: "bg-purple-100 text-purple-800 border-purple-200",
      completed: "bg-green-100 text-green-800 border-green-200",
    };
    const labels: Record<string, string> = {
      pending: "قيد المراجعة",
      reviewed: "تمت المراجعة",
      in_progress: "جاري التنفيذ",
      completed: "مكتمل ومُنفذ",
    };
    return (
      <span className={`text-xs px-2.5 py-1 rounded-full border font-bold ${badges[status] || badges.pending}`}>
        {labels[status] || status}
      </span>
    );
  };

  const filteredFeedbacks = feedbacks.filter((f) => {
    const matchesStatus = statusFilter === "all" || f.status === statusFilter;
    const matchesType = typeFilter === "all" || f.type === typeFilter;
    return matchesStatus && matchesType;
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-3xl font-black text-gray-900 flex items-center gap-3">
            <MessageSquare className="w-7 h-7 sm:w-8 sm:h-8 text-primary shrink-0" />
            صندوق مقترحات وشكاوى العملاء (Feedback Board)
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            متابعة المشكلات البرمجية، مقترحات التطوير، تصويت العملاء والرد المباشر عليهم.
          </p>
        </div>

        <button
          onClick={loadFeedbacks}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 font-bold text-gray-700 text-sm transition-colors self-start md:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          تحديث الصندوق
        </button>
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

      {/* Filter Row */}
      <div className="flex flex-wrap gap-3 items-center justify-between bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 border rounded-xl text-xs font-bold"
          >
            <option value="all">كل الأنواع</option>
            <option value="bug">مشكلات برمجية (Bug)</option>
            <option value="feature">طلبات ميزات (Feature)</option>
            <option value="suggestion">مقترحات عامة</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border rounded-xl text-xs font-bold"
          >
            <option value="all">كل الحالات</option>
            <option value="pending">قيد المراجعة</option>
            <option value="reviewed">تمت المراجعة</option>
            <option value="in_progress">جاري العمل عليها</option>
            <option value="completed">مكتملة</option>
          </select>
        </div>

        <div className="text-xs font-bold text-gray-500">
          إجمالي المقترحات: {filteredFeedbacks.length}
        </div>
      </div>

      {/* Feedbacks Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-right text-sm">
            <thead className="bg-gray-50/80 border-b border-gray-200 text-gray-500 font-bold">
              <tr>
                <th className="p-4">الشركة</th>
                <th className="p-4">النوع</th>
                <th className="p-4">العنوان والتفاصيل</th>
                <th className="p-4">التصويت</th>
                <th className="p-4">الحالة</th>
                <th className="p-4 text-center">الإجراء والرد</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredFeedbacks.map((f) => (
                <tr key={f.id} className="hover:bg-gray-50/60 transition-colors">
                  <td className="p-4 font-bold text-gray-900">
                    <div className="flex items-center gap-1.5">
                      <Building className="w-3.5 h-3.5 text-gray-400" />
                      {f.tenant?.name || `مشترك #${f.tenant_id || "عام"}`}
                    </div>
                  </td>
                  <td className="p-4">
                    {f.type === "bug" ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 bg-red-50 text-red-700 rounded-lg border border-red-200">
                        <Bug className="w-3.5 h-3.5" /> مشكلة برمجية
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 bg-amber-50 text-amber-700 rounded-lg border border-amber-200">
                        <Lightbulb className="w-3.5 h-3.5" /> مقترح تطوير
                      </span>
                    )}
                  </td>
                  <td className="p-4 max-w-md">
                    <div className="font-bold text-gray-900 mb-0.5">{f.title}</div>
                    <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed">
                      {f.description}
                    </p>
                    {f.admin_reply && (
                      <div className="mt-2 p-2 bg-indigo-50/60 border border-indigo-100 rounded-lg text-xs text-indigo-900">
                        <span className="font-bold">رد الإدارة: </span>
                        {f.admin_reply}
                      </div>
                    )}
                  </td>
                  <td className="p-4 font-bold text-gray-700 font-mono">
                    <span className="inline-flex items-center gap-1 bg-gray-100 px-2 py-0.5 rounded-full text-xs">
                      <ThumbsUp className="w-3 h-3 text-primary" /> {f.votes_count || 0}
                    </span>
                  </td>
                  <td className="p-4">{getStatusBadge(f.status)}</td>
                  <td className="p-4 text-center">
                    <button
                      onClick={() => openReplyModal(f)}
                      className="px-3 py-1.5 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-xl text-xs font-bold transition-all"
                    >
                      {f.admin_reply ? "تعديل الرد" : "الرد على العميل"}
                    </button>
                  </td>
                </tr>
              ))}

              {filteredFeedbacks.length === 0 && !loading && (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-gray-400">
                    لا توجد مقترحات أو شكاوى مسجلة حالياً.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reply Modal */}
      {selectedFeedback && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="text-lg font-black text-gray-900">الرد على المشترك</h3>
                <p className="text-xs text-gray-500">{selectedFeedback.title}</p>
              </div>
              <button
                onClick={() => setSelectedFeedback(null)}
                className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSendReply} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-gray-700 mb-1">تحديث حالة المقترح:</label>
                <select
                  value={replyStatus}
                  onChange={(e) => setReplyStatus(e.target.value as FeedbackStatus)}
                  className="w-full px-3 py-2 border rounded-xl font-bold"
                >
                  <option value="pending">قيد المراجعة</option>
                  <option value="reviewed">تمت المراجعة</option>
                  <option value="in_progress">جاري العمل عليها</option>
                  <option value="completed">مكتملة ومُنفذة</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">نص الرد الرسمي من الإدارة:</label>
                <textarea
                  required
                  rows={4}
                  placeholder="شكراً لمقترحك، تم تحويل الطلب لفريق التطوير..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  className="w-full px-3 py-2 border rounded-xl leading-relaxed focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setSelectedFeedback(null)}
                  className="px-4 py-2 border rounded-xl font-bold hover:bg-gray-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submittingReply}
                  className="px-5 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl font-bold shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {submittingReply ? "جاري الإرسال..." : "إرسال الرد وحفظ الحالة"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
