"use client";

import { Wallet as WalletIcon, CreditCard, ArrowDownRight, ArrowUpRight, Gift, Coins, ChevronRight, Banknote, CheckCircle2 } from "lucide-react";
import { useState } from "react";

export default function WalletPage() {
  const [activeTab, setActiveTab] = useState("overview"); // overview, topup, points
  const [topupAmount, setTopupAmount] = useState(100);
  const [topupStep, setTopupStep] = useState(1); // 1: amount, 2: payment method, 3: success
  const [paymentMethod, setPaymentMethod] = useState("credit");

  const transactions = [
    { id: "TRX-001", type: "deposit", amount: "+50.00", date: "24 أكتوبر 2023", desc: "استرداد نقدي (مرتجع طلب #991)" },
    { id: "TRX-002", type: "purchase", amount: "-124.50", date: "20 أكتوبر 2023", desc: "دفع طلب #842" },
    { id: "TRX-003", type: "reward", amount: "+20.00", date: "15 سبتمبر 2023", desc: "مكافأة تسجيل صديق" },
  ];

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    setTopupStep(1);
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden min-h-[600px]">
      {/* Tabs Header */}
      <div className="border-b border-gray-100">
        <nav className="flex overflow-x-auto hide-scrollbar">
          <button 
            onClick={() => handleTabChange("overview")}
            className={`px-6 py-4 font-bold text-sm whitespace-nowrap transition-colors border-b-2 flex items-center gap-2 ${activeTab === "overview" ? "border-[#008e5c] text-[#008e5c]" : "border-transparent text-gray-500 hover:text-gray-900"}`}
          >
            <WalletIcon size={18} />
            نظرة عامة
          </button>
          <button 
            onClick={() => handleTabChange("topup")}
            className={`px-6 py-4 font-bold text-sm whitespace-nowrap transition-colors border-b-2 flex items-center gap-2 ${activeTab === "topup" ? "border-[#008e5c] text-[#008e5c]" : "border-transparent text-gray-500 hover:text-gray-900"}`}
          >
            <CreditCard size={18} />
            شحن المحفظة
          </button>
          <button 
            onClick={() => handleTabChange("points")}
            className={`px-6 py-4 font-bold text-sm whitespace-nowrap transition-colors border-b-2 flex items-center gap-2 ${activeTab === "points" ? "border-[#008e5c] text-[#008e5c]" : "border-transparent text-gray-500 hover:text-gray-900"}`}
          >
            <Coins size={18} />
            تحويل النقاط
          </button>
        </nav>
      </div>

      <div className="p-6 md:p-8">
        {/* ================= OVERVIEW TAB ================= */}
        {activeTab === "overview" && (
          <div className="animate-in fade-in slide-in-from-right-4 space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Wallet Balance Card */}
              <div className="bg-gradient-to-br from-[#008e5c] to-[#0e8c56] rounded-3xl p-8 text-white shadow-lg relative overflow-hidden">
                <div className="absolute top-0 right-0 -mr-8 -mt-8 w-32 h-32 rounded-full bg-white opacity-10"></div>
                <div className="absolute bottom-0 left-0 -ml-8 -mb-8 w-24 h-24 rounded-full bg-white opacity-10"></div>
                
                <div className="relative z-10 flex flex-col h-full justify-between">
                  <div className="flex items-center justify-between mb-8">
                    <span className="text-white/80 font-medium">رصيد المحفظة المتاح</span>
                    <WalletIcon size={24} className="text-white/80" />
                  </div>
                  <div>
                    <h2 className="text-4xl font-bold mb-2">150.00 <span className="text-xl font-normal opacity-80">ج.م</span></h2>
                    <p className="text-sm text-white/70">صالح للاستخدام في جميع مشترياتك القادمة</p>
                  </div>
                </div>
              </div>

              {/* Loyalty Points Card */}
              <div className="bg-gradient-to-br from-orange-400 to-orange-500 rounded-3xl p-8 text-white shadow-lg relative overflow-hidden">
                <div className="absolute top-0 right-0 -mr-8 -mt-8 w-32 h-32 rounded-full bg-white opacity-10"></div>
                
                <div className="relative z-10 flex flex-col h-full justify-between">
                  <div className="flex items-center justify-between mb-8">
                    <span className="text-white/80 font-medium">نقاط الولاء</span>
                    <Gift size={24} className="text-white/80" />
                  </div>
                  <div>
                    <h2 className="text-4xl font-bold mb-2">450 <span className="text-xl font-normal opacity-80">نقطة</span></h2>
                    <div className="w-full bg-white/20 rounded-full h-2 mb-2 mt-4">
                      <div className="bg-white h-2 rounded-full" style={{ width: "45%" }}></div>
                    </div>
                    <p className="text-sm text-white/70">اجمع 550 نقطة إضافية للوصول للمستوى الذهبي</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Transactions History */}
            <div>
              <h3 className="font-bold text-gray-900 text-lg mb-4">سجل العمليات</h3>
              <div className="border border-gray-100 rounded-2xl overflow-hidden divide-y divide-gray-100">
                {transactions.map((trx) => (
                  <div key={trx.id} className="p-4 sm:p-6 flex items-center justify-between hover:bg-gray-50 transition-colors">
                    <div className="flex items-center gap-4">
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${trx.type === 'purchase' ? 'bg-red-50 text-red-500' : 'bg-green-50 text-green-500'}`}>
                        {trx.type === 'purchase' ? <ArrowUpRight size={24} /> : <ArrowDownRight size={24} />}
                      </div>
                      <div>
                        <h4 className="font-bold text-gray-900 mb-1">{trx.desc}</h4>
                        <p className="text-sm text-gray-500">{trx.date}</p>
                      </div>
                    </div>
                    <div className={`font-bold text-lg ${trx.type === 'purchase' ? 'text-gray-900' : 'text-green-600'}`}>
                      {trx.amount} ج.م
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= TOP-UP TAB ================= */}
        {activeTab === "topup" && (
          <div className="animate-in fade-in slide-in-from-right-4 max-w-2xl mx-auto py-8">
            
            {/* Step 1: Amount */}
            {topupStep === 1 && (
              <div className="animate-in fade-in">
                <h2 className="text-2xl font-bold text-gray-900 mb-2 text-center">شحن رصيد المحفظة</h2>
                <p className="text-gray-500 text-center mb-8">اختر أو أدخل المبلغ الذي تود إضافته لمحفظتك لتسهيل مدفوعاتك القادمة.</p>

                <div className="grid grid-cols-3 gap-4 mb-6">
                  {[50, 100, 200].map((amount) => (
                    <button 
                      key={amount}
                      onClick={() => setTopupAmount(amount)}
                      className={`py-4 rounded-xl font-bold border-2 transition-colors text-lg ${topupAmount === amount ? "border-[#008e5c] bg-[#e8f5e9] text-[#008e5c]" : "border-gray-200 text-gray-700 hover:border-[#008e5c]"}`}
                    >
                      {amount} ج.م
                    </button>
                  ))}
                </div>

                <div className="mb-8">
                  <label className="block text-sm font-medium text-gray-700 mb-2">مبلغ مخصص</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none text-gray-500 font-bold">
                      ج.م
                    </div>
                    <input 
                      type="number" 
                      value={topupAmount}
                      onChange={(e) => setTopupAmount(Number(e.target.value))}
                      className="w-full pl-4 pr-16 py-4 text-xl font-bold bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#008e5c] focus:border-[#008e5c] outline-none transition-colors" 
                    />
                  </div>
                </div>

                <button 
                  onClick={() => setTopupStep(2)}
                  className="w-full bg-[#008e5c] text-white py-4 rounded-xl font-bold text-lg hover:bg-[#0e8c56] transition-colors flex items-center justify-center gap-2 shadow-sm"
                >
                  متابعة الدفع
                  <ChevronRight size={20} className="rotate-180" />
                </button>
              </div>
            )}

            {/* Step 2: Payment Method */}
            {topupStep === 2 && (
              <div className="animate-in fade-in slide-in-from-left-4">
                <div className="flex items-center mb-8 pb-4 border-b border-gray-100">
                  <button onClick={() => setTopupStep(1)} className="p-2 hover:bg-gray-100 rounded-full transition-colors ml-4">
                    <ChevronRight size={24} className="text-gray-600" />
                  </button>
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">طريقة الدفع</h2>
                    <p className="text-sm text-gray-500">المبلغ المراد شحنه: <span className="font-bold text-[#008e5c]">{topupAmount} ج.م</span></p>
                  </div>
                </div>

                <div className="space-y-4 mb-8">
                  <label className={`border-2 rounded-xl p-4 flex items-center gap-4 cursor-pointer transition-colors ${paymentMethod === 'credit' ? 'border-[#008e5c] bg-green-50/30' : 'border-gray-200 hover:border-gray-300'}`}>
                    <input type="radio" name="payment" checked={paymentMethod === 'credit'} onChange={() => setPaymentMethod('credit')} className="accent-[#008e5c]" />
                    <CreditCard className={paymentMethod === 'credit' ? 'text-[#008e5c]' : 'text-gray-400'} />
                    <div className="flex-1">
                      <h4 className="font-bold text-gray-900">بطاقة ائتمانية / مدى</h4>
                      <p className="text-xs text-gray-500">دفع آمن وموثوق</p>
                    </div>
                  </label>

                  <label className={`border-2 rounded-xl p-4 flex items-center gap-4 cursor-pointer transition-colors ${paymentMethod === 'applepay' ? 'border-[#008e5c] bg-green-50/30' : 'border-gray-200 hover:border-gray-300'}`}>
                    <input type="radio" name="payment" checked={paymentMethod === 'applepay'} onChange={() => setPaymentMethod('applepay')} className="accent-[#008e5c]" />
                    <div className={`font-bold text-xl ${paymentMethod === 'applepay' ? 'text-[#008e5c]' : 'text-gray-400'}`}></div>
                    <div className="flex-1">
                      <h4 className="font-bold text-gray-900">Apple Pay</h4>
                      <p className="text-xs text-gray-500">دفع سريع بضغطة زر</p>
                    </div>
                  </label>
                </div>

                <button 
                  onClick={() => setTopupStep(3)}
                  className="w-full bg-[#008e5c] text-white py-4 rounded-xl font-bold text-lg hover:bg-[#0e8c56] transition-colors flex items-center justify-center gap-2 shadow-sm"
                >
                  تأكيد ودفع {topupAmount} ج.م
                </button>
              </div>
            )}

            {/* Step 3: Success */}
            {topupStep === 3 && (
              <div className="animate-in zoom-in duration-300 flex flex-col items-center justify-center py-8 text-center">
                <div className="w-24 h-24 bg-green-50 text-[#008e5c] rounded-full flex items-center justify-center mb-6">
                  <CheckCircle2 size={48} />
                </div>
                <h2 className="text-3xl font-bold text-gray-900 mb-2">تم الشحن بنجاح!</h2>
                <p className="text-gray-500 mb-8">تم إضافة {topupAmount} ج.م إلى محفظتك. رصيدك الجديد هو {(150 + topupAmount).toFixed(2)} ج.م.</p>
                <button 
                  onClick={() => handleTabChange("overview")}
                  className="w-full bg-gray-900 text-white py-4 rounded-xl font-bold text-lg hover:bg-black transition-colors shadow-sm"
                >
                  العودة لنظرة عامة
                </button>
              </div>
            )}
          </div>
        )}

        {/* ================= POINTS TRANSFER TAB ================= */}
        {activeTab === "points" && (
          <div className="animate-in fade-in slide-in-from-right-4 max-w-2xl mx-auto py-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-2 text-center">استبدال نقاط الولاء</h2>
            <p className="text-gray-500 text-center mb-8">حول نقاطك إلى رصيد حقيقي يمكن استخدامه في المتجر.</p>

            <div className="bg-orange-50 border border-orange-100 rounded-2xl p-6 text-center mb-8">
              <Gift size={40} className="text-orange-500 mx-auto mb-4" />
              <h3 className="text-3xl font-bold text-gray-900 mb-1">450 نقطة</h3>
              <p className="text-orange-600 font-medium">رصيد النقاط المتاح</p>
            </div>

            <div className="flex items-center justify-between p-6 border-2 border-gray-100 rounded-2xl mb-8 relative">
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 bg-white border border-gray-200 rounded-full flex items-center justify-center text-gray-400 z-10">
                <ChevronRight size={20} className="rotate-180" />
              </div>
              
              <div className="flex-1 text-center pr-4">
                <label className="block text-sm font-medium text-gray-500 mb-2">النقاط المراد تحويلها</label>
                <input 
                  type="number" 
                  defaultValue={400}
                  className="w-full text-center text-3xl font-bold bg-transparent border-b-2 border-dashed border-gray-300 focus:border-[#008e5c] outline-none py-2" 
                />
              </div>
              
              <div className="flex-1 text-center pl-4 bg-gray-50 rounded-xl py-4 mx-4">
                <label className="block text-sm font-medium text-gray-500 mb-2">المقابل بالريال</label>
                <div className="text-3xl font-bold text-[#008e5c]">40.00</div>
              </div>
            </div>

            <button className="w-full bg-gray-900 text-white py-4 rounded-xl font-bold text-lg hover:bg-black transition-colors flex items-center justify-center gap-2 shadow-sm">
              تأكيد التحويل
              <Coins size={20} />
            </button>
            <p className="text-center text-xs text-gray-400 mt-4">معدل التحويل: كل 10 نقاط = 1 ريال سعودي</p>
          </div>
        )}
      </div>
    </div>
  );
}
