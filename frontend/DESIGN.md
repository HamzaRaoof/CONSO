# Consentry design system

Derived from the Paymark reference (paymark.framer.website): its tokens, type scale, radii and component shapes, applied to a phone-width web app. Consentry's own name, mark, copy and content; none of Paymark's assets.

## Principles
- **Calm, bank-grade dark UI.** Near-black canvas, hairline-bordered cards, generous spacing. Trust comes from restraint.
- **One white pill per screen.** The primary action is the only solid white element. Everything else is quiet.
- **Coral is rare.** `accent` marks money earned, live progress, and destructive or failed states. Never decoration.
- **Plain language.** "vault", "permission", "reward", "earnings". Never "sell", "sign", "gas", "address" for contributors.

## Tokens (`app/globals.css`, Tailwind v4 `@theme`)
| Token | Value | Use |
|---|---|---|
| `bg` | `#0e0e0e` | Page canvas |
| `surface` | `#141414` | Cards |
| `raised` | `#1b1b1b` | Tab bar, pressed cards |
| `tint` | white 5% | Inputs, ghost buttons, icon wells |
| `line` | `#2c2c2c` | Card and input borders |
| `line-soft` | white 10% | Ghost-button and tab-bar borders |
| `ink` | `#ffffff` | Headings, values |
| `ink-soft` | white 80% | Labels, secondary text on cards |
| `muted` | `#acafb9` | Body copy, captions |
| `faint` | `#606165` | Placeholders, disabled |
| `accent` | `#ff8975` | Rewards, in-progress, danger |
| `positive` | `#8fd9a8` | Verified, success, complete |
| `warn` | `#f2c27a` | Pending, expiring |

Each of accent / positive / warn has a `-soft` 14% fill for badges and banners.

**Type:** Inter Tight, weights 400 and 500 only. Headings are 500 with -0.02em tracking.
`text-display` 36 · `text-title` 26 · `text-heading` 20 · `text-lead` 18 · `text-body` 16 · `text-small` 14 · `text-micro` 12. Numbers use `.tabular`.

**Radius:** `rounded-card` 20 · `rounded-panel` 32 · `rounded-field` 18 · `rounded-pill` 100.

**Spacing:** 16px screen gutter, 20px card padding, 12–16px gaps between cards. Touch targets are at least 44px; buttons are 48px tall.

**Depth:** borders, not shadows. `.glow` adds the warm violet-and-coral haze at the top of entry screens only.

## Components (`components/ui.tsx`)
`Screen` (header, title, optional back, optional tab bar) · `TabBar` · `Card` / `LinkCard` · `SectionTitle` · `Row` · `Stat` · `Badge` (neutral, accent, positive, warn) · `Progress` · `Button` (primary, ghost, danger; md, sm) · `Field` + `Input` / `Textarea` / `Select` / `Checkbox` / `Choice` · `TxBanner` · `EmptyState` / `ErrorState` / `SkeletonCards` · `Assurance` · `ProofLink` · `Icon` · `Logo`.

## Patterns
- **Layout:** a single 430px-max column, centred on larger screens. Contributor and organization areas each have a bottom tab bar.
- **Every chain action** goes through `useAction` and shows `TxBanner`: pending ("Securing your permission…"), success, or failure with "Try again".
- **Every list** has a skeleton, an empty state with a next step, and an error state with retry.
- **Status badges:** Verified / Completed / Active → positive. Pending / Collecting / Expired → warn or neutral. Revoked / failed → accent.
- **Destructive actions** (Revoke, Delete) use the danger button and are always visible, never hidden in a menu.
