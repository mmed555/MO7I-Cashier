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
}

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
 * Pipes live AI output audio directly into SaqrAudioReactor so Saqr 3D lip-syncs in real time.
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

      // 1. Request microphone first so permission errors don't consume server session quota
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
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

  private setupWsAudioPipeline(
    micStream: MediaStream,
    onMicChunk: (base64Pcm16: string) => void
  ): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    // Input capture at 16kHz PCM16
    const inCtx = new AudioCtx({ sampleRate: 16000 });
    this.inputCtx = inCtx;
    const source = inCtx.createMediaStreamSource(micStream);
    const processor = inCtx.createScriptProcessor(4096, 1, 1);
    this.inputProcessor = processor;

    processor.onaudioprocess = (ev) => {
      if (this.muted || this.disconnected) return;
      const samples = ev.inputBuffer.getChannelData(0);
      onMicChunk(pcmFloatToBase64Int16(samples));
    };

    source.connect(processor);
    processor.connect(inCtx.destination);

    // Output playback routed through MediaStreamDestination so SaqrAudioReactor animates in real time
    const outCtx = new AudioCtx();
    this.playbackCtx = outCtx;
    const dest = outCtx.createMediaStreamDestination();
    this.playbackDest = dest;
    this.nextPlaybackTime = outCtx.currentTime;

    const audioEl = document.createElement("audio");
    audioEl.autoplay = true;
    audioEl.srcObject = dest.stream;
    void audioEl.play().catch(() => {});
    this.remoteAudioEl = audioEl;
    this.remoteStream = dest.stream;
    this.reactor.attachMediaStream(dest.stream);
    this.reactor.resumeIfSuspended();
  }

  private playPcm16Base64(base64: string, sampleRate: number): void {
    const outCtx = this.playbackCtx;
    const dest = this.playbackDest;
    if (!outCtx || !dest) return;

    const int16 = base64ToInt16Array(base64);
    if (int16.length === 0) return;

    const buffer = outCtx.createBuffer(1, int16.length, sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < int16.length; i++) {
      channel[i] = int16[i] / 32768;
    }

    const src = outCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(dest);

    const startAt = Math.max(outCtx.currentTime, this.nextPlaybackTime);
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
          } else if (msg.type === "agent_response" && msg.agent_response_event?.agent_response) {
            this.callbacks.onTranscript?.("assistant", msg.agent_response_event.agent_response);
          } else if (msg.type === "user_transcript" && msg.user_transcription_event?.user_transcript) {
            this.callbacks.onTranscript?.("user", msg.user_transcription_event.user_transcript);
          } else if (msg.type === "ping" && msg.ping_event?.event_id) {
            ws.send(JSON.stringify({ type: "pong", event_id: msg.ping_event.event_id }));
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
      let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

      const finishSetup = () => {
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
      };

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            setup: {
              model: conn.model || "models/gemini-2.5-flash-native-audio-preview-12-2025",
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
            },
          })
        );

        this.setupWsAudioPipeline(micStream, (base64Pcm16) => {
          if (setupReady && ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                realtimeInput: {
                  mediaChunks: [
                    {
                      mimeType: "audio/pcm;rate=16000",
                      data: base64Pcm16,
                    },
                  ],
                },
              })
            );
          }
        });

        fallbackTimer = setTimeout(() => {
          finishSetup();
        }, 1200);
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
            finishSetup();
            return;
          }
          const parts = msg?.serverContent?.modelTurn?.parts;
          if (Array.isArray(parts)) {
            for (const part of parts) {
              if (part?.inlineData?.data) {
                this.playPcm16Base64(part.inlineData.data, 24000);
              }
              if (typeof part?.text === "string" && part.text.trim()) {
                this.callbacks.onTranscript?.("assistant", part.text.trim());
              }
            }
          }
          const outTranscript = msg?.serverContent?.outputTranscription?.text;
          if (typeof outTranscript === "string" && outTranscript.trim()) {
            this.callbacks.onTranscript?.("assistant", outTranscript.trim());
          }
          const inTranscript = msg?.serverContent?.inputTranscription?.text;
          if (typeof inTranscript === "string" && inTranscript.trim()) {
            this.callbacks.onTranscript?.("user", inTranscript.trim());
          }
        } catch {
          // ignore
        }
      };
    });
  }
}
