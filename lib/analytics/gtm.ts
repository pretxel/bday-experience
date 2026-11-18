/**
 * Google Tag Manager configuration.
 *
 * Both the root layout (which renders the GTM script) and the proxy (which
 * builds the Content-Security-Policy) read the container ID from here, so the
 * script and the CSP sources it needs are always enabled or disabled together.
 */

const GTM_ID_PATTERN = /^GTM-[A-Z0-9]+$/;

/**
 * Validate a GTM container ID.
 *
 * Anything that is not a well-formed container ID is treated as missing, so a
 * bad environment value can never end up interpolated into the page.
 */
export function parseGtmId(value: string | undefined): string | null {
  const id = value?.trim();
  return id && GTM_ID_PATTERN.test(id) ? id : null;
}

/** The configured GTM container ID, or `null` when analytics is disabled. */
export function getGtmId(): string | null {
  return parseGtmId(process.env.NEXT_PUBLIC_GTM_ID);
}

/**
 * Origins GTM and GA4 need, per CSP directive.
 *
 * GTM propagates the nonce of its bootstrap script to the scripts it injects,
 * so only the external origins have to be listed. Tags from other vendors
 * added in the GTM console need their origins added here too.
 */
export const GTM_CSP_SOURCES = {
  "script-src": ["https://www.googletagmanager.com"],
  "connect-src": [
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
    "https://*.googletagmanager.com",
  ],
  "img-src": [
    "https://*.google-analytics.com",
    "https://*.googletagmanager.com",
  ],
  "frame-src": ["https://www.googletagmanager.com"],
} as const satisfies Record<string, readonly string[]>;

export type GtmCspDirective = keyof typeof GTM_CSP_SOURCES;
