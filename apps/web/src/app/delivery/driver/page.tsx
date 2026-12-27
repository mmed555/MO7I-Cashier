"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Truck,
  Phone,
  Navigation,
  CheckCircle2,
  AlertCircle,
  Clock,
  Wallet,
  MapPin,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  X,
  Package,
  ArrowRight,
  ShieldAlert,
  Bike,
} from "lucide-react";
import { API_BASE, getAuthHeaders } from "@/lib/api";
import { useStoreCurrency, formatArNumber } from "@/lib/store-currency";
import { DeliveryOrder, DeliveryAgent } from "@mo7i/shared-types";

export default function DriverMobileCourierPage() {
  const { symbol: currencySymbol } = useStoreCurrency();
  const [agents, setAgents] = useState<DeliveryAgent[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string>("");
  const [currentAgent, setCurrentAgent] = useState<DeliveryAgent | null>(null);
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"active" | "completed">("active");

  // Status Action Modal
  const [confirmModalOrder, setConfirmModalOrder] = useState<DeliveryOrder | null>(null);
  const [modalActionType, setModalActionType] = useState<"deliver" | "fail">("deliver");
  const [codAmountToConfirm, setCodAmountToConfirm] = useState<number>(0);
  const [failureReasonText, setFailureReasonText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState("");
  const [errorToast, setErrorToast] = useState("");

  // Fetch agents list
  const fetchAgents = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/delivery/agents?per_page=100`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        const list: DeliveryAgent[] = data.data.data || [];
        setAgents(list);
        if (list.length > 0 && !selectedAgentId) {
          setSelectedAgentId(String(list[0].id));
        }
      }
    } catch (err) {
      console.error(err);
    }
  }, [selectedAgentId]);

  // Fetch driver orders
  const fetchDriverOrders = useCallback(async (agentId: string) => {
    setIsLoading(true);
    try {
      const url = agentId
        ? `${API_BASE}/delivery/driver/orders?delivery_agent_id=${agentId}`
        : `${API_BASE}/delivery/driver/orders`;

      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setOrders(data.orders || []);
        if (data.agent) {
          setCurrentAgent(data.agent);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAgents();
  }, [fetchAgents]);

  useEffect(() => {
    if (selectedAgentId) {
      fetchDriverOrders(selectedAgentId);
    }
  }, [selectedAgentId, fetchDriverOrders]);

  // 1-Click Status Update: Start transit
  const handleStartTransit = async (orderId: number) => {
    setIsSubmitting(true);
    setErrorToast("");
    try {
      const res = await fetch(`${API_BASE}/delivery/driver/orders/${orderId}/status`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ status: "in_transit" }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "فشل بدء التوصيل");
      }
      setFeedbackToast("تم بدء التوصيل والانطلاق نحو العميل! بالتوفيق");
      fetchDriverOrders(selectedAgentId);
    } catch (err: any) {
      setErrorToast(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Deliver or Fail modal
  const handleOpenActionModal = (order: DeliveryOrder, type: "deliver" | "fail") => {
    setConfirmModalOrder(order);
    setModalActionType(type);
    setCodAmountToConfirm(order.total_to_collect);
    setFailureReasonText("");
  };

  // Submit Deliver or Fail
  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmModalOrder) return;

    setIsSubmitting(true);
    setErrorToast("");
    try {
      const payload: any = {
        status: modalActionType === "deliver" ? "delivered" : "failed",
      };

      if (modalActionType === "deliver") {
        payload.cod_collected = Number(codAmountToConfirm);
      } else {
        payload.failure_reason = failureReasonText || "تعذر التسليم من العميل";
      }

      const res = await fetch(`${API_BASE}/delivery/driver/orders/${confirmModalOrder.id}/status`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "فشل تحديث حالة الطلب");
      }

      setFeedbackToast(
        modalActionType === "deliver"
          ? `تم تأكيد التسليم بنجاح وإضافة ${codAmountToConfirm} ${currencySymbol} إلى عهدتك!`
          : "تم تسجيل تعذر التسليم وإشعار لوحة التوجيه"
      );
      setConfirmModalOrder(null);
      fetchDriverOrders(selectedAgentId);
    } catch (err: any) {
      setErrorToast(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeOrders = orders.filter((o) => o.status === "dispatched" || o.status === "in_transit");
  const completedOrders = orders.filter((o) => o.status === "delivered" || o.status === "failed" || o.status === "returned");

  const displayedOrders = activeTab === "active" ? activeOrders : completedOrders;

  return (
    <div className="flex flex-col flex-1 pb-24">
      {/* Top Header */}
      <header data-tour="driver-header" className="sticky top-0 z-20 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="size-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black shadow-md">
              <Truck className="size-5" />
            </div>
            <div>
              <h1 className="text-sm font-black text-white">كابتن التوصيل الميداني</h1>
              <p className="text-[10px] text-slate-400">منظومة التوصيل الميداني</p>
            </div>
          </div>

          <button
            onClick={() => fetchDriverOrders(selectedAgentId)}
            aria-label="تحديث الطلبات"
            className="size-10 flex items-center justify-center text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            title="تحديث الطلبات"
          >
            <RefreshCw className={`size-4 ${isLoading ? "animate-spin text-indigo-400" : ""}`} />
          </button>
        </div>

        {/* Courier Selector & Status */}
        <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
          <div className="flex-1 min-w-0">
            <label className="text-[10px] text-slate-400 block mb-1">اختر الكابتن الميداني:</label>
            <select
              value={selectedAgentId}
              onChange={(e) => setSelectedAgentId(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 text-white text-base sm:text-xs py-2 px-2.5 rounded-xl font-bold focus:outline-hidden focus:border-indigo-500"
            >
              {agents.map((ag) => (
                <option key={ag.id} value={ag.id}>
                  {ag.name} ({ag.vehicle_type})
                </option>
              ))}
            </select>
          </div>

          {currentAgent && (
            <div className="text-left shrink-0">
              <span className="text-[10px] text-slate-400 block mb-1">نقدية بعهدتك (COD):</span>
              <span className="text-xs font-black text-rose-400 bg-rose-950/60 border border-rose-800/60 px-2 py-1 rounded-lg inline-block">
                {Number(currentAgent.current_cash_balance).toLocaleString()} {currencySymbol}
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Toast Notifications */}
      {feedbackToast && (
        <div className="m-3 p-3 bg-[#052E1C] border border-primary text-[#BBF7D0] rounded-xl text-xs font-bold flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-4 text-[#22C55E]" />
            <span>{feedbackToast}</span>
          </div>
          <button onClick={() => setFeedbackToast("")} className="text-[#22C55E]">
            <X className="size-4" />
          </button>
        </div>
      )}

      {errorToast && (
        <div className="m-3 p-3 bg-rose-950 border border-rose-600 text-rose-200 rounded-xl text-xs font-bold flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 text-rose-400" />
            <span>{errorToast}</span>
          </div>
          <button onClick={() => setErrorToast("")} className="text-rose-400">
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* Tabs: Active vs Completed */}
      <div data-tour="driver-tabs" className="flex border-b border-slate-800 bg-slate-900 text-xs font-bold px-4">
        <button
          onClick={() => setActiveTab("active")}
          className={`flex-1 py-3 text-center border-b-2 transition-all flex items-center justify-center gap-2 ${
            activeTab === "active"
              ? "border-indigo-500 text-indigo-400 bg-slate-800/40"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <span>الطلبات النشطة للتوصيل</span>
          <span className="px-1.5 py-0.5 text-[10px] font-black rounded-full bg-indigo-900 text-indigo-200">
            {activeOrders.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("completed")}
          className={`flex-1 py-3 text-center border-b-2 transition-all flex items-center justify-center gap-2 ${
            activeTab === "completed"
              ? "border-indigo-500 text-indigo-400 bg-slate-800/40"
              : "border-transparent text-slate-400 hover:text-slate-200"
          }`}
        >
          <span>المكتملة اليوم</span>
          <span className="px-1.5 py-0.5 text-[10px] font-black rounded-full bg-slate-800 text-slate-300">
            {completedOrders.length}
          </span>
        </button>
      </div>

      {/* Orders List */}
      <main className="flex-1 p-3.5 space-y-3.5 overflow-y-auto">
        {isLoading ? (
          <div className="py-16 text-center text-slate-400 text-xs font-bold space-y-2">
            <div className="size-8 border-3 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
            <p>جاري تحميل وتحديث أوامر التوصيل...</p>
          </div>
        ) : displayedOrders.length === 0 ? (
          <div className="py-16 text-center text-slate-500 text-xs font-medium space-y-2">
            <Truck className="size-10 mx-auto text-slate-700" />
            <p>لا توجد طلبات في هذا القسم حالياً</p>
            {activeTab === "active" && (
              <p className="text-[11px] text-slate-600">سيتم إشعارك فور إسناد أي طلبات جديدة من لوحة التحكم</p>
            )}
          </div>
        ) : (
          displayedOrders.map((ord) => {
            const mapsUrl = ord.latitude && ord.longitude
              ? `https://www.google.com/maps/dir/?api=1&destination=${ord.latitude},${ord.longitude}`
              : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ord.customer_address || "")}`;

            return (
              <div
                key={ord.id}
                className="bg-slate-900 rounded-2xl border border-slate-800 p-4 shadow-lg space-y-3 relative overflow-hidden"
              >
                {/* Status Indicator Bar */}
                <div
                  className={`absolute top-0 right-0 left-0 h-1 ${
                    ord.status === "in_transit"
                      ? "bg-indigo-500"
                      : ord.status === "dispatched"
                      ? "bg-amber-500"
                      : ord.status === "delivered"
                      ? "bg-[#22C55E]"
                      : "bg-rose-500"
                  }`}
                />

                {/* Top Row: Order Number & Status */}
                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="font-mono font-black text-indigo-400 bg-indigo-950/80 border border-indigo-800/80 px-2 py-0.5 rounded-md">
                    {ord.delivery_order_number}
                  </span>
                  <div>
                    {ord.status === "dispatched" && (
                      <span className="text-[11px] font-bold text-amber-400 bg-amber-950/60 border border-amber-800/80 px-2.5 py-0.5 rounded-full">
                        جاهز للاستلام
                      </span>
                    )}
                    {ord.status === "in_transit" && (
                      <span className="text-[11px] font-bold text-indigo-300 bg-indigo-950/80 border border-indigo-800 px-2.5 py-0.5 rounded-full animate-pulse">
                        جاري التوصيل بالطريق
                      </span>
                    )}
                    {ord.status === "delivered" && (
                      <span className="text-[11px] font-bold text-[#22C55E] bg-[#052E1C]/60 border border-[#166534]/80 px-2.5 py-0.5 rounded-full">
                        تم التسليم والتحصيل
                      </span>
                    )}
                    {ord.status === "failed" && (
                      <span className="text-[11px] font-bold text-rose-400 bg-rose-950/60 border border-rose-800/80 px-2.5 py-0.5 rounded-full">
                        تعذر التسليم
                      </span>
                    )}
                  </div>
                </div>

                {/* Customer Details & Actions */}
                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black text-white">{ord.customer_name || "عميل بدون اسم"}</span>
                    <span className="text-[11px] text-slate-400 font-mono">فاتورة #{ord.invoice?.invoice_no}</span>
                  </div>

                  {/* Address */}
                  {ord.customer_address && (
                    <div className="flex items-start gap-1.5 text-xs text-slate-300">
                      <MapPin className="size-4 shrink-0 text-rose-500 mt-0.5" />
                      <span className="font-medium leading-relaxed">{ord.customer_address}</span>
                    </div>
                  )}

                  {/* Quick Action Buttons: Call & Maps */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80">
                    {ord.customer_phone ? (
                      <a
                        href={`tel:${ord.customer_phone}`}
                        className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#0F4C3A]/60 hover:bg-[#0F4C3A] text-[#86EFAC] border border-[#0A3A2C]/80 text-xs font-bold active:scale-95 transition-all"
                      >
                        <Phone className="size-3.5" />
                        <span>اتصال بالعميل</span>
                      </a>
                    ) : (
                      <button disabled className="py-2 px-3 rounded-xl bg-slate-800 text-slate-500 text-xs font-bold">
                        لا يوجد هاتف
                      </button>
                    )}

                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-indigo-900/60 hover:bg-indigo-900 text-indigo-300 border border-indigo-700/80 text-xs font-bold active:scale-95 transition-all"
                    >
                      <Navigation className="size-3.5" />
                      <span>خرائط جوجل</span>
                      <ExternalLink className="size-3 opacity-60" />
                    </a>
                  </div>
                </div>

                {/* Amount to collect banner */}
                <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-xl border border-slate-700/60">
                  <span className="text-xs font-bold text-slate-300">المبلغ المطلوب تحصيله (COD):</span>
                  <div className="text-left">
                    <span className="text-lg font-black text-[#22C55E]">
                      {Number(ord.total_to_collect).toLocaleString()} <span className="text-xs font-bold">{currencySymbol}</span>
                    </span>
                    <span className="text-[10px] text-slate-400 block">شامل التوصيل ({ord.delivery_fee} {currencySymbol})</span>
                  </div>
                </div>

                {/* 1-CLICK STATUS ACTION BUTTONS */}
                {ord.status === "dispatched" && (
                  <button
                    onClick={() => handleStartTransit(ord.id)}
                    disabled={isSubmitting}
                    className="w-full py-3 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-700 hover:to-indigo-600 text-white rounded-xl text-xs font-black shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 active:scale-98 transition-all"
                  >
                    <Truck className="size-4 animate-bounce" />
                    <span>بدء التحرك والانطلاق لتسليم الأوردر &larr;</span>
                  </button>
                )}

                {ord.status === "in_transit" && (
                  <div className="space-y-2 pt-1">
                    <button
                      onClick={() => handleOpenActionModal(ord, "deliver")}
                      disabled={isSubmitting}
                      className="w-full py-3.5 bg-gradient-to-r from-[#0F4C3A] to-[#22C55E] hover:from-[#0A3A2C] hover:to-[#16A34A] text-white rounded-xl text-sm font-black shadow-lg shadow-[#0F4C3A]/30 flex items-center justify-center gap-2 active:scale-98 transition-all"
                    >
                      <CheckCircle2 className="size-5" />
                      <span>تأكيد التسليم وتحصيل {Number(ord.total_to_collect).toLocaleString()} {currencySymbol}</span>
                    </button>

                    <button
                      onClick={() => handleOpenActionModal(ord, "fail")}
                      disabled={isSubmitting}
                      className="w-full py-3 min-h-11 bg-slate-800 hover:bg-slate-700/80 text-rose-400 border border-rose-900/60 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 active:scale-98 transition-all"
                    >
                      <AlertCircle className="size-3.5 text-rose-500" />
                      <span>تعذر التسليم / مرتجع للمتجر</span>
                    </button>
                  </div>
                )}

                {ord.status === "delivered" && (
                  <div className="text-[11px] text-[#22C55E] font-bold bg-[#052E1C]/40 p-2.5 rounded-xl border border-[#052E1C]/60 flex items-center justify-between">
                    <span>تم التحصيل بنجاح</span>
                    <span>المبلغ: {Number(ord.cod_collected).toLocaleString()} {currencySymbol}</span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </main>

      {/* Sticky Bottom Summary Bar */}
      {currentAgent && (
        <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-slate-900/95 backdrop-blur-md border-t border-slate-800 px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] z-30">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <div className="size-7 rounded-lg bg-[#052E1C] border border-[#166534] text-[#22C55E] flex items-center justify-center font-black">
                {completedOrders.filter((o) => o.status === "delivered").length}
              </div>
              <span className="text-[11px] text-slate-300 font-bold">تسليمات ناجحة اليوم</span>
            </div>

            <div className="text-left font-bold">
              <span className="text-[10px] text-slate-400 block">إجمالي العهدة النقدية لتوريدها:</span>
              <span className="text-sm font-black text-[#22C55E]">
                {Number(currentAgent.current_cash_balance).toLocaleString()} {currencySymbol}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION / ACTION MODAL */}
      {confirmModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4">
          <div className="bg-slate-900 text-slate-100 rounded-2xl shadow-2xl w-full max-w-sm max-h-[90dvh] overflow-y-auto border border-slate-800">
            <div className="flex items-center justify-between p-4 border-b border-slate-800 sticky top-0 bg-slate-900 z-10">
              <h3 className="text-sm font-black text-white flex items-center gap-2">
                {modalActionType === "deliver" ? (
                  <>
                    <CheckCircle2 className="size-4 text-[#16A34A]" />
                    <span>تأكيد تسليم الأوردر {confirmModalOrder.delivery_order_number}</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="size-4 text-rose-500" />
                    <span>تسجيل تعذر التسليم</span>
                  </>
                )}
              </h3>
              <button
                onClick={() => setConfirmModalOrder(null)}
                aria-label="إغلاق"
                className="size-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmAction} className="p-4 space-y-4 text-xs font-medium">
              {modalActionType === "deliver" ? (
                <>
                  <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-1">
                    <div className="text-slate-400">العميل: <span className="text-white font-bold">{confirmModalOrder.customer_name}</span></div>
                    <div className="text-slate-400">المبلغ المقيد: <span className="text-[#22C55E] font-black">{Number(confirmModalOrder.total_to_collect).toLocaleString()} {currencySymbol}</span></div>
                  </div>

                  <div>
                    <label className="block text-slate-300 font-bold mb-1">
                      المبلغ النقدي المحصل فعلياً ({currencySymbol}) *
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      required
                      value={codAmountToConfirm}
                      onChange={(e) => setCodAmountToConfirm(parseFloat(e.target.value) || 0)}
                      className="w-full p-2.5 rounded-xl border border-[#22C55E] bg-slate-950 text-[#22C55E] font-black text-base"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">
                      سيتم قيد هذا المبلغ في عهدتك النقدية المفتوحة لحين توريده إلى خزينة المحل.
                    </p>
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-slate-300 font-bold mb-1">سبب تعذر التسليم *</label>
                  <textarea
                    rows={3}
                    required
                    value={failureReasonText}
                    onChange={(e) => setFailureReasonText(e.target.value)}
                    placeholder="مثال: العميل لم يرد على الهاتف، العنوان مغلق، رفض الاستلام بدون إبداء أسباب..."
                    className="w-full p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-white text-base sm:text-xs"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setConfirmModalOrder(null)}
                  className="px-4 py-2.5 min-h-11 rounded-xl bg-slate-800 text-slate-300 font-bold hover:bg-slate-700"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`px-5 py-2.5 min-h-11 rounded-xl text-white font-black disabled:opacity-50 ${
                    modalActionType === "deliver"
                      ? "bg-primary hover:bg-[#0A3A2C]"
                      : "bg-rose-600 hover:bg-rose-700"
                  }`}
                >
                  {isSubmitting ? "جاري الحفظ..." : "تأكيد وإرسال"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
