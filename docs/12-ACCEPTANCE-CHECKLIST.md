# Acceptance & Test Checklist

## Responsive
- [ ] 360, 390, 768, 1024, 1280, 1536px: no horizontal scroll
- [ ] Mobile: hero image first, booking widget second; laptop: image left, widget right
- [ ] Cars grid: 3 per row on laptop/desktop, 2 tablet, 1 mobile
- [ ] Admin tables usable on mobile

## Booking
- [ ] Prefilled values carry from widget/car card to booking page
- [ ] Pickup/drop time and extra-hour charge calculated correctly (e.g. 2 days 6 hours)
- [ ] Two simultaneous bookings for the same car/dates: only one succeeds
- [ ] Car in service / global stop blocks booking
- [ ] Email OTP expiry, wrong-code limit, resend limit
- [ ] Terms checkbox required; terms version saved; modal shows current terms
- [ ] Disabled add-ons/inactive locations not shown
- [ ] Customer + admin emails received; success page shows details
- [ ] IP captured server-side; GPS optional (denied permission still books)
- [ ] Price tampering in browser has no effect

## Admin & auth
- [ ] `/admin/setup` 404s once an admin exists or with wrong token
- [ ] QR shown once; first code must verify; backup codes shown once
- [ ] Every login needs password + TOTP; wrong codes rate-limited
- [ ] Direct URL/API access to admin without 2FA session is denied
- [ ] Developer and owner have separate secrets
- [ ] TOTP reset flow works and is audited
- [ ] Documents open only via short-lived signed URLs; views logged

## Content & storage
- [ ] Reviews, handovers, spots, hero/CTA edits appear on homepage after save
- [ ] Section toggles work; ordering works
- [ ] Storage widgets show R2/D1/Blob; 75% (configurable) triggers banner + email once per 24h
- [ ] Cleanup preview lists records/files/space/exclusions; nothing deletes without confirmation; active bookings excluded

## Quality
- [ ] `pnpm lint`, `typecheck`, `test` pass; Playwright e2e pass
- [ ] Lighthouse mobile: Performance >= 80, Accessibility >= 90
- [ ] No secrets in repo or client bundle; `/admin` is noindex
