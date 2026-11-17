export default function PromoBanners() {
  const promos = [
    { title: "لحوم طازجة يومياً", bg: "bg-[#f4f1ea]", img: "🥩" },
    { title: "خضار طازج يومياً", bg: "bg-[#e8f5e9]", img: "🥦" },
    { title: "حليب طازج يومياً", bg: "bg-[#fce4ec]", img: "🥛" },
    { title: "فواكه طازجة يومياً", bg: "bg-[#fff8e1]", img: "🍇" },
  ];

  return (
    <section className="my-12">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {promos.map((promo, idx) => (
          <div key={idx} className={`${promo.bg} rounded-2xl p-6 flex items-center justify-between overflow-hidden relative group cursor-pointer`}>
            <div className="z-10 w-2/3">
              <h4 className="font-bold text-xl text-gray-900 leading-snug mb-4">{promo.title}</h4>
              <button className="bg-[#008e5c] text-white px-4 py-2 rounded-full text-sm font-medium flex items-center gap-2 hover:bg-[#0e8c56] transition-colors">
                تسوق الآن
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
              </button>
            </div>
            <div className="text-6xl z-10 group-hover:scale-110 transition-transform origin-bottom-left">
              {promo.img}
            </div>
            
            {/* Decorative background shape */}
            <div className="absolute top-0 right-0 w-32 h-full bg-white/20 rounded-l-full"></div>
          </div>
        ))}
      </div>
    </section>
  );
}
