# Design System

## Colour tokens (use only these)
| Token | Hex | Use |
|---|---|---|
| `--bg` | #FFFFFF | Main background |
| `--text` | #121212 | Primary text |
| `--btn` | #121212 | Primary button |
| `--btn-text` | #FFFFFF | Button text |
| `--accent` | #B3122E | CTA, highlights, availability badges (accent) |
| `--bg-alt` | #F7F7F5 | Secondary sections, cards |
| `--text-muted` | #666666 | Secondary text |
| `--border` | #C7C6C6 | Borders, dividers |

Suggested status colours (additions, keep subtle): Available = green text on light green; Unavailable/Booked = accent red on light red; Service = amber. Contrast must meet WCAG AA.

## Typography
One clean sans-serif (e.g. Inter or DM Sans via `next/font`). Headings bold, tight tracking; body 16px min on mobile.

## Responsive breakpoints (MANDATORY: mobile, tablet, laptop, desktop)
| Device | Width | Rules |
|---|---|---|
| Mobile | < 640px | Single column. Hero image on top, booking widget below. Cars: 1 column. Sticky bottom "Book now" bar. |
| Tablet | 640-1023px | Cars: 2 columns. Hero stacks or 50/50. |
| Laptop | 1024-1439px | Hero: image left, booking right. Cars: **3 per row**. |
| Desktop | >= 1440px | Same as laptop with wider max container (1280px). |

Rules: no horizontal scroll at any width; tap targets >= 44px; images use `next/image` with proper `sizes`; test at 360, 390, 768, 1024, 1280, 1536px.

## Components
Buttons (primary dark, accent CTA, outline), cards (radius 16px, 1px border), badges, date-time picker, select, stepper, accordion, modal (terms), toast, data table (admin, responsive -> cards on mobile), calendar.

## Accessibility
Labels on all inputs, focus rings, alt text, keyboard navigable, `prefers-reduced-motion` respected.
