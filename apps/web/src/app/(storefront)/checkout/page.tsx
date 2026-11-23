"use client";

import Link from "next/link";
import { useState } from "react";
import { MapPin, CreditCard, Wallet, Banknote, CheckCircle2 } from "lucide-react";
import PageGuard from "../../../components/PageGuard";

export default function CheckoutPage() {
  const [step, setStep] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState("credit");

  const cartTotal = 154.50; // Dummy

  const handleNext = () => setStep(prev => Math.min(prev + 1, 3));
  const handlePrev = () => setStep(prev => Math.max(prev - 1, 1));

  if (step === 3) {
    return (
      <div className="bg-[#f9fafb] min-h-[80vh] flex items-center justify-center py-12 px-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-gray-100 p-8 text-center animate-in fade-in zoom-in duration-300">
          <div className="w-20 h-20 bg-green-50 text-[#008e5c] rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 size={40} />
          </div>
          <h2 className="text-3xl font-bold text-gray-900 mb-2">تم تأكيد طلبك!</h2>
          <p className="text-gray-500 mb-6">رقم الطلب الخاص بك هو #ORD-2023-992. سيتم تجهيز طلبك قريباً.</p>
          <div className="flex flex-col gap-3">
            <Link href="/account/orders" className="w-full bg-[#008e5c] text-white py-3 rounded-xl font-bold hover:bg-[#0e8c56] transition-colors">
              تتبع الطلب
            </Link>
            <Link href="/" className="w-full bg-gray-50 text-gray-700 py-3 rounded-xl font-bold hover:bg-gray-100 transition-colors">
              العودة للرئيسية
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <PageGuard pageKey="storefront_checkout">
    <div className="bg-[#f9fafb] min-h-screen pb-16">
      <div className="bg-white border-b border-gray-100 py-4 mb-8">
        <div className="container mx-auto px-4 flex items-center gap-2 text-sm text-gray-500">
          <Link href="/cart" className="hover:text-[#008e5c]">سلة المشتريات</Link>
          <span>/</span>
          <span className="text-gray-800 font-bold">إتمام الطلب</span>
        </div>
      </div>

      <div className="container mx-auto px-4 flex flex-col lg:flex-row gap-8">
        {/* Checkout Steps */}
        <div className="w-full lg:w-2/3">
          {/* Stepper */}
          <div className="flex items-center justify-between mb-8 px-4 relative">
            <div className="absolute top-1/2 left-0 right-0 h-1 bg-gray-200 -z-10 -translate-y-1/2 mx-8"></div>
            <div className="absolute top-1/2 left-0 right-0 h-1 bg-[#008e5c] -z-10 -translate-y-1/2 mx-8 transition-all duration-300" style={{ width: step === 1 ? '0%' : '50%' }}></div>
            
            <div className="flex flex-col items-center gap-2 bg-[#f9fafb]">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm transition-colors ${step >= 1 ? 'bg-[#008e5c] text-white' : 'bg-gray-200 text-gray-500'}`}>1</div>
              <span className={`text-sm font-bold ${step >= 1 ? 'text-[#008e5c]' : 'text-gray-500'}`}>التوصيل</span>
            </div>
            
            <div className="flex flex-col items-center gap-2 bg-[#f9fafb]">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm transition-colors ${step >= 2 ? 'bg-[#008e5c] text-white' : 'bg-gray-200 text-gray-500'}`}>2</div>
              <span className={`text-sm font-bold ${step >= 2 ? 'text-[#008e5c]' : 'text-gray-500'}`}>الدفع</span>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            {step === 1 && (
              <div className="animate-in fade-in slide-in-from-right-4">
                <h3 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                  <MapPin className="text-[#008e5c]" />
                  <span>معلومات التوصيل</span>
                </h3>

                <div className="space-y-4 mb-8">
                  {/* Dummy Address Option */}
                  <label className="border-2 border-[#008e5c] bg-green-50/30 rounded-xl p-4 flex gap-4 cursor-pointer">
                    <input type="radio" name="address" defaultChecked className="mt-1 accent-[#008e5c]" />
                    <div>
                      <h4 className="font-bold text-gray-900">المنزل</h4>
                      <p className="text-sm text-gray-600 mt-1">السعودية، الرياض، حي الياسمين، شارع أنس بن مالك</p>
                    </div>
                  </label>

                  <button className="w-full border-2 border-dashed border-gray-200 rounded-xl p-4 text-gray-500 hover:text-[#008e5c] hover:border-[#008e5c] font-bold flex items-center justify-center gap-2 transition-colors">
                    <MapPin size={18} />
                    إضافة عنوان جديد من الخريطة
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="animate-in fade-in slide-in-from-right-4">
                <h3 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                  <CreditCard className="text-[#008e5c]" />
                  <span>طريقة الدفع</span>
                </h3>

                <div className="space-y-4 mb-8">
                  <label className={`border-2 rounded-xl p-4 flex items-center gap-4 cursor-pointer transition-colors ${paymentMethod === 'credit' ? 'border-[#008e5c] bg-green-50/30' : 'border-gray-200 hover:border-gray-300'}`}>
                    <input type="radio" name="payment" checked={paymentMethod === 'credit'} onChange={() => setPaymentMethod('credit')} className="accent-[#008e5c]" />
                    <CreditCard className={paymentMethod === 'credit' ? 'text-[#008e5c]' : 'text-gray-400'} />
                    <div className="flex-1">
                      <h4 className="font-bold text-gray-900">بطاقة ائتمانية / مدى</h4>
                      <p className="text-xs text-gray-500">دفع آمن وموثوق</p>
                    </div>
                  </label>

                  <label className={`border-2 rounded-xl p-4 flex items-center gap-4 cursor-pointer transition-colors ${paymentMethod === 'cash' ? 'border-[#008e5c] bg-green-50/30' : 'border-gray-200 hover:border-gray-300'}`}>
                    <input type="radio" name="payment" checked={paymentMethod === 'cash'} onChange={() => setPaymentMethod('cash')} className="accent-[#008e5c]" />
                    <Banknote className={paymentMethod === 'cash' ? 'text-[#008e5c]' : 'text-gray-400'} />
                    <div className="flex-1">
                      <h4 className="font-bold text-gray-900">الدفع عند الاستلام</h4>
                      <p className="text-xs text-gray-500">ادفع نقداً عند استلام طلبك</p>
                    </div>
                  </label>

                  <label className={`border-2 rounded-xl p-4 flex items-center gap-4 cursor-pointer transition-colors ${paymentMethod === 'wallet' ? 'border-[#008e5c] bg-green-50/30' : 'border-gray-200 hover:border-gray-300'}`}>
                    <input type="radio" name="payment" checked={paymentMethod === 'wallet'} onChange={() => setPaymentMethod('wallet')} className="accent-[#008e5c]" />
                    <Wallet className={paymentMethod === 'wallet' ? 'text-[#008e5c]' : 'text-gray-400'} />
                    <div className="flex-1">
                      <h4 className="font-bold text-gray-900">المحفظة الإلكترونية</h4>
                      <p className="text-xs text-gray-500">الرصيد المتاح: 150.00 ج.م</p>
                    </div>
                  </label>
                </div>
              </div>
            )}

            <div className="flex justify-between border-t border-gray-100 pt-6 mt-6">
              {step > 1 ? (
                <button onClick={handlePrev} className="px-6 py-3 border border-gray-200 rounded-xl font-bold text-gray-600 hover:bg-gray-50 transition-colors">السابق</button>
              ) : <div></div>}
              <button onClick={handleNext} className="bg-[#008e5c] text-white px-8 py-3 rounded-xl font-bold hover:bg-[#0e8c56] transition-colors shadow-md">
                {step === 2 ? "تأكيد الطلب" : "متابعة"}
              </button>
            </div>
          </div>
        </div>

        {/* Order Summary Sidebar */}
        <div className="w-full lg:w-1/3">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sticky top-24">
            <h3 className="text-lg font-bold text-gray-900 mb-4 border-b border-gray-100 pb-4">ملخص الطلب</h3>
            
            <div className="flex flex-col gap-3 mb-6 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>المجموع الفرعي (3 منتجات):</span>
                <span className="font-bold text-gray-800">139.50 ج.م</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>رسوم التوصيل:</span>
                <span className="font-bold text-gray-800">15.00 ج.م</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>الضرائب (15%):</span>
                <span className="font-bold text-gray-800">مشمول</span>
              </div>
              <div className="border-t border-gray-100 pt-3 flex justify-between items-center mt-2">
                <span className="font-bold text-gray-900">الإجمالي الكلي:</span>
                <span className="text-2xl font-bold text-[#008e5c]">{cartTotal} ج.م</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    </PageGuard>
  );
}
