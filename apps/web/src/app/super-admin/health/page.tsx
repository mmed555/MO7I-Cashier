"use client";

import { useEffect, useState } from "react";
import { 
  Activity, 
  Server, 
  Database, 
  Cpu, 
  HardDrive, 
  RefreshCw, 
  Play, 
  Trash2, 
  AlertTriangle, 
  FileText, 
  Download, 
  ShieldCheck,
  RotateCcw,
  Clock,
  Layers
} from "lucide-react";
import { 
  superAdminApi, 
  type SystemHealthResponse, 
  type FailedJobRecord, 
  type ErrorLogEntry, 
  type BackupRecord 
} from "@/lib/super-admin-api";
import { Skeleton } from "@/components/ui/skeleton";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { formatArDate } from "@/lib/store-currency";

function formatRamUsage(health: SystemHealthResponse | null): string {
  if (!health) return "—";
  const used = health.memory_used_mb;
  const limit = health.memory_limit_mb;
  if (used != null && limit != null && limit > 0) {
    const pct = Math.min(100, Math.round((used / limit) * 100));
    return `${used} MB / ${limit} MB (${pct}%)`;
  }
  if (used != null) {
    return `${used} MB / غير محدود`;
  }
  return health.ram || "—";
}

function ramProgressWidth(health: SystemHealthResponse | null): string {
  if (!health) return "0%";
  const used = health.memory_used_mb;
  const limit = health.memory_limit_mb;
  if (used != null && limit != null && limit > 0) {
    const pct = Math.min(100, Math.round((used / limit) * 100));
    return `${pct}%`;
  }
  const raw = health.ram || "";
  if (raw.endsWith("%")) return raw;
  return "0%";
}

function formatLastBackup(
  health: SystemHealthResponse | null,
  backupCount: number,
): string {
  if (backupCount === 0 && !health?.last_backup) {
    return "لا توجد نسخ";
  }
  if (!health?.last_backup) {
    return "لا توجد نسخ";
  }
  return formatArDate(health.last_backup, true);
}

export default function HealthPage() {
  const [health, setHealth] = useState<SystemHealthResponse | null>(null);
  const [failedJobs, setFailedJobs] = useState<FailedJobRecord[]>([]);
  const [logs, setLogs] = useState<ErrorLogEntry[]>([]);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [logLevel, setLogLevel] = useState("");
  const [activeTab, setActiveTab] = useState<"overview" | "queue" | "logs" | "backups">("overview");
  const [actionLoading, setActionLoading] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [hRes, qRes, lRes, bRes] = await Promise.allSettled([
        superAdminApi.getSystemHealth(),
        superAdminApi.listFailedJobs(),
        superAdminApi.listErrorLogs({ level: logLevel || undefined, limit: 30 }),
        superAdminApi.listBackups(),
      ]);

      if (hRes.status === "fulfilled") setHealth(hRes.value);
      if (qRes.status === "fulfilled") setFailedJobs(Array.isArray(qRes.value) ? qRes.value : []);
      if (lRes.status === "fulfilled") setLogs(Array.isArray(lRes.value) ? lRes.value : []);
      if (bRes.status === "fulfilled") setBackups(Array.isArray(bRes.value) ? bRes.value : []);
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل تحديث بيانات صحة النظام" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [logLevel]);

  const handleRetryJob = async (id: number) => {
    setActionLoading(true);
    try {
      await superAdminApi.retryFailedJob(id);
      setToast({ type: "success", message: `تمت إعادة إرسال المهمة #${id} إلى طابور المعالجة` });
      fetchAll();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل إعادة المحاولة" });
    } finally {
      setActionLoading(false);
    }
  };

  const handleRetryAll = async () => {
    setActionLoading(true);
    try {
      await superAdminApi.retryAllFailedJobs();
      setToast({ type: "success", message: "تمت إعادة تشغيل كافة المهام الفاشلة بنجاح" });
      fetchAll();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل إعادة تشغيل المهام" });
    } finally {
      setActionLoading(false);
    }
  };

  const handleFlushJobs = async () => {
    if (!confirm("هل أنت متأكد من تفريغ وحذف سجل كافة المهام الفاشلة؟")) return;
    setActionLoading(true);
    try {
      await superAdminApi.flushFailedJobs();
      setToast({ type: "success", message: "تم تفريغ طابور المهام الفاشلة" });
      fetchAll();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل التفريغ" });
    } finally {
      setActionLoading(false);
    }
  };

  const ramLabel = loading ? "جاري التحميل..." : formatRamUsage(health);
  const ramBar = loading ? "0%" : ramProgressWidth(health);
  const dbConnected = !loading && health?.database === "connected";
  const cpuLabel = loading ? "—" : health?.cpu || "—";
  const cpuBar = loading ? "0%" : health?.cpu || "0%";
  const diskLabel = loading
    ? "جاري التحميل..."
    : health?.disk_free_gb
      ? `${health.disk_free_gb} GB متاح`
      : health?.disk_space || "—";

  const handleTriggerBackup = async () => {
    setActionLoading(true);
    try {
      await superAdminApi.triggerBackup();
      setToast({ type: "success", message: "تم أخذ نسخة احتياطية فورية للنظام وقاعدة البيانات بنجاح!" });
      fetchAll();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "فشل إنشاء النسخة الاحتياطية" });
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-3xl font-black text-gray-900 flex items-center gap-3">
            <Activity className="w-7 h-7 sm:w-8 sm:h-8 text-primary shrink-0" />
            مراقبة الخوادم وصحة النظام (System Health)
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            مؤشرات أداء الموارد الحقيقية، التحكم بطوابير المهام، سجلات الأخطاء والنسخ الاحتياطية.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={fetchAll}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 font-bold text-gray-700 text-sm transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            تحديث المؤشرات
          </button>
          <button
            onClick={handleTriggerBackup}
            disabled={actionLoading}
            className="flex items-center gap-2 bg-primary hover:bg-primary/90 text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-sm transition-all disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            أخذ نسخة احتياطية فورية
          </button>
        </div>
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

      {/* Resource Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* DB Connection */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-gray-500">قاعدة البيانات</span>
            <Database className="w-5 h-5 text-primary" />
          </div>
          <div className="flex items-center gap-2">
            {loading ? (
              <Skeleton className="h-6 w-32" />
            ) : (
              <>
                <span
                  className={`w-3 h-3 rounded-full ${
                    dbConnected ? "bg-green-500 animate-pulse" : "bg-red-500"
                  }`}
                />
                <span className="text-lg font-black text-gray-900">
                  {dbConnected ? "متصلة ومستقرة" : "غير متصلة"}
                </span>
              </>
            )}
          </div>
          <div className="text-xs text-gray-400 mt-2 font-mono">
            زمن الاستجابة:{" "}
            {loading
              ? "جاري القياس..."
              : health?.db_latency_ms != null
                ? `${health.db_latency_ms} ms`
                : "--"}
          </div>
        </div>

        {/* CPU Usage */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-gray-500">استهلاك المعالج (CPU)</span>
            <Cpu className="w-5 h-5 text-indigo-500" />
          </div>
          <div className="text-2xl font-black text-gray-900">{cpuLabel}</div>
          <div className="w-full bg-gray-100 rounded-full h-2 mt-3 overflow-hidden">
            <div
              className="bg-indigo-500 h-2 transition-all duration-700"
              style={{ width: cpuBar }}
            />
          </div>
        </div>

        {/* RAM Usage */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-gray-500">استهلاك الذاكرة (RAM)</span>
            <Server className="w-5 h-5 text-purple-500" />
          </div>
          <div className="text-lg font-black text-gray-900 leading-snug">{ramLabel}</div>
          <div className="w-full bg-gray-100 rounded-full h-2 mt-3 overflow-hidden">
            <div
              className="bg-purple-500 h-2 transition-all duration-700"
              style={{ width: ramBar }}
            />
          </div>
        </div>

        {/* Disk Space */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-gray-500">سعة القرص الصلب</span>
            <HardDrive className="w-5 h-5 text-amber-500" />
          </div>
          <div className="text-lg font-black text-gray-900">{diskLabel}</div>
          <div className="text-xs text-gray-400 mt-2">
            إجمالي السعة:{" "}
            {loading ? "—" : health?.disk_total_gb ? `${health.disk_total_gb} GB` : "--"}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 gap-4 sm:gap-6 overflow-x-auto hide-scrollbar">
        <button
          onClick={() => setActiveTab("overview")}
          className={`pb-3 text-sm font-bold transition-colors border-b-2 whitespace-nowrap shrink-0 ${
            activeTab === "overview"
              ? "border-primary text-primary"
              : "border-transparent text-gray-500 hover:text-gray-900"
          }`}
        >
          نظرة عامة والجدولة
        </button>
        <button
          onClick={() => setActiveTab("queue")}
          className={`pb-3 text-sm font-bold transition-colors border-b-2 flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === "queue"
              ? "border-primary text-primary"
              : "border-transparent text-gray-500 hover:text-gray-900"
          }`}
        >
          طابور المهام (Queues)
          {failedJobs.length > 0 && (
            <span className="px-2 py-0.5 text-xs bg-red-100 text-red-700 rounded-full font-bold">
              {failedJobs.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab("logs")}
          className={`pb-3 text-sm font-bold transition-colors border-b-2 whitespace-nowrap shrink-0 ${
            activeTab === "logs"
              ? "border-primary text-primary"
              : "border-transparent text-gray-500 hover:text-gray-900"
          }`}
        >
          سجلات الأخطاء (Error Logs)
        </button>
        <button
          onClick={() => setActiveTab("backups")}
          className={`pb-3 text-sm font-bold transition-colors border-b-2 whitespace-nowrap shrink-0 ${
            activeTab === "backups"
              ? "border-primary text-primary"
              : "border-transparent text-gray-500 hover:text-gray-900"
          }`}
        >
          النسخ الاحتياطية (Backups)
        </button>
      </div>

      {/* Tab: Overview */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-4">
            <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
              <Clock className="w-5 h-5 text-primary" />
              مجدول المهام (Task Scheduler)
            </h3>
            <div className="divide-y divide-gray-100 text-sm">
              <div className="py-2.5 flex justify-between gap-2">
                <span className="text-gray-500">حالة نبض المجدول</span>
                <span className="font-bold text-green-600">
                  {loading
                    ? "جاري التحميل..."
                    : health?.scheduler_healthy === true
                      ? "يعمل بصحة جيدة"
                      : health?.scheduler_healthy === false
                        ? "متوقف"
                        : "غير متوفر"}
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <span className="text-gray-500">آخر إشارة نبض</span>
                <span className="font-mono text-gray-700">
                  {loading
                    ? "—"
                    : health?.scheduler_last_heartbeat || "لا توجد إشارة مسجلة"}
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <span className="text-gray-500">آخر نسخة احتياطية</span>
                <span className="font-mono text-gray-700">
                  {loading ? "جاري التحميل..." : formatLastBackup(health, backups.length)}
                </span>
              </div>
              {backups.length === 0 && !loading && (
                <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                  لا توجد أرشيفات نسخ احتياطية على الخادم. استخدم «أخذ نسخة احتياطية فورية» لإنشاء أول نسخة.
                </p>
              )}
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-4">
            <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
              <Layers className="w-5 h-5 text-indigo-500" />
              بيئة التشغيل والبرمجيات
            </h3>
            <div className="divide-y divide-gray-100 text-sm">
              <div className="py-2.5 flex justify-between gap-2">
                <span className="text-gray-500">إصدار PHP</span>
                <span className="font-mono font-bold text-gray-800">{health?.php_version || "8.4.x"}</span>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <span className="text-gray-500">إصدار Laravel</span>
                <span className="font-mono font-bold text-gray-800">{health?.laravel_version || "12.x"}</span>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <span className="text-gray-500">طريقة اتصال الطابور</span>
                <span className="font-mono text-gray-700">{health?.queue_connection || "database"}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Queue */}
      {activeTab === "queue" && (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div className="text-sm font-bold text-gray-700">
              المهام الفاشلة في الطابور ({failedJobs.length})
            </div>
            {failedJobs.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={handleRetryAll}
                  disabled={actionLoading}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg text-xs font-bold transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> إعادة تشغيل الكل
                </button>
                <button
                  onClick={handleFlushJobs}
                  disabled={actionLoading}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 text-red-700 hover:bg-red-100 rounded-lg text-xs font-bold transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" /> حذف الكل
                </button>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-x-auto">
            <table className="w-full min-w-[600px] text-right text-xs">
              <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 font-bold">
                <tr>
                  <th className="p-3">ID</th>
                  <th className="p-3">الطابور</th>
                  <th className="p-3">الخطأ / Exception</th>
                  <th className="p-3">وقت الفشل</th>
                  <th className="p-3">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {!loading &&
                  failedJobs.map((job) => (
                  <tr key={job.id} className="hover:bg-gray-50/50">
                    <td className="p-3 font-mono font-bold">#{job.id}</td>
                    <td className="p-3 font-mono">{job.queue}</td>
                    <td className="p-3 max-w-md truncate text-red-600 font-mono" title={job.exception}>
                      {job.exception}
                    </td>
                    <td className="p-3 text-gray-400 font-mono">{job.failed_at}</td>
                    <td className="p-3">
                      <button
                        onClick={() => handleRetryJob(job.id)}
                        disabled={actionLoading}
                        className="text-primary hover:underline font-bold"
                      >
                        إعادة المحاولة
                      </button>
                    </td>
                  </tr>
                ))}
                {loading && (
                  <TableSkeleton columns={5} rows={4} cellClassName="p-3" />
                )}
                {!loading && failedJobs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-gray-400 font-medium">
                      طابور المهام نظيف ولا توجد أي مهام فاشلة حالياً! 🎉
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Error Logs */}
      {activeTab === "logs" && (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div className="text-sm font-bold text-gray-700">سجل الأحداث والأخطاء المنقاة (Redacted Logs)</div>
            <select
              value={logLevel}
              onChange={(e) => setLogLevel(e.target.value)}
              className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-medium focus:outline-none"
            >
              <option value="">كل المستويات</option>
              <option value="error">ERROR فقط</option>
              <option value="warning">WARNING فقط</option>
              <option value="info">INFO فقط</option>
            </select>
          </div>

          <div className="bg-gray-900 text-gray-100 font-mono text-xs rounded-2xl p-4 sm:p-5 overflow-x-auto shadow-inner space-y-2 max-h-[500px]">
            {!loading && logs.map((log, idx) => (
              <div key={idx} className="border-b border-gray-800 pb-2 last:border-0">
                <span className="text-gray-500">[{log.timestamp}]</span>{" "}
                <span
                  className={`font-bold px-1.5 py-0.5 rounded ${
                    log.level?.toLowerCase() === "error"
                      ? "bg-red-900/60 text-red-300"
                      : "bg-amber-900/60 text-amber-300"
                  }`}
                >
                  {log.level}
                </span>{" "}
                <span className="text-gray-300">{log.message}</span>
              </div>
            ))}
            {loading && (
              <div className="space-y-2 py-4">
                <Skeleton className="h-4 w-full bg-gray-800" />
                <Skeleton className="h-4 w-5/6 bg-gray-800" />
                <Skeleton className="h-4 w-4/6 bg-gray-800" />
              </div>
            )}
            {!loading && logs.length === 0 && (
              <div className="text-center text-gray-500 py-8">لا توجد سجلات أخطاء مسجلة.</div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Backups */}
      {activeTab === "backups" && (
        <div className="space-y-4">
          <div className="text-sm font-bold text-gray-700">سجل ملفات النسخ الاحتياطية</div>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-x-auto">
            <table className="w-full min-w-[540px] text-right text-sm">
              <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 font-bold">
                <tr>
                  <th className="p-4">اسم الملف</th>
                  <th className="p-4">الحجم</th>
                  <th className="p-4">تاريخ الإنشاء</th>
                  <th className="p-4">تحميل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {!loading && backups.map((b, idx) => (
                  <tr key={idx} className="hover:bg-gray-50/50">
                    <td className="p-4 font-mono font-bold text-gray-800">{b.filename}</td>
                    <td className="p-4 text-gray-600">{b.size_human || `${(b.size_bytes / 1024 / 1024).toFixed(2)} MB`}</td>
                    <td className="p-4 text-gray-400 font-mono">{b.created_at}</td>
                    <td className="p-4">
                      <a
                        href={superAdminApi.getBackupDownloadUrl(b.filename)}
                        className="inline-flex items-center gap-1.5 text-primary hover:underline font-bold text-xs"
                      >
                        <Download className="w-3.5 h-3.5" /> تحميل الملف
                      </a>
                    </td>
                  </tr>
                ))}
                {loading && <TableSkeleton columns={4} rows={3} cellClassName="p-4" />}
                {!loading && backups.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-gray-400 font-bold">
                      لا توجد نسخ احتياطية مؤرشفة حالياً. اضغط «أخذ نسخة احتياطية فورية» لإنشاء أول ملف.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
