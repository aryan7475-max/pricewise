# Price Wise — implementation and verification status

## Product definition (must remain true)
Price Wise is a **cross-retailer product price-comparison service**, not a shopping app. It does not provide an in-app cart, payment or checkout. Users search for a product, compare available store listings and continue to the retailer's own website/app. Do not represent demo data or outbound retailer search links as live prices.

## Changes in this ZIP
- Reworked the responsive homepage around the supplied purple/white mobile design direction.
- Updated the hero and labels to emphasise cross-store price comparison, not in-app shopping.
- Added a floating Ekta entry point on authenticated app pages; it opens a separate full-screen Ekta interface.
- Kept existing account flows, product search, barcode scan/photo flows, saved products, profile, and AI endpoints wired to the existing backend.
- Reworked product cards to show the lowest listed total and store-by-store comparison; removed cart/checkout language and actions.
- Added retailer outbound search links with explicit caveats that those links do not fetch live prices.
- Added visible cautions for demo listings, unverified discounts and incomplete stock/price data.
- Updated documentation to describe the actual product scope and remaining integrations.

## Existing architecture retained
- Vanilla HTML/CSS/JavaScript frontend
- Node.js + Express 5 backend
- PostgreSQL database
- Gemini API integration for Ekta
- Resend email integration, optional Twilio phone OTP and optional Cloudflare Turnstile
- Render/Vercel deployment configuration

## Known limitations — not falsely marked complete
- Amazon and Flipkart live API adapters are not implemented in this ZIP; approved affiliate accounts/credentials were not supplied.
- Other retailer names are not live integrations. Outbound search links do not prove price or stock.
- Optional JSON feed is the only current multi-store data ingestion path; it requires an authorised feed and exact matching identifiers.
- Price alerts/notifications are not fully implemented; existing price history can be displayed where populated.
- Ekta uses Gemini plus browser speech recognition/synthesis. Natural Indian female voice is not guaranteed across browsers/devices; a dedicated speech provider would require a separate integration and credentials.
- Access tokens remain in browser localStorage; an HttpOnly cookie migration is a separate auth architecture change and needs regression testing.
- Rate limiting is currently process-local (in-memory), not shared between multiple backend instances.
- Frontend CSP is not fully configured. The current inline styles/scripts and external font/voice dependencies need a tested CSP migration; do not add a breaking restrictive policy without nonce/hash support.
- Existing registration supports password and OTP paths; it is not yet an email-only passwordless flow.
- No new retailer API keys or user secrets are included.

## Verification performed for this ZIP
- `node --check frontend/app.js` — passed.
- `node --check backend/server.js` — passed.
- HTML parser smoke check — passed; no duplicate element IDs.
- Frontend JavaScript element-ID reference smoke check — all actual ID references resolved; one selector is a compound CSS selector, not a missing ID.
- `npm audit --omit=dev` — could not complete because the npm registry was unreachable from this environment (`EAI_AGAIN`); dependency vulnerability status remains unverified.
- Browser/device visual testing — not performed in this environment.
- PostgreSQL-backed integration tests — not performed; no database credentials/service supplied.
- npm audit, OWASP ZAP, k6, Gitleaks, TLS configuration review and full OWASP ASVS — not performed.

Do not claim production security, live marketplace integration, or full test completion until each item has been executed and evidence recorded.
