import { GTM_CSP_SOURCES, type GtmCspDirective } from "@/lib/analytics/gtm";

/**
 * Content Security Policy.
 *
 * The policy is nonce-based: a fresh nonce is generated for every response
 * and Next.js picks it up from the request header, applying it to the
 * scripts and styles it injects. That keeps `script-src` free of
 * `'unsafe-inline'`, so an injected script cannot run even if the Markdown
 * sanitiser were ever bypassed.
 *
 * The policy is built per request in `proxy.ts`, not in `next.config.ts`: the
 * nonce has to be generated per request, and the response header has to match
 * the request header exactly.
 */

type Options = {
  nonce: string;
  isDevelopment: boolean;
  /** Container ID when Google Tag Manager is enabled, `null` otherwise. */
  gtmId: string | null;
};

export function buildContentSecurityPolicy({
  nonce,
  isDevelopment,
  gtmId,
}: Options): string {
  /*
   * Google Tag Manager needs a few Google origins. They are only added when
   * GTM is enabled, so a deployment without analytics keeps the strict
   * same-origin policy.
   */
  const extra = (directive: GtmCspDirective): string =>
    gtmId ? ` ${GTM_CSP_SOURCES[directive].join(" ")}` : "";

  return [
    "default-src 'self'",
    /*
     * The nonce covers the inline bootstrap scripts (Next.js and GTM), and
     * `'self'` covers the chunks, which are all served from this origin.
     *
     * React's development build uses `eval()` to reconstruct call stacks, so
     * the development policy has to allow it. The production policy never
     * does.
     *
     * `'strict-dynamic'` is deliberately NOT used. It makes the browser
     * ignore `'self'`, and the Turbopack HMR client is injected as a script
     * tag without a nonce — so it gets blocked, its dynamic import fails
     * with a ChunkLoadError, and the dev runtime answers with a full page
     * reload. That produced an endless reload loop in development. GTM's
     * origins are therefore listed explicitly instead.
     */
    `script-src 'self' 'nonce-${nonce}'${
      isDevelopment ? " 'unsafe-eval'" : ""
    }${extra("script-src")}`,
    // Inline styles are still needed for the ambient background and for the
    // reveal delays.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${extra("img-src")}`,
    "font-src 'self' data:",
    `connect-src 'self'${extra("connect-src")}`,
    /*
     * The playlist's songs are redirected from `/api/audio/...` to presigned
     * URLs on the private Blob store; the policy applies to the final URL.
     */
    "media-src 'self' https://*.private.blob.vercel-storage.com",
    // The Spotify embed is the only content frame; GTM may add its own.
    `frame-src https://open.spotify.com${extra("frame-src")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    // The private experience must never be embedded elsewhere.
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}
