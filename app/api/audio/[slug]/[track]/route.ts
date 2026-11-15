import { issueSignedToken, presignUrl } from "@vercel/blob";
import { NextResponse, type NextRequest } from "next/server";

import { resolveTrack } from "@/lib/playlist/resolve-track";

/**
 * Audio for the self-hosted playlist.
 *
 * The songs live in a *private* Blob store, so the files themselves are
 * unreachable without a signature. This route is the only way to get one:
 * it checks the access-code session, looks the track up in the recipient's
 * content, and redirects to a presigned URL scoped to that one file.
 *
 * Redirecting instead of proxying the bytes lets Blob's CDN answer the
 * `Range` requests that `<audio>` relies on for seeking — and that Safari on
 * iOS requires before it will play anything at all.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * How long a presigned URL stays valid. The browser keeps reusing the URL it
 * was redirected to for every range request of a song, so this must outlast
 * a listening session; reloading the page always mints a fresh one.
 */
const URL_LIFETIME_MS = 2 * 60 * 60 * 1000;

function notFound(): NextResponse {
  return new NextResponse(null, {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(
  _request: NextRequest,
  ctx: RouteContext<"/api/audio/[slug]/[track]">,
): Promise<NextResponse> {
  const { slug, track } = await ctx.params;

  // Every failure answers 404: see `resolveTrack`.
  const entry = await resolveTrack(slug, track);

  if (entry === null) {
    return notFound();
  }

  const pathname = `playlist/${entry.file}`;

  try {
    const signedToken = await issueSignedToken({
      pathname,
      operations: ["get"],
      validUntil: Date.now() + URL_LIFETIME_MS,
    });

    const { presignedUrl } = await presignUrl(signedToken, {
      operation: "get",
      pathname,
      access: "private",
    });

    return NextResponse.redirect(presignedUrl, {
      status: 307,
      headers: {
        // The signed URL is per-visitor and short-lived: never cache it.
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (error) {
    console.error(
      "[birthday-experience] Could not sign an audio URL:",
      error instanceof Error ? error.message : "unknown error",
    );

    return new NextResponse(null, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
