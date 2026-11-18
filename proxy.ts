import { NextResponse, type NextRequest } from "next/server";

import { getGtmId } from "@/lib/analytics/gtm";
import { buildContentSecurityPolicy } from "@/lib/security/csp";

/**
 * Attaches the per-request, nonce-based Content Security Policy to every HTML
 * response. See `lib/security/csp.ts` for the policy itself.
 */
export default function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const policy = buildContentSecurityPolicy({
    nonce,
    // `NODE_ENV` is inlined at build time, so production never allows eval.
    isDevelopment: process.env.NODE_ENV === "development",
    gtmId: getGtmId(),
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  response.headers.set("Content-Security-Policy", policy);

  return response;
}

export const config = {
  matcher: [
    {
      /*
       * Everything that renders HTML, except the static assets and the API
       * routes, whose JSON responses need no policy.
       */
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
