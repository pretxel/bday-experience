import { issueSignedToken, presignUrl } from "@vercel/blob";
import { NextResponse, type NextRequest } from "next/server";

import { getSession } from "@/lib/auth/guard";
import { getContent } from "@/lib/content/loader";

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

/** Track indexes are small non-negative integers, without leading zeros. */
const TRACK_INDEX = /^(0|[1-9][0-9]{0,2})$/;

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

  /*
   * Every failure answers 404, including a missing session, so the endpoint
   * reveals nothing about which slugs or tracks exist.
   */
  if (!TRACK_INDEX.test(track)) {
    return notFound();
  }

  const session = await getSession(slug);

  if (session === null) {
    return notFound();
  }

  const result = await getContent(slug);

  if (!result.ok) {
    return notFound();
  }

  const entry = result.content.tracks[Number(track)];

  if (entry === undefined) {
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
