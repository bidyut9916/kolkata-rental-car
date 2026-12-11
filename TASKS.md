# TASKS.md – Project Task Tracker (Begin to End)

**How this file works**
- `[ ]` = not started, `[x]` = completed. 
- After finishing a task, Codex MUST change `[ ]` to `[x]` and append ` (done YYYY-MM-DD)`.
- A task counts as complete only when its code works AND `pnpm lint`, `pnpm typecheck` and `pnpm test` pass.
- Do not start a Part until every task in the previous Part is `[x]` (unless the owner says otherwise).
- When a whole Part is finished, update the Progress table at the bottom.
- If a task is blocked, write `BLOCKED: reason` under it instead of ticking it.

---
## PART 0 – Project Setup
- [x] 0.1 Scaffold Next.js (App Router, TypeScript strict, pnpm) (done 2026-12-09)
- [x] 0.2 Add Tailwind CSS + shadcn/ui (done 2026-12-09)
- [x] 0.3 Add ESLint, Prettier, Vitest, Playwright (done 2026-12-09)
- [x] 0.4 Add Zod env validation reading `.env.example` variables (done 2026-12-09)
- [x] 0.5 Add design tokens (colours from `docs/03-DESIGN-SYSTEM.md`) as CSS variables + Tailwind theme (done 2026-12-09)
- [x] 0.6 Add font, base layout, responsive container, toast/modal primitives (done 2026-12-09)
- [x] 0.7 Configure Drizzle for Cloudflare D1 over HTTP; add `db:generate` and `db:migrate` scripts (done 2026-12-09)
- [x] 0.8 Create GitHub-ready `.gitignore`, README run instructions (done 2026-12-09)
- [x] 0.9 Verify: app runs locally, lint/typecheck/test pass (done 2026-12-09)

## PART 1 – Database, Auth & Admin Setup
- [x] 1.1 Write Drizzle schema for all tables in `docs/08-DATABASE-SCHEMA.md` (done 2026-12-09)
- [x] 1.2 Generate and run first migration on local/dev D1 (done 2026-12-09)
- [x] 1.3 Configure Better Auth (email + password, Drizzle adapter) (done 2026-12-09)
- [x] 1.4 Enable `twoFactor` plugin (TOTP + backup codes); add `role` field (owner/developer) (done 2026-12-09)
- [x] 1.5 Build `/admin/setup` (SETUP_TOKEN + zero-admin guard, create account) (done 2026-12-09)
- [x] 1.6 Setup step: show QR code + manual secret once, verify first 6-digit code (done 2026-12-09)
- [x] 1.7 Setup step: show backup codes once, require confirmation (done 2026-12-09)
- [x] 1.8 Setup for second account (developer/owner) with separate secret (done 2026-12-09)
- [x] 1.9 Build `/admin/login` (password then TOTP challenge) (done 2026-12-09)
- [x] 1.10 Admin guard: middleware + server-side check on every admin page and API (done 2026-12-10)
- [x] 1.11 Rate limiting + lockout for login/TOTP (done 2026-12-10)
- [x] 1.12 Admin audit log helper (done 2026-12-10)
- [x] 1.13 Script `pnpm admin:reset-2fa <email>` (done 2026-12-10)
- [x] 1.14 Tests: setup disabled after admin exists; admin routes denied without 2FA (done 2026-12-10)

## PART 2 – Admin Shell, Cars & Locations
- [x] 2.1 Admin layout: responsive sidebar with the 11 sections, mobile drawer, logout (done 2026-12-10)
- [x] 2.2 Vercel Blob upload helper (admin-only, compress, validate type/size) (done 2026-12-10)
- [x] 2.3 Car list page (search, status filter) (done 2026-12-10)
- [x] 2.4 Add car form (all fields, main + additional images) (done 2026-12-10)
- [x] 2.5 Edit car, change price/images, active/inactive toggle (done 2026-12-10)
- [x] 2.6 Archive/delete rule (archive if bookings exist) (done 2026-12-11)
- [x] 2.7 Pickup location list + add/edit form (charge, free toggle, image, coordinates, maps link) (done 2026-12-11)
- [x] 2.8 Location active/inactive + safe removal (done 2026-12-11)
- [x] 2.9 Seed script with sample cars and Kolkata locations (dev only) (done 2026-12-11)

## PART 3 – Public Homepage
- [x] 3.1 Header + mobile menu (done 2026-12-11)
- [x] 3.2 Hero: image left / booking widget right; stacked on mobile (done 2026-12-11)
- [x] 3.3 Booking widget (location, pickup date, drop date, car, Book button) with validation (done 2026-12-11)
- [x] 3.4 Our Cars grid: 3 per row laptop, 2 tablet, 1 mobile (done 2026-12-11)
- [x] 3.5 Car card with all details + availability badge + Details/Book now (done 2026-12-11)
- [x] 3.6 Car details page/modal (done 2026-12-11)
- [x] 3.7 How it works section (done 2026-12-11)
- [x] 3.8 Pickup from anywhere in Kolkata section (free/charge display) (done 2026-12-11)
- [x] 3.9 Google Reviews section (summary card + review cards per screenshot) (done 2026-12-11)
- [x] 3.10 Smiles in Every Handover section (done 2026-12-11)
- [x] 3.11 Famous Spots in Kolkata section (done 2026-12-11)
- [x] 3.12 Final CTA: paragraph + Call / WhatsApp / Book buttons (done 2026-12-11)
- [x] 3.13 Footer with Admin Login link (done 2026-12-11)
- [x] 3.14 SEO, metadata, sitemap, robots; ISR + tag revalidation (done 2026-12-11)
- [x] 3.15 Responsive check at 360/390/768/1024/1280/1536px (done 2026-12-11)

## PART 4 – Availability & Pricing Engine
- [x] 4.1 `lib/availability.ts` (overlap, buffer, service blocks, global stop, holds) (done 2026-12-11)
- [x] 4.2 `lib/pricing.ts` (days, extra hours, fees, add-ons, discount, snapshot) (done 2026-12-11)
- [x] 4.3 Unit tests for both (edge cases: 2d 6h, exact 24h, overlap boundaries) (done 2026-12-11)
- [x] 4.4 `/api/availability` (no cache) (done 2026-12-11)
- [x] 4.5 `/api/quote` (done 2026-12-11)
- [x] 4.6 Wire real availability into homepage badges and widget (done 2026-12-11)

## PART 5 – Customer Booking Flow
- [x] 5.1 `/book` multi-step shell with prefilled values and progress bar (done 2026-12-11)
- [x] 5.2 Step 1: trip details incl. pickup/drop time and duration display (done 2026-12-11)
- [x] 5.3 Step 2: name, phone, WhatsApp, email (done 2026-12-11)
- [x] 5.4 R2 private bucket helper + presigned upload endpoint (done 2026-12-11)
- [x] 5.5 Step 3: Aadhaar + licence upload (done 2026-12-11)
- [x] 5.6 Step 3: live selfie capture (done 2026-12-11)
- [x] 5.7 Email OTP send/verify (Resend, rate limited, expiry) (done 2026-12-11)
- [x] 5.8 Step 4: admin-managed add-ons (done 2026-12-11)
- [x] 5.9 Step 5: payment choice (online / pay at pickup) (done 2026-12-11)
- [x] 5.10 Step 6: price breakdown, terms modal, accept checkbox (done 2026-12-11)
- [x] 5.11 `POST /api/bookings`: re-validate, atomic availability, price snapshot, terms version (done 2026-12-11)
- [x] 5.12 Capture IP (server-side), user agent, time zone, optional GPS + consent notice (done 2026-12-11)
- [x] 5.13 Booking activity log entries (done 2026-12-11)
  - [x] 5.14 Success page with booking details + WhatsApp share link (done 2026-12-11)
  - [x] 5.15 Confirmation emails to customer and admin (done 2026-12-11)
  - [x] 5.16 Concurrency test: two bookings, same car/dates (done 2026-12-11)

## PART 6 – Admin: Dashboard, Bookings, Customers
- [x] 6.1 Dashboard stat cards (live data) (done 2026-12-11)
- [x] 6.2 Monthly calendar with car filter and click-through (done 2026-12-11)
- [x] 6.3 Upcoming pickups/returns + recent bookings (done 2026-12-11)
- [x] 6.4 Booking list with search and filters (done 2026-12-11)
- [x] 6.5 Booking detail groups A–E (customer, booking, payment, technical, activity log) (done 2026-12-11)
- [x] 6.6 Signed document viewing (audited) (done 2026-12-11)
- [x] 6.7 Actions: approve, reject (with availability recheck) (done 2026-12-11)
- [x] 6.8 Actions: confirm payment, reschedule (recheck), cancel (done 2026-12-12)
- [x] 6.9 Download invoice (PDF) (done 2026-12-12)
- [x] 6.10 Resend email, WhatsApp details link (done 2026-12-12)
- [x] 6.11 Customer list, search, profile, history, documents (done 2026-12-12)

## PART 7 – Pricing, Add-ons & Terms
- [x] 7.1 Pricing settings page (done 2026-12-12)
- [x] 7.2 Add-on management (price, description, enable/disable) (done 2026-12-12)
- [x] 7.3 Terms editor (all policy sections) (done 2026-12-12)
- [x] 7.4 Auto-generated revised-terms draft + preview (done 2026-12-12)
- [x] 7.5 Publish creates immutable version; booking keeps accepted version (done 2026-12-12)
- [x] 7.6 Public terms page + modal read from current version (done 2026-12-12)

## PART 8 – Website Content Management
- [x] 8.1 Reviews CRUD + summary settings + order + enable/disable (done 2026-12-12)
- [x] 8.2 Handover photos CRUD (permission checkbox) + section toggle (done 2026-12-12)
- [x] 8.3 Famous spots CRUD + section toggle (done 2026-12-12)
- [x] 8.4 Hero image, headings, paragraphs, How-it-works content (done 2026-12-12)
- [x] 8.5 CEO call number, WhatsApp number, CTA, footer content (done 2026-12-12)
- [x] 8.6 Cache revalidation after every content save (done 2026-12-12)

## PART 9 – No-Service & Booking Stop
- [x] 9.1 Stop-all-bookings (dates, reason, public notice) (done 2026-12-12)
- [x] 9.2 Per-car service scheduling (start, completion, reason, message) (done 2026-12-12)
- [x] 9.3 End service early, change completion date, list cars in service (done 2026-12-12)
- [x] 9.4 Customer-facing "Available after N days" (done 2026-12-12)
- [x] 9.5 Cron to end expired service blocks (done 2026-12-12)
- [x] 9.6 Integrate with availability engine + tests (done 2026-12-12)

## PART 10 – Email & Storage Management
- [x] 10.1 Notification email change with verification + test email (done 2026-12-12)
- [x] 10.2 Email templates (OTP, customer, admin, status updates, storage, security) (done 2026-12-12)
- [x] 10.3 R2 / D1 / Blob metrics collectors (done 2026-12-12)
- [x] 10.4 Storage page + dashboard widgets (done 2026-12-12)
- [x] 10.5 Cron: snapshots + warning email at threshold (default 75%) (done 2026-12-12)
- [x] 10.6 Cleanup options (10, 20, 20%, 30%) with eligibility rules (done 2026-12-12)
- [x] 10.7 Cleanup preview (customers, history, files, space, exclusions) (done 2026-12-12)
- [x] 10.8 Confirmed cleanup execution (R2 first, verify, then D1, audit log) (done 2026-12-12)

## PART 11 – Online Payments
> **Before starting Part 11:** The payment system integration is expected to change. Ask the owner to confirm what will change in the payment system before beginning task 11.1.

- [ ] 11.1 Payment provider interface + Razorpay implementation
- [ ] 11.2 Create order on booking
- [ ] 11.3 Webhook with signature verification + idempotency
- [ ] 11.4 Payment status sync + hold expiry cron
- [ ] 11.5 Admin manual payment confirmation

## PART 12 – Hardening & Launch
- [ ] 12.1 Security headers, CSRF, rate limits review
- [ ] 12.2 Admin `noindex`, privacy policy page (IP/GPS/Aadhaar disclosure)
- [ ] 12.3 Accessibility pass
- [ ] 12.4 Lighthouse mobile fixes (Perf ≥ 80, A11y ≥ 90)
- [ ] 12.5 Playwright e2e: booking flow, admin login with 2FA
- [ ] 12.6 Run full `docs/12-ACCEPTANCE-CHECKLIST.md`
- [ ] 12.7 Vercel production config, env vars, cron, migrations
- [ ] 12.8 Production setup of owner + developer authenticators; remove/rotate `SETUP_TOKEN`
- [ ] 12.9 Resend domain verification; final email tests
- [ ] 12.10 Launch 🎉

---
## Progress
| Part | Name | Status |
|---|---|---|
| 0 | Project Setup | Complete |
| 1 | Database, Auth & Admin Setup | Complete |
| 2 | Admin Shell, Cars & Locations | Complete |
| 3 | Public Homepage | Complete |
| 4 | Availability & Pricing Engine | Complete |
| 5 | Customer Booking Flow | Complete |
| 6 | Admin: Dashboard, Bookings, Customers | Complete |
| 7 | Pricing, Add-ons & Terms | Complete |
| 8 | Website Content Management | Complete |
| 9 | No-Service & Booking Stop | Complete |
| 10 | Email & Storage Management | Complete |
| 11 | Online Payments | Not started |
| 12 | Hardening & Launch | Not started |


## Prompt for each later Part (replace N)

```
Start PART N of TASKS.md. First read the docs listed for this Part in docs/11-IMPLEMENTATION-PLAN.md. Work task by task in order, running lint/typecheck/test after each, ticking [x] in TASKS.md as you finish each task. At the end update the Progress table, summarise changes, list anything I must test manually, and stop.
```
# https://www.afriendingoa.com/
nn
