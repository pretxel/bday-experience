## ADDED Requirements

### Requirement: GTM container loads on HTML routes when configured
The system SHALL load the Google Tag Manager container identified by `NEXT_PUBLIC_GTM_ID` on every HTML route rendered by the root layout, including the access screen and all protected pages.

#### Scenario: Container ID configured
- **WHEN** `NEXT_PUBLIC_GTM_ID` is `GTM-5N4JCLL7` and the recipient opens `/<slug>`
- **THEN** the HTML response includes the GTM bootstrap script for `GTM-5N4JCLL7`
- **AND** the browser requests `https://www.googletagmanager.com/gtm.js?id=GTM-5N4JCLL7`

#### Scenario: Protected page
- **WHEN** an authenticated recipient opens `/<slug>/carta`
- **THEN** the GTM bootstrap script for the configured container is present on the page

### Requirement: GTM is disabled without a valid container ID
The system SHALL NOT load GTM, and SHALL NOT add any Google origin to the Content Security Policy, when `NEXT_PUBLIC_GTM_ID` is missing, empty, or does not match the pattern `^GTM-[A-Z0-9]+$`.

#### Scenario: Variable missing
- **WHEN** `NEXT_PUBLIC_GTM_ID` is not set
- **THEN** no GTM script is rendered
- **AND** the CSP contains no `googletagmanager.com` or `google-analytics.com` source

#### Scenario: Malformed value
- **WHEN** `NEXT_PUBLIC_GTM_ID` is `"<script>"` or `"UA-123"`
- **THEN** the value is treated as missing and GTM is not loaded

### Requirement: GTM runs under the nonce-based CSP
The GTM bootstrap script SHALL carry the per-request CSP nonce, and the CSP SHALL NOT gain `'unsafe-inline'` or `'strict-dynamic'` in `script-src` because of GTM.

#### Scenario: Nonce applied
- **WHEN** a page is rendered with GTM enabled
- **THEN** the GTM inline bootstrap script has a `nonce` attribute equal to the nonce in that response's `Content-Security-Policy` header
- **AND** the browser console shows no CSP violation for the GTM bootstrap or `gtm.js`

#### Scenario: CSP sources when enabled
- **WHEN** GTM is enabled
- **THEN** `script-src` includes `https://www.googletagmanager.com`
- **AND** `connect-src` includes `https://*.google-analytics.com`, `https://*.analytics.google.com` and `https://*.googletagmanager.com`
- **AND** `img-src` includes `https://*.google-analytics.com` and `https://*.googletagmanager.com`
- **AND** `frame-src` includes `https://www.googletagmanager.com` in addition to `https://open.spotify.com`
- **AND** `script-src` does not contain `'unsafe-inline'`

### Requirement: Access code never reaches analytics
The system SHALL NOT expose the access code to GTM: it MUST NOT appear in any URL, `dataLayer` entry, or page content observable by tags.

#### Scenario: Submitting the code
- **WHEN** the recipient submits the access code on `/<slug>`
- **THEN** the code is sent only in the `POST /api/access` JSON body
- **AND** no `dataLayer` push contains the code
- **AND** the resulting navigation URL does not contain the code
- **AND** the access input is cleared before navigating, so a form reference held by GTM no longer exposes the code

### Requirement: API routes are not instrumented
The system SHALL NOT add GTM or widen the CSP on API route responses.

#### Scenario: Audio and access endpoints
- **WHEN** a client calls `/api/access` or `/api/audio/<slug>/<track>`
- **THEN** the response contains no GTM markup and no added CSP sources
