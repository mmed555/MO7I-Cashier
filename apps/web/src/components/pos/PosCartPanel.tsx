"use client";

import React from "react";
import {
  Banknote,
  Coins,
  CreditCard,
  Layers,
  MapPin,
  Pause,
  Percent,
  Phone,
  RefreshCw,
  ShoppingCart,
  Tag,
  Ticket,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { PosCartItemRow } from "@/components/pos/PosCartItemRow";
import { PosCustomerPicker } from "@/components/pos/PosCustomerPicker";
import type {
  PosAppliedCoupon,
  PosAppliedPromotion,
  PosCartItem,
  PosCustomer,
  PosDeliveryAgent,
  PosDeliveryDetails,
  PosInvoiceType,
  PosPaymentMethod,
  PosProduct,
} from "@/lib/pos-helpers";
import type { VatMode } from "@/lib/store-currency";
import { formatArNumber } from "@/lib/store-currency";

interface PosCartPanelProps {
  cart: PosCartItem[];
  productById: Map<number, PosProduct>;
  isRestoringSuspended: boolean;
  totalItemsCount: number;
  invoiceType: PosInvoiceType;
  onChangeInvoiceType: (type: PosInvoiceType) => void;
  onHoldInvoice: () => void;
  onRequestClearCart: () => void;
  customerId: number | null;
  customerName: string;
  customersList: PosCustomer[];
  onSelectCustomer: (customerId: number | null, customerName: string, customer?: PosCustomer | null) => void;
  onQuickAddCustomer?: (initialQuery?: string) => void;
  deliveryAgents: PosDeliveryAgent[];
  deliveryDetails: PosDeliveryDetails;
  onChangeDeliveryDetails: (patch: Partial<PosDeliveryDetails>) => void;
  deliveryFee: number;
  onChangeItemPrice: (cartKey: string, price: number) => void;
  onToggleLineWholesale: (cartKey: string) => void;
  customerLoyalty: { points: number; discountValue: number } | null;
  redeemedPoints: number;
  loyaltyDiscount: number;
  onRedeemPoints: (points: number) => void;
  onCancelRedeemPoints: () => void;
  appliedPromotions: PosAppliedPromotion[];
  promoDiscount: number;
  onUpdateQuantity: (cartKey: string, delta: number) => void;
  onSetQuantity: (cartKey: string, nextQty: number) => void;
  onSwitchUnit: (cartKey: string, nextUnitKey: string) => void;
  onRemoveItem: (cartKey: string) => void;
  manualDiscount: number;
  onChangeManualDiscount: (value: number) => void;
  subtotal: number;
  appliedCoupon: PosAppliedCoupon | null;
  couponDiscount: number;
  couponCodeInput: string;
  onChangeCouponCodeInput: (val: string) => void;
  couponValidating: boolean;
  couponError: string;
  onApplyCoupon: () => void;
  onRemoveCoupon: () => void;
  vatMode: VatMode;
  vatRate: number;
  taxBreakdownNet: number;
  taxAmount: number;
  totalDiscount: number;
  totalAmount: number;
  currencySymbol: string;
  onOpenPayment: (method: PosPaymentMethod) => void;
  className?: string;
}

const INVOICE_TYPES: Array<{ id: PosInvoiceType; label: string }> = [
  { id: "retail", label: "قطاعي" },
  { id: "wholesale", label: "جملة" },
  { id: "delivery", label: "توصيل" },
];

export function PosCartPanel({
  cart,
  productById,
  isRestoringSuspended,
  totalItemsCount,
  invoiceType,
  onChangeInvoiceType,
  onHoldInvoice,
  onRequestClearCart,
  customerId,
  customerName,
  customersList,
  onSelectCustomer,
  onQuickAddCustomer,
  deliveryAgents,
  deliveryDetails,
  onChangeDeliveryDetails,
  deliveryFee,
  onChangeItemPrice,
  onToggleLineWholesale,
  customerLoyalty,
  redeemedPoints,
  loyaltyDiscount,
  onRedeemPoints,
  onCancelRedeemPoints,
  appliedPromotions,
  promoDiscount,
  onUpdateQuantity,
  onSetQuantity,
  onSwitchUnit,
  onRemoveItem,
  manualDiscount,
  onChangeManualDiscount,
  subtotal,
  appliedCoupon,
  couponDiscount,
  couponCodeInput,
  onChangeCouponCodeInput,
  couponValidating,
  couponError,
  onApplyCoupon,
  onRemoveCoupon,
  vatMode,
  vatRate,
  taxBreakdownNet,
  taxAmount,
  totalDiscount,
  totalAmount,
  currencySymbol,
  onOpenPayment,
  className = "",
}: PosCartPanelProps) {
  return (
    <div
      data-tour="pos-cart-panel"
      className={`lg:col-span-6 flex flex-col min-h-0 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden ${className}`}
    >
      {/* Cart Header + Invoice Type Switcher */}
      <div className="p-2.5 sm:p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ShoppingCart className="w-4 h-4 text-[#0F4C3A] dark:text-[#22C55E] shrink-0" />
            <h3 className="font-bold text-xs text-slate-800 dark:text-slate-100 truncate">
              فاتورة المبيعات الحالية
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full bg-[#DCFCE7] dark:bg-[#0F4C3A]/40 text-[#0F4C3A] dark:text-emerald-200 font-bold text-[10px] shrink-0 ${
                isRestoringSuspended ? "animate-pulse motion-reduce:animate-none" : ""
              }`}
            >
              {isRestoringSuspended
                ? "جارٍ التحميل..."
                : `${formatArNumber(totalItemsCount)} وحدة`}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-tour="pos-hold-btn"
              onClick={onHoldInvoice}
              disabled={cart.length === 0}
              className="min-h-[36px] px-2.5 py-1 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 rounded-[8px] text-xs font-bold flex items-center gap-1 transition-colors disabled:opacity-40 cursor-pointer"
              title="تعليق الفاتورة (F9)"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>تعليق (F9)</span>
            </button>
            <button
              type="button"
              onClick={onRequestClearCart}
              disabled={cart.length === 0}
              className="min-h-[36px] px-2 py-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-[8px] text-xs font-bold flex items-center gap-1 transition-colors disabled:opacity-40 cursor-pointer"
              title="مسح السلة (F8)"
              aria-label="مسح السلة"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Invoice Type Segmented Switcher (قطاعي / جملة / توصيل) */}
        <div
          role="group"
          aria-label="نوع الفاتورة"
          className="grid grid-cols-3 gap-1 bg-slate-200/70 dark:bg-slate-800 p-1 rounded-[8px]"
        >
          {INVOICE_TYPES.map((t) => {
            const active = invoiceType === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeInvoiceType(t.id)}
                className={`min-h-[32px] py-1 rounded-[6px] text-[11px] font-bold transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                  active
                    ? "bg-[#0F4C3A] text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {t.id === "delivery" && <Truck className="w-3.5 h-3.5 shrink-0" />}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Customer Selection, Delivery Settings & Loyalty Points Bar */}
      <div className="p-2.5 bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 space-y-2">
        <PosCustomerPicker
          customerId={customerId}
          customerName={customerName}
          customersList={customersList}
          onSelectCustomer={onSelectCustomer}
          onQuickAddCustomer={onQuickAddCustomer}
        />

        {/* Delivery Settings Panel when invoiceType === 'delivery' */}
        {invoiceType === "delivery" && (
          <div className="rounded-[10px] bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/90 dark:border-sky-800/80 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sky-900 dark:text-sky-200 font-bold text-[11px]">
                <Truck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                <span>إعدادات التوصيل</span>
              </div>
              {deliveryFee > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-sky-600/15 dark:bg-sky-500/20 text-sky-800 dark:text-sky-200 text-[10px] font-mono font-bold">
                  الشحن: +{deliveryFee.toFixed(2)} {currencySymbol}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {/* Courier Selector */}
              <div className="space-y-0.5">
                <label className="text-[10px] font-bold text-sky-900/80 dark:text-sky-300 block">
                  مندوب التوصيل
                </label>
                <select
                  aria-label="اختيار مندوب التوصيل"
                  value={deliveryDetails.agentId ? String(deliveryDetails.agentId) : ""}
                  onChange={(e) =>
                    onChangeDeliveryDetails({
                      agentId: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-full min-h-[34px] bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-800 rounded-[7px] px-2 text-[11px] font-bold text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-sky-500 cursor-pointer"
                >
                  <option value="">تعيين لاحقاً / بدون مندوب</option>
                  {deliveryAgents.map((agent) => (
                    <option key={agent.id} value={String(agent.id)}>
                      {agent.name}
                      {agent.status === "available"
                        ? " (متاح)"
                        : agent.status === "on_delivery"
                          ? " (بالطريق)"
                          : ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* Delivery Shipping Fee */}
              <div className="space-y-0.5">
                <label className="text-[10px] font-bold text-sky-900/80 dark:text-sky-300 block">
                  سعر الشحن / رسوم التوصيل ({currencySymbol})
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="1"
                  aria-label="سعر الشحن"
                  value={deliveryDetails.fee > 0 ? deliveryDetails.fee : ""}
                  onChange={(e) => {
                    const parsed = Number.parseFloat(e.target.value);
                    onChangeDeliveryDetails({
                      fee: Number.isFinite(parsed) && parsed > 0 ? parsed : 0,
                    });
                  }}
                  placeholder="0.00"
                  className="w-full min-h-[34px] bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-800 rounded-[7px] px-2.5 text-xs font-mono font-black text-slate-900 dark:text-white text-left focus:outline-hidden focus:border-sky-500"
                />
              </div>

              {/* Delivery Phone */}
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-sky-600/70 dark:text-sky-400 absolute start-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  dir="ltr"
                  aria-label="رقم هاتف التوصيل"
                  value={deliveryDetails.phone}
                  onChange={(e) => onChangeDeliveryDetails({ phone: e.target.value })}
                  placeholder="رقم هاتف التواصل"
                  className="w-full min-h-[34px] bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-800 rounded-[7px] ps-7 pe-2 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-100 text-left focus:outline-hidden focus:border-sky-500"
                />
              </div>

              {/* Delivery Address */}
              <div className="relative">
                <MapPin className="w-3.5 h-3.5 text-sky-600/70 dark:text-sky-400 absolute start-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  aria-label="عنوان التوصيل"
                  value={deliveryDetails.address}
                  onChange={(e) => onChangeDeliveryDetails({ address: e.target.value })}
                  placeholder="عنوان التوصيل بالتفصيل..."
                  className="w-full min-h-[34px] bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-800 rounded-[7px] ps-7 pe-2 text-[11px] font-bold text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-sky-500"
                />
              </div>
            </div>
          </div>
        )}

        {/* Loyalty Points Status & Redeem Button */}
        {customerLoyalty && customerLoyalty.points > 0 && (
          <div className="flex items-center justify-between bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800 rounded-[8px] p-2 text-[11px]">
            <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-200">
              <Coins className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>
                نقاط الولاء: {formatArNumber(customerLoyalty.points)} نقطة ({customerLoyalty.discountValue}{" "}
                {currencySymbol})
              </span>
            </div>
            {redeemedPoints > 0 ? (
              <button
                type="button"
                onClick={onCancelRedeemPoints}
                className="text-rose-600 dark:text-rose-400 hover:text-rose-700 font-bold underline cursor-pointer"
              >
                إلغاء الخصم ({loyaltyDiscount} {currencySymbol})
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  onRedeemPoints(Math.min(customerLoyalty.points, Math.ceil(subtotal * 10)))
                }
                className="bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 rounded-[6px] font-bold transition-colors cursor-pointer text-[10px]"
              >
                استبدال النقاط
              </button>
            )}
          </div>
        )}

        {/* Applied Promotion Banner if active */}
        {appliedPromotions.length > 0 && (
          <div className="flex items-center gap-1.5 bg-blue-50 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800 text-blue-800 dark:text-blue-200 rounded-[8px] p-2 text-[11px] font-bold">
            <Tag className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>
              عروض ترويجية نشطة: وفرت {promoDiscount.toFixed(2)} {currencySymbol} تلقائياً
            </span>
          </div>
        )}
      </div>

      {/* Cart Items Table / List */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
        {isRestoringSuspended ? (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center text-slate-400">
            <RefreshCw className="w-8 h-8 animate-spin text-[#0F4C3A] dark:text-[#22C55E] mb-2" />
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              جاري استعادة الفاتورة المعلقة...
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              يتم تحميل الأصناف والعميل والكميات المحفوظة
            </p>
          </div>
        ) : cart.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center text-slate-400 dark:text-slate-500">
            <ShoppingCart className="w-12 h-12 stroke-1 text-slate-300 dark:text-slate-600 mb-2" />
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">السلة فارغة</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              امسح الباركود أو اضغط على الأصناف لإضافتها
            </p>
          </div>
        ) : (
          cart.map((item) => (
            <PosCartItemRow
              key={item.cart_key}
              item={item}
              liveUnits={item.product_id ? productById.get(item.product_id)?.units : undefined}
              invoiceType={invoiceType}
              currencySymbol={currencySymbol}
              onUpdateQuantity={onUpdateQuantity}
              onSetQuantity={onSetQuantity}
              onSwitchUnit={onSwitchUnit}
              onChangePrice={onChangeItemPrice}
              onToggleWholesale={onToggleLineWholesale}
              onRemove={onRemoveItem}
            />
          ))
        )}
      </div>

      {/* Cart Summary & Fast Checkout Box */}
      <div className="p-3 bg-slate-50 dark:bg-slate-900/95 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
        {/* Direct Invoice Discount & Coupon Code Input */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] px-2.5 min-h-[38px]">
            <Percent className="w-3.5 h-3.5 text-[#0F4C3A] dark:text-[#22C55E] shrink-0" />
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
              خصم ({currencySymbol}):
            </label>
            <input
              type="number"
              min={0}
              max={subtotal || undefined}
              step="0.5"
              value={manualDiscount > 0 ? manualDiscount : ""}
              onChange={(e) => {
                const raw = Number.parseFloat(e.target.value);
                onChangeManualDiscount(Number.isFinite(raw) && raw > 0 ? raw : 0);
              }}
              disabled={cart.length === 0}
              placeholder="0.00"
              className="flex-1 min-w-0 bg-transparent text-xs font-mono font-bold text-slate-800 dark:text-slate-100 focus:outline-hidden disabled:opacity-50 text-left"
            />
            {manualDiscount > 0 && (
              <button
                type="button"
                onClick={() => onChangeManualDiscount(0)}
                className="text-slate-400 hover:text-rose-600 p-0.5 rounded cursor-pointer"
                title="مسح الخصم المباشر"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {appliedCoupon ? (
            <div className="flex items-center justify-between bg-[#ECFDF5] dark:bg-[#0F4C3A]/30 border border-[#BBF7D0] dark:border-[#22C55E]/40 text-[#0F4C3A] dark:text-emerald-200 px-2.5 min-h-[38px] rounded-[8px] text-xs font-bold">
              <div className="flex items-center gap-1.5 truncate">
                <Ticket className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {appliedCoupon.code}: -{couponDiscount.toFixed(2)} {currencySymbol}
                </span>
              </div>
              <button
                type="button"
                onClick={onRemoveCoupon}
                className="text-slate-400 hover:text-rose-600 p-0.5 rounded cursor-pointer shrink-0"
                title="إزالة الكوبون"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex gap-1">
              <div className="relative flex-1">
                <Ticket className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="كود كوبون..."
                  value={couponCodeInput}
                  onChange={(e) => onChangeCouponCodeInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && couponCodeInput.trim()) {
                      e.preventDefault();
                      onApplyCoupon();
                    }
                  }}
                  className="w-full min-h-11 sm:min-h-[38px] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-[8px] ps-8 pe-2 py-1 text-base sm:text-xs font-mono font-bold uppercase text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-[#0F4C3A] dark:focus:border-[#22C55E]"
                />
              </div>
              <button
                type="button"
                onClick={onApplyCoupon}
                disabled={couponValidating || !couponCodeInput.trim() || cart.length === 0}
                className="min-h-11 sm:min-h-[38px] bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 disabled:opacity-50 text-white px-3 rounded-[8px] text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                {couponValidating ? "..." : "تطبيق"}
              </button>
            </div>
          )}
        </div>
        {couponError && (
          <p className="text-[10px] text-rose-600 dark:text-rose-400 font-bold">{couponError}</p>
        )}

        {/* Quick Pricing Summary */}
        <div className="space-y-1 text-xs">
          <div className="flex justify-between text-slate-500 dark:text-slate-400">
            <span>
              {vatMode === "inclusive"
                ? "صافي المبلغ قبل الضريبة:"
                : "المجموع قبل الضريبة والخصم:"}
            </span>
            <span className="font-bold text-slate-800 dark:text-slate-100 font-mono">
              {isRestoringSuspended
                ? "—"
                : `${(vatMode === "inclusive" ? taxBreakdownNet : subtotal).toFixed(2)} ${currencySymbol}`}
            </span>
          </div>
          {!isRestoringSuspended && totalDiscount > 0 && (
            <div className="flex justify-between text-[#16A34A] dark:text-[#4ADE80] font-bold">
              <span>إجمالي الخصومات والكوبونات:</span>
              <span className="font-mono">{`-${totalDiscount.toFixed(2)} ${currencySymbol}`}</span>
            </div>
          )}
          {!isRestoringSuspended && deliveryFee > 0 && (
            <div className="flex justify-between text-sky-700 dark:text-sky-300 font-bold">
              <span>رسوم التوصيل والشحن:</span>
              <span className="font-mono">{`+${deliveryFee.toFixed(2)} ${currencySymbol}`}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-500 dark:text-slate-400">
            <span>
              ضريبة القيمة المضافة ({vatRate}%
              {vatMode === "inclusive" ? " شامل" : " غير شامل"}):
            </span>
            <span className="font-bold text-slate-800 dark:text-slate-100 font-mono">
              {isRestoringSuspended ? "—" : `${taxAmount.toFixed(2)} ${currencySymbol}`}
            </span>
          </div>
          <div className="flex justify-between items-center mt-1 px-3 py-2.5 rounded-[8px] bg-[#0F4C3A] text-white">
            <span className="font-bold text-sm">المجموع الكلي</span>
            <span className="font-black text-2xl font-mono">
              {isRestoringSuspended ? "—" : `${totalAmount.toFixed(2)} ${currencySymbol}`}
            </span>
          </div>
        </div>

        {/* Fast Pay Action Buttons */}
        <div data-tour="pos-checkout-btn" className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onOpenPayment("cash")}
            disabled={cart.length === 0 || isRestoringSuspended}
            className="min-h-[48px] bg-[#0F4C3A] hover:bg-[#0A3A2C] disabled:opacity-50 text-white px-2 py-2.5 rounded-[8px] font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Banknote className="w-4 h-4 shrink-0" />
            <span>نقدي (F2)</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenPayment("card")}
            disabled={cart.length === 0 || isRestoringSuspended}
            className="min-h-[48px] bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-2 py-2.5 rounded-[8px] font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <CreditCard className="w-4 h-4 shrink-0" />
            <span>شبكة (F3)</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenPayment("split")}
            disabled={cart.length === 0 || isRestoringSuspended}
            className="col-span-2 sm:col-span-1 min-h-[48px] bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 disabled:opacity-50 text-white px-2 py-2.5 rounded-[8px] font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Layers className="w-4 h-4 shrink-0" />
            <span>مزدوج / آجل (F4)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
