import { NextResponse, type NextRequest } from "next/server";

import { parseLrc } from "@/lib/lyrics/lrc";
import { resolveTrack } from "@/lib/playlist/resolve-track";

/**
 * Synced lyrics for a song of the self-hosted playlist.
 *
 * Lyrics are never stored in this repository (it is public, and they are
 * copyrighted): the content file only names an LRCLIB record, and this route
 * fetches it when the song plays — behind the same session check as the
 * audio. LRCLIB responses are cached for a day, so the API is asked at most
 * once per song per day.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LRCLIB = "https://lrclib.net/api/get";
const USER_AGENT = "birthday-experience (private playlist player)";

interface LrclibRecord {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  instrumental?: boolean;
}

function respond(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      // Private: the response sits behind the session.
      "Cache-Control": status === 200 ? "private, max-age=3600" : "no-store",
    },
  });
}

export async function GET(
  _request: NextRequest,
  ctx: RouteContext<"/api/lyrics/[slug]/[track]">,
): Promise<NextResponse> {
  const { slug, track } = await ctx.params;

  // Every failure answers 404: see `resolveTrack`.
  const entry = await resolveTrack(slug, track);

  if (entry === null) {
    return respond({ error: "not_found" }, 404);
  }

  if (entry.lyricsId === undefined) {
    return respond({ lines: [], plain: null });
  }

  let record: LrclibRecord;

  try {
    const response = await fetch(`${LRCLIB}/${entry.lyricsId}`, {
      headers: { "User-Agent": USER_AGENT },
      next: { revalidate: 86_400 },
      signal: AbortSignal.timeout(8_000),
    });

    if (!response.ok) {
      throw new Error(`LRCLIB answered ${response.status}`);
    }

    record = (await response.json()) as LrclibRecord;
  } catch (error) {
    console.error(
      "[birthday-experience] Could not fetch lyrics:",
      error instanceof Error ? error.message : "unknown error",
    );
    return respond({ error: "unavailable" }, 502);
  }

  const lines =
    typeof record.syncedLyrics === "string"
      ? parseLrc(record.syncedLyrics, entry.lyricsOffset ?? 0)
      : [];

  return respond({
    lines,
    // Unsynced lyrics are shown as a plain list when no timing exists.
    plain:
      lines.length === 0 && typeof record.plainLyrics === "string"
        ? record.plainLyrics
        : null,
  });
}
