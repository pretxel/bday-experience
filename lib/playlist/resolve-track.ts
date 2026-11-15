import "server-only";

import { getSession } from "@/lib/auth/guard";
import { getContent } from "@/lib/content/loader";
import type { Track } from "@/lib/content/schema";

/** Track indexes are small non-negative integers, without leading zeros. */
const TRACK_INDEX = /^(0|[1-9][0-9]{0,2})$/;

/**
 * The track behind `/api/<something>/<slug>/<track>`, or `null`.
 *
 * `null` covers every failure — a malformed index, no valid session for the
 * slug, missing content, an index past the end — so the routes can answer
 * the same 404 to all of them and reveal nothing about what exists.
 */
export async function resolveTrack(
  slug: string,
  track: string,
): Promise<Track | null> {
  if (!TRACK_INDEX.test(track)) {
    return null;
  }

  const session = await getSession(slug);

  if (session === null) {
    return null;
  }

  const result = await getContent(slug);

  if (!result.ok) {
    return null;
  }

  return result.content.tracks[Number(track)] ?? null;
}
