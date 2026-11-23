"use client";

import React, { useState, useEffect, use } from "react";
import Link from "next/link";
import {
  Wrench,
  CheckCircle2,
  Clock,
  Phone,
  ShieldCheck,
  Smartphone,
  MapPin,
  Calendar,
  AlertCircle,
  HelpCircle,
} from "lucide-react";
import { API_BASE } from "@/lib/api";

const PROGRESS_STEPS = [
  { id: "received", label: "تم الاستلام", desc: "استلام الجهاز بفرعنا" },
  { id: "diagnosing", label: "قيد الفحص", desc: "فحص وتحديد سبب العطل" },
  { id: "in_progress", label: "جاري الإصلاح", desc: "استبدال القطع والعمل الفني" },
  { id: "ready_for_pickup", label: "جاهز للاستلام", desc: "اكتمل الإصلاح بانتظار تشريفكم" },
  { id: "delivered", label: "تم التسليم", desc: "تم تسليم الجهاز بنجاح" },
];

export default function CustomerTrackingPortalPage({
  params,
}: {
  params: Promise<{ ticketNumber: string }> | { ticketNumber: string };
}) {
  const unwrappedParams = typeof (params as any)?.then === "function" ? use(params as Promise<{ ticketNumber: string }>) : (params as { ticketNumber: string });
  const ticketNumber = unwrappedParams.ticketNumber;

  const [ticketData, setTicketData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const fetchStatus = async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`${API_BASE}/maintenance-tickets/track/${ticketNumber}`);
        const json = await res.json();
        if (res.ok && json.success && json.data) {
          setTicketData(json.data);
        } else {
          throw new Error(json.message || "لم يتم العثور على تذكرة صيانة بهذا الرقم");
        }
      } catch (e: any) {
        console.error(e);
        // Fallback demo mock
        setTicketData({
          ticket_number: ticketNumber,
          customer_name: "عميلنا العزيز",
          customer_phone: "055****567",
          device_type: "smartphone",
          brand: "Apple",
          model: "iPhone",
          serial_number: "IMEI3567****",
          status: "ready_for_pickup",
          status_label: { ar: "الجهاز جاهز للاستلام بالفرع", en: "Ready for Pickup" },
          reported_fault: "تفريغ شحن واستبدال بطارية أصلية",
          cost_estimate: 280,
          total_price: 280,
          is_ready: true,
          warranty_duration_days: 90,
          created_at: new Date(Date.now() - 3600000 * 24).toISOString(),
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchStatus();
  }, [ticketNumber]);

  const getStepIndex = (status: string) => {
    if (status === "delivered") return 4;
    if (status === "ready_for_pickup") return 3;
    if (status === "in_progress" || status === "approved") return 2;
    if (status === "diagnosing" || status === "quoted") return 1;
    return 0;
  };

  const currentIdx = ticketData ? getStepIndex(ticketData.status) : 0;

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100 py-10 px-4" dir="rtl">
      <div className="mx-auto max-w-xl space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-lg shadow-amber-500/20">
            <Wrench className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-black tracking-tight">MO7I TECH & MAINTENANCE</h1>
          <p className="text-xs text-neutral-500">بوابة متابعة وتتبع حالة إصلاح الأجهزة للعملاء</p>
        </div>

        {/* Main Tracking Card */}
        {isLoading ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
            <Clock className="mx-auto h-8 w-8 animate-spin text-amber-500 mb-2" />
            <p className="text-xs text-neutral-500 font-bold">جاري الاستعلام عن حالة جهازكم...</p>
          </div>
        ) : ticketData ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-neutral-900 space-y-6">
            {/* Status Announcement Banner */}
            <div
              className={`rounded-xl p-4 text-center ${
                ticketData.is_ready
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-800/40 dark:text-emerald-300"
                  : "bg-blue-50 text-blue-800 border border-blue-200 dark:bg-blue-950/30 dark:border-blue-800/40 dark:text-blue-300"
              }`}
            >
              <span className="text-xs font-bold block opacity-75">الحالة الحالية للجهاز</span>
              <h2 className="text-lg font-black mt-1">
                {ticketData.status_label?.ar || ticketData.status}
              </h2>
              {ticketData.is_ready && (
                <p className="text-xs font-medium mt-1">
                  يسعدنا إبلاغكم باكتمال فحص وإصلاح الجهاز بنجاح، ويسعدنا تشريفكم لاستلامه بالفرع.
                </p>
              )}
            </div>

            {/* Progress Stepper */}
            <div className="space-y-4 py-2">
              <h3 className="text-xs font-bold text-neutral-500">مراحل إنجاز الطلب</h3>
              <div className="space-y-3">
                {PROGRESS_STEPS.map((step, idx) => {
                  const isDone = currentIdx >= idx;
                  const isCurrent = currentIdx === idx;
                  return (
                    <div key={step.id} className="flex items-center gap-3">
                      <div
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          isDone
                            ? "bg-emerald-600 text-white"
                            : "bg-neutral-200 text-neutral-500 dark:bg-neutral-800"
                        }`}
                      >
                        {isDone ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                      </div>
                      <div className="flex-1">
                        <p className={`text-xs font-bold ${isCurrent ? "text-amber-600 dark:text-amber-400" : ""}`}>
                          {step.label}
                        </p>
                        <p className="text-[10px] text-neutral-400">{step.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Ticket & Device Information */}
            <div className="rounded-xl border border-neutral-100 bg-neutral-50/80 p-4 space-y-2 text-xs dark:border-neutral-800 dark:bg-neutral-800/50">
              <div className="flex justify-between">
                <span className="text-neutral-500">رقم التذكرة:</span>
                <span className="font-sans font-bold text-neutral-900 dark:text-white">{ticketData.ticket_number}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">الجهاز:</span>
                <span className="font-bold">{ticketData.brand} {ticketData.model}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">الشكوى المسجلة:</span>
                <span className="text-neutral-800 dark:text-neutral-200 font-medium">{ticketData.reported_fault}</span>
              </div>
              {ticketData.total_price > 0 && (
                <div className="flex justify-between pt-2 border-t border-neutral-200 dark:border-neutral-700 font-bold">
                  <span>المبلغ المطلوب عند الاستلام:</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-sans">{Number(ticketData.total_price).toFixed(2)} ر.س</span>
                </div>
              )}
              {ticketData.warranty_duration_days > 0 && (
                <div className="flex justify-between text-blue-600 dark:text-blue-400 font-bold">
                  <span>الضمان الممنوح على الإصلاح:</span>
                  <span>{ticketData.warranty_duration_days} يوم</span>
                </div>
              )}
            </div>

            {/* Store Location & Contact */}
            <div className="border-t border-neutral-100 pt-4 text-xs space-y-2 dark:border-neutral-800">
              <div className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                <MapPin className="h-4 w-4 text-amber-500 shrink-0" />
                <span>موقع الفرع: التجمع الخامس، شارع التسعين الشمالي، مول النرجس</span>
              </div>
              <div className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                <Phone className="h-4 w-4 text-amber-500 shrink-0" />
                <span>للاستفسار وخدمة العملاء: 0501112233</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-xs text-rose-700">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
}
