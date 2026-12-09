# API Routes & Integrations

## Public
| Method | Route | Purpose |
|---|---|---|
| GET | `/api/cars` | Active cars + availability (accepts `start`,`end`) |
| GET | `/api/availability` | Check car/date availability (no cache) |
| POST | `/api/quote` | Server price quote from selection |
| POST | `/api/otp/send` | Send email OTP (rate-limited) |
| POST | `/api/otp/verify` | Verify OTP |
| POST | `/api/uploads/sign` | Presigned R2 PUT for customer docs (validates type/size, ties to booking session) |
| POST | `/api/bookings` | Create booking (re-validate, capture IP/tech, atomic availability) |
| GET | `/api/bookings/[ref]` | Booking summary for success page (requires signed token/email OTP session) |
| POST | `/api/payments/create` / `/api/payments/webhook` | Razorpay order + verified webhook |

## Admin (all require verified 2FA session)
`/api/admin/bookings` (list, [id], approve, reject, confirm-payment, reschedule, resend-email, invoice) · `/customers` · `/cars` · `/locations` · `/pricing` · `/addons` · `/terms` (draft, publish) · `/content/*` · `/email/*` · `/storage` (+ `/cleanup/preview`, `/cleanup/execute`) · `/service` · `/stop-bookings` · `/documents/[id]/url` (signed GET, audited)

## Cron (Vercel Cron, `Authorization: Bearer $CRON_SECRET`)
- `/api/cron/storage` – every 6 h: collect metrics, store snapshot, send email when >= threshold (max 1 email/24 h per service).
- `/api/cron/expire-holds` – every 10 min: expire unpaid pending bookings.
- `/api/cron/service` – hourly: end service blocks whose end time passed.

## Email (Resend) – templates (React Email)
1. Email OTP  2. Customer booking confirmation (details, price, pickup info, terms link)  3. Admin new-booking notification  4. Booking status updates (approved, rejected, cancelled, rescheduled)  5. Storage warning to admin  6. Notification-email verification  7. Security alerts (TOTP reset, lockout).
Send failures are logged and retried (queue table or retry on next request); booking must not fail because email failed - mark `email_failed` and let admin resend.

## Storage metrics sources
- **R2:** Cloudflare GraphQL Analytics API (storage bytes + object count per bucket) or list objects and sum (fallback for small buckets).
- **D1:** Cloudflare REST "get database" -> `file_size`; row counts via queries.
- **Vercel Blob:** `list()` from `@vercel/blob`, sum `size`; limit from env.
Percent = used / configured limit. Limits come from env/admin settings (verify against current provider limits).

## Cleanup execution order (safe)
1) Admin selects option -> **preview** (eligible pool, excluded, files, estimated bytes). 2) Offer export/backup. 3) Typed confirmation. 4) Delete R2 objects, verify gone. 5) Delete D1 rows (or anonymise financial records required by law). 6) Write audit log + snapshot.

## WhatsApp
v1: `https://wa.me/<number>?text=<encoded details>` buttons (customer success page, admin booking page). v2 (optional): WhatsApp Business Cloud API with approved templates.
