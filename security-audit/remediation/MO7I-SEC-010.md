# MO7I-SEC-010 — Server-Side PDF SSRF / LFI / XSS & Headless Chromium Isolation Remediation

- **Finding ID:** `MO7I-SEC-010`
- **Severity:** Critical
- **Branch / Worktree:** `security/fix-MO7I-SEC-010` (branched from `90753df`, no commit/push/merge)
- **Status:** **Fixed**
- **Independent Review:** **APPROVED** (Round 2, subagent `0594bc8d860f148cf8a3c947a23be1ca`)

---

## 1. Root Cause Summary

1. **Regex-Blacklist HTML/CSS Sanitizer Bypass (`CustomHtmlSanitizer`):**
   - `CustomHtmlSanitizer::sanitizeHtml()` relied on regex blacklists easily bypassed via HTML entity encoding (`&#106;avascript:`), split/malformed tags, `<svg onload=...>`, `<math>`, `<link rel="stylesheet" href="http://...">`, `<meta http-equiv="refresh">`, `<base href="...">`, `<img src="file:///etc/passwd">`, `<img src="http://169.254.169.254/...">`, and inline `style="background:url(...)"`.
   - `CustomHtmlSanitizer::sanitizeCss()` used a regex blacklist easily bypassed via CSS escape sequences (`\75 rl(...)`, `@\69 mport`), comment splitting (`u/**/rl(...)`), `image-set()`, `image()`, `cross-fade()`, `element()`, and unvalidated selector/value contexts.
   - `CustomHtmlSanitizer::compile()` sanitized before Mustache interpolation and did not re-sanitize post-interpolation output (or restrict `$allowMustache = false` in Step 4), enabling stored/reflected payload reconstruction.
2. **Additional Server-Side Style Injection Sinks (`document.blade.php` & `InvoiceTemplateRenderer::wrapCustomHtml()`):**
   - `resources/views/printing/document.blade.php` interpolated unvalidated `report_columns.*.align` and `report_sections.*.columns.*.align` directly into `style="text-align: {{ ... }};"` at 6 table cells/headers reachable from `POST /api/print/report/pdf`, plus unclamped page margins and `qrSize`.
   - `InvoiceTemplateRenderer::wrapCustomHtml()` interpolated `$paper`, `$textColor`, `$fontSize`, and margins into a `<style>` block without strict allowlisting/clamping or passing through `sanitizeCss()`.
3. **Unrestricted Headless Chromium & Gotenberg Network/JS Execution (`ChromiumPdfRenderer` & `deploy/gotenberg-compose.yml`):**
   - `ChromiumPdfRenderer` launched Chromium without disabling JavaScript, without DNS blackholing (`--host-resolver-rules=MAP * ~NOTFOUND`), and without blackhole proxy isolation (`--proxy-server=http://127.0.0.1:0`, `--proxy-bypass-list=<-loopback>`).
   - `deploy/gotenberg-compose.yml` used an unpinned `:8` image, omitted `--chromium-disable-javascript=true`, omitted `--chromium-allow-list` / case-insensitive `--chromium-deny-list` (`CVE-2026-27018`), and had no `internal: true` egress-isolated network architecture.
4. **Weak Authorization & Missing Throttling on Preview/Report PDF Endpoints (`routes/api.php`):**
   - `POST /api/invoice-templates/preview-html` and `POST /api/invoice-templates/preview-pdf` were accessible to any authenticated user (including `cashier` and `driver`) without `store_manager`, `can_action:settings_general`, or rate limiting, and `POST /api/print/report/pdf` lacked rate limiting.

---

## 2. Changes Made

| File | Change Summary |
|---|---|
| `apps/backend/app/Services/Printing/CustomHtmlSanitizer.php` | Replaced regex blacklists with a strict DOMDocument allowlist HTML parser/serializer (`sanitizeHtml()` / `sanitizeHtmlWithTrustedImages()`) that strips all disallowed elements (`script`, `iframe`, `object`, `embed`, `link`, `meta`, `base`, `svg`, `math`, `form`, etc.), strips all `on*` event handlers and unsafe URI schemes, restricts `img[src]` strictly to validated raster `data:image/(png\|jpeg\|jpg\|gif\|webp);base64,...` (plus server-generated static SVG QR/barcode URIs verified recursively via `isSafeStaticSvgDataUri()` & `isSafeSvgSubtree()` rejecting `DOCTYPE`/`ENTITY`, XML PIs beyond a single leading `<?xml ...>` declaration, root siblings, non-SVG namespaces, prefixed elements/attributes, comments/CDATA, event handlers, and URI schemes), and re-sanitizes post-interpolation output in `compile()` Step 4 with `$allowMustache = false`. Replaced `sanitizeCss()` with a strict allowlist parser stripping all `@`-rules except `@page`, decoding CSS escapes/comments before checking values, rejecting `url()`, `image-set()`, `image()`, `cross-fade()`, `element()`, `expression()`, `behavior`, `-moz-binding`, and `<>{}\` tokens, and validating every selector and property name against explicit allowlists. |
| `apps/backend/app/Services/Printing/InvoiceTemplateRenderer.php` | Hardened `wrapCustomHtml()` with strict allowlist for `$paper` (`A4\|A5\|58mm\|80mm\|Letter`), regex validation for `$textColor` (`/^#[0-9a-fA-F]{3,8}$/`), numeric clamping for `$fontSize` (`7..24`) and margins (`0.0..40.0`), and sink-level `$this->sanitizer->sanitizeCss($safeCss)` re-sanitization. |
| `apps/backend/resources/views/printing/document.blade.php` | Added strict `$safeAlign` allowlist (`left\|right\|center\|justify`, fallback `$alignStart`) at all 6 `<th>`/`<td>` interpolation sites (`lines 416, 424, 809, 817, 835, 846`) and clamped page margins (`0.0..40.0`) and `$qrSize` (`48..220`). |
| `apps/backend/app/Services/Printing/Renderers/ChromiumPdfRenderer.php` | Extracted `buildCommand()` with hardened headless Chromium flags: `--disable-javascript`, `--blink-settings=scriptEnabled=false`, `--host-resolver-rules=MAP * ~NOTFOUND`, `--proxy-server=http://127.0.0.1:0`, `--proxy-bypass-list=<-loopback>`, `--disable-background-networking`, `--disable-extensions`, `--disable-plugins`, and isolated temp profile/file handling (never passing `--allow-file-access-from-files` or `--disable-web-security`). |
| `apps/backend/routes/api.php` | Gated `POST /api/invoice-templates/preview-html` (`store_manager`, `can_action:settings_general`, `throttle:30,1`) and `POST /api/invoice-templates/preview-pdf` (`store_manager`, `can_action:settings_general`, `throttle:15,1`), and added `throttle:30,1` on `POST /api/print/report/pdf`. |
| `deploy/gotenberg-compose.yml` | Pinned `gotenberg/gotenberg:8.29`, enabled `--chromium-disable-javascript=true`, `--chromium-allow-list=^(file:///tmp/\|data:image/).*`, case-insensitive `--chromium-deny-list=(?i)...` (`CVE-2026-27018`), `no-new-privileges:true`, removed `ports:` from `gotenberg` so it runs strictly egress-isolated on `gotenberg_internal` (`internal: true`), and added hardened loopback forwarder `gotenberg-proxy` (`alpine/socat:1.8.0.3`, `read_only: true`, `no-new-privileges:true`, `cap_drop: [ALL]`, `mem_limit: 64m`) publishing `127.0.0.1:3001:3000` -> `gotenberg:3000`. |
| `apps/backend/tests/Feature/InvoiceTemplatesAndPdfTest.php` | Set `'user_type' => 'admin'` on existing template manager test fixture (pre-existing baseline had defaulted to `cashier`). |
| `apps/backend/tests/Feature/Security/PdfSanitizerSecurityTest.php` | Added 8 comprehensive security regression tests covering SSRF/LFI/XSS/SVG/MathML/entity-encoded HTML payloads, CSS escape/comment-split/`@import`/`image-set`/`image`/`cross-fade`/`element` bypasses, safe raster & static SVG QR/barcode preservation vs malicious SVG PI/namespace/script rejection, post-interpolation Mustache smuggling, `preview-html`/`preview-pdf` RBAC + throttle enforcement, `ChromiumPdfRenderer::buildCommand()` + `deploy/gotenberg-compose.yml` isolation + `report/pdf` throttle assertions, `document.blade.php` column `align` CSS injection blocking (thermal + formal), and `InvoiceTemplateRenderer::wrapCustomHtml()` style-sink validation. |

---

## 3. TDD & Verification Evidence

### RED Phase (Before Fix)
- `PdfSanitizerSecurityTest` (initial 5 core security tests): **5/5 failing** cleanly against baseline `90753df`, confirming `<img src="http://169.254.169.254/...">`, `<link>`, `<meta>`, `file:///etc/passwd`, CSS `\75 rl(...)` / `u/**/rl(...)` bypasses, `cashier`/`driver` `200 OK` on `preview-pdf`, and missing Chromium/Gotenberg JS + egress isolation flags.

### GREEN Phase (After Fix & Independent Review Rounds 1–2)
Executed in isolated PHPUnit runner (`MO7I_DEPLOY_DIR="$WT/deploy" APP_ENV=testing DB_CONNECTION=sqlite DB_DATABASE=:memory: CACHE_STORE=array SESSION_DRIVER=array QUEUE_CONNECTION=sync`):
- `tests/Feature/Security/PdfSanitizerSecurityTest.php` (8 tests)
- `tests/Feature/InvoiceTemplatesAndPdfTest.php` (6 tests)
- `tests/Feature/RbacGranularRoutesTest.php` (6 tests)
- **Result:** **`{"tool":"phpunit","result":"passed","tests":20,"passed":20,"assertions":273,"duration_ms":2893}`**

---

## 4. Independent Security Review Summary

- **Round 1 Verdict (`0594bc8d860f148cf8a3c947a23be1ca`):** `CHANGES_REQUIRED` — Raised 3 blocking findings (`document.blade.php` `col['align']` CSS injection, `wrapCustomHtml()` style sink validation, `gotenberg-compose.yml` `internal: true` + `ports:` Docker conflict & `CVE-2026-27018` hardening) and 4 non-blocking findings (`compile()` Step 4 `$allowMustache = false`, SVG PI/namespace hardening, CSS value regex & selector cleanup, `report/pdf` throttling).
- **Round 2 Verdict (`0594bc8d860f148cf8a3c947a23be1ca`):** **APPROVED** — All 3 blocking and 4 non-blocking findings verified resolved in code and regression tests.

---

## 5. Protected Paths & Scope Compliance
- Zero edits to `AuthController.php`, `BillingWebhookController.php`, `config/sanctum.php`, printer driver core, migrations, lockfiles, or CI workflows.
- `main` (`90753df`) untouched.

## 6. Needs Validation (Deployment / Staging)
- Validate `deploy/gotenberg-compose.yml` with `docker compose -f deploy/gotenberg-compose.yml up -d` in staging to confirm `127.0.0.1:3001/health` is reachable via `gotenberg-proxy` while outbound internet/metadata requests from `mo7i-gotenberg` are blocked by `gotenberg_internal` (`internal: true`).
