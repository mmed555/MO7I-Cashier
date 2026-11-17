"use client";

import { Shield, Lock, Eye, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";
import PageGuard from "../../../components/PageGuard";

export default function PrivacyPolicyPage() {
  const policies = [
    {
      icon: <Eye size={32} />,
      title: "المعلومات التي نجمعها",
      color: "bg-blue-50 text-blue-500",
      items: [
        "المعلومات الشخصية: الاسم، البريد الإلكتروني، رقم الهاتف، وعنوان التوصيل.",
        "معلومات الدفع: نستخدم بوابات دفع آمنة ولا نقوم بتخزين تفاصيل بطاقتك الائتمانية على خوادمنا.",
        "معلومات التصفح: بيانات مثل عنوان الـ IP ونوع المتصفح لتحسين تجربة استخدامك."
      ]
    },
    {
      icon: <Shield size={32} />,
      title: "كيف نستخدم معلوماتك؟",
      color: "bg-green-50 text-[#008e5c]",
      items: [
        "معالجة وتوصيل طلباتك بنجاح وفي الوقت المحدد.",
        "تحسين جودة خدماتنا وتخصيص تجربة التسوق لتناسب اهتماماتك.",
        "إرسال تحديثات حول حالة الطلب والعروض الترويجية.",
        "الاستجابة لاستفساراتك ودعمك فنياً بشكل أسرع."
      ]
    },
    {
      icon: <Lock size={32} />,
      title: "أمن ومشاركة البيانات",
      color: "bg-orange-50 text-orange-500",
      items: [
        "نحن لا نبيع أو نؤجر معلوماتك الشخصية لأي أطراف خارجية إطلاقاً.",
        "قد نشارك بعض البيانات مع شركائنا (كشركات الشحن) لتنفيذ طلبك فقط.",
        "نتخذ كافة التدابير الأمنية (مثل التشفير بتقنية SSL) لحماية بياناتك من الاختراق.",
        "نراجع أنظمتنا الأمنية بشكل دوري لضمان بقاء معلوماتك في أمان تام."
      ]
    }
  ];

  return (
    <PageGuard pageKey="page_privacy">
    <div className="bg-[#f9fafb] min-h-screen">
      {/* Hero Header */}
      <div className="bg-gray-900 text-white py-20 relative overflow-hidden">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
        <div className="container mx-auto px-4 relative z-10 flex flex-col items-center text-center">
          <motion.div 
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 20 }}
            className="w-20 h-20 bg-white/10 rounded-full flex items-center justify-center mb-6 backdrop-blur-sm"
          >
            <Shield size={40} className="text-[#008e5c]" />
          </motion.div>
          <motion.h1 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-4xl md:text-5xl font-bold mb-4"
          >
            سياسة الخصوصية
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-gray-400 max-w-2xl text-lg"
          >
            في Marketpro، ندرك تماماً أهمية خصوصيتك ونلتزم بحماية بياناتك الشخصية بأعلى معايير الأمان العالمية.
          </motion.p>
        </div>
      </div>

      <div className="container mx-auto px-4 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {policies.map((policy, index) => (
            <motion.div 
              key={index} 
              initial={{ opacity: 0, y: 50 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.15 }}
              className="bg-white rounded-3xl p-8 shadow-sm border border-gray-100 hover:shadow-xl transition-shadow"
            >
              <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-6 ${policy.color}`}>
                {policy.icon}
              </div>
              <h2 className="text-2xl font-bold text-gray-900 mb-6">{policy.title}</h2>
              <ul className="space-y-4">
                {policy.items.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-gray-600">
                    <CheckCircle2 size={20} className="text-[#008e5c] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>

        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="mt-16 bg-blue-50 border border-blue-100 rounded-3xl p-8 md:p-12 text-center max-w-4xl mx-auto"
        >
          <h3 className="text-2xl font-bold text-blue-900 mb-4">هل لديك استفسار حول بياناتك؟</h3>
          <p className="text-blue-700 mb-8 text-lg">
            فريق الخصوصية لدينا جاهز دائماً للإجابة على أي استفسارات تتعلق بمعلوماتك الشخصية.
          </p>
          <button className="bg-blue-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-blue-700 transition-colors shadow-sm hover:shadow-md">
            تواصل مع فريق الخصوصية
          </button>
        </motion.div>
      </div>
    </div>
    </PageGuard>
  );
}
