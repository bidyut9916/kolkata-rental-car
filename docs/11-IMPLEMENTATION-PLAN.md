# Implementation Plan (for Codex in VS Code)
Paste one prompt at a time. Start every prompt with: *"Read AGENTS.md and the docs named below. Implement only this phase."* Commit after each phase.

## Phase 0 – Project setup
Docs: 02, 03. 
Prompt: "Scaffold Next.js (App Router, TS strict, Tailwind, shadcn/ui, pnpm). Add ESLint, Prettier, Vitest, Drizzle config for Cloudflare D1 via HTTP driver, `.env` validation with Zod, design tokens from 03 as CSS variables, base layout, fonts. Add scripts: lint, typecheck, test, db:generate, db:migrate."

## Phase 1 – Database + Auth + Admin setup
Docs: 07, 08. 
Prompt: "Create Drizzle schema from 08 and Better Auth (email+password, twoFactor plugin with TOTP and backup codes). Build `/admin/setup` (guarded by SETUP_TOKEN and zero-admin check, QR + first-code verification + backup codes), `/admin/login` with TOTP step, admin guard middleware + server-side check, role field, rate limiting, audit log. Add `pnpm admin:reset-2fa`."

## Phase 2 – Admin shell + Car, Location management
Docs: 06 (sections 4, 5), 03. 
Prompt: "Build admin layout/sidebar (responsive), Car CRUD with Vercel Blob uploads (image compression, validation), archive rule, Pickup Location CRUD."

## Phase 3 – Public homepage
Docs: 04, 03. 
Prompt: "Build all homepage sections with seed data. Hero left image/right booking widget (stack on mobile), 3-column car grid on laptop, availability badges, locations, reviews layout per screenshot, handovers, spots, CTA, footer with Admin Login. Fully responsive; ISR with tag revalidation."

## Phase 4 – Availability, pricing, quote
Docs: 05. 
Prompt: "Implement `lib/availability.ts` and `lib/pricing.ts` with unit tests (overlaps, buffers, extra hours, service blocks, global stop). Add `/api/availability` and `/api/quote`."

## Phase 5 – Booking flow
Docs: 05, 07, 09. 
Prompt: "Build multi-step `/book`: details, R2 private uploads via presigned URLs, selfie capture, email OTP via Resend, add-ons, payment choice, terms modal + checkbox, atomic booking creation, IP/UA/GPS capture (optional), activity log, success page, emails to customer and admin."

## Phase 6 – Admin: bookings, customers, dashboard
Docs: 06 (1, 2, 3). 
Prompt: "Booking list/filters, detail page with groups A-E, actions (approve, reject, confirm payment, reschedule with recheck, resend email, invoice PDF, WhatsApp link), signed document viewing with audit, customer profiles, dashboard cards + calendar with car filter."

## Phase 7 – Pricing, add-ons, terms versioning
Docs: 06 (6). 
Prompt: "Pricing settings, add-on management, terms editor with auto-generated draft preview, publish creates immutable version; booking stores version id; booking page reads current version."

## Phase 8 – Website content management
Docs: 06 (7), 04. 
Prompt: "Admin CRUD for reviews (+summary), handover photos (permission checkbox), spots, hero/headings/CTA/footer/phone/WhatsApp, section toggles, ordering (drag or up/down)."

## Phase 9 – No-service + stop-all
Docs: 06 (10), 05. 
Prompt: "Service blocks, global booking stop with notice, customer-facing 'available after N days', cron to end blocks, hook into availability."

## Phase 10 – Email management + Storage monitoring
Docs: 06 (8, 9), 09. 
Prompt: "Notification email change with verification, test email; storage metrics for R2, D1, Blob, snapshots, cron + email alert at threshold, cleanup preview/execute with safety rules and audit."

## Phase 11 – Online payments
Docs: 05, 09. 
Prompt: "Razorpay order, webhook with signature verification, idempotency, payment status sync, hold expiry cron. Keep provider interface swappable."

## Phase 12 – Hardening & launch
Docs: 07, 12. 
Prompt: "Security headers, rate limits, SEO, sitemap, accessibility pass, Lighthouse fixes, e2e tests (Playwright) for booking and admin login, Vercel project config, cron config, production checklist."

## Deployment steps (Vercel)
1. Create Cloudflare D1 DB, R2 private bucket, API tokens. 2. Create Vercel project + Blob store. 3. Add env vars (Production/Preview). 4. Run `pnpm db:migrate` against production D1. 5. Deploy. 6. Open `/admin/setup?token=...`, complete owner + developer enrolment. 7. **Remove or rotate `SETUP_TOKEN`.** 8. Verify domain in Resend. 9. Add `vercel.json` cron entries. 10. Run acceptance checklist.
