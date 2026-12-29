"use client";

import { authFetch } from "@/lib/api";
import { SaqrAudioReactor, type SaqrVoiceDriver, type SaqrVoiceProviderId } from "@/lib/saqr-voice";

export interface SaqrLiveVoicePlanStatus {
  allowed: boolean;
  feature_enabled: boolean;
  monthly_minutes_limit: number | null;
  used_seconds: number;
  used_minutes: number;
  remaining_minutes: number | null;
  remaining_seconds: number | null;
  reason: "plan_disabled" | "quota_exceeded" | null;
}

export interface SaqrLiveVoiceStatus {
  enabled: boolean;
  configured: boolean;
  ready: boolean;
  provider: "gpt_live" | "eleven_realtime" | "gemini_live";
  provider_label: string;
  dialect: string;
  max_session_seconds: number;
  plan: SaqrLiveVoicePlanStatus;
}

export interface SaqrLiveConnectionPayload {
  transport: "webrtc" | "eleven_ws" | "gemini_ws";
  sdp_url?: string;
  client_secret?: string;
  signed_url?: string;
  ws_url?: string;
  model?: string;
  voice?: string;
  system_instruction?: string;
  setup_locked?: boolean;
}

export interface SaqrLiveSessionStartResponse {
  session_id: number | null;
  provider: "gpt_live" | "eleven_realtime" | "gemini_live";
  provider_label: string;
  dialect: string;
  max_session_seconds: number;
  connection: SaqrLiveConnectionPayload;
  plan: SaqrLiveVoicePlanStatus;
}

export type SaqrLiveCallState = "idle" | "connecting" | "connected" | "error";

export interface SaqrLiveCallbacks {
  onStateChange?: (state: SaqrLiveCallState, errorMessage?: string) => void;
  onSpeakingChange?: (speaking: boolean) => void;
  onTranscript?: (role: "user" | "assistant", text: string) => void;
  onTick?: (elapsedSeconds: number, maxSeconds: number) => void;
  onEnded?: (plan?: SaqrLiveVoicePlanStatus) => void;
  onNavigate?: (route: string, label: string) => void;
}

const SAQR_SCREEN_ROUTES: Record<string, { route: string; label: string }> = {
  dashboard: { route: "/admin", label: "لوحة التحكم الرئيسية" },
  pos: { route: "/admin/pos", label: "شاشة الكاشير السريع" },
  products: { route: "/admin/products", label: "إدارة المنتجات والأصناف" },
  inventory: { route: "/admin/inventory", label: "المخزون والنواقص" },
  inventory_matrix: { route: "/admin/inventory/matrix", label: "مصفوفة أرصدة المستودعات" },
  inventory_transfers: { route: "/admin/inventory/transfers", label: "التحويلات المخزنية" },
  inventory_audits: { route: "/admin/inventory/audits", label: "الجرد المخزني" },
  inventory_cycle_counts: { route: "/admin/inventory/cycle-counts", label: "الجرد الدوري وتحليل ABC" },
  inventory_batches: { route: "/admin/inventory/batches", label: "الدُفعات وتواريخ الصلاحية" },
  inventory_ledger: { route: "/admin/inventory/ledger", label: "سجل حركات المخزون" },
  inventory_waste: { route: "/admin/inventory/waste", label: "سجل الهالك والتالف" },
  inventory_warehouses: { route: "/admin/inventory/warehouses", label: "المخازن" },
  sales: { route: "/admin/sales", label: "فواتير المبيعات" },
  sales_returns: { route: "/admin/sales/returns", label: "مرتجعات المبيعات" },
  purchases: { route: "/admin/purchases", label: "المشتريات" },
  suppliers: { route: "/admin/suppliers", label: "الموردين" },
  customers: { route: "/admin/customers", label: "العملاء ومديونياتهم" },
  treasury: { route: "/admin/treasury", label: "الخزينة والنقدية" },
  expenses: { route: "/admin/treasury/expenses", label: "المصروفات" },
  shift_closing: { route: "/admin/treasury/shift-closing", label: "إغلاق الوردية" },
  delivery: { route: "/admin/delivery", label: "التوصيل والمناديب" },
  reports_sales: { route: "/admin/reports/sales", label: "تقارير المبيعات" },
  reports_inventory: { route: "/admin/reports/inventory", label: "تقارير المخزون والنواقص" },
  reports_pnl: { route: "/admin/reports/pnl", label: "تقرير الأرباح والخسائر" },
  nova: { route: "/admin/nova", label: "مركز صقر الذكي" },
  settings: { route: "/admin/settings", label: "إعدادات المتجر" },
};

export interface SaqrLiveVoiceStatusResult {
  status: SaqrLiveVoiceStatus | null;
  error?: string;
}

export async function fetchSaqrLiveVoiceStatusDetailed(): Promise<SaqrLiveVoiceStatusResult> {
  try {
    const res = await authFetch("/api/saqr/voice/status");
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success && json?.data) {
      return { status: json.data as SaqrLiveVoiceStatus };
    }
    return {
      status: null,
      error:
        typeof json?.message === "string" && json.message.trim() !== ""
          ? json.message
          : `تعذر التحقق من حالة الصوت الحي (HTTP ${res.status}).`,
    };
  } catch {
    return {
      status: null,
      error: "تعذر الاتصال بخادم الصوت الحي. تحقق من اتصال الشبكة.",
    };
  }
}

export async function fetchSaqrLiveVoiceStatus(): Promise<SaqrLiveVoiceStatus | null> {
  const result = await fetchSaqrLiveVoiceStatusDetailed();
  return result.status;
}

function downsampleFloat32(
  samples: Float32Array,
  fromRate: number,
  toRate = 16000
): Float32Array {
  if (!fromRate || fromRate === toRate || fromRate < toRate) {
    return samples;
  }
  const ratio = fromRate / toRate;
  const outputLength = Math.max(1, Math.floor(samples.length / ratio));
  const result = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const nextIdx = Math.min(samples.length - 1, idx + 1);
    const frac = pos - idx;
    result[i] = samples[idx] * (1 - frac) + samples[nextIdx] * frac;
  }
  return result;
}

function parsePcmSampleRate(mimeType?: string, fallback = 24000): number {
  if (!mimeType) return fallback;
  const match = /rate=(\d+)/i.exec(mimeType);
  if (match) {
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed >= 8000 && parsed <= 96000) {
      return parsed;
    }
  }
  return fallback;
}

function pcmFloatToBase64Int16(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToInt16Array(base64: string): Int16Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
}

/**
 * Concrete provider-agnostic Live Voice AI controller supporting:
 * - OpenAI Realtime (WebRTC)
 * - ElevenLabs Conversational AI (Signed WebSocket)
 * - Google Gemini Live Audio (Ephemeral Auth Token WebSocket)
 *
 * Pipes live AI output audio directly into speakers & SaqrAudioReactor so Saqr 3D lip-syncs in real time.
 */
export class SaqrLiveVoiceClient implements SaqrVoiceDriver {
  public providerId: SaqrVoiceProviderId = "gpt_live";
  public readonly reactor = new SaqrAudioReactor();

  private callbacks: SaqrLiveCallbacks;
  private sessionId: number | null = null;
  private maxSessionSeconds = 180;
  private startedAtMs = 0;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private speakingDecayTimer: ReturnType<typeof setTimeout> | null = null;
  private muted = false;
  private disconnected = false;

  // WebRTC (OpenAI Realtime)
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private remoteAudioEl: HTMLAudioElement | null = null;

  // WebSocket (ElevenLabs / Gemini Live)
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private inputProcessor: ScriptProcessorNode | null = null;
  private playbackCtx: AudioContext | null = null;
  private playbackDest: MediaStreamAudioDestinationNode | null = null;
  private activeOutputSources = new Set<AudioBufferSourceNode>();
  private nextPlaybackTime = 0;

  constructor(callbacks: SaqrLiveCallbacks = {}) {
    this.callbacks = callbacks;
  }

  getOutputStream(): MediaStream | null {
    return this.remoteStream;
  }

  getAudioElement(): HTMLAudioElement | null {
    return this.remoteAudioEl;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.localStream?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    if (muted && this.providerId === "gemini_live" && this.ws?.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
      } catch {
        // ignore
      }
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  async connect(pageContext?: string): Promise<void> {
    this.disconnected = false;
    this.callbacks.onStateChange?.("connecting");

    try {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        throw new Error("المتصفح لا يدعم الوصول للميكروفون للمكالمة الصوتية الحية.");
      }

      // Pre-unlock playback AudioContext inside the user's click gesture so browser autoplay never mutes AI voice
      if (typeof window !== "undefined") {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.playbackCtx = new AudioCtx();
          void this.playbackCtx.resume().catch(() => {});
        }
      }

      // 1. Request microphone first so permission errors don't consume server session quota
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      this.localStream = micStream;

      // 2. Ask Laravel backend to validate plan/quota & mint ephemeral provider credentials
      const res = await authFetch("/api/saqr/voice/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page_context: pageContext }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.success || !json?.data) {
        throw new Error(json?.message || "تعذر بدء المكالمة الصوتية الحية.");
      }

      const data = json.data as SaqrLiveSessionStartResponse;
      this.sessionId = data.session_id;
      this.providerId = data.provider;
      this.maxSessionSeconds = data.max_session_seconds || 180;

      // 3. Connect via provider transport
      if (data.connection.transport === "webrtc") {
        await this.connectOpenAiWebRtc(data.connection, micStream);
      } else if (data.connection.transport === "eleven_ws") {
        await this.connectElevenLabsWs(data.connection, micStream);
      } else if (data.connection.transport === "gemini_ws") {
        await this.connectGeminiLiveWs(data.connection, micStream);
      } else {
        throw new Error("بروتوكول الاتصال غير مدعوم.");
      }

      this.startedAtMs = Date.now();
      this.callbacks.onStateChange?.("connected");
      this.startCountdownTimer();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "فشل الاتصال بالصوت الحي.";
      await this.disconnect("failed");
      this.callbacks.onStateChange?.("error", msg);
    }
  }

  async disconnect(finalStatus: "completed" | "failed" = "completed"): Promise<void> {
    if (this.disconnected && !this.sessionId) {
      return;
    }
    this.disconnected = true;

    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.speakingDecayTimer) {
      clearTimeout(this.speakingDecayTimer);
      this.speakingDecayTimer = null;
    }

    this.callbacks.onSpeakingChange?.(false);
    this.stopPlaybackQueue();

    try {
      this.dc?.close();
    } catch {
      // ignore
    }
    try {
      this.pc?.close();
    } catch {
      // ignore
    }
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
    try {
      this.inputProcessor?.disconnect();
    } catch {
      // ignore
    }
    try {
      void this.inputCtx?.close();
    } catch {
      // ignore
    }
    try {
      void this.playbackCtx?.close();
    } catch {
      // ignore
    }

    this.localStream?.getTracks().forEach((t) => t.stop());
    if (this.remoteAudioEl) {
      this.remoteAudioEl.pause();
      this.remoteAudioEl.srcObject = null;
    }

    this.reactor.detach();

    const activeSessionId = this.sessionId;
    const elapsedSeconds = this.startedAtMs > 0
      ? Math.max(1, Math.round((Date.now() - this.startedAtMs) / 1000))
      : 0;

    this.sessionId = null;
    this.startedAtMs = 0;
    this.pc = null;
    this.dc = null;
    this.ws = null;
    this.localStream = null;
    this.remoteStream = null;
    this.remoteAudioEl = null;
    this.inputCtx = null;
    this.inputProcessor = null;
    this.playbackCtx = null;
    this.playbackDest = null;

    let updatedPlan: SaqrLiveVoicePlanStatus | undefined;
    if (activeSessionId) {
      try {
        const res = await authFetch(`/api/saqr/voice/session/${activeSessionId}/finish`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            duration_seconds: elapsedSeconds,
            status: finalStatus,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (json?.data?.plan) {
          updatedPlan = json.data.plan as SaqrLiveVoicePlanStatus;
        }
      } catch {
        // best-effort usage close
      }
    }

    if (finalStatus !== "failed") {
      this.callbacks.onStateChange?.("idle");
    }
    this.callbacks.onEnded?.(updatedPlan);
  }

  private startCountdownTimer(): void {
    this.tickTimer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - this.startedAtMs) / 1000);
      this.callbacks.onTick?.(elapsed, this.maxSessionSeconds);
      if (elapsed >= this.maxSessionSeconds) {
        void this.disconnect("completed");
      }
    }, 1000);
  }

  private markAssistantSpeaking(durationMs = 550): void {
    this.callbacks.onSpeakingChange?.(true);
    if (this.speakingDecayTimer) {
      clearTimeout(this.speakingDecayTimer);
    }
    this.speakingDecayTimer = setTimeout(() => {
      this.callbacks.onSpeakingChange?.(false);
    }, durationMs);
  }

  private async executeLiveTool(
    toolName: string,
    rawParams: Record<string, unknown>
  ): Promise<{ ok: boolean; result: string }> {
    if (toolName === "navigate_to_page") {
      const rawScreen = String(rawParams?.screen ?? "").trim();
      const normalizedKey = rawScreen.toLowerCase();
      let target = SAQR_SCREEN_ROUTES[normalizedKey];

      if (!target && rawScreen.startsWith("/admin")) {
        const matched = Object.values(SAQR_SCREEN_ROUTES).find((item) => item.route === rawScreen);
        target = matched ?? { route: rawScreen, label: rawScreen };
      }

      if (!target) {
        return {
          ok: false,
          result: `الشاشة المطلوبة (${rawScreen || "غير محددة"}) غير معروفة. الشاشات المتاحة: ${Object.keys(SAQR_SCREEN_ROUTES).join(", ")}`,
        };
      }

      this.callbacks.onNavigate?.(target.route, target.label);
      return {
        ok: true,
        result: `تم فتح شاشة ${target.label} (${target.route}) أمام المستخدم بنجاح.`,
      };
    }

    if (toolName === "query_store_data") {
      const action = String(rawParams?.action ?? "").trim();
      if (!action) {
        return {
          ok: false,
          result: "يجب تحديد نوع الاستعلام (action) مثل low_stock أو sales_summary.",
        };
      }

      const body: Record<string, unknown> = { action };
      if (typeof rawParams?.period === "string" && rawParams.period.trim()) {
        body.period = rawParams.period.trim();
      }
      if (typeof rawParams?.query === "string" && rawParams.query.trim()) {
        body.query = rawParams.query.trim();
      }
      if (typeof rawParams?.limit === "number" && Number.isFinite(rawParams.limit)) {
        body.limit = Math.max(1, Math.min(15, Math.round(rawParams.limit)));
      }

      try {
        const res = await authFetch("/api/saqr/voice/tool", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success || !json?.data) {
          return {
            ok: false,
            result:
              typeof json?.message === "string" && json.message.trim()
                ? json.message
                : `تعذر جلب بيانات المتجر حالياً (HTTP ${res.status}).`,
          };
        }

        return {
          ok: true,
          result: JSON.stringify({
            summary: json.data.summary,
            data: json.data.data,
            suggested_route: json.data.suggested_route,
          }),
        };
      } catch {
        return {
          ok: false,
          result: "حدث خطأ في الاتصال بالخادم أثناء جلب بيانات المتجر.",
        };
      }
    }

    return {
      ok: false,
      result: `الأداة ${toolName} غير مدعومة حالياً.`,
    };
  }

  private async connectOpenAiWebRtc(
    conn: SaqrLiveConnectionPayload,
    micStream: MediaStream
  ): Promise<void> {
    if (!conn.client_secret || !conn.sdp_url) {
      throw new Error("بيانات جلسة OpenAI Realtime غير مكتملة.");
    }

    const pc = new RTCPeerConnection();
    this.pc = pc;

    const audioEl = document.createElement("audio");
    audioEl.autoplay = true;
    this.remoteAudioEl = audioEl;

    pc.ontrack = (event) => {
      const stream = event.streams[0];
      if (!stream) return;
      this.remoteStream = stream;
      audioEl.srcObject = stream;
      void audioEl.play().catch(() => {});
      this.reactor.attachMediaStream(stream);
      this.reactor.resumeIfSuspended();
    };

    micStream.getTracks().forEach((track) => pc.addTrack(track, micStream));

    const dc = pc.createDataChannel("oai-events");
    this.dc = dc;
    dc.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.type === "response.audio.delta" || msg.type === "output_audio_buffer.started") {
          this.markAssistantSpeaking(700);
        } else if (msg.type === "output_audio_buffer.stopped" || msg.type === "response.done") {
          this.callbacks.onSpeakingChange?.(false);
        } else if (msg.type === "response.audio_transcript.done" && typeof msg.transcript === "string") {
          this.callbacks.onTranscript?.("assistant", msg.transcript);
        } else if (
          msg.type === "conversation.item.input_audio_transcription.completed" &&
          typeof msg.transcript === "string"
        ) {
          this.callbacks.onTranscript?.("user", msg.transcript);
        } else if (
          msg.type === "response.function_call_arguments.done" &&
          typeof msg.name === "string" &&
          typeof msg.call_id === "string"
        ) {
          let parsedArgs: Record<string, unknown> = {};
          try {
            parsedArgs = JSON.parse(String(msg.arguments || "{}")) as Record<string, unknown>;
          } catch {
            parsedArgs = {};
          }
          void this.executeLiveTool(msg.name, parsedArgs).then(({ result }) => {
            if (dc.readyState === "open") {
              dc.send(
                JSON.stringify({
                  type: "conversation.item.create",
                  item: {
                    type: "function_call_output",
                    call_id: msg.call_id,
                    output: result,
                  },
                })
              );
              dc.send(JSON.stringify({ type: "response.create" }));
            }
          });
        }
      } catch {
        // ignore non-JSON events
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    const sdpRes = await fetch(conn.sdp_url, {
      method: "POST",
      body: offer.sdp,
      headers: {
        Authorization: `Bearer ${conn.client_secret}`,
        "Content-Type": "application/sdp",
      },
    });

    if (!sdpRes.ok) {
      throw new Error(`فشل ربط WebRTC مع OpenAI Realtime (HTTP ${sdpRes.status}).`);
    }

    const answerSdp = await sdpRes.text();
    await pc.setRemoteDescription({ type: "answer", sdp: answerSdp });
  }

  private stopPlaybackQueue(): void {
    for (const src of this.activeOutputSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeOutputSources.clear();
    if (this.playbackCtx) {
      this.nextPlaybackTime = this.playbackCtx.currentTime;
    } else {
      this.nextPlaybackTime = 0;
    }
    this.callbacks.onSpeakingChange?.(false);
  }

  private setupWsAudioPipeline(
    micStream: MediaStream,
    onMicChunk: (base64Pcm16: string) => void
  ): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    // Input capture resampled reliably to 16kHz PCM16 regardless of OS/mic hardware sample rate (e.g. 48kHz on Windows)
    const inCtx = new AudioCtx();
    this.inputCtx = inCtx;
    void inCtx.resume().catch(() => {});

    const source = inCtx.createMediaStreamSource(micStream);
    const processor = inCtx.createScriptProcessor(2048, 1, 1);
    const zeroGain = inCtx.createGain();
    zeroGain.gain.value = 0;
    this.inputProcessor = processor;

    processor.onaudioprocess = (ev) => {
      if (this.muted || this.disconnected) return;
      const rawSamples = ev.inputBuffer.getChannelData(0);
      const resampled = downsampleFloat32(rawSamples, inCtx.sampleRate, 16000);
      onMicChunk(pcmFloatToBase64Int16(resampled));
    };

    source.connect(processor);
    processor.connect(zeroGain);
    zeroGain.connect(inCtx.destination);

    // Output playback: connect directly to speakers (outCtx.destination) AND MediaStreamDestination for 3D lip-sync
    const outCtx = this.playbackCtx && this.playbackCtx.state !== "closed"
      ? this.playbackCtx
      : new AudioCtx();
    this.playbackCtx = outCtx;
    void outCtx.resume().catch(() => {});

    const dest = outCtx.createMediaStreamDestination();
    this.playbackDest = dest;
    this.nextPlaybackTime = outCtx.currentTime;

    this.remoteStream = dest.stream;
    this.reactor.attachMediaStream(dest.stream);
    this.reactor.resumeIfSuspended();
  }

  private playPcm16Base64(base64: string, sampleRate: number): void {
    const outCtx = this.playbackCtx;
    const dest = this.playbackDest;
    if (!outCtx || !dest) return;

    if (outCtx.state === "suspended") {
      void outCtx.resume().catch(() => {});
    }

    const int16 = base64ToInt16Array(base64);
    if (int16.length === 0) return;

    const buffer = outCtx.createBuffer(1, int16.length, sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < int16.length; i++) {
      channel[i] = int16[i] / 32768;
    }

    const src = outCtx.createBufferSource();
    src.buffer = buffer;
    // Direct speaker output guarantees audible playback across Chrome/Edge/Safari without detached <audio> silence
    src.connect(outCtx.destination);
    // Parallel feed into MediaStreamDestination drives SaqrAudioReactor 3D lip-sync
    src.connect(dest);

    this.activeOutputSources.add(src);
    src.onended = () => {
      this.activeOutputSources.delete(src);
      try {
        src.disconnect();
      } catch {
        // ignore
      }
    };

    const startAt = Math.max(outCtx.currentTime + 0.015, this.nextPlaybackTime);
    src.start(startAt);
    this.nextPlaybackTime = startAt + buffer.duration;
    this.markAssistantSpeaking(Math.max(450, Math.round(buffer.duration * 1000) + 250));
  }

  private async connectElevenLabsWs(
    conn: SaqrLiveConnectionPayload,
    micStream: MediaStream
  ): Promise<void> {
    if (!conn.signed_url) {
      throw new Error("رابط ElevenLabs الموقّع غير متوفر.");
    }

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(conn.signed_url!);
      this.ws = ws;

      ws.onopen = () => {
        this.setupWsAudioPipeline(micStream, (base64Pcm16) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ user_audio_chunk: base64Pcm16 }));
          }
        });
        resolve();
      };

      ws.onerror = () => reject(new Error("تعذر فتح اتصال WebSocket مع ElevenLabs Realtime."));
      ws.onclose = () => {
        if (!this.disconnected) {
          void this.disconnect("completed");
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.type === "audio" && msg.audio_event?.audio_base_64) {
            this.playPcm16Base64(msg.audio_event.audio_base_64, 16000);
          } else if (msg.type === "interruption") {
            this.stopPlaybackQueue();
          } else if (msg.type === "agent_response" && msg.agent_response_event?.agent_response) {
            this.callbacks.onTranscript?.("assistant", msg.agent_response_event.agent_response);
          } else if (msg.type === "user_transcript" && msg.user_transcription_event?.user_transcript) {
            this.callbacks.onTranscript?.("user", msg.user_transcription_event.user_transcript);
          } else if (msg.type === "ping" && msg.ping_event?.event_id) {
            ws.send(JSON.stringify({ type: "pong", event_id: msg.ping_event.event_id }));
          } else if (msg.type === "client_tool_call" && msg.client_tool_call?.tool_name) {
            const call = msg.client_tool_call as {
              tool_name: string;
              tool_call_id: string;
              parameters?: Record<string, unknown>;
              expects_response?: boolean;
            };
            void this.executeLiveTool(call.tool_name, call.parameters ?? {}).then(({ ok, result }) => {
              if (call.expects_response !== false && ws.readyState === WebSocket.OPEN) {
                ws.send(
                  JSON.stringify({
                    type: "client_tool_result",
                    tool_call_id: call.tool_call_id,
                    result,
                    is_error: !ok,
                  })
                );
              }
            });
          }
        } catch {
          // ignore
        }
      };
    });
  }

  private async connectGeminiLiveWs(
    conn: SaqrLiveConnectionPayload,
    micStream: MediaStream
  ): Promise<void> {
    if (!conn.ws_url) {
      throw new Error("رابط اتصال Gemini Live غير متوفر.");
    }

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(conn.ws_url!);
      this.ws = ws;
      let setupReady = false;
      let settled = false;
      let greeted = false;
      let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
      let pendingUserTranscript = "";
      let pendingAssistantTranscript = "";

      const flushTranscripts = () => {
        const userText = pendingUserTranscript.trim();
        const assistantText = pendingAssistantTranscript.trim();
        pendingUserTranscript = "";
        pendingAssistantTranscript = "";
        if (userText) {
          this.callbacks.onTranscript?.("user", userText);
        }
        if (assistantText) {
          this.callbacks.onTranscript?.("assistant", assistantText);
        }
      };

      const finishSetup = (fromServerSetupComplete: boolean) => {
        if (setupReady) return;
        setupReady = true;
        if (fallbackTimer) {
          clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        if (!settled) {
          settled = true;
          resolve();
        }
        // Trigger a brief spoken welcome once setupComplete arrives so user immediately hears Saqr is live
        if (fromServerSetupComplete && !greeted && ws.readyState === WebSocket.OPEN) {
          greeted = true;
          try {
            ws.send(
              JSON.stringify({
                clientContent: {
                  turns: [
                    {
                      role: "user",
                      parts: [
                        {
                          text: "مرحباً يا صقر، رحّب بي بجملة قصيرة جداً باللهجة المصرية وقل إنك سامعني وجاهز تساعدني.",
                        },
                      ],
                    },
                  ],
                  turnComplete: true,
                },
              })
            );
          } catch {
            // ignore greeting trigger failures
          }
        }
      };

      ws.onopen = () => {
        // When server locked bidiGenerateContentSetup into the ephemeral token, send minimal { setup: { model } }
        const modelName = conn.model || "models/gemini-2.5-flash-native-audio-preview-12-2025";
        const setupPayload = conn.setup_locked
          ? { setup: { model: modelName } }
          : {
              setup: {
                model: modelName,
                generationConfig: {
                  responseModalities: ["AUDIO"],
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: {
                        voiceName: conn.voice || "Puck",
                      },
                    },
                  },
                },
                systemInstruction: conn.system_instruction
                  ? { parts: [{ text: conn.system_instruction }] }
                  : undefined,
                inputAudioTranscription: {},
                outputAudioTranscription: {},
              },
            };

        ws.send(JSON.stringify(setupPayload));

        this.setupWsAudioPipeline(micStream, (base64Pcm16) => {
          if (setupReady && ws.readyState === WebSocket.OPEN) {
            // Use modern realtimeInput.audio (legacy mediaChunks is silently ignored on newer Gemini Live models)
            ws.send(
              JSON.stringify({
                realtimeInput: {
                  audio: {
                    mimeType: "audio/pcm;rate=16000",
                    data: base64Pcm16,
                  },
                },
              })
            );
          }
        });

        fallbackTimer = setTimeout(() => {
          finishSetup(false);
        }, 2500);
      };

      ws.onerror = () => {
        if (fallbackTimer) {
          clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        if (!settled) {
          settled = true;
          reject(new Error("تعذر فتح اتصال WebSocket مع Google Gemini Live."));
        }
      };

      ws.onclose = (ev) => {
        if (fallbackTimer) {
          clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        flushTranscripts();
        const abnormal = ev.code !== 1000 && ev.code !== 1005;
        const reason = ev.reason ? ` (${ev.reason})` : "";
        if (!settled) {
          settled = true;
          reject(
            new Error(
              abnormal
                ? `تم إغلاق اتصال Gemini Live برمز ${ev.code}${reason}`
                : "تم إغلاق اتصال Gemini Live قبل اكتمال الإعداد."
            )
          );
          return;
        }
        if (!this.disconnected) {
          if (abnormal) {
            void this.disconnect("failed").then(() => {
              this.callbacks.onStateChange?.(
                "error",
                `انقطع اتصال Gemini Live (رمز ${ev.code})${reason}`
              );
            });
          } else {
            void this.disconnect("completed");
          }
        }
      };

      ws.onmessage = async (event) => {
        try {
          const text =
            typeof event.data === "string"
              ? event.data
              : event.data instanceof Blob
                ? await event.data.text()
                : "";
          if (!text) return;
          const msg = JSON.parse(text);

          if (msg?.setupComplete !== undefined) {
            finishSetup(true);
            return;
          }

          if (Array.isArray(msg?.toolCall?.functionCalls) && msg.toolCall.functionCalls.length > 0) {
            const calls = msg.toolCall.functionCalls as Array<{
              id?: string;
              name: string;
              args?: Record<string, unknown>;
            }>;
            void Promise.all(
              calls.map(async (fc) => {
                const { ok, result } = await this.executeLiveTool(fc.name, fc.args ?? {});
                return {
                  id: fc.id,
                  name: fc.name,
                  response: ok ? { result } : { error: result },
                };
              })
            ).then((functionResponses) => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ toolResponse: { functionResponses } }));
              }
            });
            return;
          }

          if (msg?.serverContent?.interrupted) {
            this.stopPlaybackQueue();
            flushTranscripts();
            return;
          }

          const inTranscript = msg?.serverContent?.inputTranscription?.text;
          if (typeof inTranscript === "string" && inTranscript) {
            pendingUserTranscript += inTranscript;
          }

          const outTranscript = msg?.serverContent?.outputTranscription?.text;
          if (typeof outTranscript === "string" && outTranscript) {
            pendingAssistantTranscript += outTranscript;
          }

          const parts = msg?.serverContent?.modelTurn?.parts;
          if (Array.isArray(parts)) {
            for (const part of parts) {
              if (part?.inlineData?.data) {
                const rate = parsePcmSampleRate(part.inlineData.mimeType, 24000);
                this.playPcm16Base64(part.inlineData.data, rate);
              }
              if (
                !part?.thought &&
                typeof part?.text === "string" &&
                part.text.trim()
              ) {
                pendingAssistantTranscript += part.text;
              }
            }
          }

          if (msg?.serverContent?.turnComplete) {
            flushTranscripts();
          }
        } catch {
          // ignore
        }
      };
    });
  }
}
