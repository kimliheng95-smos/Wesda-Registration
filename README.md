# Wesda Football School — Registration Page

Public registration & ABA payment verification form.

## Security Architecture
- **QR & Bank Account Integrity Guard**: Verifies SHA-256 fingerprints of the official ABA QR code and bank account details at runtime with `MutationObserver` tamper detection.
- **Content Security Policy (CSP)**: Blocks external scripts, external QR images, and unauthorized data exfiltration.
- **Zero Secrets in Repository**: `BOT_TOKEN` and `CHAT_ID` are excluded from the repository.
  - For **local testing**, place them in `telegram-secret.local.js` (ignored by `.gitignore`).
  - For **live public hosting**, deploy `cloudflare-worker.js` to Cloudflare Workers, store `BOT_TOKEN` & `CHAT_ID` as Worker Secrets, and set `PROXY_URL` in `index.html` / `professional_skills_training_registration_correct_qr.html`.
- **HTTP Security Headers**: `_headers` configures `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `HSTS`, and strict `Content-Security-Policy` for Cloudflare Pages / Netlify.
