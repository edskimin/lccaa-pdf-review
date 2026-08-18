# LCCAA Style Guide

Visual language extracted from **https://www.lccaa.net/** on 18 August 2026, for use on
the next project so it reads as part of the same family.

Values were read from the site's Elementor global kit (`.elementor-kit-8`) and from the
live page's computed styles — not sampled by eye.

## Files

| File | What it is |
|---|---|
| `index.html` | The style guide. Open in a browser — swatches, type specimens, live components, dos and don'ts. |
| `tokens.css` | Drop-in CSS custom properties. Load this first in the new project and build against the variables. |

## Logo

Asset: `Images/LCCAA-Logo.webp` — 300 x 143 px, aspect 2.1:1.

One horizontal lockup (mark + wordmark + agency name + tagline). Don't split it or
drop the tagline. Header size is ~230-260px wide; minimum is 160px before the tagline
stops reading. Clear space all round equals the wordmark's cap-height, roughly 25% of
the logo height.

**The logo ink is `#2B295C`** — a deep indigo, deliberately *not* the site navy
`#143E72`. Don't sample the logo for UI colors, and don't recolor the logo to match
the navy. Let each keep its own value, the way lccaa.net does.

**Two asset gaps.** The file is RGB with no alpha, so the white background is baked in
— it can't sit on the navy header, the maroon footer, or a photo. And at 300px it's a
small raster: acceptable for web at header size, soft on retina, unusable for print or
PDF. Ask LCCAA for the vector original (`.svg` / `.ai` / `.eps`) and a transparent
knockout variant for dark grounds.

## The short version

**Font** — Poppins, three weights: 400 body, 500 buttons/nav, 600 headings.
Root 18px, body line-height 1.7, headings set solid (line-height 1).

**Colors**

- Navy `#143E72` — primary: top bar, buttons, headings, icons
- Slate `#3E4854` — muted text · Ink `#333333` — body copy
- Maroon `#871E2E` / Rose `#9E4956` — footer bands only
- Tints for alternating sections: blue `#E0ECF2`, pink `#F6F1F2`, sage `#EAEFE8`
- Alert red `#D30000` — closure/emergency notices only
- Grey `#D8D8D8` — hairlines and disabled states

**Layout** — 1200px container, 24px gutters, 20px between stacked blocks,
~61px vertical padding on a full-width band. Breakpoints at 1366 / 1024 / 767.

**Shape** — 10px radius on nearly everything (buttons, cards, images), 3px for small
chips. Essentially no shadows; the design is flat.

**Buttons** — one solid navy button (white label, 10px radius, 14px 20px padding,
Poppins 20/500). Secondary actions are plain navy text links at 15px/500.

## Two things to avoid

1. **`#61CE70`** is in the kit but dead — it's Elementor's stock accent, and every
   "green" button on the live site sets it to zero opacity. Don't reintroduce it.
2. **Red is functional, not decorative.** `#D30000` signals an office closure or
   emergency. Using it for anything else undercuts the one place it matters.

## Fonts in the new project

LCCAA self-hosts Poppins. For a new build, either self-host the same way or pull
weights 400/500/600 from Google Fonts:

```html
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600&display=swap" rel="stylesheet">
```

`index.html` uses the Google Fonts link so it renders correctly without any local
font files.

## Source stack (for reference)

WordPress 7.0.4 · Elementor 4.2.2 (+ Elementor Pro) · Twenty Twenty-One theme ·
self-hosted Poppins · logo at `wp-content/uploads/2024/10/LCCAA-Logo.webp`
