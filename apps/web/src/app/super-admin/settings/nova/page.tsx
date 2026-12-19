"use client";

import { useEffect, useState } from "react";
import { Save, Sparkles, ArrowRight, Mic, ShieldCheck, CheckCircle2, Radio } from "lucide-react";
import Link from "next/link";
import { authFetch } from "@/lib/api";

type LiveVoiceProvider = "gpt_live" | "eleven_realtime" | "gemini_live";
type VoiceDialect = "ar-EG" | "ar-SA" | "ar";

export default function SuperAdminNovaSettingsPage() {
  // Text AI (OpenAI-compatible)
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("gpt-4o-mini");
  const [apiKey, setApiKey] = useState("");
  const [maskedNovaKey, setMaskedNovaKey] = useState("");

  // Live Voice AI (Saqr 3D)
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceProvider, setVoiceProvider] = useState<LiveVoiceProvider>("gpt_live");
  const [voiceDialect, setVoiceDialect] = useState<VoiceDialect>("ar-EG");
  const [maxSessionSeconds, setMaxSessionSeconds] = useState("180");
  const [voiceSystemPrompt, setVoiceSystemPrompt] = useState("");

  // Provider-specific fields
  const [openaiVoiceKey, setOpenaiVoiceKey] = useState("");
  const [maskedOpenaiVoiceKey, setMaskedOpenaiVoiceKey] = useState("");
  const [openaiVoiceModel, setOpenaiVoiceModel] = useState("gpt-4o-realtime-preview");
  const [openaiVoiceName, setOpenaiVoiceName] = useState("ash");

  const [elevenKey, setElevenKey] = useState("");
  const [maskedElevenKey, setMaskedElevenKey] = useState("");
  const [elevenAgentId, setElevenAgentId] = useState("");

  const [geminiKey, setGeminiKey] = useState("");
  const [maskedGeminiKey, setMaskedGeminiKey] = useState("");
  const [geminiModel, setGeminiModel] = useState("models/gemini-2.5-flash-native-audio-preview-12-2025");
  const [geminiVoiceName, setGeminiVoiceName] = useState("Puck");

  const [loading, setLoading] = useState(true);
  const [savingText, setSavingText] = useState(false);
  const [savingVoice, setSavingVoice] = useState(false);
  const [message, setMessage] = useState("");
  const [voiceMessage, setVoiceMessage] = useState("");
  const [error, setError] = useState("");
  const [voiceError, setVoiceError] = useState("");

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

  const handleSaveTextAi = async () => {
    setSavingText(true);
    setMessage("");
    setError("");
    try {
      const settings: Record<string, string> = {
        nova_base_url: baseUrl,
        nova_model: model,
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
      setMessage("تم حفظ إعدادات مزود الدردشة النصية (صقر AI) بنجاح.");
      setApiKey("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "حدث خطأ أثناء الحفظ.");
    } finally {
      setSavingText(false);
    }
  };

  const handleSaveLiveVoice = async () => {
    setSavingVoice(true);
    setVoiceMessage("");
    setVoiceError("");
    try {
      const clampedSeconds = Math.max(30, Math.min(1800, Number(maxSessionSeconds) || 180));
      const settings: Record<string, string> = {
        saqr_voice_enabled: voiceEnabled ? "1" : "0",
        saqr_voice_provider: voiceProvider,
        saqr_voice_dialect: voiceDialect,
        saqr_voice_max_session_seconds: String(clampedSeconds),
        saqr_voice_system_prompt: voiceSystemPrompt.trim(),
        saqr_voice_openai_model: openaiVoiceModel.trim(),
        saqr_voice_openai_voice: openaiVoiceName.trim(),
        saqr_voice_elevenlabs_agent_id: elevenAgentId.trim(),
        saqr_voice_gemini_model: geminiModel.trim(),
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

      setMaxSessionSeconds(String(clampedSeconds));
      setOpenaiVoiceKey("");
      setElevenKey("");
      setGeminiKey("");
      setVoiceMessage("تم حفظ إعدادات الصوت الحي لشخصية «صقر 3D» وتشفير المفاتيح بنجاح.");
    } catch (e) {
      setVoiceError(e instanceof Error ? e.message : "حدث خطأ أثناء حفظ إعدادات الصوت الحي.");
    } finally {
      setSavingVoice(false);
    }
  };

  return (
    <div dir="rtl" className="max-w-3xl mx-auto p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="size-11 rounded-2xl bg-[#0F4C3A] text-[#F6C667] flex items-center justify-center shadow-sm">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">إعدادات مزود صقر الذكي والصوت الحي (AI)</h1>
            <p className="text-sm text-gray-500">
              تحكم بمفاتيح الذكاء الاصطناعي النصي والصوتي المشفّرة وحدود الاستهلاك عبر الباقات
            </p>
          </div>
        </div>
        <Link
          href="/super-admin/plans"
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-[#0F4C3A] hover:bg-emerald-100 transition-colors"
        >
          تعديل حدود الباقات (الليمت)
        </Link>
      </div>

      {loading ? (
        <p className="text-gray-500">جاري التحميل...</p>
      ) : (
        <>
          {/* Section 1: Live Voice AI for Saqr 3D */}
          <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-xl bg-emerald-50 text-[#0F4C3A] flex items-center justify-center">
                  <Mic className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-gray-900">
                    الصوت الحي لشخصية «صقر 3D» (Live Voice AI)
                  </h2>
                  <p className="text-xs text-gray-500">
                    يتم إصدار رمز جلسة مؤقت من الخادم لكل مكالمة — مفاتيح API لا تصل لمتصفح العميل أبداً
                  </p>
                </div>
              </div>

              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none rounded-xl border border-gray-200 px-3 py-1.5 bg-gray-50">
                <input
                  type="checkbox"
                  checked={voiceEnabled}
                  onChange={(e) => setVoiceEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-[#0F4C3A] focus:ring-[#0F4C3A]"
                />
                <span className="text-xs font-bold text-gray-800">
                  {voiceEnabled ? "مفعّل على المنصة" : "معطّل حالياً"}
                </span>
              </label>
            </div>

            {/* Provider selector cards */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-gray-700 block">اختر مزود الصوت الحي النشط:</span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      id: "gpt_live",
                      title: "OpenAI Realtime",
                      sub: "GPT-4o / GPT-Live (WebRTC)",
                      hasKey: Boolean(maskedOpenaiVoiceKey),
                    },
                    {
                      id: "eleven_realtime",
                      title: "ElevenLabs Realtime",
                      sub: "Conversational AI (WebSocket)",
                      hasKey: Boolean(maskedElevenKey && elevenAgentId),
                    },
                    {
                      id: "gemini_live",
                      title: "Gemini Live Audio",
                      sub: "Gemini Native Audio (WebSocket)",
                      hasKey: Boolean(maskedGeminiKey),
                    },
                  ] as const
                ).map((item) => {
                  const active = voiceProvider === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setVoiceProvider(item.id)}
                      className={`text-right rounded-xl border p-3 transition-all ${
                        active
                          ? "border-[#0F4C3A] bg-emerald-50/70 ring-1 ring-[#0F4C3A]"
                          : "border-gray-200 hover:border-gray-300 bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
                          <Radio className={`size-3.5 ${active ? "text-[#0F4C3A]" : "text-gray-400"}`} />
                          {item.title}
                        </span>
                        {item.hasKey ? (
                          <CheckCircle2 className="size-3.5 text-emerald-600 shrink-0" />
                        ) : null}
                      </div>
                      <p className="text-[11px] text-gray-500 mt-1">{item.sub}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Provider-specific credentials */}
            {voiceProvider === "gpt_live" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-gray-50/80 border border-gray-200/80 p-4">
                <label className="block space-y-1 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-800">OpenAI Realtime API Key</span>
                    {maskedOpenaiVoiceKey ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        <ShieldCheck className="size-3" /> محفوظ: {maskedOpenaiVoiceKey}
                      </span>
                    ) : null}
                  </div>
                  <input
                    type="password"
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                    placeholder={
                      maskedOpenaiVoiceKey
                        ? "اتركه فارغاً للإبقاء على المفتاح المشفّر الحالي"
                        : "sk-..."
                    }
                    value={openaiVoiceKey}
                    onChange={(e) => setOpenaiVoiceKey(e.target.value)}
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-gray-800">اسم الموديل (Model)</span>
                  <input
                    type="text"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-mono"
                    placeholder="gpt-4o-realtime-preview"
                    value={openaiVoiceModel}
                    onChange={(e) => setOpenaiVoiceModel(e.target.value)}
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-gray-800">نبرة الصوت (Voice)</span>
                  <select
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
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
                </label>
              </div>
            ) : null}

            {voiceProvider === "eleven_realtime" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-gray-50/80 border border-gray-200/80 p-4">
                <label className="block space-y-1 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-800">ElevenLabs API Key</span>
                    {maskedElevenKey ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        <ShieldCheck className="size-3" /> محفوظ: {maskedElevenKey}
                      </span>
                    ) : null}
                  </div>
                  <input
                    type="password"
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                    placeholder={
                      maskedElevenKey
                        ? "اتركه فارغاً للإبقاء على المفتاح المشفّر الحالي"
                        : "sk_..."
                    }
                    value={elevenKey}
                    onChange={(e) => setElevenKey(e.target.value)}
                  />
                </label>

                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs font-bold text-gray-800">معرّف الوكيل الصوتي (Agent ID)</span>
                  <input
                    type="text"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-mono"
                    placeholder="agent_xxxxxxxxxxxxxxxx"
                    value={elevenAgentId}
                    onChange={(e) => setElevenAgentId(e.target.value)}
                  />
                </label>
              </div>
            ) : null}

            {voiceProvider === "gemini_live" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-gray-50/80 border border-gray-200/80 p-4">
                <label className="block space-y-1 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-800">Google Gemini API Key</span>
                    {maskedGeminiKey ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        <ShieldCheck className="size-3" /> محفوظ: {maskedGeminiKey}
                      </span>
                    ) : null}
                  </div>
                  <input
                    type="password"
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                    placeholder={
                      maskedGeminiKey
                        ? "اتركه فارغاً للإبقاء على المفتاح المشفّر الحالي"
                        : "AIza..."
                    }
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-gray-800">اسم الموديل (Model)</span>
                  <input
                    type="text"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-mono"
                    placeholder="models/gemini-2.5-flash-native-audio-preview-12-2025"
                    value={geminiModel}
                    onChange={(e) => setGeminiModel(e.target.value)}
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-gray-800">صوت Gemini</span>
                  <select
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                    value={geminiVoiceName}
                    onChange={(e) => setGeminiVoiceName(e.target.value)}
                  >
                    <option value="Puck">Puck (نشيط وواضح)</option>
                    <option value="Charon">Charon (هادئ ورصين)</option>
                    <option value="Kore">Kore (دافئ)</option>
                    <option value="Fenrir">Fenrir (عميق)</option>
                    <option value="Aoede">Aoede (سلس)</option>
                  </select>
                </label>
              </div>
            ) : null}

            {/* Dialect + Session cap + Custom System Prompt */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-gray-800">لهجة «صقر» الافتراضية</span>
                <select
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  value={voiceDialect}
                  onChange={(e) => setVoiceDialect(e.target.value as VoiceDialect)}
                >
                  <option value="ar-EG">مصري (عامية مصرية واضحة وودودة)</option>
                  <option value="ar-SA">خليجي / سعودي</option>
                  <option value="ar">عربي فصيح مبسّط</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-gray-800">أقصى مدة للمكالمة الواحدة (ثانية)</span>
                <input
                  type="number"
                  min={30}
                  max={1800}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  value={maxSessionSeconds}
                  onChange={(e) => setMaxSessionSeconds(e.target.value)}
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-bold text-gray-800">
                  تعليمات شخصية «صقر» (اختياري — اتركه فارغاً لاستخدام التعليمات المصرية الافتراضية)
                </span>
                <textarea
                  rows={3}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  placeholder="أنت صقر المساعد الذكي لنظام مقترن كاشير، تتحدث باللهجة المصرية..."
                  value={voiceSystemPrompt}
                  onChange={(e) => setVoiceSystemPrompt(e.target.value)}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={handleSaveLiveVoice}
                disabled={savingVoice}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C3A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0A3A2C] disabled:opacity-60 transition-colors"
              >
                <Save className="h-4 w-4" />
                {savingVoice ? "جاري الحفظ..." : "حفظ إعدادات الصوت الحي"}
              </button>
              <span className="text-[11px] text-gray-500">
                الشرح الصوتي للجولات التفاعلية يعمل محلياً بصوت مصري مسجّل بتكلفة 0$.
              </span>
            </div>

            {voiceMessage ? <p className="text-sm font-medium text-emerald-700">{voiceMessage}</p> : null}
            {voiceError ? <p className="text-sm font-medium text-red-600">{voiceError}</p> : null}
          </div>

          {/* Section 2: Text AI (OpenAI-compatible) */}
          <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="border-b border-gray-100 pb-3">
              <h2 className="text-base font-bold text-gray-900">مزود الدردشة النصية وتحليل البيانات (OpenAI-compatible)</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                مفتاح المنصة الافتراضي للمحادثات النصية. متاجر Enterprise يمكنها أيضاً استخدام مفتاح خاص (BYOK).
              </p>
            </div>

            <label className="block space-y-1">
              <span className="text-sm font-medium text-gray-800">عنوان API (Base URL)</span>
              <input
                type="url"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                placeholder="https://api.openai.com/v1"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-sm font-medium text-gray-800">الموديل</span>
              <input
                type="text"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />
            </label>
            <label className="block space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-800">مفتاح API</span>
                {maskedNovaKey ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    <ShieldCheck className="size-3" /> محفوظ: {maskedNovaKey}
                  </span>
                ) : null}
              </div>
              <input
                type="password"
                autoComplete="new-password"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                placeholder="اتركه فارغاً للإبقاء على المفتاح الحالي"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
              />
            </label>
            <button
              type="button"
              onClick={handleSaveTextAi}
              disabled={savingText}
              className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-4 py-2 text-sm font-bold text-white hover:bg-gray-800 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {savingText ? "جاري الحفظ..." : "حفظ إعدادات الدردشة النصية"}
            </button>
            {message ? <p className="text-sm font-medium text-emerald-700">{message}</p> : null}
            {error ? <p className="text-sm font-medium text-red-600">{error}</p> : null}
          </div>
        </>
      )}

      <Link
        href="/super-admin/settings"
        className="inline-flex items-center gap-1 text-sm text-[#0F4C3A] hover:underline"
      >
        <ArrowRight className="h-4 w-4" />
        العودة إلى إعدادات المنصة
      </Link>
    </div>
  );
}