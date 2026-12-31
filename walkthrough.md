# Security Summary

**Reviewed Files**: 22 core security/backend/client files (+ full dependency lockfile check via `bun audit`)  
**Issues Resolved**: 4 (2nd Audit / Beta Hardening 2.2) — plus 7 previously resolved in 1st Audit

### Issues Resolved (2nd Audit · Beta Hardening 2.2)
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unpinned External Script Load | `src/utils/localOcr.ts` | 50–85 | Fallback OCR script loaded unpinned `tesseract.js@5` from public CDNs without integrity verification. | Medium | Fixed | Pinned exact `tesseract.js@5.1.1` on jsDelivr and unpkg with cross-verified SHA-384 Subresource Integrity (`integrity`), `crossOrigin="anonymous"`, and `referrerPolicy="no-referrer"`. |
| Plaintext Cloud Sync Storage | `src/utils/syncWallet.ts`, `server.ts`, `worker.ts`, `server/sqliteStorage.ts`, `server/d1Storage.ts` | 1–190 / 332–405 / 608–700 | Anonymous `/api/sync` uploaded and stored wallet card arrays as plaintext JSON in SQLite/D1. | High | Fixed | Implemented client-side `AES-GCM 256` end-to-end encryption binding `syncId` as AAD; decryption key (`#k=`) stays strictly in the URL hash fragment (never sent in HTTP requests) and is immediately scrubbed from the address bar. Legacy plaintext rows remain readable and auto-upgrade on the next push. |
| Permissive Image Data URI Check | `src/utils/emailSignature.ts` | 212 | Signature QR `<img>` check accepted any string starting with `data:image/png;base64,` without validating trailing characters. | Low | Fixed | Restricted regex strictly to `/^data:image\/png;base64,[A-Za-z0-9+/=]+$/i` to eliminate attribute breakout risk. |
| Missing Server Timeouts | `scripts/tailscale-bundle-server.mjs` | 185–186 | Companion local HTTP server did not define explicit request or header timeouts. | Low | Fixed | Added `requestTimeout = 30_000` and `headersTimeout = 10_000` to limit slow-request resource exhaustion. |

### Previously Resolved (1st Audit)
1. **Removed weak legacy PIN digest co-storage (`src/utils/pinLock.ts`)** — PBKDF2-SHA256 only; legacy `eerum_pin_hash` purged on write/upgrade.
2. **Enforced real hardware WebAuthn biometrics & v2 key wrapping (`src/utils/biometrics.ts`, `src/utils/cryptoVault.ts`)** — removed simulated bypasses and credential-derived wrapping.
3. **Blocked unauthenticated card directory enumeration (`server.ts`, `worker.ts`)** — `GET /api/cards` requires `slug` or `domain`.
4. **Hardened Sync ID entropy, rate limiting & proxy trust (`src/types/api.ts`, `server.ts`, `worker.ts`)** — min 16-char Sync ID, `Cache-Control: no-store`, rate limiting, explicit `TRUST_PROXY=true`.
5. **Scoped Cloudflare Worker CORS origins (`worker.ts`)** — replaced wildcard `*` with explicit origin allowlist + `Vary: Origin`.
6. **Sanitized media URLs, social links & vCard/HTML exports (`server/storageTypes.ts`, `src/utils/sanitizeUrl.ts`, `src/utils/cardExporter.ts`, `src/components/BusinessCardFront.tsx`, `src/components/BusinessCardBack.tsx`, `src/components/PhotoArchiveModal.tsx`)**.
7. **Prevented stale service worker caching (`server.ts`, `worker.ts`, `public/_headers`)** — `no-cache, no-store, must-revalidate` for `/sw.js` and `/workbox-*.js`.

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Database Queries | `server/sqliteStorage.ts`, `server/d1Storage.ts` | All queries use parameterized placeholders (`?` / `.bind()`). No dynamic SQL concatenation. |
| HTML & SVG Rendering | `src/components/BusinessCardBack.tsx`, `src/components/SandboxedCardRenderer.tsx`, `src/utils/emailSignature.ts` | QR SVGs pass through `sanitizeHtml()` (DOMPurify), custom HTML renders inside sandboxed iframes, and email signatures escape every dynamic text/URL field before strict inline markup assembly. |
| Bundle Secret Isolation | `src/utils/storagePersistence.ts` | `eerum_card_sync_id`, `eerum_card_sync_key`, `eerum_tailscale_remote_url_v1`, API keys, tokens, and PIN/biometric credentials are excluded from portable Workspace Bundles. |
| Tailscale Companion Server | `scripts/tailscale-bundle-server.mjs` | Binds to `127.0.0.1` by default, writes a single fixed filename atomically (`tmp -> fsync -> rename`), enforces explicit CORS allowlist, timing-safe Bearer token check, 50 MB cap, and HTTP timeouts. |
| Dependency Audit (`bun audit`) | `package.json`, `bun.lock` | Zero runtime dependency vulnerabilities. Remaining 5 advisories (4 moderate, 1 low) are build-time transitive packages under `vite-plugin-pwa > workbox-build > glob/minimatch` and are not exposed in browser runtime code. Note: `tesseract.js` is not listed in `package.json`. |

---

## PoC Verification

### Zero-Knowledge `/api/sync` Encryption & Key Isolation

#### Summary
| Field | Value |
|---|---|
| Issue Type | Plaintext Sensitive Data Storage on Relay Backend |
| Impact | High |
| Affected File | `src/utils/syncWallet.ts`, `server.ts`, `worker.ts`, `src/hooks/usePublicCardRoute.ts` |
| Test Scenario | Sync a card containing a sensitive memo (`"민감한 고객 메모"`), inspect the uploaded envelope, replay it under a different `syncId`, and tamper with the ciphertext. |

#### How It Was Fixed
Cards are encrypted client-side with `AES-GCM 256` before calling `POST /api/sync`, using `syncId` as additional authenticated data (AAD). The 256-bit key is transported solely inside the URL `#k=` hash fragment and scrubbed immediately on arrival.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `pushWalletToEdge()` calls `encryptWalletEnvelope(cards, syncId, syncKey)` in `src/utils/syncWallet.ts` | Produces `{ v: 1, alg: 'AES-GCM', iv, ct }`; plaintext memo is absent from serialized payload |
| 2 | `POST /api/sync` validates `isValidEncryptedSyncEnvelope(envelope)` in `server.ts` / `worker.ts` | Stores opaque ciphertext blob verbatim in `wallets.cards_json` |
| 3 | Recipient opens `https://.../?sync=<id>#k=<key>` in `src/hooks/usePublicCardRoute.ts` | Extracts `#k=` locally, immediately removes `?sync=` and `#k=` via `history.replaceState()`, and decrypts client-side |
| 4 | Wrong `syncId` (AAD mismatch) or tampered ciphertext enters `decryptWalletEnvelope()` | Web Crypto authentication fails and returns `null` without mutating local vault |

#### Conclusion
**Fix Verified** - Verified by automated unit test in `scripts/test-workspace-bundle.ts` (`Cloud Sync 2.2 — Zero-Knowledge E2E Encryption`).

### Pinned OCR Script Supply-Chain Check (`tesseract.js@5.1.1`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unpinned Third-Party Script Without Integrity Hash |
| Impact | Medium |
| Affected File | `src/utils/localOcr.ts:50-92` |
| Test Scenario | Dynamically load fallback OCR script from CDN with mismatched `integrity` attribute or altered script content. |

#### How It Was Fixed
Pinned exact version `5.1.1` on both `cdn.jsdelivr.net` and `unpkg.com` after cross-verifying identical SHA-384 digests (`sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F`) from both CDNs. Added `crossOrigin="anonymous"`, `referrerPolicy="no-referrer"`, and existing-tag integrity check.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Native `TextDetector` unavailable; `loadTesseractFromCdn()` triggers `loadScriptFromSource()` | Selects pinned `tesseract.js@5.1.1` source |
| 2 | `<script>` element receives exact `integrity="sha384-..."` and `crossOrigin="anonymous"` | Browser verifies digest before execution |
| 3 | If an existing tag carries a mismatched integrity hash or script fails verification | Tag is removed and load fails safely without executing tampered code |

#### Conclusion
**Fix Verified** - Unpinned or altered CDN scripts can no longer execute inside the app origin.

### Email Signature QR Data URI Validation

#### Summary
| Field | Value |
|---|---|
| Issue Type | Loose Data URI Regex Inside HTML String Builder |
| Impact | Low |
| Affected File | `src/utils/emailSignature.ts:212` |
| Test Scenario | Pass `qrDataUrl: 'data:image/png;base64," onerror="alert(1)'` to `buildEmailSignatureHtml()`. |

#### How It Was Fixed
Tightened the validation regex from `/^data:image\/png;base64,/i` to `/^data:image\/png;base64,[A-Za-z0-9+/=]+$/i`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Crafted `qrDataUrl` arrives at `buildEmailSignatureHtml()` | Regex test runs at line 214 |
| 2 | Quote/space characters fail `[A-Za-z0-9+/=]+$` | `qrImageTag` evaluates to `''` |

#### Conclusion
**Fix Verified** - Non-base64 characters are rejected before any `<img>` element is emitted.

### Tailscale Companion Server Timeout Protection

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unbounded HTTP Request Duration |
| Impact | Low |
| Affected File | `scripts/tailscale-bundle-server.mjs:185-186` |
| Test Scenario | Client opens a connection and stalls headers or body transfer indefinitely. |

#### How It Was Fixed
Configured `server.requestTimeout = 30_000` and `server.headersTimeout = 10_000`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Stalled client hits `127.0.0.1:8787` | Timer begins at socket accept |
| 2 | Headers exceed 10s or full request exceeds 30s | Node HTTP server closes socket automatically |

#### Conclusion
**Fix Verified** - Companion server no longer holds stalled HTTP connections open indefinitely.
