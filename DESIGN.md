# DESIGN.md — MUQTARIN-Cashier

## Visual theme
Calm pine retail SaaS. Dark pine surfaces on marketing and auth; canvas/light admin with pine primary actions. Emerald for emphasis only; gold for rare highlights.

## Color palette
| Token | Hex | Role |
|---|---|---|
| `--pine` | `#0F4C3A` | Primary brand / dark surfaces / white text |
| `--emerald` | `#22C55E` | Accents, success emphasis (not small white-on-emerald text) |
| `--emerald-text` | `#16A34A` | Green text on light surfaces |
| `--gold` | `#F6C667` | Sparse accents |
| `--canvas` | `#F8FAFC` | Light page background |
| `--ink` | `#1F2937` | Body text |
| `--ink-muted` | `#334155` | Secondary text on light |
| Success | `#10b981` | Semantic |
| Danger | `#ef4444` | Semantic |
| Warning | `#f59e0b` | Semantic |
| Info | `#3b82f6` | Semantic |

Replace legacy `#008e5c` / `#e8f5e9` with pine/emerald tokens.

## Typography
- Arabic: Tajawal (letter-spacing: 0; `font-feature-settings: "liga" 1, "calt" 1`)
- English / LTR labels: Inter
- Product UI uses rem scale ~1.125–1.2; no display fonts in admin labels

## Spacing & controls
- 8pt spacing scale
- Buttons: height 44 or 48px, radius 8px
- Focus: visible `:focus-visible` rings on pine/emerald
- Motion: 150–250ms; wrap in `prefers-reduced-motion`

## Components
- Sidebar: pine header with official mark + MUQTARIN-Cashier wordmark
- Empty states: icon + one-line meaning + how to add first item
- Tables: skeleton/shimmer while loading; horizontal scroll inside table on narrow widths
- Dark mode: every new surface has a dark variant

## References (inspiration only — rebuild in Next/Tailwind)
- Tables/forms/dialogs: shadcn/ui
- Inputs/buttons/toasts: Origin UI
- Section layouts: 21st.dev
- Skeleton/shimmer: Magic UI
- Icons: Lucide
