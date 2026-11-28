"use client";

import { MapPin, Phone, Mail, Clock, Send, MessageSquare } from "lucide-react";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import PageGuard from "../../../components/PageGuard";

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    subject: "",
    message: ""
  });
  const [isSubmitted, setIsSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitted(true);
    // Add real submission logic here later
    setTimeout(() => {
      setIsSubmitted(false);
      setFormData({ name: "", email: "", subject: "", message: "" });
    }, 3000);
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.1 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.5 } }
  };

  return (
    <PageGuard pageKey="storefront_contact">
    <div className="bg-[#f9fafb] min-h-screen">
      {/* Hero Header */}
      <div className="bg-[#0F4C3A] text-white py-20 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-5 rounded-full blur-3xl"></div>
        <div className="container mx-auto px-4 relative z-10 text-center">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 20 }}
            className="w-20 h-20 bg-white/10 rounded-full flex items-center justify-center mb-6 mx-auto backdrop-blur-sm"
          >
            <MessageSquare size={40} className="text-white" />
          </motion.div>
          <motion.h1
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-4xl md:text-5xl font-bold mb-4"
          >
            تواصل معنا
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-white/80 max-w-2xl mx-auto text-lg"
          >
            نحن هنا للاستماع إليك ومساعدتك. فريق خدمة العملاء جاهز للرد على جميع استفساراتك واقتراحاتك.
          </motion.p>
        </div>
      </div>

      <div className="container mx-auto px-4 py-16 max-w-6xl">
        <div className="flex flex-col lg:flex-row gap-12">

          {/* Contact Info Cards */}
          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            className="w-full lg:w-1/3 space-y-6"
          >
            <motion.div variants={itemVariants} className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
              <div className="w-14 h-14 bg-green-50 text-[#0F4C3A] rounded-2xl flex items-center justify-center mb-6">
                <Phone size={28} />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">الدعم الهاتفي</h3>
              <p className="text-gray-500 mb-4">نستقبل مكالماتكم بكل رحب وسعة.</p>
              <div className="text-2xl font-bold text-[#0F4C3A]" dir="ltr">01007708764</div>
            </motion.div>

            <motion.div variants={itemVariants} className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
              <div className="w-14 h-14 bg-blue-50 text-blue-500 rounded-2xl flex items-center justify-center mb-6">
                <Mail size={28} />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">البريد الإلكتروني</h3>
              <p className="text-gray-500 mb-4">أرسل لنا رسالة وسنرد عليك في أقرب وقت.</p>
              <div className="text-lg font-bold text-gray-800">support@marketpro.com</div>
            </motion.div>

            <motion.div variants={itemVariants} className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
              <div className="w-14 h-14 bg-orange-50 text-orange-500 rounded-2xl flex items-center justify-center mb-6">
                <MapPin size={28} />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">المقر الرئيسي</h3>
              <p className="text-gray-500 mb-2">المملكة العربية السعودية، الرياض</p>
              <p className="text-gray-500">شارع التحلية، مبنى رقم 15</p>
            </motion.div>
          </motion.div>

          {/* Contact Form */}
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="w-full lg:w-2/3"
          >
            <div className="bg-white p-8 md:p-12 rounded-3xl shadow-sm border border-gray-100 h-full relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-green-50 rounded-bl-full -z-0"></div>

              <div className="relative z-10">
                <h2 className="text-3xl font-bold text-gray-900 mb-2">أرسل لنا رسالة</h2>
                <p className="text-gray-500 mb-8">قم بتعبئة النموذج أدناه وسيقوم فريقنا بالتواصل معك في غضون 24 ساعة.</p>

                <AnimatePresence mode="wait">
                  {isSubmitted ? (
                    <motion.div
                      key="success"
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8 }}
                      className="bg-green-50 border border-green-200 text-green-700 rounded-2xl p-8 flex flex-col items-center justify-center text-center"
                    >
                      <div className="w-16 h-16 bg-green-500 text-white rounded-full flex items-center justify-center mb-4">
                        <Send size={32} />
                      </div>
                      <h3 className="text-2xl font-bold mb-2">تم إرسال رسالتك بنجاح!</h3>
                      <p>شكراً لتواصلك معنا، سنقوم بالرد عليك في أقرب وقت ممكن.</p>
                    </motion.div>
                  ) : (
                    <motion.form
                      key="form"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onSubmit={handleSubmit}
                      className="space-y-6"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">الاسم الكامل</label>
                          <input
                            type="text"
                            required
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            className="w-full px-4 py-4 bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#0F4C3A] focus:border-[#0F4C3A] outline-none transition-colors"
                            placeholder="أدخل اسمك الكريم"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">البريد الإلكتروني</label>
                          <input
                            type="email"
                            required
                            value={formData.email}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                            className="w-full px-4 py-4 bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#0F4C3A] focus:border-[#0F4C3A] outline-none transition-colors"
                            placeholder="example@domain.com"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">موضوع الرسالة</label>
                        <input
                          type="text"
                          required
                          value={formData.subject}
                          onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                          className="w-full px-4 py-4 bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#0F4C3A] focus:border-[#0F4C3A] outline-none transition-colors"
                          placeholder="بخصوص ماذا تود التواصل؟"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">تفاصيل الرسالة</label>
                        <textarea
                          required
                          value={formData.message}
                          onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                          className="w-full px-4 py-4 bg-gray-50 border border-gray-200 rounded-xl focus:ring-[#0F4C3A] focus:border-[#0F4C3A] outline-none transition-colors h-40 resize-none"
                          placeholder="اكتب رسالتك هنا بالتفصيل..."
                        ></textarea>
                      </div>

                      <button
                        type="submit"
                        className="w-full md:w-auto bg-[#0F4C3A] text-white px-10 py-4 rounded-xl font-bold text-lg hover:bg-[#0D3F31] transition-colors flex items-center justify-center gap-2"
                      >
                        <Send size={20} />
                        إرسال الرسالة
                      </button>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>

        </div>
      </div>
    </div>
    </PageGuard>
  );
}
