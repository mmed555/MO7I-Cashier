"use client";

import Link from "next/link";
import { useState } from "react";
import { MapPin, CreditCard, Banknote, Building2, CheckCircle2, ShoppingBag, Loader2 } from "lucide-react";
import PageGuard from "@/components/PageGuard";
import { API_BASE } from "@/lib/api";
import { getStorefrontCartKey, useStorefront } from "@/components/storefront/StorefrontProvider";

type PublicPaymentMethod = "cod" | "card" | "bank_transfer";

export default function CheckoutPage() {
  const {
    cartItems,
    cartCount,
    cartSubtotal,
    cartTax,
    cartTotal,
    formatPrice,
    clearCart,
    recordCustomerOrder,
    customer,
    tenantSlug,
    customDomain,
    store,
    storeHref,
    storageReady,
  } = useStorefront();

  const [step, setStep] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<PublicPaymentMethod>("cod");
  const [draftCustomerName, setCustomerName] = useState<string | null>(null);
  const [draftCustomerPhone, setCustomerPhone] = useState<string | null>(null);
  const [draftCustomerAddress, setCustomerAddress] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedInvoiceNo, setConfirmedInvoiceNo] = useState<string | null>(null);

  const defaultAddr = customer
    ? customer.addresses.find((a) => a.isDefault) || customer.addresses[0]
    : undefined;
  const defaultAddressText = defaultAddr
    ? [defaultAddr.city, defaultAddr.details].filter(Boolean).join("، ")
    : "";

  const customerName = draftCustomerName ?? customer?.name ?? "";
  const customerPhone = draftCustomerPhone ?? customer?.phone ?? "";
  const customerAddress = draftCustomerAddress ?? defaultAddressText;

  const handleContinueToPayment = () => {
    setErrorMsg(null);
    if (!customerName.trim()) {
      setErrorMsg("يرجى إدخال الاسم الكامل للمستلم.");
      return;
    }
    if (!customerPhone.trim()) {
      setErrorMsg("يرجى إدخال رقم الجوال للتواصل.");
      return;
    }
    if (!customerAddress.trim()) {
      setErrorMsg("يرجى إدخال عنوان التوصيل.");
      return;
    }
    setStep(2);
  };

  const handleSubmitOrder = async () => {
    if (cartItems.length === 0) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const query = tenantSlug ? `?tenant=${encodeURIComponent(tenantSlug)}` : "";
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Accept: "application/json",
      };
      if (tenantSlug) headers["X-Tenant-Slug"] = tenantSlug;
      if (customDomain) headers["X-Tenant-Custom-Domain"] = customDomain;

      const res = await fetch(`${API_BASE}/public/storefront/orders${query}`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim(),
          customer_address: customerAddress.trim(),
          payment_method: paymentMethod,
          notes: notes.trim() || undefined,
          items: cartItems.map((item) => ({
            product_id: item.productId,
            product_unit_id: item.productUnitId ?? undefined,
            unit_name: item.unit,
            quantity: item.qty,
          })),
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.message || "تعذر إتمام الطلب، يرجى التحقق من البيانات والمحاولة مجدداً.");
      }

      const invoiceNo = payload?.data?.invoice_no || `ORD-${Date.now()}`;
      const paymentLabel =
        paymentMethod === "cod"
          ? "الدفع عند الاستلام"
          : paymentMethod === "card"
            ? "بطاقة ائتمانية / مدى"
            : "تحويل بنكي";

      recordCustomerOrder({
        id: invoiceNo,
        date: new Date().toLocaleDateString("ar-EG", {
          year: "numeric",
          month: "long",
          day: "numeric",
        }),
        status: "قيد التجهيز",
        paymentMethod: paymentLabel,
        shippingAddress: customerAddress.trim(),
        subtotal: cartSubtotal,
        tax: cartTax.tax,
        total: Number(payload?.data?.total_net ?? cartTotal),
        items: cartItems.map((item) => ({
          id: item.productId,
          name: item.name,
          price: item.price,
          qty: item.qty,
          unit: item.unit,
          image_url: item.image_url,
        })),
      });

      clearCart();
      setConfirmedInvoiceNo(invoiceNo);
      setStep(3);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء إرسال الطلب."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 3 && confirmedInvoiceNo) {
    return (
      <PageGuard pageKey="storefront_checkout">
        <div className="bg-[#f9fafb] min-h-[80vh] flex items-center justify-center py-12 px-4">
          <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-gray-100 p-8 text-center">
            <div className="w-20 h-20 bg-green-50 text-[#0F4C3A] rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 size={40} />
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-2">
              تم تأكيد طلبك بنجاح!
            </h2>
            <p className="text-gray-600 text-sm mb-6">
              رقم الطلب الخاص بك هو{" "}
              <span dir="ltr" className="font-black text-[#0F4C3A]">
                #{confirmedInvoiceNo}
              </span>
              . سيتم تجهيز طلبك والتواصل معك قريباً.
            </p>
            <div className="flex flex-col gap-3">
              <Link
                href={storeHref("/account/orders")}
                className="w-full bg-[#0F4C3A] text-white py-3 rounded-xl font-bold hover:bg-[#0D3F31] transition-colors"
              >
                متابعة الطلبات
              </Link>
              <Link
                href={storeHref("/")}
                className="w-full bg-gray-50 text-gray-700 py-3 rounded-xl font-bold hover:bg-gray-100 transition-colors"
              >
                العودة للرئيسية
              </Link>
            </div>
          </div>
        </div>
      </PageGuard>
    );
  }

  if (!storageReady) {
    return (
      <PageGuard pageKey="storefront_checkout">
        <div className="bg-[#f9fafb] min-h-[70vh] flex items-center justify-center py-12 px-4">
          <div className="max-w-md w-full bg-white rounded-3xl border border-gray-100 p-10 text-center shadow-sm">
            <Loader2 className="mx-auto text-[#0F4C3A] animate-spin mb-4" size={38} />
            <p className="text-sm font-bold text-gray-600">جاري تحميل بيانات الطلب...</p>
          </div>
        </div>
      </PageGuard>
    );
  }

  if (cartItems.length === 0) {
    return (
      <PageGuard pageKey="storefront_checkout">
        <div className="bg-[#f9fafb] min-h-[70vh] flex items-center justify-center py-12 px-4">
          <div className="max-w-md w-full bg-white rounded-3xl border border-gray-100 p-10 text-center shadow-sm">
            <ShoppingBag className="mx-auto text-gray-300 mb-4" size={44} />
            <h2 className="text-xl font-bold text-gray-900 mb-2">السلة فارغة</h2>
            <p className="text-sm text-gray-500 mb-6">
              أضف منتجات إلى سلة المشتريات أولاً لإتمام الطلب.
            </p>
            <Link
              href={storeHref("/shop")}
              className="inline-block bg-[#0F4C3A] text-white px-7 py-3 rounded-xl font-bold text-sm hover:bg-[#0D3F31] transition-colors"
            >
              تصفح المنتجات
            </Link>
          </div>
        </div>
      </PageGuard>
    );
  }

  return (
    <PageGuard pageKey="storefront_checkout">
      <div className="bg-[#f9fafb] min-h-screen pb-16">
        <div className="bg-white border-b border-gray-100 py-4 mb-8">
          <div className="container mx-auto px-4 flex items-center gap-2 text-sm text-gray-500">
            <Link href={storeHref("/cart")} className="hover:text-[#0F4C3A]">
              سلة المشتريات
            </Link>
            <span>/</span>
            <span className="text-gray-800 font-bold">إتمام الطلب</span>
          </div>
        </div>

        <div className="container mx-auto px-4 flex flex-col lg:flex-row gap-8">
          <div className="w-full lg:w-2/3">
            {/* Stepper */}
            <div className="flex items-start justify-between mb-6 sm:mb-8 px-4 relative z-0">
              <div className="absolute top-5 left-12 right-12 h-0.5 bg-gray-200 z-0" />
              <div className="relative z-10 flex flex-col items-center gap-2 bg-[#f9fafb] px-2">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm ${
                    step >= 1 ? "bg-[#0F4C3A] text-white" : "bg-gray-200 text-gray-500"
                  }`}
                >
                  1
                </div>
                <span className="text-xs sm:text-sm font-bold text-[#0F4C3A]">بيانات التوصيل</span>
              </div>
              <div className="relative z-10 flex flex-col items-center gap-2 bg-[#f9fafb] px-2">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm ${
                    step >= 2 ? "bg-[#0F4C3A] text-white" : "bg-gray-200 text-gray-500"
                  }`}
                >
                  2
                </div>
                <span
                  className={`text-xs sm:text-sm font-bold ${
                    step >= 2 ? "text-[#0F4C3A]" : "text-gray-500"
                  }`}
                >
                  طريقة الدفع
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 sm:p-6">
              {errorMsg && (
                <div className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-bold text-red-700">
                  {errorMsg}
                </div>
              )}

              {step === 1 && (
                <div>
                  <h3 className="text-lg sm:text-xl font-bold text-gray-900 mb-5 sm:mb-6 flex items-center gap-2">
                    <MapPin className="text-[#0F4C3A] shrink-0" />
                    <span>معلومات المستلم والتوصيل</span>
                  </h3>

                  {customer && customer.addresses.length > 0 && (
                    <div className="space-y-2 mb-6">
                      <p className="text-xs font-bold text-gray-500">اختر من عناوينك المحفوظة:</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {customer.addresses.map((addr) => {
                          const full = [addr.city, addr.details].filter(Boolean).join("، ");
                          return (
                            <button
                              type="button"
                              key={addr.id}
                              onClick={() => {
                                setCustomerAddress(full);
                                if (addr.phone) setCustomerPhone(addr.phone);
                              }}
                              className={`text-right p-3 rounded-xl border text-sm transition-colors ${
                                customerAddress === full
                                  ? "border-[#0F4C3A] bg-emerald-50/40"
                                  : "border-gray-200 hover:border-gray-300"
                              }`}
                            >
                              <div className="font-bold text-gray-900">{addr.label}</div>
                              <div className="text-xs text-gray-600 mt-1 line-clamp-2">{full}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">
                          الاسم الكامل *
                        </label>
                        <input
                          type="text"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="أدخل اسمك الكامل"
                          className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-base sm:text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">
                          رقم الجوال *
                        </label>
                        <input
                          type="tel"
                          inputMode="tel"
                          dir="ltr"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="05xxxxxxxx"
                          className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-base sm:text-sm text-left"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        عنوان التوصيل بالتفصيل *
                      </label>
                      <textarea
                        rows={3}
                        value={customerAddress}
                        onChange={(e) => setCustomerAddress(e.target.value)}
                        placeholder="المدينة، الحي، الشارع، رقم المبنى..."
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-base sm:text-sm resize-none"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        ملاحظات إضافية (اختياري)
                      </label>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="أي تعليمات خاصة للتوصيل أو التجهيز..."
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#0F4C3A] text-base sm:text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div>
                  <h3 className="text-lg sm:text-xl font-bold text-gray-900 mb-5 sm:mb-6 flex items-center gap-2">
                    <CreditCard className="text-[#0F4C3A] shrink-0" />
                    <span>اختر طريقة الدفع</span>
                  </h3>

                  <div className="space-y-4">
                    <label
                      className={`border-2 rounded-xl p-4 flex items-center gap-4 cursor-pointer transition-colors ${
                        paymentMethod === "cod"
                          ? "border-[#0F4C3A] bg-green-50/30"
                          : "border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="payment"
                        checked={paymentMethod === "cod"}
                        onChange={() => setPaymentMethod("cod")}
                        className="accent-[#0F4C3A]"
                      />
                      <Banknote className={`shrink-0 ${paymentMethod === "cod" ? "text-[#0F4C3A]" : "text-gray-400"}`} />
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-gray-900">الدفع عند الاستلام</h4>
                        <p className="text-xs text-gray-500">ادفع نقداً أو بالبطاقة عند استلام الطلب</p>
                      </div>
                    </label>

                    <label
                      className={`border-2 rounded-xl p-4 flex items-center gap-4 cursor-pointer transition-colors ${
                        paymentMethod === "card"
                          ? "border-[#0F4C3A] bg-green-50/30"
                          : "border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="payment"
                        checked={paymentMethod === "card"}
                        onChange={() => setPaymentMethod("card")}
                        className="accent-[#0F4C3A]"
                      />
                      <CreditCard className={`shrink-0 ${paymentMethod === "card" ? "text-[#0F4C3A]" : "text-gray-400"}`} />
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-gray-900">بطاقة ائتمانية / مدى</h4>
                        <p className="text-xs text-gray-500">تسوية إلكترونية عند تأكيد المتجر</p>
                      </div>
                    </label>

                    <label
                      className={`border-2 rounded-xl p-4 flex items-center gap-4 cursor-pointer transition-colors ${
                        paymentMethod === "bank_transfer"
                          ? "border-[#0F4C3A] bg-green-50/30"
                          : "border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="payment"
                        checked={paymentMethod === "bank_transfer"}
                        onChange={() => setPaymentMethod("bank_transfer")}
                        className="accent-[#0F4C3A]"
                      />
                      <Building2
                        className={`shrink-0 ${paymentMethod === "bank_transfer" ? "text-[#0F4C3A]" : "text-gray-400"}`}
                      />
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-gray-900">تحويل بنكي</h4>
                        <p className="text-xs text-gray-500">تأكيد الطلب عبر التحويل المباشر لحساب المتجر</p>
                      </div>
                    </label>
                  </div>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-3 border-t border-gray-100 pt-6 mt-6">
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="w-full sm:w-auto px-6 py-3 border border-gray-200 rounded-xl font-bold text-gray-600 hover:bg-gray-50 transition-colors"
                  >
                    السابق
                  </button>
                ) : (
                  <div className="hidden sm:block" />
                )}

                {step === 1 ? (
                  <button
                    type="button"
                    onClick={handleContinueToPayment}
                    className="w-full sm:w-auto bg-[#0F4C3A] text-white px-8 py-3.5 sm:py-3 rounded-xl font-bold hover:bg-[#0D3F31] transition-colors shadow-sm"
                  >
                    متابعة للدفع
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSubmitOrder}
                    className="w-full sm:w-auto bg-[#0F4C3A] text-white px-8 py-3.5 sm:py-3 rounded-xl font-bold hover:bg-[#0D3F31] disabled:opacity-60 transition-colors shadow-sm"
                  >
                    {submitting ? "جاري تأكيد الطلب..." : "تأكيد وإرسال الطلب"}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Order Summary Sidebar */}
          <div className="w-full lg:w-1/3">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sticky top-24">
              <h3 className="text-lg font-bold text-gray-900 mb-4 border-b border-gray-100 pb-4">
                ملخص الطلب ({cartCount})
              </h3>

              <div className="space-y-3 mb-5 max-h-56 overflow-y-auto">
                {cartItems.map((item) => (
                  <div
                    key={getStorefrontCartKey(item)}
                    className="flex justify-between text-xs sm:text-sm gap-2"
                  >
                    <span className="text-gray-700 truncate">
                      {item.name} ({item.unit}) × {item.qty}
                    </span>
                    <span className="font-bold text-gray-900 shrink-0">
                      {formatPrice(item.price * item.qty)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-3 text-sm border-t border-gray-100 pt-4">
                <div className="flex justify-between text-gray-600">
                  <span>المجموع الفرعي:</span>
                  <span className="font-bold text-gray-800">{formatPrice(cartSubtotal)}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>
                    {`الضريبة (${store?.vat_rate ?? 15}% ${store?.vat_mode === "exclusive" ? "مضافة" : "مشمولة"}):`}
                  </span>
                  <span className="font-bold text-gray-800">{formatPrice(cartTax.tax)}</span>
                </div>
                <div className="border-t border-gray-100 pt-3 flex justify-between items-center mt-1">
                  <span className="font-bold text-gray-900">الإجمالي الكلي:</span>
                  <span className="text-2xl font-black text-[#0F4C3A]">
                    {formatPrice(cartTotal)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PageGuard>
  );
}
