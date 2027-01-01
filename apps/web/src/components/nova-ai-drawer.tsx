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
  Phone,
  PhoneOff,
  Radio,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { formatArDate } from "@/lib/store-currency";
import { SaqrAvatar3D } from "@/components/saqr/SaqrAvatar3D";
import {
  SaqrLiveVoiceClient,
  fetchSaqrLiveVoiceStatusDetailed,
  type SaqrLiveCallState,
  type SaqrLiveVoiceStatus,
} from "@/lib/saqr-live-drivers";
import type { NovaChatMessage, NovaSuggestedAction } from "@mo7i/shared-types";

interface NovaAiDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  autoStartLiveVoice?: boolean;
  onAutoStartLiveVoiceHandled?: () => void;
}

function isSafeInternalRoute(route: unknown): route is string {
  if (typeof route !== "string") return false;
  const trimmed = route.trim();
  if (!trimmed) return false;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  if (trimmed !== "/" && !/^\/[^/\\]/.test(trimmed)) return false;
  if (typeof window !== "undefined") {
    try {
      const resolved = new URL(trimmed, window.location.origin);
      return resolved.origin === window.location.origin;
    } catch {
      return false;
    }
  }
  return true;
}

export function NovaAiDrawer({
  isOpen,
  onClose,
  autoStartLiveVoice = false,
  onAutoStartLiveVoiceHandled,
}: NovaAiDrawerProps) {
  const router = useRouter();
  const [messages, setMessages] = useState<NovaChatMessage[]>([
    {
      sender: "nova",
      text: "👋 أهلاً بك! أنا **صقر** المساعد الذكي لنظام الكاشير وإدارة المتجر.\n\nيمكنك التحدث معي صوتياً أو نصياً للسؤال عن المبيعات، نواقص المخزون، أرصدة الخزائن، أو إضافة أصناف لفاتورة الكاشير مباشرة.",
      queryType: "help",
      actions: [
        { label: "📊 مبيعات وأرباح اليوم", prompt: "ما هي مبيعات اليوم وأرباحنا؟" },
        { label: "🔥 أكثر الأصناف مبيعاً", prompt: "ما هي أكثر الأصناف مبيعاً هذا الأسبوع؟" },
        { label: "⚠️ نواقص المخزون والتوريد", prompt: "ما هي نواقص المخزون والاصناف التي قاربت على النفاد؟" },
        { label: "💰 أرصدة الخزائن الحالية", prompt: "كم إجمالي رصيد الخزينة والنقدية الحالية؟" },
      ],
      timestamp: formatArDate(new Date(), true),
    },
  ]);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [sessionId] = useState(() => "sess-" + Math.random().toString(36).substring(2, 9));
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  // Live Voice AI state
  const [liveStatus, setLiveStatus] = useState<SaqrLiveVoiceStatus | null>(null);
  const [liveStatusLoading, setLiveStatusLoading] = useState(false);
  const [liveStatusError, setLiveStatusError] = useState<string | null>(null);
  const [liveCallState, setLiveCallState] = useState<SaqrLiveCallState>("idle");
  const [liveSpeaking, setLiveSpeaking] = useState(false);
  const [liveMuted, setLiveMuted] = useState(false);
  const [liveElapsedSec, setLiveElapsedSec] = useState(0);
  const [liveMaxSec, setLiveMaxSec] = useState(180);
  const [liveError, setLiveError] = useState<string | null>(null);
  const liveClientRef = useRef<SaqrLiveVoiceClient | null>(null);
  const liveSpeakingRef = useRef(false);

  useEffect(() => {
    liveSpeakingRef.current = liveSpeaking;
  }, [liveSpeaking]);

  const startLiveVoiceCall = async () => {
    setLiveError(null);
    setLiveElapsedSec(0);
    setLiveMuted(false);

    const client = new SaqrLiveVoiceClient({
      onStateChange: (state, errMsg) => {
        setLiveCallState(state);
        if (errMsg) setLiveError(errMsg);
      },
      onSpeakingChange: (speaking) => {
        setLiveSpeaking(speaking);
      },
      onTick: (elapsed, maxSec) => {
        setLiveElapsedSec(elapsed);
        setLiveMaxSec(maxSec);
      },
      onTranscript: (role, text) => {
        if (!text.trim()) return;
        setMessages((prev) => [
          ...prev,
          {
            sender: role === "user" ? "user" : "nova",
            text: role === "user" ? `🎙️ ${text}` : text,
            queryType: "voice_command",
            timestamp: formatArDate(new Date(), true),
          },
        ]);
      },
      onNavigate: (route, label) => {
        if (!isSafeInternalRoute(route)) return;
        router.push(route.trim());
        setMessages((prev) => [
          ...prev,
          {
            sender: "nova",
            text: `🧭 تم فتح شاشة **${label}**`,
            queryType: "voice_command",
            timestamp: formatArDate(new Date(), true),
          },
        ]);
      },
      onEnded: (updatedPlan) => {
        setLiveSpeaking(false);
        setLiveMuted(false);
        if (updatedPlan) {
          setLiveStatus((prev) =>
            prev
              ? {
                  ...prev,
                  ready: prev.enabled && prev.configured && updatedPlan.allowed,
                  plan: updatedPlan,
                }
              : prev
          );
        }
      },
    });

    liveClientRef.current = client;
    const pageContext = typeof window !== "undefined" ? window.location.pathname : undefined;
    await client.connect(pageContext);
  };

  const loadLiveVoiceStatus = async (): Promise<SaqrLiveVoiceStatus | null> => {
    setLiveStatusLoading(true);
    setLiveStatusError(null);
    const result = await fetchSaqrLiveVoiceStatusDetailed();
    setLiveStatusLoading(false);
    if (result.status) {
      setLiveStatus(result.status);
      return result.status;
    }
    setLiveStatus(null);
    setLiveStatusError(result.error || "تعذر التحقق من حالة الصوت الحي.");
    return null;
  };

  useEffect(() => {
    if (!isOpen) {
      if (liveClientRef.current) {
        void liveClientRef.current.disconnect("completed");
      }
      return;
    }
    let cancelled = false;
    void loadLiveVoiceStatus().then((status) => {
      if (cancelled) return;
      if (autoStartLiveVoice) {
        onAutoStartLiveVoiceHandled?.();
        if (status?.ready && !liveClientRef.current) {
          void startLiveVoiceCall();
        }
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, autoStartLiveVoice]);

  useEffect(() => {
    return () => {
      if (liveClientRef.current) {
        void liveClientRef.current.disconnect("completed");
      }
    };
  }, []);

  const endLiveVoiceCall = async () => {
    if (liveClientRef.current) {
      await liveClientRef.current.disconnect("completed");
      liveClientRef.current = null;
    }
    setLiveCallState("idle");
    setLiveSpeaking(false);
  };

  const toggleLiveMute = () => {
    const next = !liveMuted;
    setLiveMuted(next);
    liveClientRef.current?.setMuted(next);
  };

  const formatCallTime = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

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
        recognition.lang = "ar-SA";
        recognition.continuous = false;
        recognition.interimResults = false;

        recognition.onstart = () => {
          setIsListening(true);
          setVoiceFeedback("🎤 استمع إليك الآن... تحدث بأمرك (مثال: 'أضف 2 حليب طازج' أو 'افتح المخازن')");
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
        const simulated = prompt("محاكي الأمر الصوتي (لم يتم العثور على ميكروفون مدمج):\nاكتب الأمر مثل: 'أضف 2 حليب' أو 'افتح المخازن':", "أضف 2 حليب طازج");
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
        timestamp: formatArDate(new Date(), true),
      },
    ]);

    try {
      const res = await authFetch("/api/nova/voice-command", {
        method: "POST",
        body: JSON.stringify({ command, session_id: sessionId }),
      });
      const data = await res.json();

      if (data.success) {
        const { action_type, action_payload, feedback_message } = data.data;

        // If it's a navigation command
        if (action_type === "navigate" && isSafeInternalRoute(action_payload?.route)) {
          const safeRoute = action_payload.route.trim();
          setMessages((prev) => [
            ...prev,
            {
              sender: "nova",
              text: `🚀 ${feedback_message}`,
              queryType: "voice_command",
              timestamp: formatArDate(new Date(), true),
            },
          ]);
          setTimeout(() => {
            router.push(safeRoute);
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
              { label: "الانتقال لشاشة الكاشير", route: "/admin/pos" },
              { label: "عرض النواقص في المخزن", route: "/admin/nova?tab=replenishment" },
            ],
            timestamp: formatArDate(new Date(), true),
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            sender: "nova",
            text:
              typeof data?.message === "string" && data.message.trim() !== ""
                ? data.message
                : "تعذر تنفيذ الأمر الصوتي حالياً. يرجى المحاولة مرة أخرى.",
            timestamp: formatArDate(new Date(), true),
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          sender: "nova",
          text: "حدث خطأ أثناء معالجة الأمر الصوتي. يرجى المحاولة مرة أخرى.",
          timestamp: formatArDate(new Date(), true),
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
        timestamp: formatArDate(new Date(), true),
      },
    ]);

    setLoading(true);

    try {
      const res = await authFetch("/api/nova/chat", {
        method: "POST",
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
            timestamp: formatArDate(new Date(), true),
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            sender: "nova",
            text:
              typeof json?.message === "string" && json.message.trim() !== ""
                ? json.message
                : "عذراً، لم أتمكن من الحصول على الإجابة حالياً. يرجى إعادة المحاولة.",
            timestamp: formatArDate(new Date(), true),
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          sender: "nova",
          text: "تعذر الاتصال بخادم صقر الذكي. يرجى التحقق من اتصال الشبكة.",
          timestamp: formatArDate(new Date(), true),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleFeedback = async (logId: number | string, rating: 1 | -1) => {
    try {
      await authFetch(`/api/nova/logs/${logId}/feedback`, {
        method: "POST",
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
      if (isSafeInternalRoute(action.route)) {
        router.push(action.route.trim());
        onClose();
      }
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

      <div className="fixed inset-y-0 left-0 max-w-full flex">
        <div className="w-screen max-w-[100vw] sm:max-w-lg h-dvh bg-white shadow-2xl flex flex-col border-r border-slate-200 animate-in slide-in-from-left duration-300">
          {/* Header */}
          <div className="p-4 border-b border-emerald-900/40 bg-gradient-to-l from-[#052E1C] via-[#0F4C3A] to-[#0A3A2C] text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="relative size-14 rounded-2xl bg-white/10 border border-[#F6C667]/35 flex items-center justify-center shadow-inner overflow-visible">
                <SaqrAvatar3D
                  size={64}
                  mood={
                    liveCallState === "connected"
                      ? liveSpeaking
                        ? "talking"
                        : "listening"
                      : liveCallState === "connecting"
                        ? "thinking"
                        : isListening
                          ? "listening"
                          : loading
                            ? "thinking"
                            : "idle"
                  }
                  getAudioSample={
                    liveCallState === "connected"
                      ? () =>
                          liveClientRef.current
                            ? liveClientRef.current.reactor.sample(liveSpeakingRef.current)
                            : { level: 0, bands: [0, 0, 0, 0, 0, 0, 0] }
                      : undefined
                  }
                />
                <span
                  className={`absolute -top-1 -right-1 size-3 rounded-full ring-2 ring-[#052E1C] ${
                    liveCallState === "connected"
                      ? "bg-[#F6C667] animate-ping"
                      : "bg-[#22C55E]"
                  }`}
                />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-base text-white">صقر الذكي</h3>
                  <span className="bg-[#F6C667]/20 text-[#F6C667] text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#F6C667]/35">
                    {liveCallState === "connected" ? "مكالمة حية 🎙️" : "المساعد التشغيلي 3D"}
                  </span>
                </div>
                <p className="text-xs text-emerald-100/80">
                  {liveCallState === "connected"
                    ? liveSpeaking
                      ? "صقر يتحدث معك الآن..."
                      : liveMuted
                        ? "الميكروفون مكتوم"
                        : "مكالمة صوتية حية — تفضل بالحديث"
                    : liveCallState === "connecting"
                      ? "جاري ربط المكالمة الصوتية الحية..."
                      : isListening
                        ? "يستمع إليك الآن..."
                        : loading
                          ? "يحلّل بيانات متجرك..."
                          : "المساعد الحواري والأتمتة التشغيلية"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  router.push("/admin/nova");
                  onClose();
                }}
                className="p-1.5 rounded-lg text-emerald-100 hover:text-white hover:bg-white/10 transition-colors"
                title="فتح لوحة صقر الكاملة"
              >
                <ExternalLink className="size-4" />
              </button>
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg text-emerald-100 hover:text-white hover:bg-white/10 transition-colors"
                title="إغلاق"
              >
                <X className="size-5" />
              </button>
            </div>
          </div>

          {/* Live Voice AI Call Bar (always visible — never disappears silently) */}
          <div className="border-b border-emerald-200/70 bg-gradient-to-l from-emerald-50/90 via-white to-amber-50/40 px-3.5 py-2.5">
            {liveCallState === "connected" || liveCallState === "connecting" ? (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex size-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0F4C3A] truncate">
                      {liveCallState === "connecting"
                        ? "جاري الاتصال بصقر الحي..."
                        : `${liveStatus?.provider_label ?? "صقر الحي"} • ${formatCallTime(liveElapsedSec)} / ${formatCallTime(liveMaxSec)}`}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {liveSpeaking ? "صقر يرد عليك صوتياً الآن" : "الميكروفون مفتوح — اسأل صقر عن أي شاشة"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={toggleLiveMute}
                    className={`p-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      liveMuted
                        ? "bg-amber-100 border-amber-300 text-amber-800"
                        : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                    }`}
                    title={liveMuted ? "إلغاء كتم الميكروفون" : "كتم الميكروفون"}
                  >
                    {liveMuted ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void endLiveVoiceCall()}
                    className="inline-flex items-center gap-1 rounded-xl bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 text-xs font-bold shadow-xs transition-colors cursor-pointer"
                  >
                    <PhoneOff className="size-3.5" />
                    إنهاء
                  </button>
                </div>
              </div>
            ) : liveStatusLoading && !liveStatus ? (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <RefreshCw className="size-3.5 text-[#0F4C3A] animate-spin shrink-0" />
                  <div className="text-xs font-bold text-slate-700 truncate">
                    جاري تجهيز المكالمة الصوتية الحية مع «صقر»...
                  </div>
                </div>
              </div>
            ) : liveStatus ? (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Radio className="size-4 text-[#0F4C3A] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">
                      المكالمة الصوتية الحية مع «صقر»
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {!liveStatus.enabled || !liveStatus.configured
                        ? "غير مفعّلة بعد من إعدادات السوبر أدمن"
                        : !liveStatus.plan.feature_enabled
                          ? "غير مشمولة في باقتك الحالية"
                          : liveStatus.plan.reason === "quota_exceeded"
                            ? "انتهى رصيد الدقائق الشهري للباقة"
                            : liveStatus.plan.monthly_minutes_limit == null
                              ? `${liveStatus.provider_label} • رصيد غير محدود`
                              : `متبقي ${liveStatus.plan.remaining_minutes ?? 0} من ${liveStatus.plan.monthly_minutes_limit} دقيقة/شهر`}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!liveStatus.ready}
                  onClick={() => void startLiveVoiceCall()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-3 py-1.5 text-xs font-bold shadow-xs transition-colors disabled:opacity-45 disabled:cursor-not-allowed shrink-0 cursor-pointer"
                >
                  <Phone className="size-3.5 text-[#F6C667]" />
                  تحدث حياً
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Radio className="size-4 text-amber-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">
                      المكالمة الصوتية الحية مع «صقر»
                    </div>
                    <div className="text-[10px] text-amber-700 truncate">
                      {liveStatusError || "تعذر التحقق من جاهزية الصوت الحي حالياً."}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void loadLiveVoiceStatus()}
                  className="inline-flex items-center gap-1 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold transition-colors shrink-0 cursor-pointer"
                >
                  <RefreshCw className="size-3" />
                  إعادة الفحص
                </button>
              </div>
            )}
            {liveError ? (
              <p className="mt-1.5 text-[11px] font-medium text-red-600">{liveError}</p>
            ) : null}
          </div>

          {/* Voice Feedback Banner */}
          {voiceFeedback && (
            <div className="bg-gradient-to-r from-amber-50 to-emerald-50 border-b border-amber-200/80 p-2.5 text-xs font-medium text-amber-900 flex items-center gap-2 animate-in slide-in-from-top duration-200">
              <Volume2 className="size-4 text-[#0F4C3A] shrink-0 animate-bounce" />
              <span className="flex-1">{voiceFeedback}</span>
            </div>
          )}

          {/* Quick Shortcuts Bar */}
          <div className="bg-slate-50 border-b border-slate-200/60 p-2 overflow-x-auto flex items-center gap-2 scrollbar-none">
            <button
              onClick={() => handleSendMessage("ما هي مبيعات اليوم وأرباحنا؟")}
              className="shrink-0 text-xs bg-white hover:bg-emerald-50 text-slate-700 px-2.5 py-1 rounded-full border border-slate-200 shadow-2xs font-medium transition-colors"
            >
              📊 مبيعات اليوم
            </button>
            <button
              onClick={() => handleSendMessage("ما هي أكثر الأصناف مبيعاً هذا الأسبوع؟")}
              className="shrink-0 text-xs bg-white hover:bg-emerald-50 text-slate-700 px-2.5 py-1 rounded-full border border-slate-200 shadow-2xs font-medium transition-colors"
            >
              🔥 الأكثر مبيعاً
            </button>
            <button
              onClick={() => handleSendMessage("ما هي نواقص المخزون والاصناف التي قاربت على النفاد؟")}
              className="shrink-0 text-xs bg-white hover:bg-emerald-50 text-slate-700 px-2.5 py-1 rounded-full border border-slate-200 shadow-2xs font-medium transition-colors"
            >
              ⚠️ النواقص الحرجة
            </button>
            <button
              onClick={() => handleSendMessage("كم إجمالي رصيد الخزينة والنقدية الحالية؟")}
              className="shrink-0 text-xs bg-white hover:bg-emerald-50 text-slate-700 px-2.5 py-1 rounded-full border border-slate-200 shadow-2xs font-medium transition-colors"
            >
              💰 أرصدة الخزائن
            </button>
            <button
              onClick={() => handleSendMessage("هل توجد عمليات مشبوهة أو غير طبيعية في النظام؟")}
              className="shrink-0 text-xs bg-white hover:bg-emerald-50 text-slate-700 px-2.5 py-1 rounded-full border border-slate-200 shadow-2xs font-medium transition-colors"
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
                        ? "bg-[#0F4C3A] text-[#F6C667] shadow-xs"
                        : "bg-slate-700 text-white shadow-xs"
                    }`}
                  >
                    {isNova ? <Bot className="size-4" /> : <User className="size-4" />}
                  </div>

                  <div className={`max-w-[85%] space-y-2`}>
                    <div
                      className={`p-3.5 rounded-2xl text-xs leading-relaxed ${
                        isNova
                          ? "bg-white text-slate-800 border border-slate-200/80 shadow-xs"
                          : "bg-[#0F4C3A] text-white shadow-md rounded-tr-none"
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
                                m.feedbackRating === 1 ? "text-primary font-bold" : "text-slate-400"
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
                            className="inline-flex items-center gap-1.5 text-xs bg-emerald-50 hover:bg-emerald-100 text-[#0F4C3A] px-3 py-1 rounded-xl border border-emerald-200/80 shadow-2xs font-medium transition-all hover:scale-102 active:scale-98"
                          >
                            <span>{act.label}</span>
                            {act.route && <ArrowRight className="size-3 text-[#0F4C3A] rotate-180" />}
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
                <div className="size-8 rounded-full bg-[#0F4C3A] text-[#F6C667] flex items-center justify-center">
                  <Bot className="size-4 animate-spin" />
                </div>
                <div className="bg-white p-3 rounded-2xl border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
                  <span className="size-2 rounded-full bg-[#22C55E] animate-ping" />
                  <span>يقوم صقر بتحليل بيانات المتجر وتوليد الإجابة...</span>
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
                    : "bg-emerald-50 hover:bg-emerald-100 text-[#0F4C3A] border border-emerald-200"
                }`}
                title={isListening ? "إيقاف الاستماع" : "التحدث بأمر صوتي إلى الكاشير"}
              >
                {isListening ? <MicOff className="size-5" /> : <Mic className="size-5" />}
              </button>

              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="اسأل صقر أي شيء، أو قل أمراً صوتياً للكاشير..."
                className="flex-1 bg-slate-50 hover:bg-slate-100/60 focus:bg-white text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-[#0F4C3A] transition-all text-slate-800 placeholder:text-slate-400"
                disabled={loading}
              />

              <button
                type="submit"
                disabled={!inputText.trim() || loading}
                className="p-2.5 rounded-xl bg-[#0F4C3A] hover:bg-[#0A3A2C] disabled:bg-slate-200 text-white disabled:text-slate-400 transition-colors shadow-xs active:scale-95"
                title="إرسال"
              >
                <Send className="size-4 rotate-180" />
              </button>
            </form>
            <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400 px-1">
              <span>مدعوم بمحرك صقر الذكي — مقترن كاشير</span>
              <span>اضغط Esc للإغلاق</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
