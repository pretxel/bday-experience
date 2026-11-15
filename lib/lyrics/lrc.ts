/**
 * LRC parsing.
 *
 * LRC is the plain-text format synced lyrics are distributed in: each line
 * carries one or more `[mm:ss.xx]` timestamps followed by its text. Metadata
 * tags such as `[ar:...]` have no timestamp and are ignored.
 */

export interface LyricLine {
  /** Seconds from the start of the song. */
  time: number;
  text: string;
}

const TIMESTAMP = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

/**
 * Parse LRC text into lines sorted by time.
 *
 * `offset` (seconds) is added to every timestamp, for audio whose start was
 * trimmed or differs from the release the lyrics were timed against. Lines
 * shifted before zero are clamped to zero.
 */
export function parseLrc(source: string, offset = 0): LyricLine[] {
  const lines: LyricLine[] = [];

  for (const raw of source.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(TIMESTAMP)];

    if (stamps.length === 0) {
      continue;
    }

    const text = raw.replace(TIMESTAMP, "").trim();

    for (const stamp of stamps) {
      const minutes = Number(stamp[1]);
      const seconds = Number(stamp[2]);
      const fraction = stamp[3] === undefined ? 0 : Number(`0.${stamp[3]}`);
      const time = minutes * 60 + seconds + fraction + offset;

      lines.push({ time: Math.max(0, Math.round(time * 100) / 100), text });
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

/**
 * Index of the line being sung at `time`: the last one that has started.
 * Returns -1 before the first line.
 */
export function activeLineIndex(lines: LyricLine[], time: number): number {
  let low = 0;
  let high = lines.length - 1;
  let found = -1;

  while (low <= high) {
    const middle = (low + high) >> 1;

    if (lines[middle]!.time <= time) {
      found = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }

  return found;
}
