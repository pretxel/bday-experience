## Why

The experience is live at `bday.pretlabs.app`, but there is no way to know whether the recipient opened it, which pages they reached, or whether the playlist and letter were actually seen. We want page-level analytics through the Google Tag Manager container `GTM-5N4JCLL7`, so tags (GA4 or others) can be managed from the GTM console without redeploying.

Today the strict, nonce-based Content Security Policy in `proxy.ts` would block GTM entirely: `script-src` only allows `'self'` plus the per-request nonce, and `connect-src`/`img-src` only allow `'self'`. Adding the snippet alone is not enough.

## What Changes

- Load the Google Tag Manager container on every HTML route from the root layout (`app/layout.tsx`), using `@next/third-parties/google`.
- Pass the per-request CSP nonce (`x-nonce` request header) to the GTM bootstrap script, so it runs without `'unsafe-inline'`.
- Read the container ID from a new public env var `NEXT_PUBLIC_GTM_ID` (`GTM-5N4JCLL7` in production). When the variable is missing or malformed, GTM is not loaded and the CSP is not widened.
- Widen the CSP in `proxy.ts`, only when GTM is enabled, to the Google Tag Manager and Google Analytics origins (`script-src`, `img-src`, `connect-src`, and `frame-src` for the GTM `<noscript>` iframe).
- Add `@next/third-parties` as a dependency (pinned to the installed Next.js version).
- Document the variable in `.env.example` and `README.md`, and set it in Vercel (Production).

## Non-goals

- No cookie-consent banner: the site has a single, known recipient and is not public.
- No custom event tracking (`sendGTMEvent`) in this change — page views only. Events can be added later.
- No GTM "Custom HTML" tags support beyond what the nonce propagation gives; tags that inject arbitrary inline scripts without the nonce stay blocked by design.
- No server-side tagging or first-party proxying of GTM.
- No change to the access gate, sessions, or content.

## Capabilities

### New Capabilities

- `analytics`: Loading the Google Tag Manager container on HTML routes, gated by configuration, compatible with the nonce-based CSP, and never exposing the access code.

### Modified Capabilities

- None. (`openspec/specs/` has no archived specs yet; the CSP widening is described under `analytics`.)

## Impact

- **Code**: `app/layout.tsx` (GTM component, reads nonce via `headers()`), `proxy.ts` (conditional CSP sources), new `lib/analytics/gtm.ts` (ID validation + CSP sources), `.env.example`, `README.md`.
- **Dependencies**: `@next/third-parties@16.4.6`.
- **Config**: `NEXT_PUBLIC_GTM_ID` in `.env.local` and Vercel Production. Inlined at build time, so a redeploy is required after setting it.
- **Security**: CSP gains third-party script origins. Mitigated by keeping the nonce, no `'unsafe-inline'`, no `'strict-dynamic'`, and only enabling the extra origins when the ID is valid.
- **Privacy**: Google receives page URLs, which include the recipient slug. The access code is never in a URL, so it never reaches Google.
- **Rendering**: The root layout already depends on a per-request nonce (all pages are dynamic), so reading `headers()` there does not change caching.
