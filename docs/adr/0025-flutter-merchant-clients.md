# Flutter for Merchant Desktop and Mobile Clients

Merchant phone and desktop apps will be built with **Flutter (Dart)** as dedicated UIs (not WebView wrappers). **Next.js web** and **Laravel backend** stay as they are; clients talk to the existing HTTP/Sync APIs. We accept rewriting thermal printing and offline sync in the Dart ecosystem because the prior Tauri/Expo UI surface was scaffold-level, not a shipped product. This supersedes ADR 0002 (Tauri desktop UI), ADR 0003 (Expo mobile), and the UI/runtime parts of ADR 0008 / ADR 0009; behavioural goals (ESC/POS silent print, cash drawer, unified merchant+storefront modes, Sanctum tokens) remain.

## Considered options

1. **Tauri (React UI + Rust native) + Expo** — keep monorepo TypeScript; reuse `sync-engine` and existing ESC/POS Rust. Rejected: product owner wants one Flutter client stack for phone and desktop.
2. **Flutter mobile only, Tauri desktop** — split stacks. Rejected: doubles client paradigms.
3. **Flutter phone + desktop; web + backend unchanged** — **chosen.**

## Consequences

- New ADRs/tickets must cover Dart offline queue, Flutter desktop printing, and monorepo layout (`apps/mobile`, `apps/desktop` or a single `apps/flutter_client`).
- TypeScript `@mo7i/sync-engine` / Tauri printer code become **reference behaviour**, not the shipping runtime, unless explicitly bridged.
- `AGENTS.md`, `SPEC-SAAS-MULTI-PLATFORM.md`, and CI matrix need updates in the same delivery track.
