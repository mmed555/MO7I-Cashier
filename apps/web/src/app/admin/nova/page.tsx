"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Sparkles,
  Bot,
  Mic,
  MicOff,
  Send,
  Camera,
  Upload,
  AlertTriangle,
  CheckCircle2,
  Package,
  ShoppingCart,
  TrendingUp,
  Wallet,
  ArrowRight,
  ShieldAlert,
  ShieldCheck,
  FileText,
  FileCheck2,
  RefreshCw,
  Clock,
  Layers,
  ChevronRight,
  ExternalLink,
  Copy,
  Info,
  Calendar,
  Building2,
  Search,
  Phone,
  PhoneOff,
  Radio,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import { useStoreCurrency, formatCurrency, formatArDate, formatArNumber } from "@/lib/store-currency";
import { SaqrAvatar3D } from "@/components/saqr/SaqrAvatar3D";
import {
  SaqrLiveVoiceClient,
  fetchSaqrLiveVoiceStatusDetailed,
  type SaqrLiveCallState,
  type SaqrLiveVoiceStatus,
} from "@/lib/saqr-live-drivers";
import type {
  NovaChatMessage,
  NovaReplenishmentItem,
  NovaAnomalyItem,
  NovaOcrExtractedData,
  NovaAiLog,
} from "@mo7i/shared-types";

export default function NovaAiPage() {
  const { currencyCode, vatRate } = useStoreCurrency();
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTabParam = searchParams.get("tab") || "chat";
  const [activeTab, setActiveTab] = useState<string>(activeTabParam);

  // Sync tab with URL
  useEffect(() => {
    if (searchParams.get("tab")) {
      setActiveTab(searchParams.get("tab")!);
    }
  }, [searchParams]);

  // Tab 1: Chat State
  const [messages, setMessages] = useState<NovaChatMessage[]>([
    {
      sender: "nova",
      text: "👋 أهلاً بك في **مركز الذكاء الاصطناعي صقر**!\n\nأنا هنا لمساعدتك في إدارة المتجر بأحدث تقنيات التحليل التنبؤي، الأوامر الصوتية، كشف العمليات غير الطبيعية، ومسح فواتير الموردين بالكاميرا.\n\nكيف يمكنني مساعدتك اليوم؟",
      queryType: "help",
      actions: [
        { label: "📊 مبيعات وأرباح اليوم", prompt: "ما هي مبيعات اليوم وأرباحنا؟" },
        { label: "🔥 أكثر 5 أصناف مبيعاً", prompt: "ما هي أكثر الأصناف مبيعاً هذا الأسبوع؟" },
        { label: "⚠️ فحص نواقص المخزون والتوريد", prompt: "ما هي نواقص المخزون والاصناف التي قاربت على النفاد؟" },
        { label: "💰 أرصدة الخزائن الحالية", prompt: "كم إجمالي رصيد الخزينة والنقدية الحالية؟" },
        { label: "📦 البضائع الراكدة", prompt: "ما هي البضائع الراكدة التي لم تباع منذ 30 يوماً؟" },
      ],
      timestamp: formatArDate(new Date(), true),
    },
  ]);
  const [inputText, setInputText] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [sessionId] = useState(() => "sess-" + Math.random().toString(36).substring(2, 9));
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Live Voice AI State
  const [liveStatus, setLiveStatus] = useState<SaqrLiveVoiceStatus | null>(null);
  const [liveStatusLoading, setLiveStatusLoading] = useState(true);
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

  const loadLiveVoiceStatus = async () => {
    setLiveStatusLoading(true);
    setLiveStatusError(null);
    const result = await fetchSaqrLiveVoiceStatusDetailed();
    setLiveStatusLoading(false);
    if (result.status) {
      setLiveStatus(result.status);
    } else {
      setLiveStatus(null);
      setLiveStatusError(result.error || "تعذر التحقق من حالة الصوت الحي.");
    }
  };

  useEffect(() => {
    void loadLiveVoiceStatus();
    return () => {
      if (liveClientRef.current) {
        void liveClientRef.current.disconnect("completed");
      }
    };
  }, []);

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
        router.push(route);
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
    const pageContext = typeof window !== "undefined" ? window.location.pathname : "/admin/nova";
    await client.connect(pageContext);
  };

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

  // Tab 2: Voice Command State
  const [isListening, setIsListening] = useState(false);
  const [voiceCommandText, setVoiceCommandText] = useState("");
  const [voiceExecutionResult, setVoiceExecutionResult] = useState<any>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const recognitionRef = useRef<any>(null);

  // Tab 3: Replenishment State
  const [replenishmentItems, setReplenishmentItems] = useState<NovaReplenishmentItem[]>([]);
  const [selectedReplenishIds, setSelectedReplenishIds] = useState<number[]>([]);
  const [replenishLoading, setReplenishLoading] = useState(false);
  const [generatingPo, setGeneratingPo] = useState(false);
  const [poCreatedResult, setPoCreatedResult] = useState<any>(null);

  // Tab 4: Anomalies State
  const [anomalies, setAnomalies] = useState<NovaAnomalyItem[]>([]);
  const [riskScore, setRiskScore] = useState<string>("آمن (منخفض)");
  const [anomaliesLoading, setAnomaliesLoading] = useState(false);

  // Tab 5: OCR Scanner State
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrScanResult, setOcrScanResult] = useState<{ scan_id: number; extracted_data: NovaOcrExtractedData } | null>(null);
  const [convertingOcr, setConvertingOcr] = useState(false);
  const [ocrPoResult, setOcrPoResult] = useState<any>(null);

  // Tab 6: Logs State
  const [logs, setLogs] = useState<NovaAiLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  // Fetch tab data on switch
  useEffect(() => {
    if (activeTab === "replenishment") {
      fetchReplenishment();
    } else if (activeTab === "anomalies") {
      fetchAnomalies();
    } else if (activeTab === "logs") {
      fetchLogs();
    }
  }, [activeTab]);

  // Speech Recognition Setup
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.lang = "ar-SA";
        recognition.continuous = false;
        recognition.interimResults = false;

        recognition.onstart = () => setIsListening(true);
        recognition.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript;
          setIsListening(false);
          setVoiceCommandText(transcript);
          executeVoiceCommand(transcript);
        };
        recognition.onerror = () => setIsListening(false);
        recognition.onend = () => setIsListening(false);

        recognitionRef.current = recognition;
      }
    }
  }, []);

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.start();
        } catch {
          recognitionRef.current.stop();
          setTimeout(() => recognitionRef.current?.start(), 150);
        }
      } else {
        const demo = prompt("محاكي الصوت: اكتب الأمر الذي تريد قوله للكاشير:", "أضف 3 حليب طازج كامل الدسم");
        if (demo) {
          setVoiceCommandText(demo);
          executeVoiceCommand(demo);
        }
      }
    }
  };

  const executeVoiceCommand = async (cmd: string) => {
    if (!cmd.trim()) return;
    setVoiceLoading(true);
    setVoiceExecutionResult(null);

    try {
      const res = await authFetch("/api/nova/voice-command", {
        method: "POST",
        body: JSON.stringify({ command: cmd, session_id: sessionId }),
      });
      const data = await res.json();
      if (data.success) {
        setVoiceExecutionResult(data.data);
      }
    } catch {
      setVoiceExecutionResult({
        feedback_message: "تعذر الاتصال بالخادم لمعالجة الأمر الصوتي.",
      });
    } finally {
      setVoiceLoading(false);
    }
  };

  // Chat Submission
  const handleSendChat = async (customPrompt?: string) => {
    const p = (customPrompt || inputText).trim();
    if (!p || chatLoading) return;
    if (!customPrompt) setInputText("");

    setMessages((prev) => [
      ...prev,
      {
        sender: "user",
        text: p,
        timestamp: formatArDate(new Date(), true),
      },
    ]);

    setChatLoading(true);

    try {
      const res = await authFetch("/api/nova/chat", {
        method: "POST",
        body: JSON.stringify({ prompt: p, session_id: sessionId }),
      });
      const data = await res.json();
      if (data.success) {
        setMessages((prev) => [
          ...prev,
          {
            id: data.data.log_id,
            sender: "nova",
            text: data.data.response_text,
            queryType: data.data.query_type,
            actions: data.data.suggested_actions,
            widgetData: data.data.widget_data,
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
          text: "تعذر الاتصال بخادم صقر الذكي. يرجى التحقق من الشبكة.",
          timestamp: formatArDate(new Date(), true),
        },
      ]);
    } finally {
      setChatLoading(false);
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  };

  // Replenishment API
  const fetchReplenishment = async () => {
    setReplenishLoading(true);
    try {
      const res = await authFetch("/api/nova/replenishment-suggestions");
      const data = await res.json();
      if (data.success) {
        setReplenishmentItems(data.data.suggestions || []);
        // Pre-select critical items
        const criticalIds = (data.data.suggestions || [])
          .filter((s: NovaReplenishmentItem) => s.urgency === "critical" || s.urgency === "high")
          .map((s: NovaReplenishmentItem) => s.id);
        setSelectedReplenishIds(criticalIds);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setReplenishLoading(false);
    }
  };

  const handleGeneratePo = async () => {
    if (selectedReplenishIds.length === 0) return;
    setGeneratingPo(true);
    setPoCreatedResult(null);

    try {
      const res = await authFetch("/api/nova/generate-po", {
        method: "POST",
        body: JSON.stringify({ suggestion_ids: selectedReplenishIds }),
      });
      const data = await res.json();
      if (data.success) {
        setPoCreatedResult(data.data);
        fetchReplenishment(); // Refresh
      }
    } catch (e) {
      console.error(e);
    } finally {
      setGeneratingPo(false);
    }
  };

  // Anomalies API
  const fetchAnomalies = async () => {
    setAnomaliesLoading(true);
    try {
      const res = await authFetch("/api/nova/anomalies");
      const data = await res.json();
      if (data.success) {
        setAnomalies(data.data.anomalies || []);
        setRiskScore(data.data.risk_score || "آمن (منخفض)");
      }
    } catch (e) {
      console.error(e);
    } finally {
      setAnomaliesLoading(false);
    }
  };

  // OCR Scan API
  const handleOcrScan = async (demoText?: string) => {
    setOcrLoading(true);
    setOcrPoResult(null);

    try {
      const res = await authFetch("/api/nova/ocr-document", {
        method: "POST",
        body: JSON.stringify({
          document_type: "supplier_invoice",
          raw_text_override: demoText || "مؤسسة الأغذية الحديثة للتجارة والتوزيع - فاتورة ضريبية أرز وبقوليات",
        }),
      });
      const data = await res.json();
      if (data.success) {
        setOcrScanResult(data.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setOcrLoading(false);
    }
  };

  const handleConvertOcrToInvoice = async () => {
    if (!ocrScanResult?.scan_id) return;
    setConvertingOcr(true);

    try {
      const res = await authFetch(`/api/nova/ocr-document/${ocrScanResult.scan_id}/convert`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) {
        setOcrPoResult(data.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setConvertingOcr(false);
    }
  };

  // Logs API
  const fetchLogs = async () => {
    setLogsLoading(true);
    try {
      const res = await authFetch("/api/nova/logs");
      const data = await res.json();
      if (data.success) {
        setLogs(data.data.data || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLogsLoading(false);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Top Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-[#052E1C] via-[#0F4C3A] to-[#0A3A2C] text-white p-6 sm:p-8 shadow-xl border border-[#F6C667]/25">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="relative size-20 rounded-2xl bg-white/10 border border-[#F6C667]/40 flex items-center justify-center shrink-0 shadow-inner overflow-visible">
              <SaqrAvatar3D
                size={92}
                mood={
                  liveCallState === "connected"
                    ? liveSpeaking
                      ? "talking"
                      : "listening"
                    : liveCallState === "connecting"
                      ? "thinking"
                      : isListening
                        ? "listening"
                        : chatLoading || voiceLoading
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
                className={`absolute -top-1 -right-1 size-3.5 rounded-full ring-2 ring-[#052E1C] animate-ping ${
                  liveCallState === "connected" ? "bg-[#F6C667]" : "bg-[#22C55E]"
                }`}
              />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-black text-white">مساعد صقر الذكي</h1>
                <span className="bg-[#F6C667]/20 text-[#F6C667] text-xs font-bold px-2.5 py-0.5 rounded-full border border-[#F6C667]/35">
                  {liveCallState === "connected" ? "مكالمة صوتية حية 🎙️" : "المساعد الذاتي 3D"}
                </span>
              </div>
              <p className="mt-1 text-sm text-emerald-100/90 leading-relaxed max-w-2xl">
                {liveCallState === "connected"
                  ? liveSpeaking
                    ? "صقر يتحدث معك الآن مباشرة بالصوت الحي..."
                    : liveMuted
                      ? "الميكروفون مكتوم مؤقتاً — اضغط لإلغاء الكتم."
                      : `مكالمة صوتية حية متصلة (${formatCallTime(liveElapsedSec)} / ${formatCallTime(liveMaxSec)}) — تفضل بالحديث مع صقر!`
                  : "المساعد الذكي المتكامل لنظام الكاشير وإدارة المتجر: مكالمة صوتية حية مع صقر، استفسارات حوارية ذكية، أوامر الكاشير الصوتية، التوريد التنبؤي، ومسح الفواتير."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {liveCallState === "connected" || liveCallState === "connecting" ? (
              <>
                <button
                  type="button"
                  onClick={toggleLiveMute}
                  className={`flex items-center gap-2 font-bold px-3.5 py-2.5 rounded-xl text-xs border transition-all cursor-pointer ${
                    liveMuted
                      ? "bg-amber-400 text-[#052E1C] border-amber-300"
                      : "bg-white/15 hover:bg-white/25 text-white border-white/25"
                  }`}
                >
                  {liveMuted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
                  <span>{liveMuted ? "إلغاء الكتم" : "كتم"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void endLiveVoiceCall()}
                  className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs shadow-md transition-all active:scale-95 cursor-pointer"
                >
                  <PhoneOff className="size-4" />
                  <span>إنهاء المكالمة ({formatCallTime(liveElapsedSec)})</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={!liveStatus?.ready}
                onClick={() => {
                  setActiveTab("chat");
                  void startLiveVoiceCall();
                }}
                title={
                  liveStatus?.ready
                    ? `ابدأ مكالمة صوتية حية عبر ${liveStatus.provider_label}`
                    : liveStatusError || "تحقق من تفعيل مزود الصوت الحي من إعدادات المنصة"
                }
                className="flex items-center gap-2 bg-gradient-to-r from-[#22C55E] to-emerald-500 hover:from-emerald-400 hover:to-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed text-[#052E1C] font-black px-4 py-2.5 rounded-xl text-xs shadow-lg shadow-emerald-500/30 transition-all active:scale-95 cursor-pointer"
              >
                <Phone className="size-4" />
                <span>تحدث مع صقر صوتياً (مكالمة حية)</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setActiveTab("voice");
                toggleListening();
              }}
              className="flex items-center gap-2 bg-gradient-to-r from-[#F6C667] to-amber-500 hover:from-amber-400 hover:to-amber-600 text-[#052E1C] font-bold px-4 py-2.5 rounded-xl text-xs shadow-md shadow-amber-500/25 transition-all active:scale-95 cursor-pointer"
            >
              <Mic className="size-4" />
              <span>أمر صوتي للكاشير</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("ocr");
                handleOcrScan();
              }}
              className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white font-bold px-4 py-2.5 rounded-xl text-xs border border-white/20 transition-all active:scale-95 cursor-pointer"
            >
              <Camera className="size-4 text-[#F6C667]" />
              <span>مسح فاتورة بالكاميرا</span>
            </button>
          </div>
        </div>

        {/* Ambient background glows */}
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-[#22C55E]/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-[#F6C667]/10 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* Tabs Navigation */}
      <div data-tour="nova-tabs" className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-1 scrollbar-none">
        {[
          { id: "chat", label: "المساعد الحواري والاستفسارات", icon: Bot },
          { id: "voice", label: "الأوامر الصوتية للكاشير", icon: Mic },
          { id: "replenishment", label: "التوريد التنبؤي وإعادة الطلب", icon: Package },
          { id: "anomalies", label: "كشف العمليات غير الطبيعية", icon: ShieldAlert },
          { id: "ocr", label: "مسح الفواتير ضوئياً", icon: Camera },
          { id: "logs", label: "سجل القرارات والتدقيق", icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? "bg-[#0F4C3A] text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <Icon className="size-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Conversational Chat */}
      {activeTab === "chat" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Chat Box */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col h-[680px] overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-[#22C55E] animate-pulse" />
                <span className="text-xs font-bold text-slate-800">محرك صقر الذكي (مباشر ومتصل)</span>
              </div>
              <button
                onClick={() => setMessages([messages[0]])}
                className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 font-medium cursor-pointer"
              >
                <RefreshCw className="size-3" />
                <span>بدء جلسة جديدة</span>
              </button>
            </div>

            {/* Live Voice AI Call Bar */}
            <div className="border-b border-emerald-200/70 bg-gradient-to-l from-emerald-50/90 via-white to-amber-50/40 px-4 py-3">
              {liveCallState === "connected" || liveCallState === "connecting" ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex size-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#0F4C3A] truncate">
                        {liveCallState === "connecting"
                          ? "جاري ربط المكالمة الصوتية الحية مع «صقر»..."
                          : `${liveStatus?.provider_label ?? "صقر الحي"} • ${formatCallTime(liveElapsedSec)} / ${formatCallTime(liveMaxSec)}`}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {liveSpeaking
                          ? "صقر يرد عليك صوتياً الآن"
                          : liveMuted
                            ? "الميكروفون مكتوم"
                            : "الميكروفون مفتوح — تحدث مع صقر مباشرة بصوتك"}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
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
                      {liveMuted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void endLiveVoiceCall()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white px-3.5 py-2 text-xs font-bold shadow-xs transition-colors cursor-pointer"
                    >
                      <PhoneOff className="size-3.5" />
                      إنهاء المكالمة
                    </button>
                  </div>
                </div>
              ) : liveStatusLoading && !liveStatus ? (
                <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
                  <RefreshCw className="size-3.5 text-[#0F4C3A] animate-spin" />
                  <span>جاري التحقق من جاهزية المكالمة الصوتية الحية مع «صقر»...</span>
                </div>
              ) : liveStatus ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="size-8 rounded-xl bg-[#0F4C3A]/10 text-[#0F4C3A] flex items-center justify-center shrink-0">
                      <Radio className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        المكالمة الصوتية الحية مع «صقر»
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {!liveStatus.enabled || !liveStatus.configured
                          ? "غير مفعّلة بعد من إعدادات السوبر أدمن (/super-admin/settings/nova)"
                          : !liveStatus.plan.feature_enabled
                            ? "غير مشمولة في باقة الاشتراك الحالية"
                            : liveStatus.plan.reason === "quota_exceeded"
                              ? "انتهى رصيد الدقائق الشهري للباقة"
                              : liveStatus.plan.monthly_minutes_limit == null
                                ? `${liveStatus.provider_label} • جاهز للتحدث (رصيد غير محدود)`
                                : `${liveStatus.provider_label} • متبقي ${liveStatus.plan.remaining_minutes ?? 0} من ${liveStatus.plan.monthly_minutes_limit} دقيقة/شهر`}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!liveStatus.ready}
                    onClick={() => void startLiveVoiceCall()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white px-3.5 py-2 text-xs font-bold shadow-xs transition-colors disabled:opacity-45 disabled:cursor-not-allowed shrink-0 cursor-pointer"
                  >
                    <Phone className="size-3.5 text-[#F6C667]" />
                    تحدث مع صقر حياً
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Radio className="size-4 text-amber-600 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate">
                        المكالمة الصوتية الحية مع «صقر»
                      </div>
                      <div className="text-[11px] text-amber-700 truncate">
                        {liveStatusError || "تعذر التحقق من جاهزية الصوت الحي حالياً."}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadLiveVoiceStatus()}
                    className="inline-flex items-center gap-1 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-3 py-1.5 text-xs font-bold transition-colors shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="size-3.5" />
                    إعادة الفحص
                  </button>
                </div>
              )}
              {liveError ? (
                <p className="mt-2 text-xs font-medium text-red-600">{liveError}</p>
              ) : null}
            </div>

            {/* Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/40">
              {messages.map((m, idx) => {
                const isNova = m.sender === "nova";
                return (
                  <div
                    key={idx}
                    className={`flex gap-3 ${isNova ? "items-start" : "items-start flex-row-reverse"}`}
                  >
                    <div
                      className={`size-8 rounded-full flex items-center justify-center shrink-0 ${
                        isNova ? "bg-[#0F4C3A] text-[#F6C667]" : "bg-slate-700 text-white"
                      }`}
                    >
                      {isNova ? <Bot className="size-4" /> : <span className="text-xs font-bold">أنت</span>}
                    </div>

                    <div className="max-w-[85%] space-y-2">
                      <div
                        className={`p-4 rounded-2xl text-xs leading-relaxed ${
                          isNova
                            ? "bg-white text-slate-800 border border-slate-200 shadow-xs"
                            : "bg-[#0F4C3A] text-white shadow-md rounded-tr-none"
                        }`}
                      >
                        <div className="whitespace-pre-wrap font-sans">{m.text}</div>
                        <div className="mt-2 text-[10px] text-slate-400">{m.timestamp}</div>
                      </div>

                      {/* Action buttons inside response */}
                      {isNova && m.actions && m.actions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {m.actions.map((act, actIdx) => (
                            <button
                              key={actIdx}
                              onClick={() => {
                                if (act.route) router.push(act.route);
                                else if (act.prompt) handleSendChat(act.prompt);
                              }}
                              className="inline-flex items-center gap-1 text-xs bg-emerald-50 hover:bg-emerald-100 text-[#0F4C3A] px-3 py-1.5 rounded-xl border border-emerald-200 shadow-2xs font-medium transition-all"
                            >
                              <span>{act.label}</span>
                              {act.route && <ArrowRight className="size-3 rotate-180 text-[#0F4C3A]" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {chatLoading && (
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

            {/* Chat Input */}
            <div data-tour="nova-chat-input" className="p-3 border-t border-slate-200 bg-white">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendChat();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="اسأل صقر: ما هي مبيعات اليوم؟ كم رصيد الخزينة؟ ما هي البضائع الراكدة؟..."
                  className="flex-1 bg-slate-50 hover:bg-slate-100 focus:bg-white text-xs border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-[#0F4C3A] transition-all text-slate-800"
                  disabled={chatLoading}
                />
                <button
                  type="submit"
                  disabled={!inputText.trim() || chatLoading}
                  className="p-3 rounded-xl bg-[#0F4C3A] hover:bg-[#0A3A2C] disabled:bg-slate-200 text-white disabled:text-slate-400 transition-colors shadow-xs active:scale-95"
                  title="إرسال"
                >
                  <Send className="size-4 rotate-180" />
                </button>
              </form>
            </div>
          </div>

          {/* Quick Prompts & Knowledge Sidebar */}
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
              <h3 className="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2">
                <Sparkles className="size-4 text-[#0F4C3A]" />
                <span>استفسارات جاهزة وسريعة</span>
              </h3>
              <div className="space-y-2">
                {[
                  { text: "ما هي أكثر الأصناف مبيعاً هذا الأسبوع؟", desc: "ترتيب الأصناف بالكمية والإيراد" },
                  { text: "ما هي مبيعات اليوم وأرباحنا؟", desc: "ملخص الفواتير، المرتجعات، وصافي الربح" },
                  { text: "كم إجمالي رصيد الخزينة والنقدية الحالية؟", desc: "أرصدة الخزائن النقدية والسيولة" },
                  { text: "ما هي نواقص المخزون والاصناف التي قاربت على النفاد؟", desc: "الأصناف تحت حد الطلب الأدنى" },
                  { text: "ما هي البضائع الراكدة التي لم تباع منذ 30 يوماً؟", desc: "الأصناف الراكدة ورأس المال المعطل" },
                  { text: "من هم أعلى العملاء مديونية حالياً؟", desc: "كشف مستحقات العملاء الآجلة" },
                  { text: "هل توجد عمليات مشبوهة أو غير طبيعية؟", desc: "فحص أمان الورديات والخصومات" },
                ].map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSendChat(item.text)}
                    className="w-full text-right p-3 rounded-xl border border-slate-100 hover:border-emerald-200 bg-slate-50 hover:bg-emerald-50/50 transition-all text-xs group"
                  >
                    <div className="font-bold text-slate-800 group-hover:text-[#0F4C3A]">
                      {item.text}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{item.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-gradient-to-br from-emerald-50 to-amber-50/40 rounded-2xl border border-emerald-200/80 p-5">
              <h4 className="font-bold text-xs text-[#052E1C] mb-2 flex items-center gap-2">
                <Info className="size-4 text-[#0F4C3A]" />
                <span>كيف يفكر صقر؟</span>
              </h4>
              <p className="text-[11px] text-[#0F4C3A]/85 leading-relaxed">
                تقوم خوارزميات صقر بالاستعلام المباشر عبر قاعدة بيانات متجرك، وتطبيق معادلات الاقتصاد القياسي ومعدل السحب اليومي لحساب تواريخ النفاد والسيولة بدقة تامة.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Voice Command Center */}
      {activeTab === "voice" && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-xs max-w-4xl mx-auto space-y-8">
          <div className="text-center space-y-2">
            <h2 className="text-lg font-black text-slate-900">مركز الأوامر الصوتية المباشرة للكاشير</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              تحدث بأي أمر بصوتك باللغة العربية؛ ليقوم صقر بإضافة المنتجات إلى شاشة الكاشير فوراً أو التنقل بين شاشات النظام بدون استخدام لوحة المفاتيح.
            </p>
          </div>

          {/* Microphone Animation Pulse */}
          <div className="flex flex-col items-center justify-center py-8">
            <button
              onClick={toggleListening}
              className={`relative size-24 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-xl ${
                isListening
                  ? "bg-rose-500 text-white ring-8 ring-rose-200 shadow-rose-500/50 scale-110 animate-pulse"
                  : "bg-[#0F4C3A] hover:bg-[#0A3A2C] text-white shadow-[#0F4C3A]/30 active:scale-95"
              }`}
            >
              {isListening ? <MicOff className="size-10" /> : <Mic className="size-10" />}
            </button>

            <p className="mt-4 text-xs font-bold text-slate-700">
              {isListening ? "🎤 جارٍ الاستماع... تحدث الآن" : "اضغط على الميكروفون للتحدث بأمر صوتي"}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">يدعم اللغة العربية ومصطلحات البيع والمخزون</p>
          </div>

          {/* Manual / Voice Input Form */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 max-w-xl mx-auto">
            <label className="block text-xs font-bold text-slate-700 mb-2">
              نص الأمر الصوتي الملتقط (أو اكتب لتجربة المحاكاة):
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={voiceCommandText}
                onChange={(e) => setVoiceCommandText(e.target.value)}
                placeholder="مثال: أضف 2 حليب طازج أو افتح المخازن..."
                className="flex-1 bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:ring-2 focus:ring-purple-600 font-medium"
              />
              <button
                onClick={() => executeVoiceCommand(voiceCommandText)}
                disabled={!voiceCommandText.trim() || voiceLoading}
                className="bg-purple-700 hover:bg-purple-800 disabled:bg-slate-300 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                {voiceLoading ? "جارٍ التنفيذ..." : "تنفيذ الأمر"}
              </button>
            </div>
          </div>

          {/* Execution Result Box */}
          {voiceExecutionResult && (
            <div className="bg-gradient-to-r from-[#ECFDF5] to-[#ECFDF5] border border-[#BBF7D0] p-5 rounded-2xl max-w-xl mx-auto space-y-3">
              <div className="flex items-center gap-2 text-[#052E1C] font-bold text-xs">
                <CheckCircle2 className="size-4 text-primary shrink-0" />
                <span>تم تنفيذ الأمر بنجاح:</span>
              </div>
              <p className="text-xs text-slate-800 font-medium bg-white p-3 rounded-xl border border-[#DCFCE7]">
                {voiceExecutionResult.feedback_message}
              </p>
              {voiceExecutionResult.action_payload?.route && (
                <button
                  onClick={() => router.push(voiceExecutionResult.action_payload.route)}
                  className="inline-flex items-center gap-2 bg-primary hover:bg-[#0A3A2C] text-white text-xs font-bold px-4 py-2 rounded-xl transition-all"
                >
                  <span>الانتقال إلى الشاشة المطلوبة</span>
                  <ArrowRight className="size-3 rotate-180" />
                </button>
              )}
            </div>
          )}

          {/* Quick Voice Command Cheat Sheet */}
          <div className="border-t border-slate-200 pt-6">
            <h4 className="text-xs font-bold text-slate-800 mb-3 text-center">أمثلة لأوامر صوتية يمكنك تجربتها فوراً:</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {[
                { title: "إضافة صنف للكاشير", cmd: "أضف 3 حليب طازج", desc: "يبحث عن المنتج ويضيفه فوراً للفاتورة" },
                { title: "فتح شاشة المخازن", cmd: "افتح شاشة المخازن والمستودعات", desc: "ينتقل إلى إدارة المخازن فوراً" },
                { title: "فتح شاشة الكاشير", cmd: "اذهب إلى شاشة الكاشير السريع", desc: "ينتقل إلى شاشة نقطة البيع" },
                { title: "شاشة طلبات المطبخ", cmd: "افتح شاشة المطبخ", desc: "ينتقل لشاشة تحضير الطلبات بالمطبخ" },
                { title: "الاستفسار عن المبيعات", cmd: "كم مبيعات وأرباح اليوم؟", desc: "يعرض تقرير الأداء اليومي" },
                { title: "فحص النواقص", cmd: "ما هي الأصناف التي قاربت على النفاد؟", desc: "يعرض نواقص التوريد" },
              ].map((ex, i) => (
                <div
                  key={i}
                  onClick={() => {
                    setVoiceCommandText(ex.cmd);
                    executeVoiceCommand(ex.cmd);
                  }}
                  className="p-3 bg-slate-50 hover:bg-purple-50/60 border border-slate-200 hover:border-purple-300 rounded-xl text-right cursor-pointer transition-all group"
                >
                  <div className="text-[11px] font-bold text-purple-700 group-hover:text-purple-900">{ex.title}</div>
                  <div className="text-xs font-bold text-slate-800 mt-1">"{ex.cmd}"</div>
                  <div className="text-[10px] text-slate-400 mt-1">{ex.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Predictive Replenishment */}
      {activeTab === "replenishment" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <div>
              <h2 className="text-base font-black text-slate-900">خوارزمية التوريد التنبؤي وإعادة الطلب الآلي</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                حساب سرعة دوران المخزون وتقدير أيام النفاد وتوليد أوامر الشراء بضغطة زر واحدة.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={fetchReplenishment}
                disabled={replenishLoading}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors cursor-pointer"
              >
                <RefreshCw className={`size-3.5 ${replenishLoading ? "animate-spin" : ""}`} />
                <span>إعادة الحساب</span>
              </button>
              <button
                onClick={handleGeneratePo}
                disabled={generatingPo || selectedReplenishIds.length === 0}
                className="flex items-center gap-2 bg-gradient-to-r from-[#0F4C3A] to-[#16A34A] hover:from-[#0A3A2C] hover:to-[#0F766E] disabled:opacity-50 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer active:scale-95"
              >
                <FileCheck2 className="size-4" />
                <span>{generatingPo ? "جارٍ الإنشاء..." : `إنشاء أمر شراء تلقائي (${formatArNumber(selectedReplenishIds.length)})`}</span>
              </button>
            </div>
          </div>

          {/* Success Banner if PO was created */}
          {poCreatedResult && (
            <div className="bg-[#ECFDF5] border border-[#BBF7D0] p-4 rounded-2xl flex items-center justify-between animate-in slide-in-from-top duration-200">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="size-5 text-primary" />
                <div>
                  <div className="text-xs font-bold text-[#052E1C]">
                    تم إنشاء أمر الشراء بنجاح برقم: <span className="font-mono text-[#0A3A2C]">{poCreatedResult.invoice_number}</span>
                  </div>
                  <div className="text-[11px] text-[#0F4C3A]">
                    المورد: {poCreatedResult.supplier_name} • عدد الأصناف: {formatArNumber(poCreatedResult.items_count)} • الإجمالي: {formatCurrency(poCreatedResult.total_amount, currencyCode)}
                  </div>
                </div>
              </div>
              <button
                onClick={() => router.push("/admin/purchases/invoices")}
                className="text-xs font-bold text-[#0F4C3A] bg-white hover:bg-[#DCFCE7] px-3 py-1.5 rounded-xl border border-[#BBF7D0] shadow-2xs transition-colors"
              >
                عرض في فواتير الشراء
              </button>
            </div>
          )}

          {/* Replenishment Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                  <tr>
                    <th className="p-3.5 w-10">
                      <input
                        type="checkbox"
                        checked={selectedReplenishIds.length === replenishmentItems.length && replenishmentItems.length > 0}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedReplenishIds(replenishmentItems.map((s) => s.id));
                          else setSelectedReplenishIds([]);
                        }}
                        className="rounded accent-purple-600 cursor-pointer"
                      />
                    </th>
                    <th className="p-3.5">الصنف والباركود</th>
                    <th className="p-3.5">الرصيد الحالي</th>
                    <th className="p-3.5">حد الطلب الأدنى</th>
                    <th className="p-3.5">معدل الحرق اليومي</th>
                    <th className="p-3.5">التنبؤ بنفاد المخزون</th>
                    <th className="p-3.5">الكمية المقترحة</th>
                    <th className="p-3.5">التكلفة التقديرية</th>
                    <th className="p-3.5">درجة الإلحاح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {replenishLoading ? (
                    <tr>
                      <td colSpan={9} className="text-center py-8 text-slate-400">
                        <RefreshCw className="size-6 animate-spin mx-auto mb-2 text-[#0F4C3A]" />
                        <span>يقوم صقر بحساب استهلاك المخزون وأيام النفاد...</span>
                      </td>
                    </tr>
                  ) : replenishmentItems.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center py-10 text-slate-400">
                        <CheckCircle2 className="size-8 mx-auto mb-2 text-[#16A34A]" />
                        <div className="font-bold text-slate-700">لا توجد نواقص حرجة حالياً!</div>
                        <div className="text-[11px] mt-0.5">جميع مستويات المخزون تغطي مبيعات أكثر من 14 يوماً.</div>
                      </td>
                    </tr>
                  ) : (
                    replenishmentItems.map((item) => {
                      const isSelected = selectedReplenishIds.includes(item.id);
                      return (
                        <tr key={item.id} className={`hover:bg-slate-50/70 ${isSelected ? "bg-purple-50/30" : ""}`}>
                          <td className="p-3.5">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) => {
                                if (e.target.checked) setSelectedReplenishIds([...selectedReplenishIds, item.id]);
                                else setSelectedReplenishIds(selectedReplenishIds.filter((id) => id !== item.id));
                              }}
                              className="rounded accent-purple-600 cursor-pointer"
                            />
                          </td>
                          <td className="p-3.5 font-bold">
                            <div>{item.product_name}</div>
                            <div className="text-[10px] text-slate-400 font-mono">{item.barcode || "بدون باركود"}</div>
                          </td>
                          <td className="p-3.5 font-bold text-slate-900">{formatArNumber(item.current_stock)}</td>
                          <td className="p-3.5 text-slate-500">{formatArNumber(item.min_stock_level)}</td>
                          <td className="p-3.5 text-slate-700 font-mono">{formatArNumber(item.daily_burn_rate)} قطعة/يوم</td>
                          <td className="p-3.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                item.days_until_depletion <= 2
                                  ? "bg-rose-100 text-rose-800"
                                  : item.days_until_depletion <= 7
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-blue-100 text-blue-800"
                              }`}
                            >
                              <Clock className="size-3" />
                              <span>{item.days_until_depletion === 0 ? "نفد الآن" : `ينفد خلال ${formatArNumber(item.days_until_depletion)} يوم`}</span>
                            </span>
                          </td>
                          <td className="p-3.5 font-black text-purple-900">{formatArNumber(item.suggested_reorder_qty)}</td>
                          <td className="p-3.5 font-bold text-slate-800">{formatCurrency(item.estimated_cost, currencyCode)}</td>
                          <td className="p-3.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                item.urgency === "critical"
                                  ? "bg-rose-600 text-white"
                                  : item.urgency === "high"
                                  ? "bg-amber-500 text-white"
                                  : "bg-slate-200 text-slate-700"
                              }`}
                            >
                              {item.urgency === "critical" ? "حرج جداً" : item.urgency === "high" ? "عالي" : "متوسط"}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Operational Anomalies & Fraud */}
      {activeTab === "anomalies" && (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-slate-900">كاشف العمليات غير الطبيعية والاحتيال</h2>
                <span className="bg-slate-100 text-slate-700 text-xs px-2.5 py-0.5 rounded-full font-bold">
                  درجة المخاطرة: <span className="text-purple-700">{riskScore}</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                خوارزميات مراقبة حية ترصد الخصومات الزائدة، عجز الورديات، الأرصدة السالبة، والتسويات المعلقة.
              </p>
            </div>
            <button
              onClick={fetchAnomalies}
              disabled={anomaliesLoading}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors cursor-pointer"
            >
              <RefreshCw className={`size-3.5 ${anomaliesLoading ? "animate-spin" : ""}`} />
              <span>فحص فوري</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {anomaliesLoading ? (
              <div className="col-span-2 text-center py-12 text-slate-400">
                <RefreshCw className="size-6 animate-spin mx-auto mb-2 text-purple-600" />
                <span>تقوم خوارزميات الأمان بفحص الورديات والخصومات والمخزون...</span>
              </div>
            ) : anomalies.length === 0 ? (
              <div className="col-span-2 bg-[#ECFDF5] border border-[#BBF7D0] p-8 rounded-2xl text-center">
                <ShieldCheck className="size-12 text-primary mx-auto mb-3" />
                <h3 className="font-bold text-sm text-[#052E1C]">العمليات التشغيلية آمنة وطبيعية بنسبة 100%</h3>
                <p className="text-xs text-[#0F4C3A]/80 mt-1">
                  لم يتم رصد أي عمليات غير طبيعية أو خصومات مخالفة لسياسات التسعير.
                </p>
              </div>
            ) : (
              anomalies.map((a, idx) => {
                const isCrit = a.severity === "critical";
                return (
                  <div
                    key={idx}
                    className={`p-5 rounded-2xl border shadow-xs space-y-3 ${
                      isCrit ? "bg-rose-50/50 border-rose-200" : "bg-amber-50/50 border-amber-200"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className={`size-5 shrink-0 ${isCrit ? "text-rose-600" : "text-amber-600"}`} />
                        <h4 className="font-bold text-xs text-slate-900">{a.title}</h4>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isCrit ? "bg-rose-600 text-white" : "bg-amber-500 text-white"
                        }`}
                      >
                        {isCrit ? "حرج" : "تحذير"}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{a.description}</p>

                    {a.metric && (
                      <div className="text-xs font-mono font-bold text-slate-800 bg-white/80 p-2 rounded-xl border border-slate-200/60 inline-block">
                        المؤشر المرصود: {a.metric}
                      </div>
                    )}

                    {a.action_route && (
                      <div className="pt-2">
                        <button
                          onClick={() => router.push(a.action_route!)}
                          className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl text-white transition-all ${
                            isCrit ? "bg-rose-600 hover:bg-rose-700" : "bg-amber-600 hover:bg-amber-700"
                          }`}
                        >
                          <span>{a.action_label || "معالجة التنبيه"}</span>
                          <ArrowRight className="size-3 rotate-180" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 5: OCR Document Parser */}
      {activeTab === "ocr" && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-xs max-w-4xl mx-auto space-y-6">
          <div className="text-center space-y-2">
            <h2 className="text-lg font-black text-slate-900">مسح فواتير الموردين والباركود ضوئياً</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              قم بتصوير فاتورة المورد الورقية أو إيصال الشراء، وسيتولى محرك صقر الضوئي قراءة الأصناف والأسعار ومطابقتها مع قاعدة بياناتك تلقائياً.
            </p>
          </div>

          {/* Upload Dropzone / Quick Demo */}
          <div className="border-2 border-dashed border-purple-200 rounded-2xl p-8 text-center bg-purple-50/20 hover:bg-purple-50/40 transition-colors space-y-4">
            <div className="size-16 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center mx-auto">
              <Camera className="size-8" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800">اسحب وأفلت صورة فاتورة المورد هنا، أو اختر ملفاً</p>
              <p className="text-[11px] text-slate-400 mt-1">يدعم صور JPG, PNG أو مستندات PDF بحجم حتى 10 ميجابايت</p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => handleOcrScan()}
                disabled={ocrLoading}
                className="bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-md transition-all cursor-pointer active:scale-95"
              >
                {ocrLoading ? "جارٍ القراءة الضوئية ومطابقة الأصناف..." : "تجربة مسح فاتورة مورد ضوئياً"}
              </button>
            </div>
          </div>

          {/* OCR Scan Result View */}
          {ocrScanResult && (
            <div className="space-y-4 pt-4 border-t border-slate-200">
              <div className="bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-purple-950">المورد المستخرج:</span>
                    <span className="font-bold text-xs text-purple-700">{ocrScanResult.extracted_data.supplier_name}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    رقم الفاتورة: {ocrScanResult.extracted_data.invoice_number} • التاريخ: {formatArDate(ocrScanResult.extracted_data.invoice_date)}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="bg-[#DCFCE7] text-[#0F4C3A] text-xs px-3 py-1 rounded-full font-bold">
                    دقة المطابقة: {formatArNumber(ocrScanResult.extracted_data.confidence_score)}%
                  </span>
                  <button
                    onClick={handleConvertOcrToInvoice}
                    disabled={convertingOcr || !!ocrPoResult}
                    className="bg-primary hover:bg-[#0A3A2C] disabled:opacity-50 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-xs transition-all cursor-pointer"
                  >
                    {convertingOcr ? "جارٍ التحويل..." : ocrPoResult ? "تم التحويل بنجاح ✅" : "تحويل لفاتورة شراء رسمية"}
                  </button>
                </div>
              </div>

              {ocrPoResult && (
                <div className="bg-[#ECFDF5] border border-[#BBF7D0] p-3.5 rounded-xl text-xs text-[#052E1C] font-bold flex items-center justify-between">
                  <span>تم إنشاء فاتورة الشراء بنجاح برقم {ocrPoResult.invoice_number}.</span>
                  <button
                    onClick={() => router.push("/admin/purchases/invoices")}
                    className="bg-white text-[#0F4C3A] px-3 py-1 rounded-lg border border-[#BBF7D0] text-xs font-bold"
                  >
                    فتح الفاتورة
                  </button>
                </div>
              )}

              {/* Extracted Line Items */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                    <tr>
                      <th className="p-3">#</th>
                      <th className="p-3">البيان المستخرج من الفاتورة</th>
                      <th className="p-3">الصنف المطابق بالنظام</th>
                      <th className="p-3">الكمية</th>
                      <th className="p-3">سعر الوحدة</th>
                      <th className="p-3">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-800">
                    {ocrScanResult.extracted_data.items.map((it, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-3 text-slate-400">{formatArNumber(it.line_no)}</td>
                        <td className="p-3 font-bold">{it.raw_description}</td>
                        <td className="p-3 text-purple-700 font-medium">
                          {it.matched_product_name || "صنف جديد (سيتم إنشاؤه)"}
                        </td>
                        <td className="p-3 font-bold">{formatArNumber(it.quantity)}</td>
                        <td className="p-3">{formatCurrency(it.unit_price, currencyCode)}</td>
                        <td className="p-3 font-black text-slate-900">{formatCurrency(it.total_price, currencyCode)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                    <tr>
                      <td colSpan={5} className="p-3 text-left">المجموع الفرعي:</td>
                      <td className="p-3 font-mono">{formatCurrency(ocrScanResult.extracted_data.subtotal, currencyCode)}</td>
                    </tr>
                    <tr>
                      <td colSpan={5} className="p-3 text-left">ضريبة القيمة المضافة ({formatArNumber(vatRate)}%):</td>
                      <td className="p-3 font-mono">{formatCurrency(ocrScanResult.extracted_data.tax_amount, currencyCode)}</td>
                    </tr>
                    <tr className="text-purple-900 text-sm">
                      <td colSpan={5} className="p-3 text-left">الإجمالي النهائي للفاتورة:</td>
                      <td className="p-3 font-black">{formatCurrency(ocrScanResult.extracted_data.total_amount, currencyCode)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: Audit & Interaction Logs */}
      {activeTab === "logs" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900">سجل استفسارات وقرارات الذكاء الاصطناعي</h3>
            <button
              onClick={fetchLogs}
              disabled={logsLoading}
              className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 font-medium cursor-pointer"
            >
              <RefreshCw className={`size-3 ${logsLoading ? "animate-spin" : ""}`} />
              <span>تحديث السجل</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                <tr>
                  <th className="p-3.5">التاريخ والوقت</th>
                  <th className="p-3.5">نوع الاستعلام</th>
                  <th className="p-3.5">سؤال المستخدم / الأمر</th>
                  <th className="p-3.5">ملخص رد صقر</th>
                  <th className="p-3.5">المستخدم</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {logsLoading ? (
                  <tr>
                    <td colSpan={5} className="text-center py-8 text-slate-400">
                      <RefreshCw className="size-5 animate-spin mx-auto mb-2 text-purple-600" />
                      <span>جارٍ تحميل السجلات...</span>
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-8 text-slate-400">
                      لا توجد سجلات سابقة.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="p-3.5 text-slate-400 font-mono text-[11px]">
                        {formatArDate(log.created_at, true)}
                      </td>
                      <td className="p-3.5">
                        <span className="bg-purple-100 text-purple-800 text-[10px] font-bold px-2 py-0.5 rounded-full font-mono">
                          {log.query_type}
                        </span>
                      </td>
                      <td className="p-3.5 font-bold text-slate-900 max-w-xs truncate">{log.prompt}</td>
                      <td className="p-3.5 text-slate-600 max-w-sm truncate">{log.response_text}</td>
                      <td className="p-3.5 text-slate-500">{log.user?.name || "المسؤول"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
