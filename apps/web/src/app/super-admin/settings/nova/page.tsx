"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  Layers,
  Loader2,
  MessageSquareText,
  Mic,
  PlugZap,
  Radio,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { authFetch } from "@/lib/api";

type LiveVoiceProvider = "gpt_live" | "eleven_realtime" | "gemini_live";
type VoiceDialect = "ar-EG" | "ar-SA" | "ar";

interface ConnectionTestResult {
  success: boolean;
  message: string;
  latency_ms?: number;
  upstream_status?: number;
  model?: string;
  agent_id?: string;
  reply_preview?: string;
  testedUnsavedKey?: boolean;
}

interface ProviderCatalogItem {
  id: LiveVoiceProvider;
  title: string;
  transport: string;
  badge: string;
  badgeTone: "recommended" | "free" | "paid";
  shortPrice: string;
  freeTier: string;
  paidPricing: string;
  bestFor: string;
  keyUrl: string;
  keyUrlLabel: string;
}

const PROVIDER_CATALOG: readonly ProviderCatalogItem[] = [
  {
    id: "gemini_live",
    title: "Google Gemini Live Audio",
    transport: "Gemini Native Audio (WebSocket)",
    badge: "الأفضل للبداية • مجاني بدون فيزا",
    badgeTone: "recommended",
    shortPrice: "مجاني • ~$0.02/د",
    freeTier: "مجاني في Google AI Studio بدون بطاقة ائتمان (بحدود استخدام يومية مناسبة للتجربة).",
    paidPricing: "~$0.02 – $0.025 / دقيقة ($3 لكل مليون توكن صوت داخل + $12 لكل مليون توكن صوت خارج).",
    bestFor: "التجربة المجانية الفورية وأقل تكلفة تشغيل إنتاجي مع فهم ممتاز للهجة المصرية.",
    keyUrl: "https://aistudio.google.com/apikey",
    keyUrlLabel: "إنشاء مفتاح Gemini مجاني",
  },
  {
    id: "eleven_realtime",
    title: "ElevenLabs Realtime",
    transport: "Conversational AI / ElevenAgents (WebSocket)",
    badge: "15 دقيقة مجانية / شهر",
    badgeTone: "free",
    shortPrice: "15د مجانية • ~$0.08/د",
    freeTier: "15 دقيقة مجانية شهرياً (حتى 4 محادثات متزامنة بدون رسوم شهرية).",
    paidPricing: "يبدأ من $6/شهر لـ 75 دقيقة (~$0.08/دقيقة + تكلفة موديل الذكاء الاصطناعي).",
    bestFor: "أعلى واقعية ونبرة صوت بشرية طبيعية عند إنشاء وكيل مخصص (Agent ID).",
    keyUrl: "https://elevenlabs.io/app/conversational-ai",
    keyUrlLabel: "فتح لوحة ElevenAgents",
  },
  {
    id: "gpt_live",
    title: "OpenAI Realtime",
    transport: "GPT-Realtime / GPT-4o (WebRTC)",
    badge: "بدون مجاني • شحن يبدأ من $5",
    badgeTone: "paid",
    shortPrice: "~$0.02–$0.06/د (mini)",
    freeTier: "لا توجد باقة مجانية — أقل شحن رصيد $5 يكفي مئات الدقائق التجريبية على موديل mini.",
    paidPricing: "لموديل gpt-realtime-2.1-mini: ~$0.02/دقيقة (مع الكاش) أو ~$0.06/دقيقة. للموديل الكامل ~$0.15+/دقيقة.",
    bestFor: "ثبات WebRTC العالي وتكامل مباشر مع منظومة OpenAI.",
    keyUrl: "https://platform.openai.com/api-keys",
    keyUrlLabel: "فتح مفاتيح OpenAI",
  },
];

const GEMINI_MODEL_PRESETS = [
  { value: "models/gemini-2.5-flash-native-audio-preview-12-2025", label: "Gemini 2.5 Flash Native Audio (موصى به)" },
  { value: "models/gemini-live-1", label: "Gemini Live 1" },
];

const OPENAI_MODEL_PRESETS = [
  { value: "gpt-realtime-2.1-mini", label: "gpt-realtime-2.1-mini (الأوفر ~$0.02/د)" },
  { value: "gpt-4o-realtime-preview", label: "gpt-4o-realtime-preview (كامل)" },
];

const TEXT_MODEL_PRESETS = [
  { value: "openai/gpt-4o-mini", label: "openai/gpt-4o-mini (OpenRouter — ممتاز للأدوات)" },
  { value: "google/gemini-2.5-flash", label: "google/gemini-2.5-flash (OpenRouter)" },
  { value: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite (Gemini مباشر)" },
  { value: "gpt-4o-mini", label: "gpt-4o-mini (OpenAI مباشر)" },
];

export default function SuperAdminNovaSettingsPage() {
  // Text AI (OpenAI-compatible)
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("gpt-4o-mini");
  const [apiKey, setApiKey] = useState("");
  const [maskedNovaKey, setMaskedNovaKey] = useState("");

  // Live Voice AI (Saqr 3D)
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceProvider, setVoiceProvider] = useState<LiveVoiceProvider>("gemini_live");
  const [voiceDialect, setVoiceDialect] = useState<VoiceDialect>("ar-EG");
  const [maxSessionSeconds, setMaxSessionSeconds] = useState("180");
  const [voiceSystemPrompt, setVoiceSystemPrompt] = useState("");

  // Provider-specific fields
  const [openaiVoiceKey, setOpenaiVoiceKey] = useState("");
  const [maskedOpenaiVoiceKey, setMaskedOpenaiVoiceKey] = useState("");
  const [openaiVoiceModel, setOpenaiVoiceModel] = useState("gpt-realtime-2.1-mini");
  const [openaiVoiceName, setOpenaiVoiceName] = useState("ash");

  const [elevenKey, setElevenKey] = useState("");
  const [maskedElevenKey, setMaskedElevenKey] = useState("");
  const [elevenAgentId, setElevenAgentId] = useState("");

  const [geminiKey, setGeminiKey] = useState("");
  const [maskedGeminiKey, setMaskedGeminiKey] = useState("");
  const [geminiModel, setGeminiModel] = useState("models/gemini-2.5-flash-native-audio-preview-12-2025");
  const [geminiVoiceName, setGeminiVoiceName] = useState("Puck");

  // Visibility & UI helpers
  const [showVoiceKey, setShowVoiceKey] = useState(false);
  const [showTextKey, setShowTextKey] = useState(false);
  const [guideOpen, setGuideOpen] = useState(true);

  // Loading & Save states
  const [loading, setLoading] = useState(true);
  const [savingText, setSavingText] = useState(false);
  const [savingVoice, setSavingVoice] = useState(false);
  const [message, setMessage] = useState("");
  const [voiceMessage, setVoiceMessage] = useState("");
  const [error, setError] = useState("");
  const [voiceError, setVoiceError] = useState("");

  // Live Key Testing & Sync states
  const [testingVoice, setTestingVoice] = useState(false);
  const [syncingEleven, setSyncingEleven] = useState(false);
  const [voiceTestResult, setVoiceTestResult] = useState<ConnectionTestResult | null>(null);
  const [testingText, setTestingText] = useState(false);
  const [textTestResult, setTextTestResult] = useState<ConnectionTestResult | null>(null);

  useEffect(() => {
    authFetch("/api/settings?group=nova")
      .then((res) => res.json())
      .then((data) => {
        if (data?.nova_base_url) setBaseUrl(String(data.nova_base_url));
        if (data?.nova_model) setModel(String(data.nova_model));
        if (data?.nova_api_key) setMaskedNovaKey(String(data.nova_api_key));

        const enabledRaw = String(data?.saqr_voice_enabled ?? "0").toLowerCase();
        setVoiceEnabled(enabledRaw === "1" || enabledRaw === "true");

        if (
          data?.saqr_voice_provider === "gpt_live" ||
          data?.saqr_voice_provider === "eleven_realtime" ||
          data?.saqr_voice_provider === "gemini_live"
        ) {
          setVoiceProvider(data.saqr_voice_provider);
        }
        if (
          data?.saqr_voice_dialect === "ar-EG" ||
          data?.saqr_voice_dialect === "ar-SA" ||
          data?.saqr_voice_dialect === "ar"
        ) {
          setVoiceDialect(data.saqr_voice_dialect);
        }
        if (data?.saqr_voice_max_session_seconds) {
          setMaxSessionSeconds(String(data.saqr_voice_max_session_seconds));
        }
        if (data?.saqr_voice_system_prompt) {
          setVoiceSystemPrompt(String(data.saqr_voice_system_prompt));
        }

        if (data?.saqr_voice_openai_api_key) setMaskedOpenaiVoiceKey(String(data.saqr_voice_openai_api_key));
        if (data?.saqr_voice_openai_model) setOpenaiVoiceModel(String(data.saqr_voice_openai_model));
        if (data?.saqr_voice_openai_voice) setOpenaiVoiceName(String(data.saqr_voice_openai_voice));

        if (data?.saqr_voice_elevenlabs_api_key) setMaskedElevenKey(String(data.saqr_voice_elevenlabs_api_key));
        if (data?.saqr_voice_elevenlabs_agent_id) setElevenAgentId(String(data.saqr_voice_elevenlabs_agent_id));

        if (data?.saqr_voice_gemini_api_key) setMaskedGeminiKey(String(data.saqr_voice_gemini_api_key));
        if (data?.saqr_voice_gemini_model) setGeminiModel(String(data.saqr_voice_gemini_model));
        if (data?.saqr_voice_gemini_voice) setGeminiVoiceName(String(data.saqr_voice_gemini_voice));
      })
      .catch(() => setError("تعذر تحميل إعدادات صقر الذكي."))
      .finally(() => setLoading(false));
  }, []);

  const activeCatalog =
    PROVIDER_CATALOG.find((item) => item.id === voiceProvider) ?? PROVIDER_CATALOG[0];

  const isProviderConfigured = (provider: LiveVoiceProvider): boolean => {
    if (provider === "gemini_live") return Boolean(maskedGeminiKey || geminiKey.trim());
    if (provider === "gpt_live") return Boolean(maskedOpenaiVoiceKey || openaiVoiceKey.trim());
    return Boolean((maskedElevenKey || elevenKey.trim()) && elevenAgentId.trim());
  };

  const activeVoiceHasKey = isProviderConfigured(voiceProvider);
  const textAiHasKey = Boolean(maskedNovaKey || apiKey.trim());

  const handleSelectProvider = (provider: LiveVoiceProvider) => {
    setVoiceProvider(provider);
    setVoiceTestResult(null);
    setShowVoiceKey(false);
  };

  const handleTestVoiceConnection = async () => {
    setTestingVoice(true);
    setVoiceTestResult(null);
    setVoiceError("");

    const typedKey =
      voiceProvider === "gemini_live"
        ? geminiKey.trim()
        : voiceProvider === "gpt_live"
          ? openaiVoiceKey.trim()
          : elevenKey.trim();

    const payload: Record<string, string> = {
      provider: voiceProvider,
    };
    if (typedKey !== "") {
      payload.api_key = typedKey;
    }
    if (voiceProvider === "gemini_live") {
      payload.model = geminiModel.trim();
      payload.voice = geminiVoiceName;
    } else if (voiceProvider === "gpt_live") {
      payload.model = openaiVoiceModel.trim();
      payload.voice = openaiVoiceName;
    } else {
      payload.agent_id = elevenAgentId.trim();
    }

    try {
      const res = await authFetch("/api/super-admin/settings/nova/test-voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      setVoiceTestResult({
        success: Boolean(body?.success),
        message:
          typeof body?.message === "string" && body.message.trim() !== ""
            ? body.message
            : res.ok
              ? "اكتمل الاختبار."
              : "تعذر تنفيذ اختبار الاتصال.",
        latency_ms: typeof body?.latency_ms === "number" ? body.latency_ms : undefined,
        upstream_status:
          typeof body?.upstream_status === "number" ? body.upstream_status : undefined,
        model: typeof body?.model === "string" ? body.model : undefined,
        agent_id: typeof body?.agent_id === "string" ? body.agent_id : undefined,
        testedUnsavedKey: typedKey !== "",
      });
    } catch {
      setVoiceTestResult({
        success: false,
        message: "تعذر الاتصال بخادم المنصة لإجراء اختبار المفتاح.",
      });
    } finally {
      setTestingVoice(false);
    }
  };

  const handleTestTextConnection = async () => {
    setTestingText(true);
    setTextTestResult(null);
    setError("");

    const typedKey = apiKey.trim();
    const payload: Record<string, string> = {
      base_url: baseUrl.trim(),
      model: model.trim(),
    };
    if (typedKey !== "") {
      payload.api_key = typedKey;
    }

    try {
      const res = await authFetch("/api/super-admin/settings/nova/test-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      setTextTestResult({
        success: Boolean(body?.success),
        message:
          typeof body?.message === "string" && body.message.trim() !== ""
            ? body.message
            : res.ok
              ? "اكتمل اختبار الدردشة النصية."
              : "تعذر تنفيذ اختبار الدردشة النصية.",
        latency_ms: typeof body?.latency_ms === "number" ? body.latency_ms : undefined,
        upstream_status:
          typeof body?.upstream_status === "number" ? body.upstream_status : undefined,
        model: typeof body?.model === "string" ? body.model : undefined,
        reply_preview: typeof body?.reply_preview === "string" ? body.reply_preview : undefined,
        testedUnsavedKey: typedKey !== "",
      });
    } catch {
      setTextTestResult({
        success: false,
        message: "تعذر الاتصال بخادم المنصة لإجراء اختبار الدردشة النصية.",
      });
    } finally {
      setTestingText(false);
    }
  };

  const handleApplyTextPreset = (preset: "openrouter" | "gemini_free" | "openai") => {
    setTextTestResult(null);
    setError("");
    if (preset === "openrouter") {
      setBaseUrl("https://openrouter.ai/api/v1");
      setModel("openai/gpt-4o-mini");
      setMessage(
        "تم تعبئة إعدادات OpenRouter (openai/gpt-4o-mini) — الصق مفتاح OpenRouter (sk-or-v1-...) ثم اضغط اختبار وحفظ.",
      );
      return;
    }
    if (preset === "gemini_free") {
      setBaseUrl("https://generativelanguage.googleapis.com/v1beta/openai");
      setModel("gemini-3.5-flash-lite");
      if (!apiKey.trim() && geminiKey.trim()) {
        setApiKey(geminiKey.trim());
        setMessage("تم تعبئة إعدادات Gemini المجانية (gemini-3.5-flash-lite) ونسخ مفتاح Gemini الذي أدخلته بالأعلى — اضغط اختبار ثم حفظ.");
      } else {
        setMessage("تم تعبئة إعدادات Gemini المجانية (gemini-3.5-flash-lite) — الصق مفتاح Gemini API ثم اضغط اختبار.");
      }
      return;
    }

    setBaseUrl("https://api.openai.com/v1");
    setModel("gpt-4o-mini");
    setMessage("تم تعبئة إعدادات OpenAI الافتراضية (gpt-4o-mini).");
  };

  const handleSaveTextAi = async () => {
    setSavingText(true);
    setMessage("");
    setError("");
    try {
      const settings: Record<string, string> = {
        nova_base_url: baseUrl.trim(),
        nova_model: model.trim(),
      };
      if (apiKey.trim() !== "") {
        settings.nova_api_key = apiKey.trim();
      }

      const res = await authFetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group: "nova", settings }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body?.message || "فشل الحفظ");
      }
      if (body?.settings?.nova_api_key) {
        setMaskedNovaKey(String(body.settings.nova_api_key));
      }
      setMessage("تم حفظ إعدادات مزود الدردشة النصية (صقر AI) وتشفير المفتاح بنجاح.");
      setApiKey("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "حدث خطأ أثناء الحفظ.");
    } finally {
      setSavingText(false);
    }
  };

  const handleSyncElevenLabs = async () => {
    setSyncingEleven(true);
    setVoiceTestResult(null);
    setVoiceError("");
    try {
      const res = await authFetch("/api/super-admin/settings/nova/sync-elevenlabs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: elevenKey.trim() || undefined,
          agent_id: elevenAgentId.trim() || undefined,
          system_prompt: voiceSystemPrompt.trim() || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      setVoiceTestResult({
        success: Boolean(res.ok && body?.success),
        message:
          typeof body?.message === "string" && body.message.trim() !== ""
            ? body.message
            : res.ok
              ? "تمت مزامنة التعليمات والأدوات مع وكيل ElevenLabs بنجاح."
              : `تعذرت المزامنة مع ElevenLabs (HTTP ${res.status}).`,
        latency_ms: typeof body?.latency_ms === "number" ? body.latency_ms : undefined,
        agent_id: elevenAgentId.trim() || undefined,
        upstream_status: typeof body?.upstream_status === "number" ? body.upstream_status : undefined,
      });
    } catch {
      setVoiceTestResult({
        success: false,
        message: "تعذر الاتصال بالخادم لمزامنة وكيل ElevenLabs.",
      });
    } finally {
      setSyncingEleven(false);
    }
  };

  const handleSaveLiveVoice = async () => {
    setSavingVoice(true);
    setVoiceMessage("");
    setVoiceError("");
    try {
      const clampedSeconds = Math.max(30, Math.min(1800, Number(maxSessionSeconds) || 180));
      const normalizedGeminiModel = geminiModel.trim()
        ? geminiModel.trim().startsWith("models/")
          ? geminiModel.trim()
          : `models/${geminiModel.trim()}`
        : "models/gemini-2.5-flash-native-audio-preview-12-2025";

      const settings: Record<string, string> = {
        saqr_voice_enabled: voiceEnabled ? "1" : "0",
        saqr_voice_provider: voiceProvider,
        saqr_voice_dialect: voiceDialect,
        saqr_voice_max_session_seconds: String(clampedSeconds),
        saqr_voice_system_prompt: voiceSystemPrompt.trim(),
        saqr_voice_openai_model: openaiVoiceModel.trim(),
        saqr_voice_openai_voice: openaiVoiceName.trim(),
        saqr_voice_elevenlabs_agent_id: elevenAgentId.trim(),
        saqr_voice_gemini_model: normalizedGeminiModel,
        saqr_voice_gemini_voice: geminiVoiceName.trim(),
      };

      // Only send API keys if admin typed a new value (existing encrypted keys stay untouched)
      if (openaiVoiceKey.trim() !== "") {
        settings.saqr_voice_openai_api_key = openaiVoiceKey.trim();
      }
      if (elevenKey.trim() !== "") {
        settings.saqr_voice_elevenlabs_api_key = elevenKey.trim();
      }
      if (geminiKey.trim() !== "") {
        settings.saqr_voice_gemini_api_key = geminiKey.trim();
      }

      const res = await authFetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group: "nova", settings }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body?.message || "فشل حفظ إعدادات الصوت الحي");
      }

      if (body?.settings?.saqr_voice_openai_api_key) {
        setMaskedOpenaiVoiceKey(String(body.settings.saqr_voice_openai_api_key));
      }
      if (body?.settings?.saqr_voice_elevenlabs_api_key) {
        setMaskedElevenKey(String(body.settings.saqr_voice_elevenlabs_api_key));
      }
      if (body?.settings?.saqr_voice_gemini_api_key) {
        setMaskedGeminiKey(String(body.settings.saqr_voice_gemini_api_key));
      }

      const hasElevenCreds =
        voiceProvider === "eleven_realtime" &&
        elevenAgentId.trim() !== "" &&
        (elevenKey.trim() !== "" || maskedElevenKey !== "" || Boolean(body?.settings?.saqr_voice_elevenlabs_api_key));

      setGeminiModel(normalizedGeminiModel);
      setMaxSessionSeconds(String(clampedSeconds));
      setOpenaiVoiceKey("");
      setElevenKey("");
      setGeminiKey("");

      if (hasElevenCreds) {
        try {
          const syncRes = await authFetch("/api/super-admin/settings/nova/sync-elevenlabs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              agent_id: elevenAgentId.trim(),
              system_prompt: voiceSystemPrompt.trim() || undefined,
            }),
          });
          const syncBody = await syncRes.json().catch(() => ({}));
          if (syncRes.ok && syncBody?.success) {
            setVoiceMessage("تم حفظ إعدادات الصوت الحي ومزامنة التعليمات والأدوات الحية مع وكيل ElevenLabs بنجاح.");
          } else {
            setVoiceMessage("تم حفظ إعدادات الصوت الحي، لكن تعذرت المزامنة التلقائية مع ElevenLabs (يمكنك الضغط على زر المزامنة).");
          }
        } catch {
          setVoiceMessage("تم حفظ إعدادات الصوت الحي وتشفير المفاتيح بنجاح.");
        }
      } else {
        setVoiceMessage("تم حفظ إعدادات الصوت الحي لشخصية «صقر 3D» وتشفير المفاتيح بنجاح.");
      }
    } catch (e) {
      setVoiceError(e instanceof Error ? e.message : "حدث خطأ أثناء حفظ إعدادات الصوت الحي.");
    } finally {
      setSavingVoice(false);
    }
  };

  return (
    <div dir="rtl" className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="size-12 rounded-2xl bg-[#0F4C3A] text-[#F6C667] flex items-center justify-center shadow-sm shrink-0">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">
              إعدادات مزود صقر الذكي والصوت الحي (AI)
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              تحكم بمفاتيح الذكاء الاصطناعي الصوتي والنصي المشفّرة، اختبر الاتصال مباشرة قبل الحفظ، وقارن التكلفة والباقات المجانية.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setGuideOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <Coins className="size-3.5 text-[#0F4C3A]" />
            {guideOpen ? "إخفاء دليل الأسعار" : "عرض دليل الأسعار والتجربة المجانية"}
            {guideOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>
          <Link
            href="/super-admin/plans"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-[#0F4C3A] hover:bg-emerald-100 transition-colors"
          >
            <Layers className="size-3.5" />
            تعديل حدود الباقات (الليمت)
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-10 flex items-center justify-center gap-3 text-gray-500">
          <Loader2 className="size-5 animate-spin text-[#0F4C3A]" />
          <span className="text-sm font-medium">جاري تحميل إعدادات صقر الذكي...</span>
        </div>
      ) : (
        <>
          {/* Live Readiness Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-gray-200 bg-white p-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold text-gray-500">حالة الصوت الحي (صقر 3D)</p>
                <p className="text-sm font-extrabold text-gray-900 mt-1">
                  {voiceEnabled ? "مفعّل على المنصة" : "معطّل حالياً"}
                </p>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  الحد الأقصى للمكالمة: {maxSessionSeconds || "180"} ثانية
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shrink-0 ${
                  voiceEnabled
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-gray-100 text-gray-600 border border-gray-200"
                }`}
              >
                <span
                  className={`size-1.5 rounded-full ${voiceEnabled ? "bg-emerald-500" : "bg-gray-400"}`}
                />
                {voiceEnabled ? "نشط" : "متوقف"}
              </span>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-gray-500">مزود الصوت النشط</p>
                <p className="text-sm font-extrabold text-gray-900 mt-1 leading-snug">
                  {activeCatalog.title}
                </p>
                <p className="text-[11px] text-gray-500 mt-0.5">{activeCatalog.shortPrice}</p>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shrink-0 ${
                  activeVoiceHasKey
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-amber-50 text-amber-800 border border-amber-200"
                }`}
              >
                {activeVoiceHasKey ? "جاهز" : "بانتظار المفتاح"}
              </span>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-gray-500">الدردشة النصية (صقر AI)</p>
                <p className="text-sm font-extrabold text-gray-900 mt-1 font-mono truncate" dir="ltr">
                  {model || "غير محدد"}
                </p>
                <p className="text-[11px] text-gray-500 mt-0.5">OpenAI-compatible / Gemini</p>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shrink-0 ${
                  textAiHasKey
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-amber-50 text-amber-800 border border-amber-200"
                }`}
              >
                {textAiHasKey ? "محفوظ" : "غير مضبوط"}
              </span>
            </div>

            <div className="rounded-2xl border border-emerald-200/80 bg-[#0F4C3A] text-white p-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold text-emerald-200">الجولات التفاعلية بالصوت</p>
                <p className="text-sm font-extrabold text-white mt-1">تكلفة 0$ (مجانية 100%)</p>
                <p className="text-[11px] text-emerald-100/90 mt-0.5">
                  صوت مصري مسجّل محلياً — لا يستهلك أي API
                </p>
              </div>
              <span className="inline-flex items-center justify-center rounded-xl bg-[#F6C667]/20 text-[#F6C667] px-2 py-1 text-xs font-extrabold shrink-0">
                $0
              </span>
            </div>
          </div>

          {/* Pricing Comparison & Free-Trial Quick-Start Guide */}
          {guideOpen ? (
            <section className="rounded-2xl border border-emerald-200/80 bg-white shadow-sm overflow-hidden">
              <div className="bg-gradient-to-l from-[#0F4C3A] to-[#145C46] px-6 py-4 text-white flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="size-9 rounded-xl bg-white/10 text-[#F6C667] flex items-center justify-center shrink-0">
                    <Coins className="size-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold">
                      دليل الأسعار والتجربة المجانية لمزودي الصوت الحي
                    </h2>
                    <p className="text-xs text-emerald-100">
                      مقارنة محدثة لتكلفة الدقيقة والباقات المجانية مع خطوات التشغيل الفوري بدون بطاقة ائتمان
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6C667] text-[#0F4C3A] px-3 py-1 text-xs font-extrabold">
                  <Zap className="size-3.5" />
                  ابدأ مجاناً مع Google Gemini Live
                </span>
              </div>

              <div className="p-6 space-y-5">
                {/* 3 Provider Pricing Cards */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {PROVIDER_CATALOG.map((item) => {
                    const isSelected = voiceProvider === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 transition-all ${
                          item.badgeTone === "recommended"
                            ? "border-[#0F4C3A]/40 bg-emerald-50/40 ring-1 ring-[#0F4C3A]/15"
                            : "border-gray-200 bg-gray-50/50"
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="text-sm font-extrabold text-gray-900">{item.title}</h3>
                              <p className="text-[11px] text-gray-500 mt-0.5">{item.transport}</p>
                            </div>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                              item.badgeTone === "recommended"
                                ? "bg-[#0F4C3A] text-[#F6C667]"
                                : item.badgeTone === "free"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {item.badge}
                          </span>

                          <div className="space-y-2 text-xs leading-relaxed">
                            <div className="rounded-xl bg-white border border-gray-200/80 p-2.5">
                              <span className="block text-[11px] font-bold text-emerald-700 mb-0.5">
                                التجربة المجانية:
                              </span>
                              <p className="text-gray-700">{item.freeTier}</p>
                            </div>

                            <div className="rounded-xl bg-white border border-gray-200/80 p-2.5">
                              <span className="block text-[11px] font-bold text-gray-800 mb-0.5">
                                السعر المدفوع التقريبي:
                              </span>
                              <p className="text-gray-700">{item.paidPricing}</p>
                            </div>

                            <p className="text-[11px] text-gray-600 px-1">
                              <strong className="text-gray-800">الأفضل لـ:</strong> {item.bestFor}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-200/70">
                          <button
                            type="button"
                            onClick={() => handleSelectProvider(item.id)}
                            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                              isSelected
                                ? "bg-[#0F4C3A] text-white"
                                : "bg-white border border-gray-300 text-gray-800 hover:border-[#0F4C3A] hover:text-[#0F4C3A]"
                            }`}
                          >
                            {isSelected ? <Check className="size-3.5" /> : null}
                            {isSelected ? "المزود المحدد حالياً" : "اختيار هذا المزود"}
                          </button>

                          <a
                            href={item.keyUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-[#0F4C3A] hover:bg-emerald-100 transition-colors"
                          >
                            المفتاح
                            <ExternalLink className="size-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 4-Step Quick-Start Checklist + Privacy Note */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2 rounded-2xl border border-gray-200 bg-gray-50/70 p-4 space-y-3">
                    <h3 className="text-xs font-extrabold text-gray-900 flex items-center gap-1.5">
                      <Zap className="size-4 text-[#0F4C3A]" />
                      خطوات التشغيل المجاني خلال دقيقتين (Google Gemini Live):
                    </h3>
                    <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-gray-700">
                      <li className="flex items-start gap-2 rounded-xl bg-white border border-gray-200/80 p-2.5">
                        <span className="size-5 rounded-full bg-[#0F4C3A] text-[#F6C667] text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                          1
                        </span>
                        <span>
                          افتح{" "}
                          <a
                            href="https://aistudio.google.com/apikey"
                            target="_blank"
                            rel="noreferrer"
                            className="font-bold text-[#0F4C3A] underline underline-offset-2"
                          >
                            Google AI Studio
                          </a>{" "}
                          وأنشئ مفتاح API مجاناً بدون فيزا.
                        </span>
                      </li>
                      <li className="flex items-start gap-2 rounded-xl bg-white border border-gray-200/80 p-2.5">
                        <span className="size-5 rounded-full bg-[#0F4C3A] text-[#F6C667] text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                          2
                        </span>
                        <span>
                          الصق المفتاح في خانة <strong>Google Gemini API Key</strong> بالأسفل واضغط{" "}
                          <strong>«اختبار المفتاح والاتصال»</strong>.
                        </span>
                      </li>
                      <li className="flex items-start gap-2 rounded-xl bg-white border border-gray-200/80 p-2.5">
                        <span className="size-5 rounded-full bg-[#0F4C3A] text-[#F6C667] text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                          3
                        </span>
                        <span>
                          فعّل مفتاح التشغيل <strong>«مفعّل على المنصة»</strong> ثم اضغط{" "}
                          <strong>«حفظ إعدادات الصوت الحي»</strong>.
                        </span>
                      </li>
                      <li className="flex items-start gap-2 rounded-xl bg-white border border-gray-200/80 p-2.5">
                        <span className="size-5 rounded-full bg-[#0F4C3A] text-[#F6C667] text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                          4
                        </span>
                        <span>
                          افتح{" "}
                          <Link
                            href="/super-admin/plans"
                            className="font-bold text-[#0F4C3A] underline underline-offset-2"
                          >
                            حدود الباقات
                          </Link>{" "}
                          وتأكد أن باقة المتجر تحتوي على دقائق صوت حي أكبر من <code className="font-mono font-bold">0</code>.
                        </span>
                      </li>
                    </ol>
                  </div>

                  <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 flex flex-col justify-between gap-2">
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                        <Info className="size-4 text-amber-700 shrink-0" />
                        ملاحظة مهمة حول الخصوصية والتشغيل الفعلي
                      </h3>
                      <p className="text-xs text-amber-900/90 leading-relaxed">
                        في <strong>الباقة المجانية</strong> لـ Google AI Studio، قد تستخدم Google بيانات التجربة لتحسين النماذج وتكون الحدود اليومية محدودة.
                      </p>
                      <p className="text-xs text-amber-900/90 leading-relaxed">
                        عند الإطلاق للعملاء، اربط الفوترة (<strong>Pay-as-you-go / Prepay</strong>) واشحن رصيداً مسبقاً لتعطيل استخدام البيانات في التدريب ورفع الحدود فوراً (~$0.02/دقيقة).
                      </p>
                      <p className="text-[11px] text-amber-800 leading-relaxed pt-1 border-t border-amber-200/70">
                        <strong>تنبيه HTTP 402:</strong> إذا ظهر كود <code className="font-mono font-bold">402</code> في اختبار Gemini فهذا يعني أن المشروع مربوط بحساب Prepay رصيده $0 — اشحن الرصيد من تبويب Billing في AI Studio، أو أنشئ مفتاحاً في مشروع مجاني غير مربوط بفوترة.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {/* Section 1: Live Voice AI for Saqr 3D */}
          <section className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-emerald-50 text-[#0F4C3A] flex items-center justify-center shrink-0">
                  <Mic className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-gray-900">
                    الصوت الحي لشخصية «صقر 3D» (Live Voice AI)
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    يصدر الخادم رمز جلسة مؤقت لكل مكالمة — مفاتيح API تبقى مشفّرة بالكامل ولا تصل لمتصفح العميل أبداً.
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={voiceEnabled}
                onClick={() => setVoiceEnabled((prev) => !prev)}
                className={`inline-flex items-center gap-3 rounded-xl border px-3.5 py-2 transition-colors ${
                  voiceEnabled
                    ? "border-emerald-300 bg-emerald-50 text-[#0F4C3A]"
                    : "border-gray-200 bg-gray-50 text-gray-700"
                }`}
              >
                <span
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    voiceEnabled ? "bg-[#0F4C3A]" : "bg-gray-300"
                  }`}
                >
                  <span
                    className={`inline-block size-3.5 transform rounded-full bg-white shadow transition-transform ${
                      voiceEnabled ? "-translate-x-4" : "-translate-x-1"
                    }`}
                  />
                </span>
                <span className="text-xs font-extrabold">
                  {voiceEnabled ? "مفعّل على المنصة" : "معطّل حالياً"}
                </span>
              </button>
            </div>

            {/* Provider selector cards */}
            <div className="space-y-2.5">
              <span className="text-xs font-extrabold text-gray-700 block">
                اختر مزود الصوت الحي النشط:
              </span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {PROVIDER_CATALOG.map((item) => {
                  const active = voiceProvider === item.id;
                  const configured = isProviderConfigured(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectProvider(item.id)}
                      className={`text-right rounded-2xl border p-3.5 transition-all ${
                        active
                          ? "border-[#0F4C3A] bg-emerald-50/70 ring-1 ring-[#0F4C3A]"
                          : "border-gray-200 hover:border-gray-300 bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-gray-900 flex items-center gap-1.5">
                          <Radio
                            className={`size-3.5 shrink-0 ${active ? "text-[#0F4C3A]" : "text-gray-400"}`}
                          />
                          {item.title}
                        </span>
                        {configured ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full shrink-0">
                            <CheckCircle2 className="size-3" />
                            جاهز
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-gray-500 mt-1">{item.transport}</p>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            item.badgeTone === "recommended"
                              ? "bg-[#0F4C3A] text-[#F6C667]"
                              : item.badgeTone === "free"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {item.shortPrice}
                        </span>
                        {active ? (
                          <span className="text-[10px] font-bold text-[#0F4C3A]">المختار الآن</span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Provider-specific credentials */}
            {voiceProvider === "gemini_live" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl bg-gray-50/80 border border-gray-200/80 p-4 sm:p-5">
                <div className="space-y-1.5 md:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="gemini-api-key" className="text-xs font-extrabold text-gray-800">
                      Google Gemini API Key
                    </label>
                    <div className="flex items-center gap-2">
                      {maskedGeminiKey ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                          <ShieldCheck className="size-3" /> محفوظ: {maskedGeminiKey}
                        </span>
                      ) : null}
                      <a
                        href="https://aistudio.google.com/apikey"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0F4C3A] hover:underline"
                      >
                        احصل على مفتاح مجاني
                        <ExternalLink className="size-3" />
                      </a>
                    </div>
                  </div>
                  <div className="relative">
                    <input
                      id="gemini-api-key"
                      type={showVoiceKey ? "text" : "password"}
                      dir={geminiKey ? "ltr" : "rtl"}
                      autoComplete="new-password"
                      className={`w-full rounded-xl border border-gray-300 bg-white pl-10 pr-3.5 py-2.5 text-sm placeholder:font-sans focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/15 ${
                        geminiKey ? "font-mono" : "font-sans"
                      }`}
                      placeholder={
                        maskedGeminiKey
                          ? "اتركه فارغاً للإبقاء على المفتاح المشفّر الحالي (أو الصق مفتاحاً جديداً للاختبار)"
                          : "AIzaSy..."
                      }
                      value={geminiKey}
                      onChange={(e) => {
                        setGeminiKey(e.target.value);
                        setVoiceTestResult(null);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowVoiceKey((v) => !v)}
                      aria-label={showVoiceKey ? "إخفاء المفتاح" : "إظهار المفتاح"}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-800"
                    >
                      {showVoiceKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="gemini-model" className="text-xs font-extrabold text-gray-800 block">
                    اسم الموديل (Model)
                  </label>
                  <input
                    id="gemini-model"
                    type="text"
                    dir="ltr"
                    className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-mono focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/15"
                    placeholder="models/gemini-2.5-flash-native-audio-preview-12-2025"
                    value={geminiModel}
                    onChange={(e) => {
                      setGeminiModel(e.target.value);
                      setVoiceTestResult(null);
                    }}
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {GEMINI_MODEL_PRESETS.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => {
                          setGeminiModel(preset.value);
                          setVoiceTestResult(null);
                        }}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                          geminiModel === preset.value
                            ? "border-[#0F4C3A] bg-emerald-50 text-[#0F4C3A] font-bold"
                            : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="gemini-voice" className="text-xs font-extrabold text-gray-800 block">
                    صوت Gemini
                  </label>
                  <select
                    id="gemini-voice"
                    className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/15"
                    value={geminiVoiceName}
                    onChange={(e) => setGeminiVoiceName(e.target.value)}
                  >
                    <option value="Puck">Puck (نشيط وواضح — افتراضي لصقر)</option>
                    <option value="Charon">Charon (هادئ ورصين)</option>
                    <option value="Kore">Kore (دافئ)</option>
                    <option value="Fenrir">Fenrir (عميق)</option>
                    <option value="Aoede">Aoede (سلس)</option>
                  </select>
                </div>
              </div>
            ) : null}

            {voiceProvider === "gpt_live" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl bg-gray-50/80 border border-gray-200/80 p-4 sm:p-5">
                <div className="space-y-1.5 md:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="openai-voice-key" className="text-xs font-extrabold text-gray-800">
                      OpenAI Realtime API Key
                    </label>
                    <div className="flex items-center gap-2">
                      {maskedOpenaiVoiceKey ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                          <ShieldCheck className="size-3" /> محفوظ: {maskedOpenaiVoiceKey}
                        </span>
                      ) : null}
                      <a
                        href="https://platform.openai.com/api-keys"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0F4C3A] hover:underline"
                      >
                        فتح مفاتيح OpenAI
                        <ExternalLink className="size-3" />
                      </a>
                    </div>
                  </div>
                  <div className="relative">
                    <input
                      id="openai-voice-key"
                      type={showVoiceKey ? "text" : "password"}
                      dir={openaiVoiceKey ? "ltr" : "rtl"}
                      autoComplete="new-password"
                      className={`w-full rounded-xl border border-gray-300 bg-white pl-10 pr-3.5 py-2.5 text-sm placeholder:font-sans focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/15 ${
                        openaiVoiceKey ? "font-mono" : "font-sans"
                      }`}
                      placeholder={
                        maskedOpenaiVoiceKey
                          ? "اتركه فارغاً للإبقاء على المفتاح المشفّر الحالي"
                          : "sk-proj-..."
                      }
                      value={openaiVoiceKey}
                      onChange={(e) => {
                        setOpenaiVoiceKey(e.target.value);
                        setVoiceTestResult(null);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowVoiceKey((v) => !v)}
                      aria-label={showVoiceKey ? "إخفاء المفتاح" : "إظهار المفتاح"}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-800"
                    >
                      {showVoiceKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="openai-voice-model" className="text-xs font-extrabold text-gray-800 block">
                    اسم الموديل (Model)
                  </label>
                  <input
                    id="openai-voice-model"
                    type="text"
                    dir="ltr"
                    className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-mono focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/15"
                    placeholder="gpt-realtime-2.1-mini"
                    value={openaiVoiceModel}
                    onChange={(e) => {
                      setOpenaiVoiceModel(e.target.value);
                      setVoiceTestResult(null);
                    }}
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {OPENAI_MODEL_PRESETS.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => {
                          setOpenaiVoiceModel(preset.value);
                          setVoiceTestResult(null);
                        }}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                          openaiVoiceModel === preset.value
                            ? "border-[#0F4C3A] bg-emerald-50 text-[#0F4C3A] font-bold"
                            : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="openai-voice-name" className="text-xs font-extrabold text-gray-800 block">
                    نبرة الصوت (Voice)
                  </label>
                  <select
                    id="openai-voice-name"
                    className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/15"
                    value={openaiVoiceName}
                    onChange={(e) => setOpenaiVoiceName(e.target.value)}
                  >
                    <option value="ash">ash (رجولي واضح)</option>
                    <option value="verse">verse (ودود)</option>
                    <option value="alloy">alloy (متوازن)</option>
                    <option value="echo">echo (هادئ)</option>
                    <option value="coral">coral (نسائي دافئ)</option>
                    <option value="sage">sage (احترافي)</option>
                  </select>
                </div>
              </div>
            ) : null}

            {voiceProvider === "eleven_realtime" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl bg-gray-50/80 border border-gray-200/80 p-4 sm:p-5">
                <div className="space-y-1.5 md:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="eleven-api-key" className="text-xs font-extrabold text-gray-800">
                      ElevenLabs API Key
                    </label>
                    <div className="flex items-center gap-2">
                      {maskedElevenKey ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                          <ShieldCheck className="size-3" /> محفوظ: {maskedElevenKey}
                        </span>
                      ) : null}
                      <a
                        href="https://elevenlabs.io/app/conversational-ai"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0F4C3A] hover:underline"
                      >
                        فتح ElevenAgents (15د مجانية)
                        <ExternalLink className="size-3" />
                      </a>
                    </div>
                  </div>
                  <div className="relative">
                    <input
                      id="eleven-api-key"
                      type={showVoiceKey ? "text" : "password"}
                      dir={elevenKey ? "ltr" : "rtl"}
                      autoComplete="new-password"
                      className={`w-full rounded-xl border border-gray-300 bg-white pl-10 pr-3.5 py-2.5 text-sm placeholder:font-sans focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/15 ${
                        elevenKey ? "font-mono" : "font-sans"
                      }`}
                      placeholder={
                        maskedElevenKey
                          ? "اتركه فارغاً للإبقاء على المفتاح المشفّر الحالي"
                          : "sk_..."
                      }
                      value={elevenKey}
                      onChange={(e) => {
                        setElevenKey(e.target.value);
                        setVoiceTestResult(null);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowVoiceKey((v) => !v)}
                      aria-label={showVoiceKey ? "إخفاء المفتاح" : "إظهار المفتاح"}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-800"
                    >
                      {showVoiceKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 md:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="eleven-agent-id" className="text-xs font-extrabold text-gray-800 block">
                      معرّف الوكيل الصوتي (Agent ID)
                    </label>
                    {elevenAgentId.trim() ? (
                      <a
                        href={`https://elevenlabs.io/app/agents/agents/${encodeURIComponent(elevenAgentId.trim())}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0F4C3A] hover:underline"
                      >
                        فتح إعدادات الوكيل في ElevenLabs
                        <ExternalLink className="size-3" />
                      </a>
                    ) : null}
                  </div>
                  <input
                    id="eleven-agent-id"
                    type="text"
                    dir="ltr"
                    className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-mono focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/15"
                    placeholder="agent_xxxxxxxxxxxxxxxx"
                    value={elevenAgentId}
                    onChange={(e) => {
                      setElevenAgentId(e.target.value);
                      setVoiceTestResult(null);
                    }}
                  />
                </div>
              </div>
            ) : null}

            {/* Dialect + Session cap + Custom System Prompt */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-extrabold text-gray-800">لهجة «صقر» الافتراضية</span>
                <select
                  className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/15"
                  value={voiceDialect}
                  onChange={(e) => setVoiceDialect(e.target.value as VoiceDialect)}
                >
                  <option value="ar-EG">مصري (عامية مصرية واضحة وودودة)</option>
                  <option value="ar-SA">خليجي / سعودي</option>
                  <option value="ar">عربي فصيح مبسّط</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-extrabold text-gray-800">
                  أقصى مدة للمكالمة الواحدة (ثانية)
                </span>
                <input
                  type="number"
                  min={30}
                  max={1800}
                  className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-mono focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/15"
                  value={maxSessionSeconds}
                  onChange={(e) => setMaxSessionSeconds(e.target.value)}
                />
              </label>

              <label className="block space-y-1.5 md:col-span-2">
                <span className="text-xs font-extrabold text-gray-800">
                  تعليمات شخصية «صقر» (اختياري — تُزامَن تلقائياً مع أدوات بيانات المتجر وفتح الشاشات في ElevenLabs / OpenAI / Gemini)
                </span>
                <textarea
                  rows={4}
                  className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/15"
                  placeholder="أنت صقر المساعد الذكي لنظام مقترن كاشير، تتحدث باللهجة المصرية..."
                  value={voiceSystemPrompt}
                  onChange={(e) => setVoiceSystemPrompt(e.target.value)}
                />
              </label>
            </div>

            {/* Live Voice Test Result Banner */}
            {voiceTestResult ? (
              <div
                role="status"
                className={`rounded-2xl border p-4 flex items-start gap-3 ${
                  voiceTestResult.success
                    ? "border-emerald-200 bg-emerald-50/80 text-emerald-950"
                    : "border-red-200 bg-red-50/80 text-red-950"
                }`}
              >
                {voiceTestResult.success ? (
                  <CheckCircle2 className="size-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="size-5 text-red-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1.5 flex-1 min-w-0">
                  <p className="text-sm font-bold leading-snug">{voiceTestResult.message}</p>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {typeof voiceTestResult.latency_ms === "number" ? (
                      <span className="rounded-md bg-white/80 border border-black/10 px-2 py-0.5 font-mono font-bold">
                        زمن الاستجابة: {voiceTestResult.latency_ms}ms
                      </span>
                    ) : null}
                    {voiceTestResult.model ? (
                      <span
                        dir="ltr"
                        className="rounded-md bg-white/80 border border-black/10 px-2 py-0.5 font-mono"
                      >
                        {voiceTestResult.model}
                      </span>
                    ) : null}
                    {voiceTestResult.agent_id ? (
                      <span
                        dir="ltr"
                        className="rounded-md bg-white/80 border border-black/10 px-2 py-0.5 font-mono"
                      >
                        {voiceTestResult.agent_id}
                      </span>
                    ) : null}
                    {typeof voiceTestResult.upstream_status === "number" ? (
                      <span className="rounded-md bg-red-100 text-red-800 px-2 py-0.5 font-mono font-bold">
                        HTTP {voiceTestResult.upstream_status}
                      </span>
                    ) : null}
                    {voiceTestResult.success && voiceTestResult.testedUnsavedKey ? (
                      <span className="font-bold text-emerald-800">
                        • اضغط «حفظ إعدادات الصوت الحي» لتشفير المفتاح وتفعيله الآن.
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSaveLiveVoice}
                  disabled={savingVoice}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C3A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-60 transition-colors"
                >
                  {savingVoice ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {savingVoice ? "جاري الحفظ..." : "حفظ إعدادات الصوت الحي"}
                </button>

                <button
                  type="button"
                  onClick={handleTestVoiceConnection}
                  disabled={testingVoice}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#0F4C3A]/30 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-[#0F4C3A] hover:bg-emerald-100 disabled:opacity-60 transition-colors"
                >
                  {testingVoice ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <PlugZap className="h-4 w-4" />
                  )}
                  {testingVoice ? "جاري اختبار المفتاح..." : "اختبار المفتاح والاتصال"}
                </button>

                {voiceProvider === "eleven_realtime" ? (
                  <button
                    type="button"
                    onClick={handleSyncElevenLabs}
                    disabled={syncingEleven}
                    className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60 transition-colors"
                  >
                    {syncingEleven ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                    {syncingEleven ? "جاري المزامنة..." : "مزامنة التعليمات والأدوات مع ElevenLabs"}
                  </button>
                ) : null}
              </div>

              <span className="text-[11px] text-gray-500">
                يمكنك اختبار المفتاح فور لصقه قبل الحفظ، أو اختبار المفتاح المحفوظ مسبقاً.
              </span>
            </div>

            {voiceMessage ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="size-4 shrink-0" />
                {voiceMessage}
              </div>
            ) : null}
            {voiceError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 flex items-center gap-2">
                <AlertTriangle className="size-4 shrink-0" />
                {voiceError}
              </div>
            ) : null}
          </section>

          {/* Section 2: Text AI (OpenAI-compatible) */}
          <section className="space-y-5 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-gray-100 text-gray-800 flex items-center justify-center shrink-0">
                  <MessageSquareText className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-gray-900">
                    مزود الدردشة النصية وتحليل البيانات (OpenAI-compatible)
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    يعمل مع OpenRouter (يدعم GPT-4o و Gemini و Claude برصيدك مباشرة) أو OpenAI أو Gemini المجاني. متاجر Enterprise يمكنها أيضاً استخدام مفتاح خاص (BYOK).
                  </p>
                </div>
              </div>

              {/* 1-Click Presets */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleApplyTextPreset("openrouter")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#0F4C3A]/30 bg-[#0F4C3A] px-3 py-1.5 text-xs font-bold text-[#F6C667] hover:bg-[#0A3A2C] transition-colors"
                >
                  <Zap className="size-3.5" />
                  تعبئة إعدادات OpenRouter
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyTextPreset("gemini_free")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-[#0F4C3A] hover:bg-emerald-100 transition-colors"
                >
                  تعبئة إعدادات Gemini المجانية
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyTextPreset("openai")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors"
                >
                  تعبئة إعدادات OpenAI
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block space-y-1.5 md:col-span-2">
                <span className="text-xs font-extrabold text-gray-800">عنوان API (Base URL)</span>
                <input
                  type="url"
                  dir="ltr"
                  className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-mono focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/15"
                  placeholder="https://generativelanguage.googleapis.com/v1beta/openai"
                  value={baseUrl}
                  onChange={(e) => {
                    setBaseUrl(e.target.value);
                    setTextTestResult(null);
                  }}
                />
              </label>

              <div className="space-y-1.5">
                <label htmlFor="text-model-input" className="text-xs font-extrabold text-gray-800 block">
                  الموديل (Model)
                </label>
                <input
                  id="text-model-input"
                  type="text"
                  dir="ltr"
                  className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-mono focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/15"
                  placeholder="gemini-3.5-flash-lite أو gpt-4o-mini"
                  value={model}
                  onChange={(e) => {
                    setModel(e.target.value);
                    setTextTestResult(null);
                  }}
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {TEXT_MODEL_PRESETS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => {
                        setModel(preset.value);
                        setTextTestResult(null);
                      }}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                        model === preset.value
                          ? "border-[#0F4C3A] bg-emerald-50 text-[#0F4C3A] font-bold"
                          : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="text-api-key" className="text-xs font-extrabold text-gray-800">
                    مفتاح API
                  </label>
                  {maskedNovaKey ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                      <ShieldCheck className="size-3" /> محفوظ: {maskedNovaKey}
                    </span>
                  ) : null}
                </div>
                <div className="relative">
                  <input
                    id="text-api-key"
                    type={showTextKey ? "text" : "password"}
                    dir={apiKey ? "ltr" : "rtl"}
                    autoComplete="new-password"
                    className={`w-full rounded-xl border border-gray-300 bg-white pl-10 pr-3.5 py-2.5 text-sm placeholder:font-sans focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/15 ${
                      apiKey ? "font-mono" : "font-sans"
                    }`}
                    placeholder={
                      maskedNovaKey
                        ? "اتركه فارغاً للإبقاء على المفتاح الحالي"
                        : "AIzaSy... أو sk-..."
                    }
                    value={apiKey}
                    onChange={(e) => {
                      setApiKey(e.target.value);
                      setTextTestResult(null);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowTextKey((v) => !v)}
                    aria-label={showTextKey ? "إخفاء المفتاح" : "إظهار المفتاح"}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-800"
                  >
                    {showTextKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Text AI Test Result Banner */}
            {textTestResult ? (
              <div
                role="status"
                className={`rounded-2xl border p-4 flex items-start gap-3 ${
                  textTestResult.success
                    ? "border-emerald-200 bg-emerald-50/80 text-emerald-950"
                    : "border-red-200 bg-red-50/80 text-red-950"
                }`}
              >
                {textTestResult.success ? (
                  <CheckCircle2 className="size-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="size-5 text-red-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1.5 flex-1 min-w-0">
                  <p className="text-sm font-bold leading-snug">{textTestResult.message}</p>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {typeof textTestResult.latency_ms === "number" ? (
                      <span className="rounded-md bg-white/80 border border-black/10 px-2 py-0.5 font-mono font-bold">
                        زمن الاستجابة: {textTestResult.latency_ms}ms
                      </span>
                    ) : null}
                    {textTestResult.reply_preview ? (
                      <span className="rounded-md bg-white/80 border border-black/10 px-2 py-0.5 font-semibold">
                        رد النموذج: &quot;{textTestResult.reply_preview}&quot;
                      </span>
                    ) : null}
                    {typeof textTestResult.upstream_status === "number" ? (
                      <span className="rounded-md bg-red-100 text-red-800 px-2 py-0.5 font-mono font-bold">
                        HTTP {textTestResult.upstream_status}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={handleSaveTextAi}
                disabled={savingText}
                className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-gray-800 disabled:opacity-60 transition-colors"
              >
                {savingText ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {savingText ? "جاري الحفظ..." : "حفظ إعدادات الدردشة النصية"}
              </button>

              <button
                type="button"
                onClick={handleTestTextConnection}
                disabled={testingText}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-gray-50 px-4 py-2.5 text-sm font-bold text-gray-800 hover:bg-gray-100 disabled:opacity-60 transition-colors"
              >
                {testingText ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PlugZap className="h-4 w-4 text-[#0F4C3A]" />
                )}
                {testingText ? "جاري اختبار الاتصال..." : "اختبار اتصال الدردشة النصية"}
              </button>
            </div>

            {message ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="size-4 shrink-0" />
                {message}
              </div>
            ) : null}
            {error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 flex items-center gap-2">
                <AlertTriangle className="size-4 shrink-0" />
                {error}
              </div>
            ) : null}
          </section>
        </>
      )}

      <Link
        href="/super-admin/settings"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F4C3A] hover:underline"
      >
        <ArrowRight className="h-4 w-4" />
        العودة إلى إعدادات المنصة
      </Link>
    </div>
  );
}