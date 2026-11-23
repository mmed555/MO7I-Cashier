export default function DiscountBanner() {
  return (
    <section className="my-16 grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* Banner 1 */}
      <div className="bg-[#008e5c] rounded-2xl p-8 flex items-center justify-between text-white relative overflow-hidden group cursor-pointer">
        <div className="z-10 w-2/3">
          <p className="text-yellow-300 text-sm font-bold mb-2">عروض خاصة</p>
          <h3 className="text-3xl font-bold mb-4">$5 خصم على طلبك الأول</h3>
          <p className="text-white/80 text-sm mb-6">احصل على خصم فوري عند تسجيل الدخول والتسوق</p>
          <button className="bg-white text-[#008e5c] px-6 py-2 rounded-full font-bold flex items-center gap-2 hover:bg-gray-100 transition-colors">
            تسوق الآن
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
          </button>
        </div>
        <div className="text-8xl z-10 group-hover:scale-110 transition-transform origin-center">
          🛒
        </div>
        {/* Decor */}
        <div className="absolute -right-20 -bottom-20 w-64 h-64 bg-white/10 rounded-full blur-3xl"></div>
      </div>

      {/* Banner 2 */}
      <div className="bg-[#0e8c56] rounded-2xl p-8 flex items-center justify-between text-white relative overflow-hidden group cursor-pointer">
        <div className="z-10 w-2/3">
          <p className="text-yellow-300 text-sm font-bold mb-2">توصيل مجاني</p>
          <h3 className="text-3xl font-bold mb-4">$5 خصم على طلبك الأول</h3>
          <p className="text-white/80 text-sm mb-6">اطلب بـ 100 ريال واحصل على توصيل مجاني</p>
          <button className="bg-white text-[#0e8c56] px-6 py-2 rounded-full font-bold flex items-center gap-2 hover:bg-gray-100 transition-colors">
            تسوق الآن
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
          </button>
        </div>
        <div className="text-8xl z-10 group-hover:scale-110 transition-transform origin-center">
          🛵
        </div>
        {/* Decor */}
        <div className="absolute -left-20 -top-20 w-64 h-64 bg-white/10 rounded-full blur-3xl"></div>
      </div>
    </section>
  );
}
