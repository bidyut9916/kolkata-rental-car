# Product Requirements Document (PRD)
**Product:** [BRAND NAME] – Online Car Rental, Kolkata
**Version:** 1.0  **Owner:** Business owner (admin)  **Builder:** Developer + Codex

## 1. Purpose
Let customers browse the owner's cars, see live availability, and book online with ID verification. Give the owner a secure admin panel to run the whole business (bookings, cars, prices, locations, content, storage) without touching code.

## 2. Goals
- Customer can book a car in under 5 minutes on a phone.
- Zero double bookings.
- Owner controls all prices, locations, add-ons, terms and homepage content from admin.
- Admin panel protected by password + Google Authenticator TOTP.
- Customer documents stored privately and safely; storage warnings before free tiers fill.

## 3. Non-goals (v1)
- Multi-vendor marketplace, mobile app, driver-booking service, GPS vehicle tracking, multi-language, automatic WhatsApp sending (planned later).

## 4. Users
| User | Description |
|---|---|
| Customer | Visitor who books a car. No account required; identified by booking + email OTP. |
| Admin (owner) | Full control of the panel. Own login + own authenticator. |
| Developer | Separate admin account + separate authenticator for maintenance. |

## 5. Tech stack
Next.js, Vercel, Better Auth + TOTP, Cloudflare D1, Cloudflare R2, Vercel Blob, Resend. Details: `02-TECH-ARCHITECTURE.md`.

## 6. Feature summary
### 6.1 Public website (`04-HOMEPAGE-SPEC.md`)
Hero with image (left) + booking widget (right); Our Cars grid with availability; How it works; Pickup anywhere in Kolkata (with charges); Google reviews; Smiles in every handover; Famous spots in Kolkata; Ready to explore CTA with Call / WhatsApp / Book buttons; Footer with Admin Login link.

### 6.2 Booking (`05-BOOKING-FLOW.md`)
Prefilled search -> customer details -> Aadhaar, licence, live selfie -> email OTP -> pickup time -> add-ons -> payment choice -> accept terms -> confirmation page + emails.

### 6.3 Admin panel (`06-ADMIN-PANEL-SPEC.md`)
Dashboard, Booking Mgmt, Customer Mgmt, Car Mgmt, Pickup Locations, Pricing/Add-ons/Terms, Website Content, Email, Storage, No-Service, Admin Security.

### 6.4 Security (`07-AUTH-SECURITY.md`)
Better Auth, TOTP, recovery codes, one-time setup, rate limiting, private document storage, privacy disclosures for IP/GPS.

## 7. Key business rules
1. A car cannot be booked for overlapping periods or while in service, or when "Stop all bookings" covers the dates.
2. Price = daily rate x full days + extra-hour charge + pickup/drop charge + add-ons - discount. Server computes it; the browser only displays it.
3. Booking duration is expressed as days + extra hours (e.g. 2 days 6 hours). Extra-hour charge is admin-set.
4. Customer must tick "I accept the booking terms". The accepted **terms version** is stored on the booking permanently.
5. Email OTP must be verified before the booking is submitted.
6. Inactive locations, disabled add-ons and inactive cars never appear to customers.
7. A car with bookings is archived/disabled, never hard-deleted.
8. IP is captured server-side. GPS is optional, requested with clear consent, never mandatory.
9. Storage warning at configurable threshold (default 75%) for D1, R2 and Blob. Data is never deleted automatically.

## 8. Success metrics
Booking completion rate, number of double bookings (target 0), page load (Lighthouse mobile performance >= 80), admin time to add a car (< 3 min).

## 9. Open questions for the owner
1. Payment gateway choice (Razorpay assumed).
2. Security deposit: amount, collected how, refunded how?
3. Cancellation/refund percentages.
4. Does customer need to be 21+/have licence held for N years?
5. Pickup/drop time slots allowed (e.g. 6 AM-10 PM)? Minimum rental duration?
6. Data retention period for documents and GPS/IP logs (suggest 12-24 months after last booking, subject to legal advice).
7. Brand name, logo, CEO number, WhatsApp number, address, GST details for invoices.
