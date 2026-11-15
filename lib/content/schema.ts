import { z } from "zod";

/**
 * A song file in the private Blob store, relative to `playlist/`.
 *
 * Restricted to lowercase kebab-case MP3 names so a content file can never
 * point the audio route at an arbitrary pathname in the store.
 */
const TRACK_FILE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.mp3$/;

export const trackSchema = z.object({
  title: z.string().trim().min(1, "title must not be empty"),
  artist: z.string().trim().min(1, "artist must not be empty"),
  file: z
    .string()
    .trim()
    .regex(TRACK_FILE, "file must be a kebab-case .mp3 name such as 'ven.mp3'"),

  /** LRCLIB record id of the synced lyrics, fetched when the song plays. */
  lyricsId: z.number().int().positive().optional(),

  /**
   * Seconds added to every lyric timestamp, for audio whose start differs
   * from the release the lyrics were timed against (e.g. trimmed silence).
   */
  lyricsOffset: z.number().min(-60).max(60).optional(),
});

export type Track = z.infer<typeof trackSchema>;

/**
 * The frontmatter contract for a content file.
 *
 * Every field is optional at the type level but the required ones are
 * enforced here, so a malformed file fails with a precise reason instead of
 * rendering a half-empty page.
 */
export const frontmatterSchema = z.object({
  /** Headline shown on the welcome page. */
  title: z.string().trim().min(1, "title must not be empty"),

  /** The person the experience is for. */
  recipient: z.string().trim().min(1, "recipient must not be empty"),

  /** Short line describing the occasion, e.g. "Tu día especial". */
  dateLabel: z.string().trim().min(1, "dateLabel must not be empty"),

  /** Optional line under the title. */
  subtitle: z.string().trim().min(1).optional(),

  /** Spotify playlist URL — either the regular or the embed form. */
  spotifyUrl: z.string().trim().min(1).optional(),

  /** Spotify playlist id, used when the URL form is inconvenient. */
  playlistId: z.string().trim().min(1).optional(),

  /**
   * Songs served from the private Blob store, in playback order. When present
   * the page plays them with its own player instead of the Spotify embed.
   */
  tracks: z.array(trackSchema).max(50).optional(),
});

export type Frontmatter = z.infer<typeof frontmatterSchema>;
