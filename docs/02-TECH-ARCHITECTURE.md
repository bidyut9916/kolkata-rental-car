# Technical Architecture

## 1. Stack and roles
| Layer | Tool | Used for |
|---|---|---|
| Framework | Next.js App Router + TypeScript | UI, server actions, route handlers |
| Hosting | Vercel | Deploy, preview, cron jobs |
| Auth | Better Auth + `twoFactor` plugin | Admin login, TOTP, backup codes |
| Database | Cloudflare D1 (SQLite) | Cars, bookings, customers, content, settings, logs |
| ORM | Drizzle | Schema + migrations (D1 over REST/HTTP) |
| Private files | Cloudflare R2 | Aadhaar, licence, selfie |
| Public media | Vercel Blob | Hero, car images, review/handover/spot images, videos |
| Email | Resend | OTP, confirmations, alerts |
| Payments | Razorpay (swappable) | Online payment |
| UI | Tailwind + shadcn/ui | Responsive components |

## 2. Important integration notes (read before coding)
1. **D1 from Vercel:** D1 bindings only work inside Cloudflare Workers. From Vercel use the **Cloudflare D1 REST API** (HTTPS, API token) through Drizzle's `sqlite-proxy` driver or a thin client. Expect extra latency (tens to a few hundred ms per query) and API rate limits: batch queries, cache public content (`revalidate`/ISR), and avoid chatty queries.
2. **Transactions:** the D1 REST API supports batched statements. Implement the double-booking check as a single batch/conditional insert, plus a re-check at confirmation (see `05-BOOKING-FLOW.md`).
3. **Better Auth + D1:** use Better Auth's Drizzle adapter (provider `sqlite`) against the same proxy driver. Generate the auth schema with the Better Auth CLI and include it in migrations.
4. **R2:** use the S3-compatible endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` with `@aws-sdk/client-s3`. Bucket is **private**. Uploads: server issues a presigned PUT URL (or streams through the server), admin views via presigned GET (expiry <= 5 min).
5. **Vercel Blob:** public; use client uploads with server-issued tokens for admin only. Customer documents must NOT go here.
6. **Free-tier limits change.** Keep all limits in env/admin settings; verify current numbers on Cloudflare/Vercel pricing pages when building.
7. **Vercel function limits:** keep upload size limits sane (compress images client-side to <= 1.5 MB before upload; accept jpg/png/webp/pdf).

## 3. Folder structure
```
src/
  app/
    (public)/page.tsx            # homepage
    (public)/cars/[slug]/        # car details
    (public)/book/               # booking flow
    (public)/booking/[id]/       # success page
    (public)/terms/              # published terms
    admin/
      login/ setup/ 2fa/
      (panel)/dashboard|bookings|customers|cars|locations|pricing|content|email|storage|service|security
    api/
      auth/[...all]/route.ts
      availability/ quote/ bookings/ otp/ uploads/
      payments/webhook/ cron/storage/
  lib/
    db/ (schema.ts, client.ts, migrations/)
    auth/ (server.ts, client.ts, guards.ts)
    r2.ts  blob.ts  email/ (templates)  pricing.ts  availability.ts  audit.ts  storage-metrics.ts
  components/ (ui/, home/, booking/, admin/)
  emails/     # React Email templates
tests/
```

## 4. Data flow – booking
Customer -> `/api/availability` -> `/api/quote` (server price) -> uploads docs to R2 -> email OTP -> `POST /api/bookings` (re-validate everything, capture IP, lock dates) -> payment (if online) -> confirmation emails -> activity log entries.

## 5. Caching
Public content (cars list, sections) cached with tags; admin edits call `revalidateTag`. Availability is **never** cached.

## 6. Environments
Local (`.env.local`), Vercel Preview, Vercel Production. Separate D1 databases and R2 buckets per environment.

## 7. Risks
| Risk | Mitigation |
|---|---|
| D1 REST latency/rate limits | Batch, cache, keep queries small |
| Race condition double booking | Atomic conditional insert + recheck |
| Sensitive docs leak | Private bucket, signed URLs, admin-only, audit every view |
| Admin lockout (lost phone) | Backup codes + documented developer-assisted TOTP reset |
| Free-tier overflow | Cron monitoring + email alerts |
| Email deliverability | Verify domain SPF/DKIM in Resend |
