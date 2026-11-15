"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { activeLineIndex, type LyricLine } from "@/lib/lyrics/lrc";

/**
 * Synced lyrics for the song that is playing.
 *
 * The current line is highlighted and kept in the middle of the panel; a tap
 * on any line jumps the song there. When the listener scrolls the panel by
 * hand, following pauses for a few seconds so it does not fight them.
 */

interface LyricsPayload {
  lines: LyricLine[];
  plain: string | null;
}

type LyricsState =
  | { status: "loading" }
  | { status: "ready"; payload: LyricsPayload }
  | { status: "unavailable" };

/** Lyrics already fetched in this visit, by URL. */
const cache = new Map<string, LyricsPayload>();

/** How long manual scrolling suspends following the current line. */
const MANUAL_SCROLL_GRACE_MS = 4000;

export function LyricsPanel({
  src,
  currentTime,
  onSeek,
}: {
  src: string | undefined;
  currentTime: number;
  onSeek: (seconds: number) => void;
}) {
  /*
   * Fetched results, by URL. The state shown is derived from it, so a song
   * change never needs a synchronous reset inside an effect.
   */
  const [results, setResults] = useState<
    Record<string, LyricsPayload | "unavailable">
  >({});
  const containerRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const manualScrollUntilRef = useRef(0);

  const result =
    src === undefined ? "unavailable" : (results[src] ?? cache.get(src));

  const state: LyricsState =
    result === undefined
      ? { status: "loading" }
      : result === "unavailable"
        ? { status: "unavailable" }
        : { status: "ready", payload: result };

  const needsFetch = src !== undefined && result === undefined;

  useEffect(() => {
    if (!needsFetch || src === undefined) {
      return;
    }

    const controller = new AbortController();

    fetch(src, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(String(response.status));
        }
        return response.json() as Promise<LyricsPayload>;
      })
      .then((payload) => {
        cache.set(src, payload);
        setResults((previous) => ({ ...previous, [src]: payload }));
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setResults((previous) => ({ ...previous, [src]: "unavailable" }));
        }
      });

    return () => controller.abort();
  }, [needsFetch, src]);

  const lines = useMemo(
    () => (result !== undefined && result !== "unavailable" ? result.lines : []),
    [result],
  );
  const active = activeLineIndex(lines, currentTime);

  // Keep the current line centred, unless the listener is scrolling.
  useEffect(() => {
    const container = containerRef.current;
    const line = lineRefs.current[active];

    if (container === null || line == null) {
      return;
    }

    if (Date.now() < manualScrollUntilRef.current) {
      return;
    }

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    container.scrollTo({
      top: line.offsetTop - container.clientHeight / 2 + line.clientHeight / 2,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [active]);

  // A new song starts at the top.
  useEffect(() => {
    containerRef.current?.scrollTo({ top: 0 });
    manualScrollUntilRef.current = 0;
  }, [src]);

  const markManualScroll = () => {
    manualScrollUntilRef.current = Date.now() + MANUAL_SCROLL_GRACE_MS;
  };

  let body: React.ReactNode;

  if (state.status === "loading") {
    body = (
      <p className="py-16 text-center text-sm text-blush-200/40">
        Cargando la letra…
      </p>
    );
  } else if (
    state.status === "unavailable" ||
    (lines.length === 0 && state.payload.plain === null)
  ) {
    body = (
      <p className="py-16 text-center text-sm text-blush-200/40">
        La letra de esta canción no está disponible.
      </p>
    );
  } else if (lines.length === 0) {
    body = (
      <div className="space-y-2 py-6 text-center text-sm leading-relaxed text-cream-100/75">
        {state.payload.plain!.split(/\r?\n/).map((text, position) => (
          <p key={position}>{text || " "}</p>
        ))}
      </div>
    );
  } else {
    body = (
      <ol className="py-[40%]">
        {lines.map((line, position) => {
          const isActive = position === active;
          const isPast = position < active;

          return (
            <li key={`${line.time}-${position}`}>
              <button
                ref={(element) => {
                  lineRefs.current[position] = element;
                }}
                type="button"
                onClick={() => onSeek(line.time)}
                aria-current={isActive ? "true" : undefined}
                className={`block w-full px-2 py-1.5 text-center font-display leading-snug transition-all duration-500 ${
                  isActive
                    ? "scale-[1.04] text-xl text-cream-50 sm:text-2xl"
                    : isPast
                      ? "text-lg text-blush-200/30 hover:text-blush-200/60 sm:text-xl"
                      : "text-lg text-blush-200/50 hover:text-blush-200/75 sm:text-xl"
                }`}
              >
                {line.text || "♪"}
              </button>
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <div className="mt-6">
      <div
        ref={containerRef}
        onWheel={markManualScroll}
        onTouchMove={markManualScroll}
        className="relative h-72 overflow-y-auto rounded-xl [mask-image:linear-gradient(to_bottom,transparent,black_18%,black_82%,transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Letra de la canción"
        role="region"
      >
        {body}
      </div>
      <p className="mt-2 text-center text-[0.65rem] tracking-[0.2em] text-blush-200/25 uppercase">
        Letra vía LRCLIB
      </p>
    </div>
  );
}
