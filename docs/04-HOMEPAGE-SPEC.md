# Homepage Specification (in order)
All text/images below are admin-editable (see Admin section 7). Data comes from D1; cache with tags.

## 1. Header
Logo, nav anchors (Cars, How it works, Locations, Reviews, Spots), Call button. Mobile: hamburger.

## 2. Hero + booking widget
- **Desktop/laptop:** hero image on the **left**, booking widget on the **right**.
- **Mobile/tablet:** hero image first, booking widget below it.
- Widget fields: **Pickup location** (dropdown of active locations), **Pickup date**, **Drop date**, **Choose car** (default "Not sure yet" + available cars), **Book** button (accent colour #B3122E).
- Reference style: rounded card, two date fields side by side, car select, big CTA (see screenshot 1 in the project brief).
- On submit: validate (drop after pickup), carry values to `/book` via query string/session.
- If "Stop all bookings" is active, show the notice and disable the button.

## 3. Our Cars (availability grid)
- Grid: **3 columns laptop/desktop**, 2 tablet, 1 mobile.
- Card (reference: screenshot 2): car image, brand (small caps), car name, **price per day**, seats, transmission (Automatic/Manual), fuel type, mileage (kmpl), body-type badge, rating badge (optional), **Details** and **Book now** buttons.
- **Availability badge:** "Available" / "Booked" / "Under service – available after N days" (from No-Service data and bookings). If dates were chosen in the widget, availability reflects those dates; otherwise it reflects today.
- Unavailable cars remain visible; "Book now" disabled or switches to "Notify / choose other dates".
- Order by admin `display_order`. Inactive cars hidden.

## 4. How it works (4 steps)
1. Choose your car  2. Verify once  3. Contact on pickup day  4. Collect or get it delivered.
Icon + title + 1-line description each (editable).

## 5. Pickup from anywhere in Kolkata
List/cards of active pickup locations: name, address, image, **Free** badge or **charge in ₹**. Optional map link. Admin controls everything.

## 6. Google Reviews (reference: screenshot 3)
- Header: "Rated {avg} on Google by real travellers", short paragraph.
- Summary card: Google logo, **{avg} / 5**, stars, "Based on {count} Google reviews", buttons **Write a review** (dark) and **Read all reviews ↗** (outline) linking to the Google Business Profile.
- Review cards in a horizontally scrollable/masonry rows. Each card: avatar (image or coloured initial), reviewer name, month-year, 5-star row, review text (clamped ~5 lines with "…"), chip **"Rented: {car name}"**, optional "Local Guide" tag.
- Data: admin-entered (name, avatar, text, rating, date, rented car, Google link, screenshot, order, enabled). Average/count: admin-set or computed from entries (admin chooses).

## 7. Smiles in every handover
Gallery of handover photos (customer + car), caption, customer name, car name. Only admin-uploaded photos of customers who gave permission. Section can be disabled.

## 8. Famous spots in Kolkata
Cards: spot image, name, description, **distance in km from a starting point** (e.g. "Sealdah Station -> Dakshineshwar, 18 km"), Google Maps link. Fully admin-managed; section toggle.

## 9. Ready to explore Kolkata on your own time (final CTA)
Short paragraph on the left; on the right three buttons: **Call CEO** (`tel:`), **WhatsApp CEO** (`https://wa.me/<number>`), **Book a car** (accent). On mobile buttons stack full-width.

## 10. Footer
Brand, short text, quick links, contact, social links, terms/privacy links, **Admin Login** link (to `/admin/login`).

## SEO
Title/description, Open Graph, JSON-LD (`AutoRental`), sitemap, robots (disallow `/admin`), fast LCP image priority.
