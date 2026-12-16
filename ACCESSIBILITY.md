# Accessibility Conformance Report

**Product:** Cattle & Counterparties: A Futures and Forwards Simulator (interactive teaching webtool)
**Version / files:** `index.html`, `style.css`, `game.js`, `assets/`
**Report date:** 2026-07-09
**Evaluator:** Eric McKee, Paul and Virginia Engler College of Business, West Texas A&M University
**Standards evaluated:**
- **WCAG 2.2 Level AA** (primary; the current W3C Recommendation)
- **WCAG 2.1 Level AA**, including **4.1.1 Parsing** (the standard adopted by the U.S. Department of Justice's 2024 ADA Title II rule)

**Evaluation methods:**
- Manual source-code review of all HTML/CSS/JS against the W3C WCAG 2.1 and 2.2 Recommendations.
- Keyboard-only walkthrough of the full flow in **both game modes** (Roosevelt/Futures and Hercules/Forwards): menu selection, monthly decision forms, crisis actions, and settlement.
- Programmatic contrast-ratio calculation (WCAG relative-luminance formula) for every text/background and non-text/background pair, in **both theme palettes** (`data-mode="TR"` and `data-mode="HERC"`).
- Screen-reader semantics review of the rendered accessibility tree (landmarks, the `role="img"` debrief sparkline, the `role="alert"` cash warning, and focus movement across the menu/game/settlement screens).

**Conformance result:** The webtool **conforms to WCAG 2.2 Level AA** and **conforms to WCAG 2.1 Level AA** (including 4.1.1 Parsing).

Status values: **Supports** = meets the criterion · **Partially Supports** = meets with minor exceptions · **Does Not Support** = fails · **Not Applicable** = no relevant content.

---

## Table 1 — WCAG 2.1 Level A & AA criteria relevant to this tool

| SC | Name | Level | Status | Notes |
|----|------|-------|--------|-------|
| 1.1.1 | Non-text Content | A | Supports | University seal has descriptive `alt`; the debrief profit sparkline is `role="img"` with a data-driven `aria-label` enumerating each month's profit (its bars are `aria-hidden`); emoji in ledger labels are adjacent to text labels ("💰 Cash" etc.), so meaning is not image-only. |
| 1.3.1 | Info and Relationships | A | Supports | Semantic landmarks (`header[role=banner]`, page `header`, `main#main`, `footer`); the counterfactual/strategy tables use `<thead>`/`<th>`; every number input is wrapped in an explicit `<label>`; jargon terms use `<abbr title>` for definitions. |
| 1.3.5 | Identify Input Purpose | AA | Not Applicable | No fields collect personal user information; inputs are numeric hedge quantities and crisis amounts. |
| 1.4.1 | Use of Color | A | Supports | Positive/negative amounts carry +/− signs and text; the sparkline has a text alternative; the counterparty-trust value is shown numerically alongside its bar; the cash-shortfall state is announced in text ("Cash is below zero…"). |
| 1.4.3 | Contrast (Minimum) | AA | Supports | All text pairs computed ≥ 4.5:1 in both themes after darkening: the positive green to `#256a2a` (**5.68–6.6:1**), the Hercules muted text to `#586759` (**4.84–5.7:1**), and the cash-warning red to `#a81c1c` (**5.85:1** on its tinted background). See Appendix A. |
| 1.4.4 | Resize Text | AA | Supports | Fully fluid layout; `rem`/`%` sizing. No loss of content at 200% zoom. |
| 1.4.10 | Reflow | AA | Supports | The two-column ledger, menu and end-grid all collapse to one column at ≤720px; long logs scroll within their own containers; no horizontal page scroll at 320 CSS px. |
| 1.4.11 | Non-text Contrast | AA | Supports | The focus ring uses `--accent` (**6.7:1** TR / **4.8:1** HERC); the two rancher menu cards each carry a 6px accent left-edge (≥4.8:1) that identifies them as distinct controls, reinforced by the focus ring; positive/negative bar fills meet 3:1. See Appendix A. |
| 2.1.1 | Keyboard | A | Supports | All controls are native (`button`, number `input`, form submit); the entire two-phase turn loop is keyboard-operable; term definitions are on `<abbr>` with the browser's native tooltip. |
| 2.1.2 | No Keyboard Trap | A | Supports | Standard tab order; nothing captures focus. |
| 2.4.1 | Bypass Blocks | A | Supports | Added a `<main id="main">` landmark wrapping the menu/game/settlement content **and** a "Skip to main content" link as the first focusable element. |
| 2.4.3 | Focus Order | A | Supports | On each screen change (menu → game → settlement, and back on Play Again) focus is moved into the newly shown screen; within a turn, re-renders never steal focus. |
| 2.4.6 | Headings and Labels | AA | Supports | Descriptive section headings and labelled inputs throughout. |
| 2.4.7 | Focus Visible | AA | Supports | Added `:focus-visible { outline: 3px solid var(--accent) }`; previously the tool relied on the browser default only. |
| 3.1.1 | Language of Page | A | Supports | `<html lang="en">`. |
| 3.2.1 / 3.2.2 | On Focus / On Input | A | Supports | No context change on focus; the month only resolves on explicit form submission or button activation. |
| 3.3.1 / 3.3.2 | Error Identification / Labels or Instructions | A | Supports | The cash-shortfall condition is surfaced as a `role="alert"` message that also disables "Next Month" until resolved; numeric inputs have labels, bounds (`min`/`step`) and placeholders. |
| 4.1.1 | Parsing | A | Supports | Valid HTML5, unique `id`s, well-formed nesting. Per the W3C 2.1 erratum this SC "should be considered as always satisfied for any content using HTML or XML." Retained here because WCAG 2.1 includes it. |
| 4.1.2 | Name, Role, Value | A | Supports | Native controls expose name/role/value; the sparkline exposes `role="img"` with a name; the cash warning exposes `role="alert"`. |
| 4.1.3 | Status Messages | AA | Supports | The cash-shortfall warning is `role="alert"`, announced when it appears; per-month results are written to the ledger rows and the activity log as persistent text. |

---

## Table 2 — New in WCAG 2.2 (delta over 2.1)

| SC | Name | Level | Status | Notes |
|----|------|-------|--------|-------|
| 2.4.11 | Focus Not Obscured (Minimum) | AA | Supports | No sticky/overlapping UI; a focused element is never hidden by author content. |
| 2.4.12 | Focus Not Obscured (Enhanced) | AAA | Supports | (Beyond AA target) — same basis as 2.4.11. |
| 2.4.13 | Focus Appearance | AAA | Supports | (Beyond AA target) — 3px solid ring with 2px offset. |
| 2.5.7 | Dragging Movements | AA | Supports | No dragging-based operation exists; every action is a single click/tap, key press or typed value. |
| 2.5.8 | Target Size (Minimum) | AA | Supports | Menu cards, form buttons and crisis buttons exceed 24×24 CSS px; native number inputs meet the user-agent-control exception. |
| 3.2.6 | Consistent Help | A | Not Applicable | Single-page tool with no help/contact mechanism to keep consistent across pages. |
| 3.3.7 | Redundant Entry | A | Not Applicable | Each month's inputs are distinct decisions; nothing must be re-entered. |
| 3.3.8 | Accessible Authentication (Minimum) | AA | Not Applicable | No login or authentication; all state is in-memory only. |
| 3.3.9 | Accessible Authentication (Enhanced) | AAA | Not Applicable | No authentication. |
| 4.1.1 | Parsing | — | *Removed in 2.2* | Removed from WCAG 2.2. Still evaluated above for WCAG 2.1 (Supports). |

*Also verified for 2.2:* **1.4.13 Content on Hover or Focus** — term definitions use the `<abbr title>` element, whose tooltip is rendered by the user agent (outside author CSS/JS), and the same terms are explained in surrounding text.

---

## Remediation applied in this audit

1. **Contrast (1.4.3), both themes.** Darkened the positive green to `#256a2a`, the Hercules muted text to `#586759`, and the cash-warning red to `#a81c1c` so every text pair clears 4.5:1 in both palettes.
2. **Bypass blocks / landmark (2.4.1, 1.3.1).** Added a `<main id="main">` wrapper and a "Skip to main content" link.
3. **Focus visible (2.4.7).** Added a `:focus-visible` accent ring.
4. **Focus order (2.4.3).** Moved focus into each newly shown screen on transition, without stealing focus during in-turn re-renders.
5. **Non-text / status (1.1.1, 4.1.3).** Gave the debrief sparkline `role="img"` with a data-driven label, and the cash-shortfall warning `role="alert"`.

No changes were made to the tool's futures/forwards math, game logic, layout, or institutional branding.

---

## ADA statement

The U.S. Department of Justice's April 2024 final rule under **ADA Title II** adopts **WCAG 2.1 Level AA** as the technical standard for web content of state and local government entities. This webtool meets WCAG 2.1 Level AA and the current **WCAG 2.2 Level AA** superset, and therefore satisfies that technical standard. This report may be retained as the accessibility compliance record for the tool.

## Appendix A — Measured contrast ratios (AA threshold 4.5:1 text, 3:1 non-text)

| Element | Foreground | Background | Ratio | Result |
|---------|-----------|-----------|-------|--------|
| Body ink — TR | `#2b1f12` | `#f5efe2` | 14.02 | Pass |
| Muted text — TR | `#7a6a52` | `#f5efe2` | 4.57 | Pass |
| Accent heading — TR | `#8b3a1f` | `#ffffff` | 7.71 | Pass |
| Primary button text — TR | `#ffffff` | `#8b3a1f` | 7.71 | Pass |
| Positive amount (darkened) | `#256a2a` | `#f5efe2` | 5.77 | Pass |
| Negative amount | `#c62828` | `#ffffff` | 5.62 | Pass |
| Cash-warning text (darkened) | `#a81c1c` | `#f6e0e0` (tint) | 5.85 | Pass |
| Body ink — HERC | `#1a2d2a` | `#efeee5` | 12.41 | Pass |
| Muted text — HERC (darkened) | `#586759` | `#efeee5` | 5.15 | Pass |
| Accent heading — HERC | `#7a6628` | `#fbfaf1` | 5.33 | Pass |
| Primary button text — HERC | `#ffffff` | `#7a6628` | 5.59 | Pass |
| Focus ring — TR (non-text) | `#8b3a1f` | `#f5efe2` | 6.73 | Pass (≥3:1) |
| Focus ring — HERC (non-text) | `#7a6628` | `#efeee5` | 4.80 | Pass (≥3:1) |
| Menu-card accent edge (non-text) | `#8b3a1f` | `#ffffff` | 7.71 | Pass (≥3:1) |
