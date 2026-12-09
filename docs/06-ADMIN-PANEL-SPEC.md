# Admin Panel Specification
Route prefix `/admin`. Every page requires a logged-in, 2FA-verified admin (checked server-side). Sidebar header: **Car Rental Admin · Management Panel · Secure**.

**Sidebar (final):** Dashboard · Booking Management · Customer Management · Car Management · Pickup Location Management · Pricing, Add-ons & Terms · Website Content Management · Email Management · Storage Management · No-Service Management · Admin Security.

Layout: collapsible sidebar on laptop/desktop, drawer on mobile. Tables become stacked cards on mobile. All lists have search, filters, pagination.

---
## 1. Dashboard
Cards: Total bookings, Available cars, Currently rented, Upcoming bookings (live data, not the sample numbers in the mock-up).
- Large **monthly booking calendar** with Available / Booked / Service-blocked days; **filter by car**; click a booked period -> booking details.
- **Storage usage** widgets for R2, D1, Blob + warning banner when over threshold.
- Upcoming pickups and returns lists; recently received bookings.
- **Stop All Bookings** control (links to No-Service section A).

## 2. Booking Management
**List columns:** Booking ID, Customer, Car, Pickup (location/date/time), Return (date/time), Duration (days + extra hours), Total, Payment (Paid/Unpaid), Status.
**Search/filter:** booking ID, name, phone, email, car, date range, payment status, booking status.
**Detail page groups:**
- A. Customer: name, phone, email, WhatsApp, Aadhaar, licence, selfie (viewed via short-lived signed URLs, each view audited), email-OTP status.
- B. Booking: ID, car, pickup location+address, pickup/return date-time, duration, extra hours, add-ons, pickup/drop charges, total, discounts, accepted terms + **terms version**.
- C. Payment: method, online transaction ID, status, total, amount received, outstanding, manual confirmation details.
- D. Technical & location: IP (server-captured), GPS lat/lng/accuracy/permission, server timestamp (UTC, shown in IST), time zone, browser, OS, device type, user agent, session/reference ID.
- E. Activity log (chronological): booking initiated, details submitted, email OTP verified, booking submitted (+IP), GPS captured, admin approved (+admin ID), payment confirmed, rescheduled (old/new), cancelled (reason).
**Actions:** Approve, Reject, Confirm Payment, Reschedule, Download Invoice (PDF), Resend Email, Send details via WhatsApp (wa.me link v1).
**Statuses:** Pending, Awaiting verification, Awaiting payment, Confirmed, Vehicle handed over, Ongoing, Returned, Completed, Cancelled, Rejected.
Approve and Reschedule must **re-check availability**.

## 3. Customer Management
Search by name, phone, email, booking ID. Profile: name, phone, email, total bookings, lifetime money received, cancelled bookings, booking history, submitted documents. Admin can open any past booking, its documents and logs.

## 4. Car Management
Add/Edit/Archive cars. Fields: car name*, brand & model, main image*, additional images, daily rate*, mileage (kmpl), fuel type (Petrol/Diesel/CNG/Electric), transmission (Automatic/Manual), seats, AC/Non-AC, body type badge, description, features, registration number, display order, Active/Inactive. Availability is computed automatically.
Also: change price/images, temporarily disable, block for maintenance, per-car booking calendar. Cars with bookings are **archived/disabled, not deleted**; delete only when no bookings reference it.

## 5. Pickup Location Management
Fields: name, full address, latitude/longitude, Google Maps link (optional), pickup charge, Free pickup (Y/N), image, Active/Inactive. Unlimited locations; edit, remove. Inactive hidden from booking form. (Removing a location used by bookings -> deactivate instead.)

## 6. Pricing, Add-ons & Booking Terms
**A. Pricing:** daily rate per car, extra-hour charge, extra-day calculation rule, pickup charge, drop charge, cancellation charges, additional-driver charge (feature flag).
**B. Add-ons:** FASTag Toll Pass, Child Safety Seat, Additional Driver Cover, Full Tank Prepaid. Each: price, description, enabled toggle (sample prices in mock-up are illustrative: ₹200/150/300/1000).
**C. Terms:** editable sections - general terms, cancellation policy, refund policy, late-return policy, extra-hour policy, fuel policy, add-on conditions, security-deposit conditions.
- When add-ons or prices change, system **generates a draft of revised terms preview**; admin reviews and **publishes**.
- Every published version is stored (immutable). Bookings keep the version accepted at booking time.

## 7. Website Content Management
A. **Google Reviews:** add/edit/delete, name, profile image, text, star rating, review date, rented car, Google review link, screenshot, display order, enable/disable per review; global rating + count + profile links.
B. **Smiles in Every Handover:** upload customer + car photos, names, captions, edit/delete, order, section toggle. Notice: publish identifiable customer photos only with permission (checkbox "permission obtained" required).
C. **Famous Spots in Kolkata:** name, image, description, start point, end point, distance km, Google Maps link, order, edit/delete, section toggle.
D. **Other content:** hero image, headings, paragraphs, car-section visibility, How-it-works content, final CTA, CEO call number, WhatsApp number, Book button text/link, footer content, social links.

## 8. Email Management
Current notification email, change (new address must be **verified by a code/link** before activating), send test email. Booking emails: customer confirmation + admin notification (both with details). Resend from Booking Management.

## 9. Storage Management
Also surfaced on dashboard. For **R2, D1, Vercel Blob** show: used, limit, % used, file/object count, DB size, remaining, last updated. Warning threshold (default **75%**, configurable).
At/over threshold: dashboard warning, email to admin, cleanup suggestions:
1. Delete last 10 eligible customer records
2. Delete last 20 eligible customer records
3. Delete 20% of eligible customer records
4. Delete 30% of eligible customer records
**Preview Cleanup** shows: customer names/IDs, booking history, documents/files to delete, estimated space recovered, excluded records. Requires final typed confirmation.
Eligibility excludes: active/upcoming bookings, unpaid/outstanding, disputes, records inside the legal/retention window. Export/backup offered before delete. D1 rows and R2/Blob objects are deleted in **separate, verified steps**. **Never auto-delete.**

## 10. No-Service / Availability
A. **Stop all website bookings:** start date, end date, optional reason; website shows notice; existing confirmed bookings unaffected unless admin changes them.
B. **Per-car service:** select car, start date, expected completion, reason, optional customer message, save. Customer sees "Under service – available after N days". Admin can put a car in service, set days, change completion date, end early, view all cars in service, schedule future maintenance. After the period ends the car auto-returns to bookable unless another block overlaps.

## 11. Admin Security
Change password, manage authenticator enrollment, backup/recovery codes, secure TOTP reset, logout, active sessions list, admin activity audit log. Details: `07-AUTH-SECURITY.md`.
