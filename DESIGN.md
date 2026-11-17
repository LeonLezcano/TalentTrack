# TalentTrack Design System (`DESIGN.md`)

## 1. Product Context & Mode
- **Surface Mode:** `Operate` (High-precision industrial HR, Argentine payroll compliance under LCT 20.744, SRT 299/11 PPE tracking, and mobile worker self-service).
- **Competitive Visual Benchmark:**
  - *Samsara / Fleetio* (industrial fleet/safety compliance): crisp white ledgers, high-contrast status chips, zero ornamental gradients, tabular numeric alignment.
  - *Factorial / Rippling* (modern HR operations): restrained neutral slate hierarchy, single-hue cobalt primary action, clear section dividers rather than nested boxes.
- **Design Dial:** `Dial: ENERGY 2 / RHYTHM 3 / MOTION 1`
  - **Energy 2:** Calm, authoritative operational clarity; color is reserved for primary actions and legal/safety compliance states.
  - **Rhythm 3:** Structured ledger density with clear visual separation via hairline dividers (`1px`) and consistent `16px`/`20px`/`24px` spacing.
  - **Motion 1:** Functional micro-transitions only (`150ms` hover/drawer state); zero looping animations; full `prefers-reduced-motion: reduce` support.

## 2. Color Tokens (Light & Dark Themes)
Palette consolidated to **1 primary action family (Cobalt)**, **1 neutral family (Slate)**, and **3 semantic status families (Emerald, Amber, Red)**, all verified for **WCAG AA >= 4.5:1** text contrast.

### Light Theme (Default)
| Token | Role | Value / Tailwind Class | Contrast Target |
|---|---|---|---|
| `--bg-canvas` | App background | `#F8FAFC` (`bg-slate-50`) | — |
| `--bg-surface` | Card / table / modal surface | `#FFFFFF` (`bg-white`) | — |
| `--bg-subtle` | Table header / secondary bar | `#F1F5F9` (`bg-slate-100`) | — |
| `--text-primary` | Headings & primary data | `#0F172A` (`text-slate-900`) | 17.4:1 on white |
| `--text-secondary` | Body & labels | `#334155` (`text-slate-700`) | 10.7:1 on white |
| `--text-muted` | Helper text & metadata | `#475569` (`text-slate-600`) | 7.0:1 on white |
| `--accent-primary` | Primary CTA & active nav | `#1D4ED8` (`bg-blue-700` / `text-blue-700`) | 6.7:1 (white on `#1D4ED8`) |
| `--accent-primary-hover` | Primary CTA hover | `#1E40AF` (`bg-blue-800`) | 8.7:1 |
| `--border-default` | Card & divider hairline | `#E2E8F0` (`border-slate-200`) | >= 3:1 UI boundary |

### Dark Theme (`.dark` Class Toggle, Persisted in `localStorage`)
| Token | Role | Value |
|---|---|---|
| `--bg-canvas` | App background | `#0F172A` (`slate-900`) |
| `--bg-surface` | Card / table / modal surface | `#1E293B` (`slate-800`) |
| `--bg-subtle` | Table header / secondary bar | `#334155` (`slate-700`) |
| `--text-primary` | Headings & primary data | `#F8FAFC` (`slate-50`) |
| `--text-secondary` | Body & labels | `#E2E8F0` (`slate-200`) |
| `--text-muted` | Helper text & metadata | `#CBD5E1` (`slate-300`) |
| `--accent-primary` | Primary CTA & active focus ring | `#2563EB` / `#60A5FA` |
| `--border-default` | Card & divider hairline | `#334155` (`slate-700`) |

### Semantic Status Badges (High Contrast >= 4.5:1)
- **Valid / Approved / Signed:** `bg-emerald-100 text-emerald-900 border border-emerald-300`
- **Warning Medium (< 30d) / Pending:** `bg-amber-100 text-amber-950 border border-amber-300`
- **Warning High (< 15d):** `bg-orange-100 text-orange-950 border border-orange-300`
- **Urgent (< 7d) / Rejected:** `bg-red-100 text-red-900 border border-red-300`
- **Expired (Critical):** `bg-red-700 text-white` (no pulsing animation)
- **Not Applicable / Neutral:** `bg-slate-200 text-slate-800 border border-slate-300`

## 3. Typography Scale & Font Pairing
- **Font Stack (Self-contained / Zero External CDN):**
  - Sans: `'Segoe UI Variable', 'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, sans-serif`
  - Monospace (strictly for hashes, CUIL/CBU, receipt codes, and tabular currency): `ui-monospace, 'Cascadia Mono', 'Consolas', monospace`
- **Strict Monotonic Heading Scale (`h1 > h2 > h3 > body`):**
  - `h1` (View Title): `1.5rem` – `1.875rem` (`text-2xl sm:text-3xl font-bold tracking-tight`)
  - `h2` (Section / Modal Header): `1.125rem` (`text-lg font-bold`)
  - `h3` (Card / Sub-section Title): `1rem` (`text-base font-semibold`)
  - `body` / UI controls: `0.875rem` (`14px`) / `0.75rem` (`12px` minimum floor for table cells & helper text; no sub-12px functional UI text)
  - KPI values: styled with `<p class="text-2xl font-bold tabular-nums">` rather than oversized `<h3>` tags.

## 4. Layout, Spacing, Radii & Accessibility
- **Border Radii:** `rounded-xl` (`12px`) for cards/modals, `rounded-lg` (`8px`) for inputs/buttons/alerts, `rounded-full` strictly for status pills and avatars.
- **Flat Surface Hierarchy (Zero Nested Cards):** Cards contain structured sections separated by `border-t border-slate-200` and `divide-y divide-slate-100`, never bordered card boxes nested inside other bordered cards.
- **Navigation:** Active sidebar item uses subtle fill (`bg-blue-50 text-blue-800 font-semibold`) with `role="tablist"` / `role="tab"` and `aria-selected`, without thick left accent stripes (`border-l-4`).
- **Touch & Keyboard Accessibility:**
  - Every interactive button/control enforces `.touch-target` (`min-height: 44px; min-width: 44px;`).
  - `:focus-visible` uses a high-contrast `2px solid #1d4ed8` ring with `2px` offset (`#60a5fa` in dark mode).
  - Modals use `role="dialog" aria-modal="true"`, `aria-labelledby`, `Escape` dismissal, and focus restoration.
  - All form inputs have explicit `<label for="...">` associations.
  - Print (`@media print`) forces white background and `#0F172A` ink regardless of active screen theme.
