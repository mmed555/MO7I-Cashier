"use client";

import React from "react";
import {
  getInvoiceTypeLabelAr,
  getPaymentMethodLabelAr,
  type PosInvoiceType,
} from "@/lib/pos-helpers";
import { resolveMediaPreviewUrl } from "@/lib/resolve-media-url";
import { formatArDate } from "@/lib/store-currency";

export interface CompletedReceiptSnapshot {
  invoice_id?: number | null;
  invoice_number: string;
  invoice_type: PosInvoiceType;
  payment_method: string;
  customer_name: string;
  cashier_name?: string;
  created_at?: string;
  subtotal: number;
  discount_amount: number;
  delivery_fee?: number;
  delivery_agent_name?: string;
  delivery_phone?: string;
  delivery_address?: string;
  tax_amount: number;
  vat_rate: number;
  vat_mode: "inclusive" | "exclusive";
  total_amount: number;
  paid_amount: number;
  change_amount: number;
  remaining_amount?: number;
  cash_amount?: number;
  card_amount?: number;
  items: Array<{
    name: string;
    unit: string;
    quantity: number;
    unit_price: number;
    subtotal: number;
    customer_identifier?: string;
  }>;
}

interface PosThermalReceiptProps {
  receipt: CompletedReceiptSnapshot | null;
  storeName: string;
  storeTaxNumber?: string | null;
  currencySymbol: string;
  receiptFooter?: string | null;
  address?: string | null;
  commercialRegister?: string | null;
  phone?: string | null;
  logoUrl?: string | null;
}

export function PosThermalReceipt({
  receipt,
  storeName,
  storeTaxNumber,
  currencySymbol,
  receiptFooter,
  address,
  commercialRegister,
  phone,
  logoUrl,
}: PosThermalReceiptProps) {
  if (!receipt) return null;

  const resolvedLogoUrl = resolveMediaPreviewUrl(logoUrl);
  const footerLines = (receiptFooter || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div
      dir="rtl"
      className="hidden print:block w-[80mm] max-w-full mx-auto bg-white text-black p-3 font-sans text-[11px] leading-snug"
    >
      {/* Store Header */}
      <div className="text-center border-b border-dashed border-black pb-2 mb-2 space-y-0.5">
        {resolvedLogoUrl && (
          <img
            src={resolvedLogoUrl}
            alt={storeName}
            className="h-12 max-w-[160px] w-auto object-contain mx-auto mb-1"
          />
        )}
        <h2 className="text-sm font-black tracking-tight">{storeName}</h2>
        {address && (
          <p className="text-[9.5px] text-gray-800 leading-tight">{address}</p>
        )}
        {phone && (
          <p className="text-[9.5px] font-mono" dir="ltr">
            {phone}
          </p>
        )}
        {commercialRegister && (
          <p className="text-[10px] font-mono">س.ت: {commercialRegister}</p>
        )}
        {storeTaxNumber && (
          <p className="text-[10px] font-mono">الرقم الضريبي: {storeTaxNumber}</p>
        )}
        <p className="text-[10px] font-bold">فاتورة ضريبية مبسطة</p>
      </div>

      {/* Invoice Meta */}
      <div className="space-y-1 border-b border-dashed border-black pb-2 mb-2 text-[10px]">
        <div className="flex justify-between">
          <span>رقم الفاتورة:</span>
          <span className="font-mono font-bold">{receipt.invoice_number}</span>
        </div>
        <div className="flex justify-between">
          <span>التاريخ:</span>
          <span className="font-mono">
            {formatArDate(receipt.created_at ?? new Date(), true)}
          </span>
        </div>
        <div className="flex justify-between">
          <span>النوع / الدفع:</span>
          <span className="font-bold">
            {getInvoiceTypeLabelAr(receipt.invoice_type)} •{" "}
            {getPaymentMethodLabelAr(receipt.payment_method)}
          </span>
        </div>
        <div className="flex justify-between">
          <span>العميل:</span>
          <span className="font-bold">{receipt.customer_name}</span>
        </div>
        {receipt.delivery_phone && (
          <div className="flex justify-between">
            <span>هاتف التوصيل:</span>
            <span className="font-mono" dir="ltr">
              {receipt.delivery_phone}
            </span>
          </div>
        )}
        {receipt.delivery_agent_name && (
          <div className="flex justify-between">
            <span>مندوب التوصيل:</span>
            <span className="font-bold">{receipt.delivery_agent_name}</span>
          </div>
        )}
        {receipt.delivery_address && (
          <div className="text-[9.5px] pt-0.5">
            <span className="font-bold">العنوان: </span>
            <span>{receipt.delivery_address}</span>
          </div>
        )}
        {receipt.cashier_name && (
          <div className="flex justify-between">
            <span>الكاشير:</span>
            <span>{receipt.cashier_name}</span>
          </div>
        )}
      </div>

      {/* Items Table */}
      <table className="w-full border-collapse text-[10px] border-b border-dashed border-black mb-2">
        <thead>
          <tr className="border-b border-black text-start">
            <th className="py-1 font-bold text-start">الصنف</th>
            <th className="py-1 text-center font-bold">الكمية</th>
            <th className="py-1 text-end font-bold">الإجمالي</th>
          </tr>
        </thead>
        <tbody>
          {receipt.items.map((item, idx) => (
            <tr key={`${item.name}-${idx}`} className="border-b border-dotted border-gray-400">
              <td className="py-1 pe-1">
                <div className="font-bold">{item.name}</div>
                {item.customer_identifier && (
                  <div className="text-[9px] font-mono text-gray-800">
                    رقم المشترك: {item.customer_identifier}
                  </div>
                )}
                <div className="text-[9px] font-mono text-gray-700">
                  {item.unit} × {item.unit_price.toFixed(2)}
                </div>
              </td>
              <td className="py-1 text-center font-mono">{item.quantity}</td>
              <td className="py-1 text-end font-mono font-bold">{item.subtotal.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Totals */}
      <div className="space-y-1 text-[10px] border-b border-dashed border-black pb-2 mb-2">
        <div className="flex justify-between">
          <span>
            {receipt.vat_mode === "inclusive"
              ? "المجموع (شامل الضريبة):"
              : "المجموع قبل الخصم:"}
          </span>
          <span className="font-mono">
            {receipt.subtotal.toFixed(2)} {currencySymbol}
          </span>
        </div>
        {receipt.discount_amount > 0 && (
          <div className="flex justify-between">
            <span>الخصم:</span>
            <span className="font-mono">
              -{receipt.discount_amount.toFixed(2)} {currencySymbol}
            </span>
          </div>
        )}
        {(receipt.delivery_fee ?? 0) > 0 && (
          <div className="flex justify-between font-bold">
            <span>رسوم التوصيل:</span>
            <span className="font-mono">
              +{(receipt.delivery_fee ?? 0).toFixed(2)} {currencySymbol}
            </span>
          </div>
        )}
        <div className="flex justify-between">
          <span>
            الضريبة ({receipt.vat_rate}% {receipt.vat_mode === "inclusive" ? "مشمولة" : "مضافة"}):
          </span>
          <span className="font-mono">
            {receipt.tax_amount.toFixed(2)} {currencySymbol}
          </span>
        </div>
        <div className="flex justify-between text-xs font-black border-t border-black pt-1">
          <span>الإجمالي النهائي:</span>
          <span className="font-mono">
            {receipt.total_amount.toFixed(2)} {currencySymbol}
          </span>
        </div>
        <div className="flex justify-between">
          <span>المدفوع:</span>
          <span className="font-mono">
            {receipt.paid_amount.toFixed(2)} {currencySymbol}
          </span>
        </div>
        {receipt.payment_method === "split" && (
          <div className="flex justify-between text-[9px] text-gray-700">
            <span>تفاصيل الدفع المزدوج:</span>
            <span className="font-mono">
              نقدي {(receipt.cash_amount ?? 0).toFixed(2)} + شبكة {(receipt.card_amount ?? 0).toFixed(2)}
            </span>
          </div>
        )}
        {receipt.change_amount > 0 && (
          <div className="flex justify-between font-bold">
            <span>الباقي للعميل:</span>
            <span className="font-mono">
              {receipt.change_amount.toFixed(2)} {currencySymbol}
            </span>
          </div>
        )}
        {(receipt.remaining_amount ?? 0) > 0 && (
          <div className="flex justify-between font-bold">
            <span>المتبقي آجل:</span>
            <span className="font-mono">
              {(receipt.remaining_amount ?? 0).toFixed(2)} {currencySymbol}
            </span>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="text-center text-[10px] space-y-0.5 pt-1">
        {footerLines.length > 0 ? (
          footerLines.map((line, i) => (
            <p key={i} className={i === 0 ? "font-bold" : "text-[9px] text-gray-700"}>
              {line}
            </p>
          ))
        ) : (
          <p className="font-bold">شكراً لتعاملكم معنا</p>
        )}
      </div>
    </div>
  );
}
