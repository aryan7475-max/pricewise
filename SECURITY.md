# Security test record
Local PostgreSQL 16, mocked email, AI and feed. This is not a full OWASP ASVS verification.

PASS (backend/test.js): login required, wrong password, per-account limit, code replay, unknown account gets no code, honeypot, non-admin blocked from admin, admin TOTP replay, disabled user blocked, logout, URL parser SSRF case.
PASS: npm audit, 0 known vulnerabilities.
NOT TESTED: real Resend, Twilio, Turnstile, Gemini; browser UI; ZAP/DAST; secret scan of git history; load test; TLS and hosting; backup and restore.
Remaining: no CSP on the frontend, tokens in localStorage, no alerting, in-memory IP limit (single server only).
