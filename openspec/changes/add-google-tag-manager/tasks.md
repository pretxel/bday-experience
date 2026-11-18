## 1. Setup

- [x] 1.1 Install `@next/third-parties@16.4.6` (same version as `next`) and confirm whether `GoogleTagManager` accepts a `nonce` prop in its type definitions
- [x] 1.2 Add `NEXT_PUBLIC_GTM_ID=` (empty, commented) to `.env.example` and `NEXT_PUBLIC_GTM_ID="GTM-5N4JCLL7"` to `.env.local`
- [x] 1.3 Verify: `npx tsc --noEmit` and `npm run lint` pass

## 2. GTM config module

- [x] 2.1 Create `lib/analytics/gtm.ts` with `getGtmId()` (trim + `^GTM-[A-Z0-9]+$` validation, `null` otherwise) and `GTM_CSP_SOURCES` per design.md
- [x] 2.2 Add `tests/analytics/gtm.test.ts`: valid ID, missing, empty, whitespace, malformed (`"UA-123"`, `"<script>"`, lowercase)
- [x] 2.3 Verify: `npx vitest run`, typecheck and lint pass

## 3. CSP

- [x] 3.1 Update `buildContentSecurityPolicy` in `proxy.ts` to append `GTM_CSP_SOURCES` to `script-src`, `connect-src`, `img-src`, `frame-src` only when `getGtmId()` is non-null; keep comments explaining why
- [x] 3.2 Add tests for the policy: with GTM on (sources present, no `'unsafe-inline'`/`'strict-dynamic'` in `script-src`) and off (no Google origins) — export the builder if needed for testing
- [x] 3.3 Verify: tests, typecheck and lint pass

## 4. Root layout

- [x] 4.1 Make `RootLayout` async, read `x-nonce` with `headers()`, and render `GoogleTagManager` with `gtmId` and `nonce` when `getGtmId()` is non-null (fallback: `next/script` GTM snippet with `nonce` if the component lacks the prop)
- [x] 4.2 Verify: `npm run build` succeeds; typecheck and lint pass; existing tests still pass

## 5. Manual verification (local)

- [x] 5.1 Run `npm run build && npm start` with `NEXT_PUBLIC_GTM_ID` set; open `/<slug>` and a protected page; confirm `gtm.js?id=GTM-5N4JCLL7` loads and the console shows no CSP violations
- [x] 5.2 Confirm the GTM bootstrap script's `nonce` matches the response CSP nonce
- [x] 5.3 Unset the variable, rebuild, and confirm no GTM markup and no Google origins in the CSP
- [x] 5.4 Submit the access code and confirm it does not appear in any URL or `window.dataLayer` entry

## 6. Docs and deploy

- [x] 6.1 Document `NEXT_PUBLIC_GTM_ID` in the README env table, plus a note on adding CSP origins for new GTM tag vendors
- [x] 6.2 Set `NEXT_PUBLIC_GTM_ID=GTM-5N4JCLL7` in Vercel Production (`vercel env add`)
- [ ] 6.3 Deploy to production and verify on `bday.pretlabs.app` with GTM Preview / Tag Assistant that the page view fires and no CSP violations appear
