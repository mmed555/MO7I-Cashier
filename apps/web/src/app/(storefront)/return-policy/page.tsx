"use client";

import { Undo2, Clock, AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { motion } from "framer-motion";
import PageGuard from "../../../components/PageGuard";

export default function ReturnPolicyPage() {
  const policies = [
    {
      icon: <Clock size={32} />,
      title: "مدة الإرجاع المسموحة",
      color: "bg-blue-50 text-blue-500",
      desc: "يحق لك إرجاع المنتجات غير القابلة للتلف خلال 3 أيام من تاريخ الاستلام، بشرط أن تكون في حالتها الأصلية وغلافها سليم."
    },
    {
      icon: <AlertTriangle size={32} />,
      title: "المنتجات الطازجة",
      color: "bg-orange-50 text-orange-500",
      desc: "لضمان الجودة والصحة العامة، الخضروات والفواكه واللحوم والمخبوزات لا يمكن إرجاعها إلا في حال وصولها تالفة أو غير مطابقة للطلب."
    },
    {
      icon: <ShieldAlert size={32} />,
      title: "الحالات التي لا يقبل فيها الإرجاع",
      color: "bg-red-50 text-red-500",
      desc: "لا يمكن إرجاع المنتجات إذا تم فتح العبوة، أو تم تخزينها بشكل خاطئ من قبل العميل، أو المنتجات التي تقترب من تاريخ انتهاء صلاحيتها."
    },
    {
      icon: <CheckCircle2 size={32} />,
      title: "استرداد الأموال",
      color: "bg-green-50 text-[#0F4C3A]",
      desc: "بعد استلام المنتج المرتجع وفحصه، يتم إرجاع المبلغ إلى المحفظة الخاصة بك في المتجر فوراً، أو للبطاقة الائتمانية خلال 5-14 يوم عمل."
    }
  ];

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.15 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 30 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.5 } }
  };

  return (
    <PageGuard pageKey="page_return_policy">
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
            <Undo2 size={40} className="text-[#0F4C3A]" />
          </motion.div>
          <motion.h1 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-4xl md:text-5xl font-bold mb-4"
          >
            سياسة الإرجاع والاستبدال
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-gray-400 max-w-2xl text-lg"
          >
            نحرص في Marketpro على تقديم أفضل المنتجات، ونسعى لضمان رضاك التام من خلال سياسة إرجاع مرنة وعادلة.
          </motion.p>
        </div>
      </div>

      <div className="container mx-auto px-4 py-16">
        <motion.div 
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto"
        >
          {policies.map((policy, index) => (
            <motion.div 
              key={index} 
              variants={itemVariants}
              className="bg-white rounded-3xl p-8 shadow-sm border border-gray-100 hover:shadow-xl transition-all duration-300 group"
            >
              <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-6 transition-transform group-hover:scale-110 duration-300 ${policy.color}`}>
                {policy.icon}
              </div>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">{policy.title}</h2>
              <p className="text-gray-600 leading-relaxed text-lg">
                {policy.desc}
              </p>
            </motion.div>
          ))}
        </motion.div>

        {/* Action Section */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="mt-16 bg-red-50 border border-red-100 rounded-3xl p-8 md:p-12 text-center max-w-4xl mx-auto"
        >
          <h3 className="text-2xl font-bold text-red-900 mb-4">هل واجهت مشكلة في طلبك؟</h3>
          <p className="text-red-700 mb-8 text-lg">
            إذا وصلك منتج تالف أو غير مطابق لطلبك، يرجى التواصل معنا فوراً وسنقوم بتعويضك مباشرة.
          </p>
          <button className="bg-red-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-red-700 transition-colors shadow-sm hover:shadow-md">
            تقديم طلب إرجاع
          </button>
        </motion.div>
      </div>
    </div>
    </PageGuard>
  );
}
