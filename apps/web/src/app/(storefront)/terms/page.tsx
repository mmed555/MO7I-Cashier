"use client";

import { FileText, UserCheck, CreditCard, RefreshCcw, Copyright } from "lucide-react";
import { motion } from "framer-motion";
import PageGuard from "../../../components/PageGuard";

export default function TermsPage() {
  const terms = [
    {
      icon: <UserCheck size={28} />,
      title: "الحساب والتسجيل",
      desc: "يجب أن تكون معلومات التسجيل دقيقة ومحدثة. أنت مسؤول عن الحفاظ على سرية بيانات حسابك وكلمة المرور. نحتفظ بالحق في إنهاء الحسابات المخالفة."
    },
    {
      icon: <CreditCard size={28} />,
      title: "الطلبات والأسعار",
      desc: "جميع الأسعار قابلة للتغيير. نحتفظ بالحق في إلغاء أي طلب لعدم التوفر أو أخطاء التسعير. قد تختلف أوزان المنتجات الطازجة قليلاً، ويحسب السعر الفعلي."
    },
    {
      icon: <RefreshCcw size={28} />,
      title: "التوصيل والإرجاع",
      desc: "يمكن إرجاع المنتجات غير القابلة للتلف خلال 3 أيام. المنتجات الطازجة (خضار، لحوم) لا تُسترجع إلا في حال وجود عيب مصنعي أو تلف واضح عند الاستلام."
    },
    {
      icon: <Copyright size={28} />,
      title: "حقوق الملكية الفكرية",
      desc: "جميع المحتويات على المنصة (نصوص، رسومات، شعارات، صور، كود) هي ملكية حصرية لـ Marketpro ومحمية بموجب قوانين حقوق النشر محلياً ودولياً."
    }
  ];

  return (
    <PageGuard pageKey="page_terms">
    <div className="bg-[#f9fafb] min-h-screen">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 py-16">
        <div className="container mx-auto px-4 text-center">
          <motion.div 
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 20 }}
            className="inline-flex items-center justify-center p-4 bg-orange-50 text-orange-500 rounded-full mb-6"
          >
            <FileText size={40} />
          </motion.div>
          <motion.h1 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-4xl md:text-5xl font-bold text-gray-900 mb-6"
          >
            الشروط والأحكام
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-gray-500 max-w-3xl mx-auto text-lg leading-relaxed"
          >
            مرحباً بك في Marketpro. باستخدامك لمنصتنا، فإنك توافق على الالتزام بكافة الشروط والأحكام. نرجو منك قراءتها بعناية لضمان تجربة تسوق آمنة وسليمة.
          </motion.p>
        </div>
      </div>

      {/* Grid Content */}
      <div className="container mx-auto px-4 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {terms.map((term, index) => (
            <motion.div 
              key={index} 
              initial={{ opacity: 0, y: 50 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="bg-white p-8 md:p-10 rounded-3xl border border-gray-100 shadow-sm hover:shadow-lg transition-all duration-300 group"
            >
              <div className="flex items-center gap-6 mb-6">
                <div className="w-16 h-16 bg-gray-50 rounded-2xl flex items-center justify-center text-gray-700 group-hover:bg-[#0F4C3A] group-hover:text-white transition-colors duration-300">
                  {term.icon}
                </div>
                <h2 className="text-2xl font-bold text-gray-900">{term.title}</h2>
              </div>
              <p className="text-gray-600 text-lg leading-relaxed">
                {term.desc}
              </p>
            </motion.div>
          ))}
        </div>

        {/* Footer Note */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="mt-16 bg-[#0F4C3A] text-white rounded-3xl p-10 flex flex-col md:flex-row items-center justify-between gap-8 shadow-lg"
        >
          <div>
            <h3 className="text-2xl font-bold mb-2">موافقتك تعني الكثير</h3>
            <p className="text-white/80">استمرارك في تصفح المتجر وإجراء الطلبات يعُد موافقة صريحة على هذه الشروط.</p>
          </div>
          <button className="bg-white text-[#0F4C3A] px-8 py-4 rounded-xl font-bold hover:bg-gray-50 transition-colors whitespace-nowrap">
            العودة للمتجر
          </button>
        </motion.div>
      </div>
    </div>
    </PageGuard>
  );
}
