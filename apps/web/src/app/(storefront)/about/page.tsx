"use client";

import { Target, Leaf, Heart, Truck, ShieldCheck, Clock } from "lucide-react";
import { motion } from "framer-motion";
import PageGuard from "../../../components/PageGuard";

export default function AboutPage() {
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.2 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 30 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.6 } }
  };

  return (
    <PageGuard pageKey="storefront_about">
    <div className="bg-[#f9fafb] min-h-screen">
      {/* Hero Section */}
      <div className="relative bg-[#008e5c] text-white py-24 overflow-hidden">
        {/* Abstract Background Shapes */}
        <div className="absolute top-0 right-0 -mr-20 -mt-20 w-72 h-72 rounded-full bg-white opacity-5 blur-3xl"></div>
        <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-96 h-96 rounded-full bg-[#0e8c56] opacity-50 blur-3xl"></div>
        
        <div className="container mx-auto px-4 relative z-10 text-center">
          <motion.h1 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-5xl font-bold mb-6"
          >
            من نحن
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-xl text-white/80 max-w-2xl mx-auto leading-relaxed"
          >
            منصتكم الأولى والموثوقة للتسوق الإلكتروني وتلبية احتياجاتكم اليومية من البقالة والمنتجات الطازجة، حيث تلتقي الجودة بالسرعة.
          </motion.p>
        </div>
      </div>

      <div className="container mx-auto px-4 py-16">
        
        {/* Story & Vision */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-16">
          <motion.div 
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="bg-white rounded-3xl p-10 shadow-sm border border-gray-100 hover:shadow-md transition-shadow relative overflow-hidden group"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-orange-50 rounded-bl-full -z-0 transition-transform group-hover:scale-110"></div>
            <Heart size={40} className="text-orange-500 mb-6 relative z-10" />
            <h2 className="text-3xl font-bold text-gray-900 mb-4 relative z-10">قصتنا</h2>
            <p className="text-gray-600 leading-relaxed text-lg relative z-10">
              بدأت رحلتنا من شغف بسيط: تقديم تجربة تسوق سهلة ومريحة تغنيكم عن الزحام وعناء التسوق التقليدي، مع ضمان أعلى معايير الجودة والنظافة. نحن نؤمن بأن وقتك ثمين، لذا نضع التكنولوجيا في خدمتك لنوفر لك كل ما تحتاجه بضغطة زر.
            </p>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="bg-white rounded-3xl p-10 shadow-sm border border-gray-100 hover:shadow-md transition-shadow relative overflow-hidden group"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-green-50 rounded-bl-full -z-0 transition-transform group-hover:scale-110"></div>
            <Target size={40} className="text-[#008e5c] mb-6 relative z-10" />
            <h2 className="text-3xl font-bold text-gray-900 mb-4 relative z-10">رؤيتنا</h2>
            <p className="text-gray-600 leading-relaxed text-lg relative z-10">
              نطمح لأن نكون المتجر الإلكتروني الرائد في تقديم المنتجات الطازجة والاستهلاكية، والوجهة الأولى التي يعتمد عليها ملايين المستخدمين لتلبية احتياجاتهم بكل سهولة وسرعة، مع الالتزام التام بالاستدامة ودعم المزارع المحلية.
            </p>
          </motion.div>
        </div>

        {/* Features Grid */}
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="mb-8 text-center"
        >
          <h2 className="text-3xl font-bold text-gray-900 mb-2">لماذا تختار Marketpro؟</h2>
          <p className="text-gray-500">نقدم لك تجربة تسوق لا تُنسى من خلال معاييرنا الصارمة.</p>
        </motion.div>

        <motion.div 
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6"
        >
          {[
            { icon: <Leaf size={32} />, title: "جودة لا تُضاهى", desc: "ننتقي منتجاتنا بعناية فائقة من أفضل المزارع لنضمن لك الطزاجة والمذاق الرائع.", color: "bg-green-50 text-[#008e5c]" },
            { icon: <Truck size={32} />, title: "توصيل مبرد وسريع", desc: "أسطولنا مجهز بأحدث تقنيات التبريد ليصلك طلبك في أسرع وقت وبأفضل حالة.", color: "bg-blue-50 text-blue-500" },
            { icon: <ShieldCheck size={32} />, title: "أسعار تنافسية", desc: "نقدم لك أفضل المنتجات بأسعار مدروسة تناسب ميزانيتك مع عروض يومية.", color: "bg-orange-50 text-orange-500" },
            { icon: <Clock size={32} />, title: "دعم على مدار الساعة", desc: "فريق خدمة العملاء جاهز للرد على استفساراتك وحل مشكلاتك في أي وقت.", color: "bg-purple-50 text-purple-500" },
          ].map((feature, idx) => (
            <motion.div key={idx} variants={itemVariants} className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 text-center hover:-translate-y-2 transition-transform duration-300">
              <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6 ${feature.color}`}>
                {feature.icon}
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">{feature.title}</h3>
              <p className="text-gray-500">{feature.desc}</p>
            </motion.div>
          ))}
        </motion.div>

      </div>
    </div>
    </PageGuard>
  );
}
