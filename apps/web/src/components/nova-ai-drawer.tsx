"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  X,
  Send,
  Mic,
  MicOff,
  Bot,
  User,
  ArrowRight,
  TrendingUp,
  AlertTriangle,
  Wallet,
  Package,
  Layers,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  ExternalLink,
  Volume2,
} from "lucide-react";
import type { NovaChatMessage, NovaSuggestedAction } from "@mo7i/shared-types";

interface NovaAiDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export function NovaAiDrawer({ isOpen, onClose }: NovaAiDrawerProps) {
  const router = useRouter();
  const [messages, setMessages] = useState<NovaChatMessage[]>([
    {
      sender: "nova",
      text: "👋 أهلاً بك! أنا **نوفا (NOVA AI)** المساعد الذكي لنظام الكاشير والـ ERP.\n\nيمكنك التحدث معي صوتياً أو نصياً للسؤال عن المبيعات، نواقص المخزون، أرصدة الخزائن، أو إضافة أصناف لفاتورة الكاشير مباشرة.",
      queryType: "help",
      actions: [
        { label: "📊 مبيعات وأرباح اليوم", prompt: "ما هي مبيعات اليوم وأرباحنا؟" },
        { label: "🔥 أكثر الأصناف مبيعاً", prompt: "ما هي أكثر الأصناف مبيعاً هذا الأسبوع؟" },
        { label: "⚠️ نواقص المخزون والتوريد", prompt: "ما هي نواقص المخزون والاصناف التي قاربت على النفاد؟" },
        { label: "💰 أرصدة الخزائن الحالية", prompt: "كم إجمالي رصيد الخزينة والنقدية الحالية؟" },
      ],
      timestamp: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [sessionId] = useState(() => "sess-" + Math.random().toString(36).substring(2, 9));
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  // Auto-scroll messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Keyboard shortcut: Escape closes, Ctrl+Space toggles
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Initialize Speech Recognition
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.lang = "ar-EG";
        recognition.continuous = false;
        recognition.interimResults = false;

        recognition.onstart = () => {
          setIsListening(true);
          setVoiceFeedback("🎤 استمع إليك الآن... تحدث بأمرك (مثال: 'أضف 2 كرتونة بيبسي' أو 'افتح المخازن')");
        };

        recognition.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript;
          setIsListening(false);
          setVoiceFeedback(`تم التقاط: "${transcript}"`);
          handleVoiceCommand(transcript);
        };

        recognition.onerror = () => {
          setIsListening(false);
          setVoiceFeedback("تعذر التقاط الصوت، يمكنك استخدام الإدخال النصي أدناه.");
          setTimeout(() => setVoiceFeedback(null), 3500);
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognitionRef.current = recognition;
      }
    }
  }, []);

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      setVoiceFeedback(null);
    } else {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.start();
        } catch {
          recognitionRef.current.stop();
          setTimeout(() => recognitionRef.current?.start(), 150);
        }
      } else {
        // Fallback for browsers without Web Speech API
        const simulated = prompt("محاكي الأمر الصوتي (لم يتم العثور على ميكروفون مدمج):\nاكتب الأمر مثل: 'أضف 2 لبن' أو 'افتح المخازن':", "أضف 2 كرتونة لبن جهينة");
        if (simulated) {
          handleVoiceCommand(simulated);
        }
      }
    }
  };

  const handleVoiceCommand = async (command: string) => {
    setLoading(true);
    // Add user voice command to chat
    setMessages((prev) => [
      ...prev,
      {
        sender: "user",
        text: `🗣️ ${command}`,
        timestamp: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
      },
    ]);

    try {
      const res = await fetch("/api/nova/voice-command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command, session_id: sessionId }),
      });
      const data = await res.json();

      if (data.success) {
        const { action_type, action_payload, feedback_message } = data.data;

        // If it's a navigation command
        if (action_type === "navigate" && action_payload.route) {
          setMessages((prev) => [
            ...prev,
            {
              sender: "nova",
              text: `🚀 ${feedback_message}`,
              queryType: "voice_command",
              timestamp: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
            },
          ]);
          setTimeout(() => {
            router.push(action_payload.route);
            onClose();
          }, 800);
          return;
        }

        // If it's a POS add item command
        if (action_type === "pos_add_item") {
          // Dispatch custom event for POS screen
          window.dispatchEvent(
            new CustomEvent("nova_pos_item_added", { detail: action_payload })
          );
        }

        setMessages((prev) => [
          ...prev,
          {
            sender: "nova",
            text: feedback_message,
            queryType: "voice_command",
            actions: [
              { label: "الانتقال لشاشة الكاشير (POS)", route: "/admin/pos" },
              { label: "عرض النواقص في المخزن", route: "/admin/nova?tab=replenishment" },
            ],
            timestamp: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          sender: "nova",
          text: "حدث خطأ أثناء معالجة الأمر الصوتي. يرجى المحاولة مرة أخرى.",
          timestamp: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => setVoiceFeedback(null), 3000);
    }
  };

  const handleSendMessage = async (customPrompt?: string) => {
    const promptToSend = (customPrompt || inputText).trim();
    if (!promptToSend || loading) return;

    if (!customPrompt) setInputText("");

    // Add user message
    setMessages((prev) => [
      ...prev,
      {
        sender: "user",
        text: promptToSend,
        timestamp: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
      },
    ]);

    setLoading(true);

    try {
      const res = await fetch("/api/nova/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: promptToSend, session_id: sessionId }),
      });
      const json = await res.json();

      if (json.success) {
        const d = json.data;
        setMessages((prev) => [
          ...prev,
          {
            id: d.log_id,
            sender: "nova",
            text: d.response_text,
            queryType: d.query_type,
            actions: d.suggested_actions,
            widgetData: d.widget_data,
            timestamp: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            sender: "nova",
            text: "عذراً، لم أتمكن من الحصول على الإجابة حالياً. يرجى إعادة المحاولة.",
            timestamp: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          sender: "nova",
          text: "تعذر الاتصال بخادم نوفا الذكي. يرجى التحقق من اتصال الشبكة.",
          timestamp: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleFeedback = async (logId: number | string, rating: 1 | -1) => {
    try {
      await fetch(`/api/nova/logs/${logId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating }),
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === logId ? { ...m, feedbackRating: rating } : m))
      );
    } catch {
      // Ignore
    }
  };

  const executeAction = (action: NovaSuggestedAction) => {
    if (action.route) {
      router.push(action.route);
      onClose();
    } else if (action.prompt) {
      handleSendMessage(action.prompt);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden" dir="rtl">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 left-0 max-w-full flex pl-10 sm:pl-0">
        <div className="w-screen max-w-md sm:max-w-lg bg-white shadow-2xl flex flex-col border-r border-slate-200 animate-in slide-in-from-left duration-300">
          {/* Header */}
          <div className="p-4 border-b border-slate-200/80 bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="relative size-10 rounded-xl bg-purple-600/30 border border-purple-400/40 flex items-center justify-center shadow-inner">
                <Sparkles className="size-5 text-amber-300 animate-pulse" />
                <span className="absolute -top-1 -right-1 size-3 rounded-full bg-emerald-400 ring-2 ring-purple-900" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-base text-white">نوفا الذكي (Nova AI)</h3>
                  <span className="bg-purple-500/30 text-purple-200 text-[10px] font-mono px-2 py-0.5 rounded-full border border-purple-400/30">
                    ERP Copilot
                  </span>
                </div>
                <p className="text-xs text-purple-200/80">المساعد الحواري والأتمتة التشغيلية</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  router.push("/admin/nova");
                  onClose();
                }}
                className="p-1.5 rounded-lg text-purple-200 hover:text-white hover:bg-white/10 transition-colors"
                title="فتح لوحة نوفا الكاملة"
              >
                <ExternalLink className="size-4" />
              </button>
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg text-purple-200 hover:text-white hover:bg-white/10 transition-colors"
                title="إغلاق"
              >
                <X className="size-5" />
              </button>
            </div>
          </div>

          {/* Voice Feedback Banner */}
          {voiceFeedback && (
            <div className="bg-gradient-to-r from-amber-50 to-purple-50 border-b border-amber-200/80 p-2.5 text-xs font-medium text-amber-900 flex items-center gap-2 animate-in slide-in-from-top duration-200">
              <Volume2 className="size-4 text-purple-600 shrink-0 animate-bounce" />
              <span className="flex-1">{voiceFeedback}</span>
            </div>
          )}

          {/* Quick Shortcuts Bar */}
          <div className="bg-slate-50 border-b border-slate-200/60 p-2 overflow-x-auto flex items-center gap-2 scrollbar-none">
            <button
              onClick={() => handleSendMessage("ما هي مبيعات اليوم وأرباحنا؟")}
              className="shrink-0 text-xs bg-white hover:bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full border border-slate-200 shadow-2xs font-medium transition-colors"
            >
              📊 مبيعات اليوم
            </button>
            <button
              onClick={() => handleSendMessage("ما هي أكثر الأصناف مبيعاً هذا الأسبوع؟")}
              className="shrink-0 text-xs bg-white hover:bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full border border-slate-200 shadow-2xs font-medium transition-colors"
            >
              🔥 الأكثر مبيعاً
            </button>
            <button
              onClick={() => handleSendMessage("ما هي نواقص المخزون والاصناف التي قاربت على النفاد؟")}
              className="shrink-0 text-xs bg-white hover:bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full border border-slate-200 shadow-2xs font-medium transition-colors"
            >
              ⚠️ النواقص الحرجة
            </button>
            <button
              onClick={() => handleSendMessage("كم إجمالي رصيد الخزينة والنقدية الحالية؟")}
              className="shrink-0 text-xs bg-white hover:bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full border border-slate-200 shadow-2xs font-medium transition-colors"
            >
              💰 أرصدة الخزائن
            </button>
            <button
              onClick={() => handleSendMessage("هل توجد عمليات مشبوهة أو غير طبيعية في النظام؟")}
              className="shrink-0 text-xs bg-white hover:bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full border border-slate-200 shadow-2xs font-medium transition-colors"
            >
              🚨 كشف التنبيهات
            </button>
          </div>

          {/* Chat Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50">
            {messages.map((m, index) => {
              const isNova = m.sender === "nova";
              return (
                <div
                  key={index}
                  className={`flex gap-3 ${isNova ? "items-start" : "items-start flex-row-reverse"}`}
                >
                  <div
                    className={`size-8 rounded-full flex items-center justify-center shrink-0 ${
                      isNova
                        ? "bg-purple-600 text-white shadow-xs"
                        : "bg-emerald-600 text-white shadow-xs"
                    }`}
                  >
                    {isNova ? <Bot className="size-4" /> : <User className="size-4" />}
                  </div>

                  <div className={`max-w-[85%] space-y-2`}>
                    <div
                      className={`p-3.5 rounded-2xl text-xs leading-relaxed ${
                        isNova
                          ? "bg-white text-slate-800 border border-slate-200/80 shadow-xs"
                          : "bg-purple-700 text-white shadow-md rounded-tr-none"
                      }`}
                    >
                      <div className="whitespace-pre-wrap font-sans">
                        {m.text}
                      </div>

                      <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                        <span>{m.timestamp}</span>
                        {isNova && m.id && (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleFeedback(m.id!, 1)}
                              className={`p-1 rounded hover:bg-slate-100 transition-colors ${
                                m.feedbackRating === 1 ? "text-emerald-600 font-bold" : "text-slate-400"
                              }`}
                              title="مفيد"
                            >
                              <ThumbsUp className="size-3" />
                            </button>
                            <button
                              onClick={() => handleFeedback(m.id!, -1)}
                              className={`p-1 rounded hover:bg-slate-100 transition-colors ${
                                m.feedbackRating === -1 ? "text-rose-600 font-bold" : "text-slate-400"
                              }`}
                              title="غير مفيد"
                            >
                              <ThumbsDown className="size-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Actions Pill Group */}
                    {isNova && m.actions && m.actions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {m.actions.map((act, actIdx) => (
                          <button
                            key={actIdx}
                            onClick={() => executeAction(act)}
                            className="inline-flex items-center gap-1.5 text-xs bg-purple-50 hover:bg-purple-100 text-purple-800 px-3 py-1 rounded-xl border border-purple-200/80 shadow-2xs font-medium transition-all hover:scale-102 active:scale-98"
                          >
                            <span>{act.label}</span>
                            {act.route && <ArrowRight className="size-3 text-purple-600 rotate-180" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="flex gap-3 items-center">
                <div className="size-8 rounded-full bg-purple-600 text-white flex items-center justify-center">
                  <Bot className="size-4 animate-spin" />
                </div>
                <div className="bg-white p-3 rounded-2xl border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
                  <span className="size-2 rounded-full bg-purple-600 animate-ping" />
                  <span>تقوم نوفا بتحليل بيانات المتجر وتوليد الإجابة...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input & Voice Controls */}
          <div className="p-3 border-t border-slate-200/80 bg-white">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="flex items-center gap-2"
            >
              {/* Voice recognition microphone button */}
              <button
                type="button"
                onClick={toggleListening}
                className={`relative p-2.5 rounded-xl transition-all cursor-pointer ${
                  isListening
                    ? "bg-rose-500 text-white shadow-lg shadow-rose-500/40 ring-4 ring-rose-200 animate-pulse"
                    : "bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200"
                }`}
                title={isListening ? "إيقاف الاستماع" : "التحدث بأمر صوتي إلى الكاشير"}
              >
                {isListening ? <MicOff className="size-5" /> : <Mic className="size-5" />}
              </button>

              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="اسأل نوفا أي شيء، أو قل أمراً صوتياً للكاشير..."
                className="flex-1 bg-slate-50 hover:bg-slate-100/60 focus:bg-white text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-purple-600 transition-all text-slate-800 placeholder:text-slate-400"
                disabled={loading}
              />

              <button
                type="submit"
                disabled={!inputText.trim() || loading}
                className="p-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:bg-slate-200 text-white disabled:text-slate-400 transition-colors shadow-xs active:scale-95"
                title="إرسال"
              >
                <Send className="size-4 rotate-180" />
              </button>
            </form>
            <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400 px-1">
              <span>مدعوم بنموذج الاستدلال المتعدد لـ MUQTARIN-Cashier</span>
              <span>اضغط Esc للإغلاق</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
