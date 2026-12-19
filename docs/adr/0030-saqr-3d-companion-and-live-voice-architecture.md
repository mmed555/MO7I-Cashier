# ADR-0030: Saqr 3D Interactive Mascot & Provider-Agnostic Live Voice AI Architecture

- **Status:** Accepted
- **Date:** 2026-12-19
- **Branch / PR:** `feat/interactive-onboarding-tours` (PR #198)

## Context

MUQTAREN Cashier (`MO7I-Cashier`) includes:
1. Interactive spotlight guided tours (14 tours, 40 steps) with pre-generated Arabic ElevenLabs MP3 narration (`apps/web/public/audio/tours/{tour_key}/{step_key}.mp3`).
2. An embedded AI operational assistant (`NovaAiDrawer` and `/admin/nova`) capable of Arabic chat, voice commands, predictive replenishment, anomaly detection, and OCR invoice scanning.

The product owner requested:
- A distinctive **3D animated mascot** named **«صقر (Saqr)»** (Concept 1: Cyber Falcon in MUQTAREN brand colors — Pearl White `#F4F7F6`, Pine `#0F4C3A`, Emerald `#22C55E`, Gold `#F6C667`) that moves, gestures toward highlighted UI elements, and speaks in real-time sync with the existing ElevenLabs tour clips at **\$0 runtime cost**.
- A **global floating 3D companion** on every `/admin/*` screen wired to the live AI assistant.
- A **provider-agnostic Live Voice AI seam** so the platform can later connect real-time bidirectional voice AI models (**GPT-Live-1.2**, **Eleven Realtime**, **Gemini 3.8 Live**) without rewriting the 3D character, lip-sync engine, or tour UI.
- Rebranding user-facing labels from **«نوفا (Nova)»** to **«صقر (Saqr)»** without breaking existing API routes, database tables, or tenant integrations.

## Decision

### 1. Zero-Cost Procedural Three.js Cyber-Falcon + Automatic 2.5D Fallback
- **3D Engine:** Built directly with `three` (`apps/web/src/components/saqr/SaqrCyberFalconCanvas.tsx`) and lazy-loaded via `next/dynamic({ ssr: false })` inside `SaqrAvatar3D.tsx` so the main Next.js bundle and SSR stay fast.
- **Articulated Animation:** Procedural PBR Cyber-Falcon (ceramic pearl torso, Pine Green multi-feather wings & tail, curved visor with live 30fps `CanvasTexture` LED eyes + 7-bar audio waveform, hinged metallic gold beak for lip-sync, Emerald hover thrusters).
- **POS Hardware Resilience:** `SaqrAvatar3D` detects WebGL availability and `prefers-reduced-motion`, automatically falling back to an animated 2.5D Cyber-Falcon card (`/brand/saqr-avatar.jpg`) with zero errors on low-end POS terminals.

### 2. Provider-Agnostic Voice & Audio Reactivity Seam (`src/lib/saqr-voice.ts`)
- Defined `SaqrVoiceProviderId` (`prerecorded_elevenlabs` | `gpt_live` | `eleven_realtime` | `gemini_live` | `browser_speech`) and `SaqrVoiceDriver` interface (`connect`, `disconnect`, `speak`, `sendUserTurn`, `interrupt`, `setMuted`, `getAudioSample`).
- Built `SaqrAudioReactor` over Web Audio API (`AnalyserNode`) with two attachment modes:
  - `attachAudioElement(HTMLAudioElement)` — active today for all 40 ElevenLabs MP3 tour clips (with deterministic synthetic speech envelope fallback when audio CORS/autoplay restricts `AnalyserNode`).
  - `attachMediaStream(MediaStream)` — ready for WebRTC / WebSocket real-time voice streams from **GPT-Live-1.2**, **Eleven Realtime**, or **Gemini 3.8 Live**.
- The 3D renderer consumes only `getAudioSample(): { level, mouthOpen, bands[7], active }` and `mood`, keeping rendering 100% decoupled from the audio/LLM backend.

### 3. Dual Presence (Guided Tours + Global Admin Companion)
- **Guided Tours (`TourTooltip.tsx`):** `<SaqrAvatar3D />` reacts live to `<audio>` playback via `SaqrAudioReactor`, turns its head toward the spotlighted DOM target (`saqrLookAt`), points its wing toward the target (`saqrPointDirection`), and celebrates on the final step.
- **Global Companion (`SaqrFloatingWidget.tsx`):** Mounted in `apps/web/src/app/admin/layout.tsx` (bottom-left in RTL). Tracks cursor gaze, provides 1-click access to the AI Assistant drawer or current-page voice tour, supports 1-click minimize persisted in `localStorage`, and automatically steps aside when a spotlight tour or the AI drawer is open.

### 4. Backward-Compatible Brand Rename («نوفا» → «صقر»)
- Renamed user-facing UI labels, sidebar/header triggers, SuperAdmin AI nav/settings labels, guided tour copy (`admin_nova`, `settings_save_btn`), and `NovaChatService` system prompt persona from **نوفا** to **صقر**.
- Preserved internal routes (`/admin/nova`), API endpoints (`/api/nova/*`), DB tables (`nova_*`), and TypeScript symbol names (`NovaAiDrawer`, `NovaChatMessage`) to maintain 100% backward compatibility.

## Consequences

- **Positive:**
  - \$0 recurring cost for 3D rendering and tour voice playback.
  - Adding GPT-Live-1.2, Eleven Realtime, or Gemini 3.8 Live later only requires implementing a `SaqrVoiceDriver` adapter and passing its `MediaStream` into `SaqrAudioReactor.attachMediaStream()`.
  - Safe degradation on older POS hardware without WebGL.
  - Zero breaking changes for existing API consumers, mobile clients, or database schemas.
- **Trade-offs:**
  - Procedural Three.js geometry is lighter and faster to load than a large `.glb` mesh (~0 KB network asset download beyond the lazy `three` chunk), while `SaqrAvatar3DProps.modelUrl` remains reserved if a bespoke rigged `.glb` model is commissioned later.

## Addendum (Live Voice AI + Plan Limits + Egyptian Arabic Tours)

- **Tour Narration Voice:** Replaced all 40 tour MP3 clips (`apps/web/public/audio/tours/{tour_key}/{step_key}.mp3`) with native Egyptian Arabic (`ar-EG-SalmaNeural`, 48 kbps 24 kHz mono MP3) at \$0 runtime cost.
- **Live Voice AI Backend:** Added `saqr_voice_sessions` table, `SaqrVoiceConfigService`, `SaqrVoicePlanGate`, `SaqrVoiceSessionService`, and `SaqrVoiceController` (`GET /api/saqr/voice/status`, `POST /api/saqr/voice/session`, `POST /api/saqr/voice/session/{id}/finish`). Raw provider API keys are encrypted at rest via `SystemSetting` and never leave the server; the backend mints short-lived ephemeral credentials per call for **OpenAI Realtime (`gpt_live`)**, **ElevenLabs Conversational AI (`eleven_realtime`)**, and **Google Gemini Live (`gemini_live`)**.
- **SuperAdmin Controls & Plan Quotas:**
  - `/super-admin/settings/nova`: Configure active Live Voice provider, encrypted API keys, model/voice/agent ID, dialect (`ar-EG` default), and max session duration.
  - `/super-admin/plans`: Toggle `saqr_live_voice` and configure monthly limits (`saqr_live_voice_monthly_minutes`, `nova_monthly_requests`) per plan, with `TenantOverride` support and HTTP `403`/`429` enforcement.
- **Frontend Live Voice Client:** Implemented `SaqrLiveVoiceClient` (`apps/web/src/lib/saqr-live-drivers.ts`) supporting WebRTC + WebSocket audio streams piped into `SaqrAudioReactor.attachMediaStream()`, wired directly into `NovaAiDrawer` with real-time 3D lip-sync, timer, mute, and usage reporting.

