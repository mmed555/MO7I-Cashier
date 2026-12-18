# Plan: Merchant Client Apps Launch (Flutter)

> **Status:** D8 **LOCKED** — Flutter phone + desktop; web + Laravel unchanged ([ADR 0025](../adr/0025-flutter-merchant-clients.md)).  
> **Destination:** Installable Merchant Client Apps with dedicated Flutter UIs covering the full merchant web admin surface (`/admin/*` + POS + storefront modes), MUQTAREN identity, offline sync, desktop ESC/POS + drawer; internal + public distribution in parallel.

## Locked decisions

| # | Decision | Answer |
|---|----------|--------|
| D1 | Scope | Full merchant admin pages on phone + desktop (platform-adapted) |
| D5 | Distribution | Internal testing **and** public stores in parallel. Play / App Store upload is **operator-owned** (see [`docs/ops/mobile-store-listings.md`](../ops/mobile-store-listings.md)), same as the Windows installer. |
| D6 | Audience | Merchant clients only; SuperAdmin stays web |
| D7 | Design | Same MUQTAREN identity; platform-adapted UI |
| D8 | Stack | **Flutter (Dart)** for phone + desktop; web + backend unchanged |
| — | Print/offline rewrite in Dart | Accepted (not a blocker) |
| — | Future | White-label multi-tenant customer store app (code/link → brand swap) — later map |

## Stack

| Layer | Technology |
|-------|------------|
| Mobile + Desktop | Flutter / Dart |
| Web | Next.js (unchanged) |
| Backend | Laravel (unchanged) |
| Contract | Sanctum + existing REST/Sync APIs |

## Execution waves (after Wayfinder fog cleared)

```mermaid
flowchart TB
  P0[P0: Flutter monorepo layout + auth] --> P1[P1: Shell + POS]
  P1 --> P2[P2: Catalog inventory]
  P2 --> P3[P3: Sales customers treasury]
  P3 --> Pn[Pn: Remaining admin modules]
  Pn --> SF[Storefront mode]
  SF --> Ship[Internal + store builds]
```

## Research locked (map #122)

- **Sync:** pure Dart SyncQueue + Drift/SQLite ([#124](https://github.com/mmed555/MO7I-Cashier/issues/124)) — `research/flutter-dart-syncqueue`
- **Print:** Dart TCP :9100 + owned USB FFI; drawer `1B 70 00 19 FA` ([#123](https://github.com/mmed555/MO7I-Cashier/issues/123)) — `research/flutter-desktop-escpos`

**Next HITL:** [#125 monorepo layout](https://github.com/mmed555/MO7I-Cashier/issues/125), [#126 DTO contract](https://github.com/mmed555/MO7I-Cashier/issues/126)

## Agent frontier (draft — live on Wayfinder map)

| ID | Role |
|----|------|
| A0 | Research: Flutter desktop ESC/POS + drawer options |
| A1 | Research: Dart offline sync vs porting sync-engine semantics |
| A2 | Decide: one Flutter package vs `apps/mobile` + `apps/desktop` |
| A3 | Scaffold Flutter clients + tenant login |
| A4+ | Module waves mirroring web admin |

## Out of scope (v1)

- SuperAdmin / marketing site inside Flutter
- Electron / Expo / Tauri as shipping UI
- White-label customer mega-app (future)
EOF