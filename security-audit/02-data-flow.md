# 02 — خريطة تدفق البيانات (Data Flow Architecture)

> **تاريخ التحقق:** 2026-12-31 (`[measured]` من الكود الفعلي في `apps/backend`, `apps/web`, `packages/muqtaren_*`, `deploy/`)

---

## 1. تدفق المصادقة وحل سياق المستأجر (Auth & Tenant Context Resolution Flow)

```mermaid
sequenceDiagram
    participant Client as Web / Flutter / Public Visitor
    participant Nginx as Public Nginx (VPS)
    participant NextMW as Next.js middleware.ts (:3100)
    participant LaravelID as IdentifyTenant (Prepended API MW :8101)
    participant AuthMW as auth:sanctum / store_manager / can_action / super_admin
    participant Scope as TenantScope (Eloquent)
    participant PG as PostgreSQL 18

    alt Web SSR Page Request (e.g., /admin/*, /store)
        Client->>Nginx: HTTPS Request (Host + Cookies)
        Nginx->>NextMW: Forward page request
        NextMW->>NextMW: Strip incoming x-tenant-slug / x-tenant-custom-domain<br/>Resolve host/subdomain/query(?tenant=)<br/>Check casher_token & casher_role cookies for /admin
        NextMW-->>Client: SSR Page or Redirect
    else Direct API Request (/api/*)
        Client->>Nginx: HTTPS /api/* (Authorization: Bearer + X-Tenant-* + X-Branch-ID + X-Device-Fingerprint)
        Nginx->>LaravelID: Direct proxy to 127.0.0.1:8101 (BYPASSES Next.js!)
        LaravelID->>LaravelID: 0. Validate ImpersonationSession (if token has ability/binding)<br/>1. Check User KillSwitch<br/>2. Resolve Tenant: Impersonation -> X-Tenant-ID -> X-Tenant-Slug -> X-Tenant-Custom-Domain -> Host -> user.tenant_id<br/>3. Check Global / Device / Tenant KillSwitch & Subscription/Demo Expiry<br/>4. Bind current_tenant_id & optional X-Branch-ID
        LaravelID->>AuthMW: Pass request to route middleware
        AuthMW->>Scope: Controller executes Eloquent queries
        Scope->>PG: WHERE table.tenant_id = current_tenant_id<br/>(or Bypass Allowlist / Fail-closed 1=0)
    end
```

**ملاحظات تدفق حرجة (`[measured]`):**
- `IdentifyTenant` مُسجل بـ `$middleware->api(prepend: [...])` في `apps/backend/bootstrap/app.php:18-20`، أي يعمل **قبل** `auth:sanctum` على كل مسار API، ولذلك يقرأ `$request->user() ?? $request->user('sanctum')` يدويًا في السطر `27`.
- عند استخدام `apps/web/src/lib/api.ts`، يُخزن Bearer Token في `localStorage` (`casher_token`) ويُنسخ إلى `document.cookie` (`casher_token`, `casher_role`) ليقرأه `apps/web/src/middleware.ts` أثناء التصفح.
- في تطبيقات Flutter (`apps/desktop`, `apps/mobile`, `packages/muqtaren_api`)، يُخزن التوكن عبر `flutter_secure_storage` ويُرسل عبر `Authorization: Bearer` مع رأس `X-Tenant-ID` إلى `https://cashier.muqtaren.com/api`.

---

## 2. تدفق العمليات المالية والمزامنة غير المتصلة (POS / ERP & Offline Sync Flow)

```mermaid
flowchart LR
    subgraph ClientSide["POS Clients (Web / Flutter Desktop & Mobile)"]
        POS[POS UI / Checkout / Shift / Drawer]
        LocalDB[(Local Drift SQLite<br/>SyncQueue)]
        EscPos[muqtaren_print<br/>USB / TCP :9100 ESC/POS]
    end

    subgraph Backend["Laravel 13 Backend"]
        SalesAPI["POST /api/sales/*<br/>auth:sanctum + can_action:*"]
        SyncAPI["POST /api/sync/batch<br/>(Note: No route-level auth:sanctum wrapper!)"]
        TreasuryAPI["/api/treasury/* & /api/accounting/*"]
        WalletAPI["/api/digital-wallets/* & Scheduled Installments"]
        Services["AccountingService / TreasuryService / InventoryLedgerService"]
    end

    subgraph Storage["Data & Background"]
        PG[(PostgreSQL 18<br/>Invoices / Shifts / Ledger / Stock / Wallets)]
        Cron[Cron: digital-wallets:process-installments]
    end

    POS -->|Online| SalesAPI
    POS -->|Offline Queue| LocalDB
    LocalDB -->|Batch Sync| SyncAPI
    POS -->|Receipt & Cash Drawer| EscPos
    SalesAPI --> Services
    SyncAPI --> Services
    TreasuryAPI --> Services
    WalletAPI --> Services
    Services --> PG
    Cron --> PG
```

---

## 3. تدفق المدخلات عالية الخطورة (High-Risk Sinks Data Flow)

```mermaid
flowchart TD
    subgraph UntrustedInputs["Untrusted / Lower-Trust Inputs"]
        U1["Store Manager: Image URL / Upload<br/>/api/media/import-from-url, /api/media/upload"]
        U2["Store Manager: Theme ZIP / SVG<br/>/api/storefront-themes/custom-upload"]
        U3["Store Manager / User: Invoice HTML Template<br/>/api/invoice-templates/*, /api/print/*"]
        U4["External Providers / Internet:<br/>Stripe, Paymob, Meta, Wasender Webhooks"]
        U5["Super-Admin Ops:<br/>/api/super-admin/backups, error-logs, queue"]
        U6["Public Visitor:<br/>/api/public/invoices/{token}.pdf, /api/media/{path}, /api/mobile-audit/*"]
    end

    subgraph Guards["Guards & Sanitizers (To Audit Deeply in Track 4)"]
        G1[RemoteUrlSecurityGuard]
        G2[StorefrontThemePackageValidator<br/>StorefrontThemePackageZipper<br/>ThemeSvgSanitizer]
        G3[CustomHtmlSanitizer]
        G4[BillingWebhookController<br/>MetaWebhookController<br/>WasenderWebhookController]
    end

    subgraph Sinks["Sensitive Execution Sinks"]
        S1["Outbound HTTP Fetch + Storage Write<br/>(SSRF / Path Traversal / XSS)"]
        S2["ZIP Extraction + Public Storage Serving<br/>(Zip Slip / Stored SVG XSS)"]
        S3["Gotenberg 8 (:3001) / Chromium / TCPDF<br/>(HTML-to-PDF SSRF / file:// / Command Injection)"]
        S4["Subscription State Change / WhatsApp Inbox DB<br/>(Forged Billing / Stored XSS)"]
        S5["pg_dump Shell Exec & File Download<br/>(OS Command Injection / Full DB Exfiltration)"]
    end

    U1 --> G1 --> S1
    U2 --> G2 --> S2
    U3 --> G3 --> S3
    U6 --> S3
    U6 --> S1
    U4 --> G4 --> S4
    U5 --> S5
```

---

## 4. تدفق الذكاء الاصطناعي والصوت والتحديثات (AI, Voice, Notifications & Client Updates Flow)

```mermaid
flowchart LR
    UserMsg["Tenant User / Manager<br/>Text / Voice / Uploaded OCR Doc"]
    StoreData["Tenant DB Data<br/>Products / Customers / WhatsApp Messages<br/>(Indirect Prompt Injection Vector)"]

    subgraph AI["Nova AI & Saqr Voice (Track 5)"]
        NovaCtrl["NovaAiController<br/>(/api/nova/*)"]
        SaqrCtrl["SaqrVoiceController<br/>(/api/saqr/voice/*)"]
        PlanGate["NovaPlanGate / SaqrVoicePlanGate / QuotaGuardService"]
        Resolver["NovaProviderResolver (SystemSetting / Tenant BYOK base_url & api_key)"]
        Tools["NovaToolRegistry & SaqrVoiceToolService"]
    end

    subgraph ExternalAI["External / BYOK Endpoints"]
        OpenAI["OpenAiCompatibleClient<br/>(Default or Tenant Custom Base URL)"]
        ElevenLabs["ElevenLabs API<br/>(Saqr Voice Sync & Session)"]
    end

    subgraph Updates["Flutter Update Flow (Track 6)"]
        CDN["releases.muqtaren.com<br/>(Update Manifest JSON + Installer Binary)"]
        FlutterUpd["packages/muqtaren_updates<br/>UpdateDiscovery -> Download/Prompt"]
    end

    UserMsg --> NovaCtrl --> PlanGate --> Resolver --> OpenAI
    UserMsg --> SaqrCtrl --> PlanGate --> ElevenLabs
    StoreData --> Tools
    OpenAI <--> Tools
    ElevenLabs <--> Tools
    CDN --> FlutterUpd
```

---

## 5. تدفق المهام الخلفية والإشعارات (Async Queue, Scheduler & SSE Flow)

- **Queue Jobs (4 مهام مقاسة في `apps/backend/app/Jobs/`):**
  1. `DispatchWhatsAppCampaignJob`
  2. `SendWhatsAppCampaignMessageJob`
  3. `SendUnifiedWhatsAppJob`
  4. `SendWebPushNotificationJob`
- **المهام المجدولة (`apps/backend/routes/console.php` — 7 مهام):**
  1. `platform:scheduler_heartbeat` (كل دقيقة → Redis Cache)
  2. `tenants:check-subscriptions` (كل ساعة)
  3. `platform:backup` (يوميًا → `pg_dump`)
  4. `digital-wallets:process-installments` (يوميًا)
  5. `whatsapp:send-reminders` (يوميًا الساعة 10:00)
  6. `whatsapp:flush-queued` (كل 5 دقائق)
  7. `notifications:sync-operational` (كل 15 دقيقة)
- **البث اللحظي:** `GET /api/notifications/stream` (SSE — `NotificationController::stream`) محمي بـ `auth:sanctum`.
- **تحذير معماري مهم:** في `TenantScope.php:31` يوجد استثناء `if (app()->runningInConsole() && !app()->runningUnitTests()) { return; }` — ما يعني أن **Queue Workers والـ Scheduled Commands تعمل بدون `TenantScope` التلقائي**، ويجب أن تفرض تصفية `tenant_id` صراحةً في كل استعلام (سيتم تدقيقه في Tracks 1, 3, 4).
