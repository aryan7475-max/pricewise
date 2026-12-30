# Price Wise — cross-store product price comparison

Price Wise is **not a shopping cart or checkout app**. Its purpose is to help users find a product and compare its listed price across multiple shopping apps/retailers, inspect price details/history where available, and continue to a retailer's own site/app to purchase. It must not collect payment or pretend to be a retailer.

## Current project architecture
- Frontend: vanilla HTML, CSS and JavaScript (`frontend/`)
- Backend: Node.js + Express 5 (`backend/`)
- Database: PostgreSQL
- AI: Gemini API through the backend
- Email: Resend; optional phone OTP through Twilio
- Bot challenge: optional Cloudflare Turnstile
- Hosting blueprint: Render backend + Vercel static frontend

## Run locally (Node 20.6+, PostgreSQL)
1. Copy `.env.example` to `.env` and set `DATABASE_URL`.
2. `cd backend && npm install && npm start` (from a shell that has loaded the environment variables).
3. In another terminal: `cd frontend && npx serve -l 5173`.
4. Set `frontend/config.js` `window.API` to the backend URL.

## Deploy
1. Push the project to GitHub without `.env` or credentials.
2. In Render choose New > Blueprint and use `render.yaml`.
3. Configure required secrets as Render environment variables.
4. In Vercel import the repository with Root Directory `frontend`.
5. Set `FRONTEND_URL` on Render to the deployed Vercel origin and set `frontend/config.js` `window.API` to the Render API origin.

## Environment variables and official sources
| Variable / integration | Source | Status |
|---|---|---|
| `DATABASE_URL` | Render Postgres or managed PostgreSQL | Required |
| `GEMINI_API_KEY` | https://aistudio.google.com/apikey | Required for Ekta AI |
| `RESEND_API_KEY` | https://resend.com/api-keys | Required for email delivery |
| `EMAIL_FROM` | Verified sender/domain in Resend | Required for production email |
| `TURNSTILE_SECRET` + frontend site key | https://dash.cloudflare.com/ | Optional bot challenge; configure both sides |
| `TWILIO_SID`, `TWILIO_TOKEN`, `TWILIO_FROM` | https://www.twilio.com/ | Optional phone OTP |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_TOTP_SECRET` | Set only in hosting environment | Required for admin login |
| `FEED_URL`, `FEED_TOKEN` | Your authorised retailer/affiliate feed provider | Optional; feed must be authorised |

### Retailer connections
- Amazon India: https://affiliate-program.amazon.in/ — apply for the Associates programme and use the currently supported official API for approved accounts. Confirm current eligibility and terms in the portal.
- Flipkart: https://affiliate.flipkart.com/ — check current publisher/affiliate onboarding and API availability in the official portal.
- eBay: https://developer.ebay.com/api-docs/buy/browse/overview.html — Browse API documentation; access and regional coverage depend on account/marketplace.
- Other retailers (Myntra, Ajio, Meesho, JioMart, Croma, Reliance Digital, Tata CLiQ, Nykaa, etc.): integrate only when an official API, affiliate feed, or written permission is available. Do not scrape pages or bypass access controls.

**Important:** This ZIP does not contain approved retailer credentials or finished Amazon/Flipkart/eBay adapters. Existing retailer links are outbound search links, not live retailer price integrations. Never label an outbound search result as a fetched or verified price. The optional `FEED_URL` must be a JSON feed you are authorised to use. Feed records currently expect a JSON array with fields such as `gtin`, `store`, `price`, `delivery`, `discount`, `discount_verified`, `in_stock`, `seller`, `rating`, `warranty`, and `returns`; exact barcode/model matching is required.

## Ekta AI
Ekta uses the existing authenticated `/api/ai` Gemini endpoint. The frontend uses browser speech recognition and speech synthesis where supported. Voice availability, Indian accent and gender cannot be guaranteed by the browser; test on target Android devices. Gemini and browser speech are not the same voice service. Do not place the Gemini key in frontend code.

## Admin secret
Generate a random Base32 TOTP secret locally, then store it as `ADMIN_TOTP_SECRET` in Render Environment. Never commit it, put it in frontend files, or share its output in chat. Set `ADMIN_EMAIL` and a strong unique `ADMIN_PASSWORD` in the same server-side environment. The admin page is `/admin.html`.

## Tests
- `node --check frontend/app.js`
- `node --check backend/server.js`
- `cd backend && npm test` (requires a running test database/API; see `backend/test.js` and its environment requirements)

No automated scan or test should be called passed unless it has actually been run. OWASP ZAP/DAST, k6 load testing, Gitleaks/TruffleHog, production TLS/CSP verification, full ASVS review, real retailer API tests, and real email/Gemini provider tests remain separate deployment verification tasks.
