"use client";

import React from "react";
import type { DigitalTransactionDirection } from "@mo7i/shared-types";
import { formatArDate, formatArNumber } from "@/lib/store-currency";

export interface EWalletReceiptSnapshot {
  wallet_name: string;
  direction: DigitalTransactionDirection;
  amount: number;
  fee: number;
  cash_amount: number;
  customer_credit_amount?: number;
  customer_name?: string | null;
  customer_new_balance?: number | null;
  customer_identifier?: string;
  transaction_ref?: string;
  notes?: string | null;
  cashier_name?: string;
  created_at?: string;
}

interface PosEWalletThermalReceiptProps {
  receipt: EWalletReceiptSnapshot | null;
  storeName: string;
  storeTaxNumber?: string | null;
  currencySymbol: string;
}

export function PosEWalletThermalReceipt({
  receipt,
  storeName,
  storeTaxNumber,
  currencySymbol,
}: PosEWalletThermalReceiptProps) {
  if (!receipt) return null;

  const isReceive = receipt.direction === "in";
  const netAmount = isReceive
    ? Math.max(0, Number((receipt.amount - receipt.fee).toFixed(2)))
    : Number((receipt.amount + receipt.fee).toFixed(2));
  const customerCredit = Number(receipt.customer_credit_amount ?? 0);

  return (
    <div
      dir="rtl"
      className="hidden print:block w-[80mm] max-w-full mx-auto bg-white text-black p-3 font-sans text-[11px] leading-snug"
    >
      {/* Store Header */}
      <div className="text-center border-b border-dashed border-black pb-2 mb-2 space-y-0.5">
        <h2 className="text-sm font-black tracking-tight">{storeName}</h2>
        {storeTaxNumber && (
          <p className="text-[10px] font-mono">الرقم الضريبي: {storeTaxNumber}</p>
        )}
        <p className="text-[11px] font-black mt-1">إيصال عملية محفظة إلكترونية</p>
        <p className="text-[10px] font-bold">
          {isReceive ? "سحب / استقبال" : "إيداع / تحويل"}
        </p>
      </div>

      {/* Transaction Meta */}
      <div className="space-y-1 border-b border-dashed border-black pb-2 mb-2 text-[10px]">
        {receipt.transaction_ref && (
          <div className="flex justify-between gap-2">
            <span>الرقم المرجعي:</span>
            <span className="font-mono font-bold" dir="ltr">
              {receipt.transaction_ref}
            </span>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span>المحفظة:</span>
          <span className="font-bold text-end">{receipt.wallet_name}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>التاريخ:</span>
          <span className="font-mono">
            {formatArDate(receipt.created_at ?? new Date(), true)}
          </span>
        </div>
        {receipt.cashier_name && (
          <div className="flex justify-between gap-2">
            <span>الكاشير:</span>
            <span>{receipt.cashier_name}</span>
          </div>
        )}
        {receipt.customer_name && (
          <div className="flex justify-between gap-2">
            <span>العميل:</span>
            <span className="font-bold text-end">{receipt.customer_name}</span>
          </div>
        )}
        {receipt.customer_identifier && (
          <div className="flex justify-between gap-2">
            <span>رقم المحفظة / الهاتف:</span>
            <span className="font-mono font-bold" dir="ltr">
              {receipt.customer_identifier}
            </span>
          </div>
        )}
      </div>

      {/* Financial Summary */}
      <div className="space-y-1 text-[10px] border-b border-dashed border-black pb-2 mb-2">
        <div className="flex justify-between gap-2">
          <span>قيمة العملية:</span>
          <span className="font-mono font-bold" dir="ltr">
            {formatArNumber(receipt.amount)} {currencySymbol}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span>رسوم الخدمة:</span>
          <span className="font-mono" dir="ltr">
            {formatArNumber(receipt.fee)} {currencySymbol}
          </span>
        </div>
        <div className="flex justify-between gap-2 text-xs font-black border-t border-black pt-1 mt-1">
          <span>{isReceive ? "صافي العملية:" : "الإجمالي المحصّل:"}</span>
          <span className="font-mono" dir="ltr">
            {formatArNumber(netAmount)} {currencySymbol}
          </span>
        </div>

        {isReceive && customerCredit > 0 ? (
          <>
            <div className="flex justify-between gap-2 font-bold pt-0.5">
              <span>المصروف نقداً من الدرج:</span>
              <span className="font-mono" dir="ltr">
                {formatArNumber(receipt.cash_amount)} {currencySymbol}
              </span>
            </div>
            <div className="flex justify-between gap-2 font-bold">
              <span>المُضاف لحساب العميل:</span>
              <span className="font-mono" dir="ltr">
                {formatArNumber(customerCredit)} {currencySymbol}
              </span>
            </div>
            {typeof receipt.customer_new_balance === "number" && (
              <div className="flex justify-between gap-2 text-[9.5px] text-gray-800">
                <span>رصيد العميل بعد العملية:</span>
                <span className="font-mono" dir="ltr">
                  {formatArNumber(Math.abs(receipt.customer_new_balance))} {currencySymbol}{" "}
                  {receipt.customer_new_balance > 0.005
                    ? "(مدين)"
                    : receipt.customer_new_balance < -0.005
                      ? "(دائن)"
                      : "(متزن)"}
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="flex justify-between gap-2 font-bold pt-0.5">
            <span>{isReceive ? "المصروف نقداً للعميل:" : "المُحصّل نقداً من العميل:"}</span>
            <span className="font-mono" dir="ltr">
              {formatArNumber(receipt.cash_amount)} {currencySymbol}
            </span>
          </div>
        )}

        {receipt.notes && (
          <div className="pt-1 border-t border-dotted border-gray-400 text-[9.5px]">
            <span className="font-bold">ملاحظة: </span>
            <span>{receipt.notes}</span>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="text-center text-[9.5px] space-y-0.5 pt-1">
        <p className="font-bold">عملية مستقلة مسجّلة في المحفظة والدرج</p>
        <p className="text-[9px] text-gray-700">شكراً لتعاملكم معنا</p>
      </div>
    </div>
  );
}
