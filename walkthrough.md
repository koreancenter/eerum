# Security Summary

During a comprehensive security review of the eerum digital business card application and its Express/Cloudflare Worker backends, several high- and medium-impact vulnerabilities were identified and remediated across authentication/key management, API access control, CORS/rate limiting, media/URL handling, export generation, and service worker caching.

### Remediated Issues

1. **Removed Weak Legacy PIN Digest Co-Storage (`src/utils/pinLock.ts`)**
   - **Risk:** Setting a PIN wrote both a salted PBKDF2 token (`eerum_pin_token`) and a fast static-salt SHA-256 digest (`eerum_pin_hash`) to `localStorage`, enabling offline brute-forcing of 4–6 digit PINs if browser storage was exposed.
   - **Fix:** `setAppPin()` no longer generates or writes `eerum_pin_hash` and actively purges any legacy hash entry. Legacy accounts upgraded during `verifyPin()` also purge `eerum_pin_hash` immediately after PBKDF2 migration.

2. **Replaced Predictable Biometric Key Wrapping & Simulated Unlock Bypasses (`src/utils/biometrics.ts`, `src/utils/cryptoVault.ts`)**
   - **Risk:** Encrypted vaults could be unwrapped using a key derived directly from the public `credentialId` stored in plaintext `localStorage`, and `biometrics.ts` previously contained simulated `isolated-enclave` / iframe timeout fallbacks and `SecurityError` catch blocks that returned `{ success: true }` without hardware WebAuthn verification.
   - **Fix:** Removed all simulated bypasses and permissive `SecurityError` fallbacks so biometric registration and unlock strictly require genuine WebAuthn hardware verification (`userVerification: 'required'`). Replaced v1 wrapping in `cryptoVault.ts` with v2 hardware WebAuthn PRF (`HKDF`) wrapping or a non-extractable `AES-GCM` `CryptoKey` persisted inside IndexedDB (`eerum_device_enclave_v1`).

3. **Blocked Unauthenticated Card Directory Enumeration (`server.ts`, `worker.ts`)**
   - **Risk:** `GET /api/cards` without query parameters returned up to 50 published cards in bulk, allowing anonymous scrapers to harvest card contact metadata and slugs.
   - **Fix:** Both backends now require a `slug` or `domain` query parameter and return HTTP `400` if omitted.

4. **Hardened Cloud Wallet Sync & Rate Limiting (`src/types/api.ts`, `src/utils/syncWallet.ts`, `server.ts`, `worker.ts`)**
   - **Risk:** Sync IDs could be as short as 3 characters (making wallet blobs enumerable), Cloudflare Worker `/api/sync` lacked rate limiting, and wallet payloads stored arbitrary unvalidated card objects. Additionally, Express/Worker IP extraction trusted client-controlled `X-Forwarded-For` headers unconditionally.
   - **Fix:** Raised minimum `SYNC_ID_PATTERN` length to 16 characters (`^[a-zA-Z0-9_-]{16,64}$`), updated newly generated Sync IDs to 24 random hex characters, enforced rate limiting and `Cache-Control: no-store` on `/api/sync` in both runtimes, sanitized synced card objects via `sanitizeWalletCardsForStorage()`, and restricted Express `X-Forwarded-For` trust to explicit `TRUST_PROXY=true` environments while trusting only Cloudflare's `cf-connecting-ip` on Workers.

5. **Scoped Cloudflare Worker API CORS Origins (`worker.ts`)**
   - **Risk:** Worker API responses returned `Access-Control-Allow-Origin: *`, permitting cross-origin browser reads and requests from arbitrary third-party websites.
   - **Fix:** Replaced wildcard `*` with `buildApiCorsHeaders(request)` matching only same-origin, configured `BASE_DOMAIN`, and approved preview domains, with `Vary: Origin`.

6. **Sanitized Card Media URLs, Social Links & Exports (`server/storageTypes.ts`, `src/utils/sanitizeUrl.ts`, `src/utils/cardExporter.ts`, `src/utils/initialCards.ts`, `src/utils/cardSerializer.ts`, `src/components/BusinessCardFront.tsx`, `src/components/BusinessCardBack.tsx`, `src/components/PhotoArchiveModal.tsx`)**
   - **Risk:** Fields such as `photo_url`, `back_photo_url`, `front_image_url`, `back_image_url`, `scannedImage`, `scannedImageBack`, `custom_bg_image`, `custom_logo`, `whatsappUrl`, and `linkedinUrl` bypassed URL protocol filtering, and `toVCard()` / `toStandaloneHtml()` wrote unescaped newline/CRLF characters into `.vcf` files or used unsafe `alert()`/unsanitized `href` values.
   - **Fix:** Added `sanitizeSafeImageSrc()` allowing only HTTP(S), root-relative paths, base64 raster data URIs, and script-scrubbed SVG data URIs (when opted in). Applied image/URL sanitization consistently across backend storage normalization, vault deserialization, card import sanitization, and React image rendering. Escaped vCard control/delimiter characters via `escapeVCardValue()` and hardened standalone HTML export links and filenames.

7. **Prevented Stale Service Worker Caching (`server.ts`, `worker.ts`, `public/_headers`)**
   - **Risk:** Static caching headers served `/sw.js` and `/workbox-*.js` with `max-age=31536000, immutable`, risking permanent browser lock-in to outdated security or application logic.
   - **Fix:** Enforced `Cache-Control: no-cache, no-store, must-revalidate` for service worker and Workbox scripts across Express, Worker, and `_headers`.

### Remaining Advisories (Not Yet Modified)
- **Unpinned Runtime OCR CDN Load (`src/utils/localOcr.ts`):** Dynamically loads `tesseract.js@5` from public CDNs via `<script>` without a Subresource Integrity (`integrity`) hash, while `tesseract.js@^7.0.0` remains unused in `package.json`. Bundling locally or enforcing SRI is recommended.
- **Plaintext Cloud Sync Payload Architecture:** `/api/sync` stores wallet JSON unencrypted at rest in SQLite/D1. Adding end-to-end client-side encryption prior to upload is recommended for zero-knowledge cloud sync.

---

## PoC Verification

- **Legacy PIN Hash Purge Check:** Calling `setAppPin("482910", accountId)` stores only `eerum_pin_token_<accountId>` (PBKDF2-SHA256 with random 16-byte salt) and actively removes any pre-existing `eerum_pin_hash_<accountId>` key from `localStorage`.
- **Biometric Hardware Enforcement Check:** Calling `registerBiometric()` or `verifyBiometric()` when `window.PublicKeyCredential` is unavailable or blocked returns `{ ok: false }` / `{ success: false }` instead of resolving `{ success: true }` on simulated timers or caught `SecurityError` exceptions. Legacy v1 `credentialId`-derived tokens are rejected in `unwrapVaultKeyWithBiometrics()`.
- **Directory Enumeration Check:** Requesting `GET /api/cards` without `?slug=` or `?domain=` now returns HTTP `400 Bad Request` (`{ error: 'A slug or domain query parameter is required.' }`) on both Express and Cloudflare Worker endpoints.
- **Short Sync ID & CORS Check:** Submitting `/api/sync/abc` fails `SYNC_ID_PATTERN` validation (`400 Invalid Sync ID format`), and cross-origin `OPTIONS` / `GET` requests from an untrusted origin (`https://evil.example`) no longer receive `Access-Control-Allow-Origin: https://evil.example` or `*`.
- **vCard & Media Injection Check:** A card containing `name: "Alice\r\nTEL:+19999999999"` and `photo_url: "javascript:alert(1)"` escapes `\r\n` into literal `\n` inside the exported `.vcf` `FN` property and strips the `javascript:` scheme to `""` across API storage and React `<img>` rendering.
- **Build & Static Verification:** Co-executed `compile_applet` (Vite/TypeScript production build) and `lint_applet` across the modified codebase with zero compilation or lint errors.
