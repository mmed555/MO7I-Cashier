"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Clock, PlayCircle, ShieldAlert, Bug, Lightbulb } from "lucide-react";
import Dropdown from "../../../components/Dropdown";

export default function FeedbacksPage() {
  const [feedbacks, setFeedbacks] = useState<any[]>([]);

  useEffect(() => {
    fetch("http://localhost:8001/api/feedbacks")
      .then(res => res.json())
      .then(data => setFeedbacks(data));
  }, []);

  const getStatusBadge = (status: string) => {
    const badges: any = {
      pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
      reviewed: "bg-blue-100 text-blue-800 border-blue-200",
      in_progress: "bg-purple-100 text-purple-800 border-purple-200",
      completed: "bg-[var(--success-color,#10b981)] text-white border-green-600",
    };
    const labels: any = {
      pending: "قيد المراجعة",
      reviewed: "تمت المراجعة",
      in_progress: "جاري التنفيذ",
      completed: "مكتمل",
    };
    return <span className={`text-xs px-3 py-1.5 rounded-full border font-bold ${badges[status] || badges.pending}`}>{labels[status] || "مجهول"}</span>;
  };

  const updateFeedbackStatus = (id: number, newStatus: string) => {
    setFeedbacks(prev => prev.map(f => f.id === id ? { ...f, status: newStatus } : f));
    // In real app: fetch PUT to update
  };

  const statusOptions = [
    { value: "pending", label: "قيد المراجعة", icon: Clock, iconColor: "text-yellow-600" },
    { value: "reviewed", label: "تمت المراجعة", icon: ShieldAlert, iconColor: "text-blue-600" },
    { value: "in_progress", label: "جاري التنفيذ", icon: PlayCircle, iconColor: "text-purple-600" },
    { value: "completed", label: "مكتمل", icon: CheckCircle2, iconColor: "text-[var(--success-color,#10b981)]" }
  ];

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <h2 className="text-3xl font-bold text-foreground mb-8">صندوق مقترحات وشكاوى العملاء (Feedback Board)</h2>

      <div className="bg-surface rounded-[var(--radius)] shadow-sm border border-border overflow-visible min-h-[500px]">
        <table className="w-full text-right">
          <thead className="bg-gray-50 border-b border-border">
            <tr>
              <th className="p-5 text-sm font-bold text-text-muted">الشركة</th>
              <th className="p-5 text-sm font-bold text-text-muted">النوع</th>
              <th className="p-5 text-sm font-bold text-text-muted">العنوان</th>
              <th className="p-5 text-sm font-bold text-text-muted w-1/3">التفاصيل</th>
              <th className="p-5 text-sm font-bold text-text-muted">الحالة المبدئية</th>
              <th className="p-5 text-sm font-bold text-text-muted">تغيير الحالة</th>
            </tr>
          </thead>
          <tbody>
            {feedbacks.map((f: any) => (
              <tr key={f.id} className="border-b border-border hover:bg-gray-50 transition-colors">
                <td className="p-5 font-bold text-primary">{f.tenant?.name || 'شركة محذوفة'}</td>
                <td className="p-5">
                  {f.type === 'bug' ? (
                    <span className="flex items-center gap-1.5 w-max text-[var(--danger-color,#ef4444)] font-bold text-sm bg-red-50 px-3 py-1.5 rounded-md border border-red-100">
                      <Bug className="w-4 h-4" /> مشكلة برمجية
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 w-max text-[var(--secondary-color,#ff8c00)] font-bold text-sm bg-orange-50 px-3 py-1.5 rounded-md border border-orange-100">
                      <Lightbulb className="w-4 h-4" /> مقترح تطوير
                    </span>
                  )}
                </td>
                <td className="p-5 font-bold text-gray-800">{f.title}</td>
                <td className="p-5 text-sm text-gray-500 leading-relaxed max-w-xs">{f.description}</td>
                <td className="p-5">{getStatusBadge(f.status)}</td>
                <td className="p-5">
                  <Dropdown 
                    options={statusOptions}
                    value={f.status} 
                    onChange={(newStatus: string) => updateFeedbackStatus(f.id, newStatus)}
                    className="w-40"
                    buttonClassName="bg-white border border-border rounded-[var(--radius)] shadow-sm hover:border-primary"
                  />
                </td>
              </tr>
            ))}

            {feedbacks.length === 0 && (
              <tr>
                <td colSpan={6} className="p-16 text-center text-gray-500">
                  <div className="animate-pulse flex flex-col items-center">
                    <div className="text-4xl mb-4 opacity-50">📥</div>
                    <p className="text-lg">جاري تحميل صندوق المقترحات...</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
