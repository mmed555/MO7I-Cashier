"use client";

/**
 * Provider-agnostic Live Voice & Audio Reactor layer for "Saqr" (صقر) 3D Companion.
 *
 * Today: attaches directly to pre-generated ElevenLabs MP3 <audio> elements
 * so Saqr 3D reacts in real time (beak lip-sync, LED visor equalizer, wing energy).
 *
 * Future-ready: any realtime voice AI provider (GPT-Live-1.2, Eleven Realtime,
 * Gemini 3.8 Live) can plug its output MediaStream or HTMLAudioElement into
 * the exact same SaqrAudioReactor / SaqrVoiceDriver contract with zero UI changes.
 */

export type SaqrVoiceProviderId =
  | "prerecorded_elevenlabs"
  | "gpt_live"
  | "eleven_realtime"
  | "gemini_live"
  | "browser_speech";

export type SaqrMood = "idle" | "talking" | "pointing" | "listening" | "thinking" | "celebrate";

export interface SaqrAudioSample {
  /** Normalized overall speaking energy in [0..1] */
  level: number;
  /** 7-band normalized spectrum in [0..1] for visor LED audio wave */
  bands: [number, number, number, number, number, number, number];
}

export interface SaqrVoiceProviderMeta {
  id: SaqrVoiceProviderId;
  label: string;
  status: "active" | "planned";
  transport: "mp3_static" | "webrtc" | "websocket" | "browser_tts";
}

export const SAQR_VOICE_PROVIDERS: readonly SaqrVoiceProviderMeta[] = [
  {
    id: "prerecorded_elevenlabs",
    label: "صوت مصري مسجّل (جولات النظام — مجاني)",
    status: "active",
    transport: "mp3_static",
  },
  {
    id: "gpt_live",
    label: "OpenAI Realtime (GPT-Live WebRTC)",
    status: "active",
    transport: "webrtc",
  },
  {
    id: "eleven_realtime",
    label: "ElevenLabs Realtime Conversational AI",
    status: "active",
    transport: "websocket",
  },
  {
    id: "gemini_live",
    label: "Google Gemini Live Audio",
    status: "active",
    transport: "websocket",
  },
  {
    id: "browser_speech",
    label: "صوت المتصفح (احتياطي مجاني)",
    status: "active",
    transport: "browser_tts",
  },
] as const;

export interface SaqrVoiceDriver {
  readonly providerId: SaqrVoiceProviderId;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  getOutputStream?(): MediaStream | null;
  getAudioElement?(): HTMLAudioElement | null;
}

const ZERO_BANDS: [number, number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0, 0];

/**
 * Shared real-time audio analyzer that extracts smooth amplitude + 7-band spectrum
 * from either an HTMLAudioElement (MP3 tours) or a MediaStream (GPT-Live / Eleven / Gemini Live).
 */
export class SaqrAudioReactor {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private sourceNode: AudioNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private smoothedLevel = 0;
  private fallbackPhase = 0;
  private usingFallback = false;

  attachAudioElement(audio: HTMLAudioElement): void {
    this.detach();
    if (typeof window === "undefined") return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtx) {
      this.usingFallback = true;
      return;
    }

    try {
      const ctx = new AudioCtx();
      // Never route an <audio> element through a suspended AudioContext — in Chrome/Edge
      // createMediaElementSource() hijacks output and produces complete silence until resumed.
      if (ctx.state === "suspended") {
        void ctx.close().catch(() => {});
        this.usingFallback = true;
        return;
      }

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;

      const source = ctx.createMediaElementSource(audio);
      source.connect(analyser);
      analyser.connect(ctx.destination);

      this.ctx = ctx;
      this.analyser = analyser;
      this.sourceNode = source;
      this.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.usingFallback = false;
    } catch {
      // Fallback to natural speech envelope if browser blocks Web Audio node capture
      this.usingFallback = true;
    }
  }

  /**
   * Drop-in hook for future live voice models (GPT-Live-1.2, Eleven Realtime, Gemini 3.8 Live).
   */
  attachMediaStream(stream: MediaStream): void {
    this.detach();
    if (typeof window === "undefined") return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtx) {
      this.usingFallback = true;
      return;
    }

    try {
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.7;

      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);

      this.ctx = ctx;
      this.analyser = analyser;
      this.sourceNode = source;
      this.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.usingFallback = false;
    } catch {
      this.usingFallback = true;
    }
  }

  resumeIfSuspended(): void {
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
  }

  sample(isSpeaking: boolean): SaqrAudioSample {
    if (!isSpeaking) {
      this.smoothedLevel *= 0.82;
      if (this.smoothedLevel < 0.005) this.smoothedLevel = 0;
      return { level: this.smoothedLevel, bands: ZERO_BANDS };
    }

    if (this.analyser && this.freqData && !this.usingFallback) {
      this.analyser.getByteFrequencyData(this.freqData);

      // Voice band focus: bins 1..28 (~300Hz - 4.5kHz)
      const count = Math.min(28, this.freqData.length);
      let sum = 0;
      for (let i = 1; i < count; i++) {
        sum += this.freqData[i];
      }
      const rawAvg = count > 1 ? sum / ((count - 1) * 255) : 0;
      const boosted = Math.min(1, rawAvg * 2.15);
      this.smoothedLevel = this.smoothedLevel * 0.55 + boosted * 0.45;

      const bands: [number, number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0, 0];
      const bucketSize = Math.max(1, Math.floor((count - 1) / 7));
      for (let b = 0; b < 7; b++) {
        let bSum = 0;
        const start = 1 + b * bucketSize;
        for (let j = 0; j < bucketSize && start + j < count; j++) {
          bSum += this.freqData[start + j];
        }
        bands[b] = Math.min(1, (bSum / (bucketSize * 255)) * 2.1);
      }

      // If Web Audio returned all zeros while audio is playing (suspended context), blend subtle motion
      if (this.smoothedLevel < 0.02) {
        return this.syntheticSpeechSample();
      }

      return { level: this.smoothedLevel, bands };
    }

    return this.syntheticSpeechSample();
  }

  private syntheticSpeechSample(): SaqrAudioSample {
    this.fallbackPhase += 0.22;
    const t = this.fallbackPhase;
    const wave =
      0.38 +
      0.28 * Math.sin(t * 2.1) +
      0.18 * Math.sin(t * 5.3 + 0.7) +
      0.12 * Math.cos(t * 3.7);
    const level = Math.min(1, Math.max(0.08, wave));
    this.smoothedLevel = level;
    const bands: [number, number, number, number, number, number, number] = [
      Math.min(1, Math.max(0.1, level * (0.65 + 0.35 * Math.sin(t * 1.9)))),
      Math.min(1, Math.max(0.1, level * (0.8 + 0.25 * Math.sin(t * 3.1 + 0.6)))),
      Math.min(1, Math.max(0.1, level * (0.95 + 0.15 * Math.cos(t * 4.2)))),
      Math.min(1, Math.max(0.15, level)),
      Math.min(1, Math.max(0.1, level * (0.9 + 0.2 * Math.sin(t * 3.8 + 1.2)))),
      Math.min(1, Math.max(0.1, level * (0.75 + 0.25 * Math.cos(t * 2.9)))),
      Math.min(1, Math.max(0.1, level * (0.6 + 0.3 * Math.sin(t * 2.3 + 2.0)))),
    ];
    return { level, bands };
  }

  detach(): void {
    try {
      this.sourceNode?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.analyser?.disconnect();
    } catch {
      // ignore
    }
    if (this.ctx && this.ctx.state !== "closed") {
      void this.ctx.close().catch(() => {});
    }
    this.sourceNode = null;
    this.analyser = null;
    this.ctx = null;
    this.freqData = null;
    this.smoothedLevel = 0;
  }
}
