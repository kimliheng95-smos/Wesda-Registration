# Wesda Football School — Registration Page

Public registration & ABA payment verification form.

## Security Architecture
- **QR & Bank Account Integrity Guard**: Verifies SHA-256 fingerprints of the official ABA QR code and bank account details at runtime with `MutationObserver` tamper detection.
- **Content Security Policy (CSP)**: Blocks external scripts, external QR images, and unauthorized data exfiltration.
- **Zero Secrets in Repository**: `BOT_TOKEN` and `CHAT_ID` are excluded from the repository.
  - **Cloudflare Pages (Recommended)**: Automatically uses the built-in Pages Function at `/api/register` (`functions/api/register.js`) + `_headers` security headers. Just set `BOT_TOKEN` and `CHAT_ID` as Secrets in Cloudflare Pages settings and retry deployment!
  - **GitHub Pages + Standalone Worker**: Deploy `cloudflare-worker.js` to Cloudflare Workers and set `PROXY_URL` in `index.html`.
  - **Local PC Testing**: Place `BOT_TOKEN` and `CHAT_ID` in `telegram-secret.local.js` (excluded via `.gitignore`).
- **HTTP Security Headers**: `_headers` configures `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `HSTS`, and strict `Content-Security-Policy`.
