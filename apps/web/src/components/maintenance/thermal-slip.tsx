"use client";

import React, { useEffect, useRef, useState } from "react";
import { BrowserQRCodeSvgWriter } from "@zxing/browser";
import { FileText, Printer, X } from "lucide-react";
import type { MaintenanceTicket } from "@mo7i/shared-types";
import { API_BASE, getAuthHeaders, getStoredUser } from "@/lib/api";
import { formatArDate, formatArNumber, useStoreCurrency } from "@/lib/store-currency";
import { PdfPrintModal } from "@/components/printing/PdfPrintModal";
import { printPdfDocument } from "@/lib/pdf-print";

interface ThermalSlipProps {
  ticket: MaintenanceTicket;
  onClose: () => void;
  slipType?: "intake" | "delivery";
}

interface StoreMeta {
  name: string;
  phone: string;
  taxNumber: string;
}

export function ThermalSlipModal({ ticket, onClose, slipType = "intake" }: ThermalSlipProps) {
  const printAreaRef = useRef<HTMLDivElement>(null);
  const qrContainerRef = useRef<HTMLDivElement>(null);
  const { symbol } = useStoreCurrency();
  const [storeMeta, setStoreMeta] = useState<StoreMeta>(() => {
    const user = getStoredUser<{ tenant?: { name?: string; phone?: string; tax_number?: string } }>();
    return {
      name: user?.tenant?.name || "مركز الصيانة",
      phone: user?.tenant?.phone || "",
      taxNumber: user?.tenant?.tax_number || "",
    };
  });

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/store/settings`, { headers: getAuthHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.data) return;
        setStoreMeta((prev) => ({
          name: json.data.store_name || json.data.name || prev.name,
          phone: json.data.phone || json.data.store_phone || prev.phone,
          taxNumber: json.data.tax_number || prev.taxNumber,
        }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  const handlePrint = async () => {
    try {
      await printPdfDocument("maintenance_receipt", ticket.id);
    } catch {
      setPdfModalOpen(true);
    }
  };

  const safeTicketNumber = encodeURIComponent(ticket.ticket_number);
  const trackingUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/track/${safeTicketNumber}`
      : `/track/${safeTicketNumber}`;

  useEffect(() => {
    const el = qrContainerRef.current;
    if (!el) return;
    el.innerHTML = "";
    try {
      const writer = new BrowserQRCodeSvgWriter();
      const svg = writer.write(trackingUrl, 150, 150);
      svg.setAttribute("width", "80");
      svg.setAttribute("height", "80");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", `QR Code ${ticket.ticket_number}`);
      svg.style.display = "block";
      svg.style.width = "100%";
      svg.style.height = "100%";
      el.appendChild(svg);
    } catch {
      // Leave container empty if QR rendering fails
    }
  }, [trackingUrl, ticket.ticket_number]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="relative flex max-h-[95vh] w-full max-w-md flex-col rounded-2xl bg-white shadow-2xl dark:bg-neutral-900">
        {/* Header Bar */}
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <div className="flex items-center gap-2">
            <Printer className="h-5 w-5 text-primary dark:text-[#22C55E]" />
            <h3 className="text-base font-bold text-neutral-900 dark:text-white">
              {slipType === "intake" ? "إيصال استلام جهاز صيانة (حراري)" : "فاتورة وإيصال تسليم الصيانة"}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600 dark:hover:bg-neutral-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Printable Thermal Receipt Container */}
        <div className="overflow-y-auto p-4">
          <div
            ref={printAreaRef}
            id="thermal-print-area"
            className="mx-auto w-[80mm] max-w-full rounded-lg border border-dashed border-neutral-300 bg-white p-4 text-neutral-900 shadow-sm print:m-0 print:w-full print:border-none print:p-0 print:shadow-none"
            dir="rtl"
            style={{ fontFamily: "monospace, system-ui, sans-serif" }}
          >
            {/* Store Branding Header */}
            <div className="text-center pb-2 border-b border-dashed border-neutral-300">
              <h2 className="text-lg font-black tracking-wide">{storeMeta.name}</h2>
              <p className="text-xs text-neutral-600">قسم الصيانة وخدمة العملاء</p>
              {(storeMeta.phone || storeMeta.taxNumber) && (
                <p className="text-[11px] text-neutral-500 font-sans mt-0.5">
                  {storeMeta.phone ? `هاتف: ${storeMeta.phone}` : ""}
                  {storeMeta.phone && storeMeta.taxNumber ? " | " : ""}
                  {storeMeta.taxNumber ? `الرقم الضريبي: ${storeMeta.taxNumber}` : ""}
                </p>
              )}
              <div className="mt-1.5 inline-block rounded-sm bg-neutral-900 px-2.5 py-0.5 text-[11px] font-bold text-white print:bg-black">
                {slipType === "intake" ? "إيصال استلام جهاز (أصل العميل)" : "إيصال تسليم وضمان الصيانة"}
              </div>
            </div>

            {/* Ticket & Barcode */}
            <div className="my-2.5 text-center">
              <p className="text-sm font-black font-sans tracking-widest">{ticket.ticket_number}</p>
              <p className="text-[10px] text-neutral-500 font-sans mt-0.5">
                تاريخ الاستلام: {formatArDate(ticket.created_at, true)}
              </p>
            </div>

            {/* Customer Details */}
            <div className="border-t border-b border-dashed border-neutral-300 py-1.5 text-[11px] space-y-1">
              <div className="flex justify-between">
                <span className="text-neutral-500">العميل:</span>
                <span className="font-bold">{ticket.customer_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">الجوال:</span>
                <span className="font-bold font-sans">{ticket.customer_phone}</span>
              </div>
            </div>

            {/* Device Details */}
            <div className="py-2 text-[11px] space-y-1 border-b border-dashed border-neutral-300">
              <div className="flex justify-between">
                <span className="text-neutral-500">الجهاز:</span>
                <span className="font-bold">{ticket.brand} - {ticket.model}</span>
              </div>
              {ticket.serial_number && (
                <div className="flex justify-between">
                  <span className="text-neutral-500">الرقم التسلسلي/IMEI:</span>
                  <span className="font-sans font-bold text-[10px]">{ticket.serial_number}</span>
                </div>
              )}
              {ticket.color && (
                <div className="flex justify-between">
                  <span className="text-neutral-500">اللون:</span>
                  <span>{ticket.color}</span>
                </div>
              )}
              {ticket.passcode && (
                <div className="flex justify-between">
                  <span className="text-neutral-500">رمز القفل:</span>
                  <span className="font-sans font-bold">{ticket.passcode}</span>
                </div>
              )}
              {ticket.accessories_received && ticket.accessories_received.length > 0 && (
                <div className="flex justify-between">
                  <span className="text-neutral-500">المرفقات المستلمة:</span>
                  <span>{ticket.accessories_received.join("، ")}</span>
                </div>
              )}
              {ticket.physical_condition_notes && (
                <div className="pt-1">
                  <span className="text-neutral-500 block">حالة الجهاز الظاهرية:</span>
                  <span className="text-neutral-700 italic text-[10px]">{ticket.physical_condition_notes}</span>
                </div>
              )}
            </div>

            {/* Reported Defect */}
            <div className="py-2 text-[11px] border-b border-dashed border-neutral-300">
              <span className="text-neutral-500 block font-semibold">العطل والشكوى المسجلة:</span>
              <p className="mt-0.5 text-neutral-800 leading-tight font-medium bg-neutral-50 p-1.5 rounded-sm">
                {ticket.reported_fault}
              </p>
              {ticket.diagnosis_notes && (
                <div className="mt-1.5">
                  <span className="text-neutral-500 block font-semibold">تقرير الفحص الفني:</span>
                  <p className="text-neutral-800 text-[10px] leading-tight">{ticket.diagnosis_notes}</p>
                </div>
              )}
            </div>

            {/* Financials & Estimated Cost */}
            <div className="py-2 text-[11px] space-y-1 border-b border-dashed border-neutral-300">
              {slipType === "intake" ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">التكلفة المبدئية التقديرية:</span>
                    <span className="font-bold">
                      {Number(ticket.cost_estimate || 0) > 0
                        ? `${formatArNumber(Number(ticket.cost_estimate), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${symbol}`
                        : "تحدد بعد الفحص"}
                    </span>
                  </div>
                  {Number(ticket.paid_amount) > 0 && (
                    <div className="flex justify-between text-[#0A3A2C] font-bold">
                      <span>الدفعة المقدمة المدفوعة:</span>
                      <span>
                        {formatArNumber(Number(ticket.paid_amount), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol}
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">أجور اليد والعمل:</span>
                    <span>
                      {formatArNumber(Number(ticket.labor_cost || 0), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">قطع الغيار المستخدمة:</span>
                    <span>
                      {formatArNumber(Number(ticket.parts_cost || 0), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol}
                    </span>
                  </div>
                  <div className="flex justify-between font-black text-xs pt-1 border-t border-neutral-200">
                    <span>المبلغ الإجمالي النهائي:</span>
                    <span>
                      {formatArNumber(Number(ticket.total_price || 0), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#0A3A2C] font-bold">
                    <span>المدفوع:</span>
                    <span>
                      {formatArNumber(Number(ticket.paid_amount || 0), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {symbol}
                    </span>
                  </div>
                </>
              )}
              {ticket.warranty_duration_days > 0 && (
                <div className="flex justify-between font-bold text-blue-700 pt-0.5">
                  <span>مدة الضمان على الصيانة:</span>
                  <span>{formatArNumber(ticket.warranty_duration_days)} يوم</span>
                </div>
              )}
            </div>

            {/* QR Code For Live Customer Status Tracking */}
            <div className="my-2.5 text-center">
              <div className="inline-block p-1 bg-white border border-neutral-200 rounded-sm">
                <div
                  ref={qrContainerRef}
                  className="w-20 h-20 mx-auto flex items-center justify-center"
                />
              </div>
              <p className="text-[10px] font-bold text-neutral-700 mt-1">امسح الكود لتتبع حالة الإصلاح مباشرة</p>
              <p className="text-[9px] text-neutral-500 font-sans">{trackingUrl}</p>
            </div>

            {/* Terms and Signatures */}
            <div className="border-t border-dashed border-neutral-300 pt-1.5 text-[9px] text-neutral-500 leading-tight space-y-1">
              <p>• المركز غير مسؤول عن الأجهزة التي لم يتم استلامها بعد مرور 30 يوماً من إشعار الجاهزية.</p>
              <p>• البيانات والملفات على الجهاز هي مسؤولية العميل الشخصية ولا يتحمل المركز فقدانها.</p>
              <p>• الضمان لا يشمل سوء الاستخدام أو الكسر أو تعرض الجهاز للرطوبة أو السوائل.</p>
            </div>

            <div className="mt-3 pt-2 border-t border-dashed border-neutral-300 flex justify-between text-[10px] text-neutral-600">
              <div className="text-center w-1/2">
                <p>توقيع المستلم</p>
                <div className="h-6"></div>
                <p>....................</p>
              </div>
              <div className="text-center w-1/2">
                <p>توقيع العميل</p>
                <div className="h-6"></div>
                <p>....................</p>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Action Buttons */}
        <div className="flex items-center justify-end gap-3 border-t border-neutral-200 bg-neutral-50 px-5 py-3 dark:border-neutral-800 dark:bg-neutral-800/50">
          <button
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-200 dark:text-neutral-300 dark:hover:bg-neutral-700"
          >
            إغلاق
          </button>
          <button
            type="button"
            onClick={() => setPdfModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 py-2 text-sm font-bold text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
          >
            <FileText className="h-4 w-4" />
            معاينة / قالب PDF
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-[#0A3A2C] active:scale-95 transition-all"
          >
            <Printer className="h-4 w-4" />
            طباعة PDF
          </button>
        </div>
      </div>

      <PdfPrintModal
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        documentType="maintenance_receipt"
        documentId={ticket.id}
        title={`إيصال صيانة ${ticket.ticket_number}`}
        filename={`maintenance-${ticket.ticket_number}.pdf`}
      />
    </div>
  );
}
