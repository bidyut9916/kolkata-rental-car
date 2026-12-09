# Booking Flow, Pricing & Availability

## 1. Entry
From hero widget, car card "Book now", or final CTA. Prefill: pickup location, pickup date, drop date, car. Customer can change them.

## 2. Steps (multi-step form, progress indicator, mobile-friendly)
**Step 1 – Trip:** pickup location, **pickup date + time**, drop date + **time**, car. Shows duration as "2 days 6 hours". Extra hours beyond full 24h days are charged at the admin-set hourly rate (capped at one full day rate; admin-configurable rule).
**Step 2 – Customer details:** full name, phone, **WhatsApp number** (checkbox "same as phone"), email.
**Step 3 – Verification:** upload **Aadhaar card** (front/back), **driving licence** (front/back), **live selfie** (camera capture via `getUserMedia`/`capture="user"`), then **email OTP** (6 digits, 10-min expiry, 5 attempts, resend after 60s).
**Step 4 – Add-ons:** only admin-enabled add-ons: FASTag Toll Pass, Child Safety Seat, Additional Driver Cover, Full Tank Prepaid (prices admin-set, descriptions admin-set).
**Step 5 – Payment:** *Pay online* or *Pay at pickup*.
**Step 6 – Review & terms:** price breakdown, checkbox **"I accept the booking terms"** with a link opening the current terms in a modal. Terms version id saved with booking.
**Submit.**

## 3. Success page `/booking/[bookingRef]`
"Booking successful" + Booking ID, car, pickup location/address, dates/times, add-ons, price breakdown, payment status, next steps, contact buttons. Emails sent to customer and admin. WhatsApp: show "Share on WhatsApp" link with prefilled details (v1).

## 4. Price calculation (server-side only, `lib/pricing.ts`)
```
fullDays    = floor(totalHours / 24)
extraHours  = totalHours - fullDays*24
base        = dailyRate * fullDays
extraCharge = min(extraHours * extraHourRate, dailyRate)   // rule editable in admin
pickupFee   = location.free ? 0 : location.charge
dropFee     = (drop location fee, same logic)
addons      = sum(enabled selected add-ons)
total       = base + extraCharge + pickupFee + dropFee + addons - discount
```
Minimum rental length configurable. Store a full **price snapshot** (rates used) on the booking so later price changes don't alter it.

## 5. Availability rules
A car is unavailable for [start,end) if ANY of:
- an active booking overlaps (status in pending, awaiting_verification, awaiting_payment, confirmed, handed_over, ongoing),
- an active service block overlaps,
- the car is inactive/archived,
- a global "stop all bookings" window overlaps the **new booking creation time or dates** (admin chooses semantics; default: blocks new bookings created during the window and pickups within it).
Overlap test: `newStart < existingEnd AND newEnd > existingStart`. Optionally add a buffer (e.g. 2h) between rentals.
**Pending holds:** unpaid/unverified bookings hold the car for a limited time (default 30 min for online payment; admin configurable), then auto-expire.
**Atomic creation:** insert the booking only if no overlap exists (single conditional statement/batch); on conflict return "car no longer available". Re-check on approve and reschedule.

## 6. Technical capture at submit (server side)
IP from trusted header (`x-forwarded-for` first entry on Vercel / `x-real-ip`), server UTC timestamp, user agent parsed to browser/OS/device, reported time zone. GPS (lat/lng/accuracy) only if customer taps "Share my location"; record permission state granted/denied/unavailable. Show a clear notice explaining why. Never block booking on GPS denial.

## 7. Validation
Phone: Indian 10-digit (+91). Email format. Files: jpg/png/webp/pdf, <= 5 MB, content-type sniffed. Dates in the future (plus lead time setting). Rate limit OTP and booking endpoints per IP and per email.

## 8. Status lifecycle
`pending -> awaiting_verification -> awaiting_payment -> confirmed -> vehicle_handed_over -> ongoing -> returned -> completed`; side exits: `cancelled`, `rejected`. Every transition writes an activity-log row (actor: customer/admin/system).
