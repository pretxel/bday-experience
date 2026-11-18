## Context

- Next.js 16.4.6 App Router, deployed on Vercel at `bday.pretlabs.app`.
- `proxy.ts` builds a per-request, nonce-based CSP and forwards the nonce to the app in the `x-nonce` request header. `script-src` is `'self' 'nonce-…'` (plus `'unsafe-eval'` in development only). `'strict-dynamic'` is intentionally absent: it broke the Turbopack HMR client in development.
- `connect-src` and `img-src` allow only `'self'` (plus `data:`/`blob:` for images). `frame-src` allows only `https://open.spotify.com`.
- The proxy matcher skips `/api/*`, `_next/static`, `_next/image` and `favicon.ico`, so only HTML routes get the CSP.
- Every page is already dynamically rendered because of the nonce, so reading request headers in the root layout costs nothing extra.
- The site is private: one recipient, one shared access code, `noindex` everywhere.

## Goals / Non-Goals

**Goals:**
- Load container `GTM-5N4JCLL7` on all HTML routes in production.
- Keep the CSP strict: nonce for inline code, explicit allowlist for Google origins, nothing added when GTM is off.
- Zero analytics traffic in local development and tests unless the variable is explicitly set.

**Non-Goals:**
- Consent management, custom events, server-side tagging, first-party GTM proxy.
- Supporting arbitrary GTM Custom HTML tags that inject un-nonced inline scripts.

## Decisions

### 1. `@next/third-parties` `GoogleTagManager` in the root layout
Use the official component in `app/layout.tsx`, rendered inside `<html>` before `<body>`, as the Next.js docs recommend. It loads `gtm.js` after hydration and initialises `dataLayer`.

- *Alternative*: hand-written `next/script` with the classic GTM snippet. Rejected unless the component cannot receive the nonce (see Open Questions) — same behaviour, more code to maintain.
- *Alternative*: Vercel Web Analytics. Rejected: the user asked for this specific GTM container.

### 2. Nonce read with `headers()` in the root layout
`RootLayout` becomes `async`, reads `(await headers()).get("x-nonce")`, and passes it to the GTM component. GTM propagates the nonce from its bootstrap script to the scripts it injects, so `gtm.js` and Google tags run without `'unsafe-inline'`.

### 3. Explicit host allowlist, not `'strict-dynamic'`
Add Google origins to `script-src`, `connect-src`, `img-src`, `frame-src`, following Google's CSP guidance for GTM + GA4:

| Directive | Added sources |
|-----------|---------------|
| `script-src` | `https://www.googletagmanager.com` |
| `connect-src` | `https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com` |
| `img-src` | `https://*.google-analytics.com https://*.googletagmanager.com` |
| `frame-src` | `https://www.googletagmanager.com` |

`'strict-dynamic'` would avoid the allowlist but re-introduces the HMR reload loop documented in `proxy.ts`. Tags beyond GA4 (e.g. other vendors) will need their origins added explicitly — accepted cost of a strict policy.

### 4. Single source of truth: `lib/analytics/gtm.ts`
Exports:
- `getGtmId(): string | null` — reads `process.env.NEXT_PUBLIC_GTM_ID`, trims, validates `^GTM-[A-Z0-9]+$`, returns `null` otherwise.
- `GTM_CSP_SOURCES` — the table above as a typed record.

Both `proxy.ts` and `app/layout.tsx` use `getGtmId()`, so the script and the CSP are always enabled or disabled together. Validation also prevents a bad env value from ever being interpolated into markup.

### 5. Config through `NEXT_PUBLIC_GTM_ID`, no hard-coded fallback
The container ID is public (it appears in page source), but keeping it in env means development, preview and tests send no hits unless the variable is set. Production sets `NEXT_PUBLIC_GTM_ID=GTM-5N4JCLL7` in Vercel. `NEXT_PUBLIC_*` is inlined at build time, so changing it needs a redeploy (not just a restart).

### Security model (end to end, as it relates to this change)
- **Access flow unchanged**: code posted as JSON to `/api/access`, verified against the salted scrypt hash, HMAC-signed `HttpOnly` session cookie issued. The code never appears in a URL, so GTM page views cannot capture it. The session cookie is `HttpOnly`, so tags cannot read it.
- **Rate limiting** unchanged.
- **CSP**: nonce still mandatory for inline scripts; third-party scripts limited to `www.googletagmanager.com`; frames limited to Spotify and the GTM noscript iframe; `frame-ancestors 'none'` unchanged.
- **Markdown content**: still sanitised server-side; GTM does not change the Markdown load/render data flow (read from `content/` → `gray-matter` → `remark`/`rehype-sanitize` → HTML in a server component). Tags only see the rendered DOM.

### Error states and fallbacks
- Missing/invalid `NEXT_PUBLIC_GTM_ID` → GTM silently off, CSP unchanged, site works normally.
- `gtm.js` blocked (ad blocker, network failure) → the component fails silently; no user-visible error; content unaffected.
- Missing `x-nonce` header (e.g. a route outside the proxy matcher) → render GTM without a nonce; the browser blocks it under CSP, which is the safe failure.

## Risks / Trade-offs

- [GTM form-interaction triggers (GA4 enhanced measurement) push `gtm.element` — a live reference to the access form — into `dataLayer`, so any tag could read the code from the input] → found during verification; `AccessGate` clears the input before navigating on success. No GA4 hit contained the code.
- [Recipient slug is sent to Google in `page_location`] → acceptable: the GA property is owned by the site owner; the slug alone does not grant access without the code. Optionally redact in GTM later.
- [Wider attack surface: trusting `www.googletagmanager.com` scripts] → limited to one host; no `'unsafe-inline'`; container access in GTM must stay restricted to the owner.
- [Future GTM tags blocked by CSP] → documented in README; add origins in `GTM_CSP_SOURCES` when adding a vendor.
- [Ad blockers suppress data] → accepted; analytics are informational only.

## Migration Plan

1. Merge code with GTM gated off by default.
2. Set `NEXT_PUBLIC_GTM_ID=GTM-5N4JCLL7` in Vercel Production (and `.env.local` for local checks).
3. Redeploy production; verify `gtm.js` loads, no CSP violations, and GTM Preview/Tag Assistant sees the page view.
4. **Rollback**: remove the env var in Vercel and redeploy — GTM and the extra CSP sources disappear together, no code revert needed.

## Open Questions

- Does `GoogleTagManager` in `@next/third-parties@16.4.6` accept a `nonce` prop? Verify in the installed type definitions. If not, fall back to Decision 1's alternative (`next/script` with `nonce`).
- Does the GTM container already have a GA4 configuration tag published? If not, no data will be collected until one is published in the GTM console.
