# AGENTS.md – Instructions for Codex

You are building a **car rental website** for a single owner with multiple cars (Kolkata, India).
Read `docs/` before coding. `docs/01-PRD.md` is the source of truth; if docs conflict, ask.

## Stack (fixed)
- Next.js (App Router, TypeScript strict), deployed on Vercel
- Tailwind CSS + shadcn/ui
- Better Auth with `twoFactor` plugin (TOTP + backup codes), email+password
- Cloudflare D1 (database) via Drizzle ORM + D1 HTTP/REST driver (Vercel cannot use D1 bindings)
- Cloudflare R2 (private bucket) for customer documents via S3 SDK, accessed only through short-lived signed URLs
- Vercel Blob (public) for website images/videos
- Resend for email, Zod for validation, React Hook Form for forms, date-fns-tz for time zones

## Rules
1. Work only on the phase I name. Do not add unrequested features.
2. Mobile-first. Every page must work on mobile, tablet, laptop, desktop (see `docs/03-DESIGN-SYSTEM.md`).
3. Use only the colour tokens in the design system. No random colours.
4. Validate every input with Zod **on the server**. Never trust client values (prices, IP, timestamps).
5. All admin routes and admin APIs must verify an authenticated, 2FA-verified admin session server-side.
6. Customer documents (Aadhaar, licence, selfie) go to the **private R2 bucket only**, never Vercel Blob, never public URLs.
7. Prices are integers in paise or whole rupees (pick one, document it) – never floats.
8. Store timestamps in UTC; display in Asia/Kolkata.
9. Prevent double booking inside a database transaction/atomic check (see `docs/05-BOOKING-FLOW.md`).
10. Never log secrets, OTPs, TOTP secrets or document contents.
11. Never auto-delete customer data. Deletion needs admin review + final confirmation.
12. After each task: run `pnpm lint`, `pnpm typecheck`, `pnpm test`, and summarise what changed.
13. Use migrations (Drizzle) for all schema changes. Add seed data for development only.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
