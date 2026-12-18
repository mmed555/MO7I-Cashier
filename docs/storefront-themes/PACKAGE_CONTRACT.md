# Storefront Theme Package Contract

Canonical authoring and validation contract for **Storefront Theme Packages** in MUQTAREN Cashier (Shopify-like Tenant Storefront theming only). Admin / POS / SuperAdmin chrome stays on fixed `--mq-*` tokens and is **out of scope**.

Settled by issue #98 / Spec #106 / ADRs 0022–0024. Enforced by `App\Services\StorefrontThemes\StorefrontThemePackageValidator`.

## Product boundary

| In scope | Out of scope |
| --- | --- |
| Public Tenant Storefront (home, products, cart, checkout, content pages) | Merchant admin, POS, SuperAdmin shells |
| Declarative JSON sections + static assets | Liquid, package-shipped JSX/TS/React, PHP, WASM, executables |
| Theme Editor overrides on a Theme Instance | Editing package source after install |

## Archive format

- Extension: `.zip` only.
- `theme.json` must sit at the **archive root** (not nested under an extra folder).
- Maximum zip size: **25 MB**.
- Maximum uncompressed size per entry: **5 MB**.
- Full-package validation: any failure → **reject entire package** with a structured error list. No partial accept / install.

## Directory layout

```text
theme.json
templates/
sections/
assets/
locales/
preview/
```

- **Required template**: `index` (home). Other templates are optional; missing routes fall back to the platform default theme at render time.
- **No** `snippets/` directory and **no** executable scripts in v1.
- Do not ship hidden files (names starting with `.`) or path segments with `..`.

## `theme.json` (minimum)

| Field | Required | Notes |
| --- | --- | --- |
| `schema_version` | yes | Currently `"1"` |
| `name` | yes | Human-readable display name |
| `handle` | yes | Stable slug (`^[a-z0-9]+(?:-[a-z0-9]+)*$`) |
| `version` | yes | Semver-like string (e.g. `1.0.0`) |
| `author` | yes | Theme Author display string |
| `rtl` | yes | Boolean; MUQTAREN storefronts expect `true` |
| `locales` | yes | Non-empty array of locale codes; must include `"ar"` |
| `templates` | yes | Object mapping template keys → paths under `templates/`; must include `index` |
| `settings_schema` | yes | Array of theme-level setting definitions (may be empty `[]`) |
| `description` | no | Short catalog blurb |

Example:

```json
{
  "schema_version": "1",
  "name": "MUQTAREN Classic",
  "handle": "muqtaren-classic",
  "version": "1.0.0",
  "author": "MUQTAREN",
  "rtl": true,
  "locales": ["ar"],
  "templates": {
    "index": "templates/index.json"
  },
  "settings_schema": [
    {
      "id": "accent_color",
      "type": "color",
      "label": "لون التمييز",
      "default": "#0F766E"
    }
  ]
}
```

## Templates (`templates/*.json`)

Ordered list of section instances:

```json
[
  { "id": "hero-1", "type": "hero", "disabled": false },
  { "id": "featured-1", "type": "featured_collection", "disabled": false }
]
```

- Each `type` must exist in `sections/` as `{type}.json` **or** match a declared section file whose `type` field equals the instance type.
- Unknown platform section `type` values are rejected at upload.

## Sections (`sections/*.json`)

| Field | Required | Notes |
| --- | --- | --- |
| `type` | yes | Must be in the closed platform registry |
| `name` | yes | Editor label |
| `settings` | yes | Default setting values object |
| `settings_schema` | yes | Array of setting field definitions |
| `blocks` | no | Optional repeating block definitions |

### Closed section `type` registry (v1)

`announcement_bar`, `header`, `hero`, `image_banner`, `rich_text`, `featured_collection`, `product_grid`, `newsletter`, `footer`

### Closed setting field types

`text`, `textarea`, `richtext`, `image`, `url`, `color`, `select`, `checkbox`, `range`, `product`, `collection`, `link_list`

- Free `html` / `code` field types are **forbidden**.
- Reference fields (`product`, `collection`, `image`, `link_list`, …) store Tenant IDs/keys in Theme Instance overrides; package assets stay immutable.

## Assets (`assets/`)

Allowed extensions under `assets/`:

| Kind | Extensions |
| --- | --- |
| Images | `.png`, `.jpg`, `.jpeg`, `.webp`, `.svg` |
| Fonts | `.woff2` |
| Styles | `.css` |

### SVG

Accepted only if sanitization succeeds:

- Strip / reject `<script>`, event-handler attributes (`onclick`, …), `javascript:` URLs, dangerous `<foreignObject>`, `<iframe>`, `<embed>`, `<object>`.
- If residual dangerous content remains after sanitize → **reject**.

### CSS

- No external `@import` (http(s), protocol-relative, or remote hosts).
- No `expression()` / `behavior`.
- `url()` must be **package-local** only (relative paths to package assets). External hosts and `data:` URLs are rejected.

## Locales

- `locales/ar.json` is **required** on every valid package (Arabic-first).
- Additional locale files (`locales/en.json`, …) are optional JSON objects.

## Preview / cover

- `preview/cover.webp` or `preview/cover.png` is **required for SuperAdmin marketplace catalog publish**.
- Optional for Tenant custom upload (validator flag `require_preview_cover`).

## Forbidden anywhere in the archive

- Extensions: `.js`, `.jsx`, `.ts`, `.tsx`, `.php`, `.wasm`, plus common executables (`.exe`, `.sh`, `.bat`, `.cmd`, `.com`, `.dll`, `.so`, `.dylib`).
- HTML that contains `<script`.
- Path traversal (`..`), absolute paths, or entry names that escape the extract root.
- Hidden files (basename starts with `.`).

## Validation outcome

```json
{
  "ok": false,
  "errors": [
    { "code": "css_external_url", "message": "...", "path": "assets/theme.css" }
  ]
}
```

On success (`ok: true`), the validator also returns parsed package metadata (manifest + discovered files) for storage as an immutable Package Version. Callers must not install or publish when `ok` is false.

## Reference package

In-repo reference that **must** pass the validator:

- Source tree: [`resources/storefront-themes/muqtaren-classic/`](../../resources/storefront-themes/muqtaren-classic/)
- Notes: [`resources/storefront-themes/README.md`](../../resources/storefront-themes/README.md)
- Zip for tests / upload: build from that tree (see `StorefrontThemePackageZipper` / unit tests). Markdown notes are excluded from the zip.

## Related tickets

- Spec #106, Wayfinder #97, contract decision #98
- Implementation: #108 (this validator + docs + reference)
- Consumers: #110 SA catalog publish, #113 Tenant custom upload
