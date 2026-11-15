"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { LyricsPanel } from "./LyricsPanel";

/**
 * The self-hosted playlist player.
 *
 * The playlist is meant to play as one continuous set, so the player keeps
 * two `<audio>` elements: while one plays, the other already holds the next
 * song, loaded and ready. Shortly before the current song ends — inside the
 * fade-out baked into each file — the ready one starts, so there is no gap
 * while a new file loads. The volume is never touched from code: iOS ignores
 * `volume` on media elements, which is why the fades live in the files.
 *
 * Each `src` is a same-origin route that checks the session and redirects to
 * a short-lived signed URL, so the player never sees a permanent link.
 */

export interface PlayerTrack {
  title: string;
  artist: string;
  src: string;
  /** Same-origin URL of the synced lyrics, when the song has them. */
  lyricsSrc?: string | undefined;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "0:00";
  }

  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = String(whole % 60).padStart(2, "0");

  return `${minutes}:${rest}`;
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6 translate-x-px">
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" fill="currentColor" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6">
      <rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
      <rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
    </svg>
  );
}

function SkipIcon({ direction }: { direction: "previous" | "next" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`h-5 w-5 ${direction === "previous" ? "-scale-x-100" : ""}`}
    >
      <path d="M6 6.5v11a1 1 0 0 0 1.55.83L15 13.2V17a1 1 0 0 0 2 0V7a1 1 0 0 0-2 0v3.8L7.55 5.67A1 1 0 0 0 6 6.5Z" fill="currentColor" />
    </svg>
  );
}

/*
 * Seconds before the end at which the next song starts. Each file ends with a
 * fade-out whose last fraction of a second is near-silent, so overlapping it
 * removes the gap without two songs audibly colliding.
 */
const HANDOFF_SECONDS = 0.6;

export function AudioPlayer({ tracks }: { tracks: PlayerTrack[] }) {
  const slotARef = useRef<HTMLAudioElement>(null);
  const slotBRef = useRef<HTMLAudioElement>(null);

  /** Which slot is audible: 0 is A, 1 is B. */
  const activeSlotRef = useRef<0 | 1>(0);
  /** The track playing in the active slot, mirrored for event handlers. */
  const indexRef = useRef(0);
  /** Whether the listener wants music right now. */
  const wantsPlaybackRef = useRef(false);
  /** Set once the hand-off to the next song has started for this track. */
  const advancingRef = useRef(false);
  /** iOS only lets an element play later if a tap has played it once. */
  const unlockedRef = useRef(false);

  const [index, setIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hasError, setHasError] = useState(false);
  const [showLyrics, setShowLyrics] = useState(true);

  const current = tracks[index];

  const slot = useCallback((which: 0 | 1) => {
    return which === 0 ? slotARef.current : slotBRef.current;
  }, []);

  const activeAudio = useCallback(
    () => slot(activeSlotRef.current),
    [slot],
  );

  const idleAudio = useCallback(
    () => slot(activeSlotRef.current === 0 ? 1 : 0),
    [slot],
  );

  /** Point an element at a track (or at nothing), unless it already is. */
  const load = useCallback(
    (audio: HTMLAudioElement | null, trackIndex: number) => {
      if (audio === null) {
        return;
      }

      const track = tracks[trackIndex];

      if (track === undefined) {
        audio.removeAttribute("src");
        delete audio.dataset.track;
        audio.load();
        return;
      }

      if (audio.dataset.track === String(trackIndex)) {
        return;
      }

      audio.dataset.track = String(trackIndex);
      audio.src = track.src;
      audio.load();
    },
    [tracks],
  );

  /** Show a track as current: its time, its duration, no stale error. */
  const showTrack = useCallback((trackIndex: number, audio: HTMLAudioElement | null) => {
    indexRef.current = trackIndex;
    advancingRef.current = false;
    setIndex(trackIndex);
    setHasError(false);
    setCurrentTime(audio?.currentTime ?? 0);
    setDuration(audio !== null && Number.isFinite(audio.duration) ? audio.duration : 0);
  }, []);

  // Start with the first song ready in A and the second ready in B.
  useEffect(() => {
    load(slotARef.current, 0);
    load(slotBRef.current, 1);
  }, [load]);

  /*
   * The first tap also plays the idle element once, muted, and stops it.
   * After that iOS treats it as user-started, so it may start on its own
   * when the current song ends — even with the screen locked.
   */
  const unlockIdle = useCallback(() => {
    if (unlockedRef.current) {
      return;
    }

    unlockedRef.current = true;
    const idle = idleAudio();

    if (idle === null || !idle.getAttribute("src")) {
      return;
    }

    idle.muted = true;
    idle
      .play()
      .then(() => {
        // A tap on a track may have made this element the audible one.
        if (idle !== activeAudio()) {
          idle.pause();
          idle.currentTime = 0;
        }
      })
      .catch(() => {
        // Not fatal: the hand-off then simply waits for the next tap.
      })
      .finally(() => {
        idle.muted = false;
      });
  }, [activeAudio, idleAudio]);

  const play = useCallback(() => {
    const audio = activeAudio();

    if (audio === null) {
      return;
    }

    wantsPlaybackRef.current = true;
    setHasError(false);
    audio.play().catch(() => setIsPlaying(false));
    unlockIdle();
  }, [activeAudio, unlockIdle]);

  const pause = useCallback(() => {
    wantsPlaybackRef.current = false;
    slotARef.current?.pause();
    slotBRef.current?.pause();
  }, []);

  /** Jump to any track; keeps playing if music was wanted. */
  const goTo = useCallback(
    (trackIndex: number) => {
      if (trackIndex < 0 || trackIndex >= tracks.length) {
        return;
      }

      const active = activeAudio();
      const idle = idleAudio();

      idle?.pause();

      // The next song is often already waiting in the idle slot: use it.
      if (idle !== null && idle.dataset.track === String(trackIndex)) {
        active?.pause();
        activeSlotRef.current = activeSlotRef.current === 0 ? 1 : 0;
        idle.currentTime = 0;
        showTrack(trackIndex, idle);
        if (wantsPlaybackRef.current) {
          idle.play().catch(() => setIsPlaying(false));
        }
        load(active, trackIndex + 1);
        return;
      }

      active?.pause();
      load(active, trackIndex);
      load(idle, trackIndex + 1);
      showTrack(trackIndex, active);

      if (wantsPlaybackRef.current && active !== null) {
        active.play().catch(() => setIsPlaying(false));
      }
    },
    [activeAudio, idleAudio, load, showTrack, tracks.length],
  );

  /**
   * Hand off to the next song: start the ready element, let the old one
   * finish its last fading fraction of a second, then reload it with the
   * song after.
   */
  const advance = useCallback(() => {
    if (advancingRef.current) {
      return;
    }

    advancingRef.current = true;

    const nextIndex = indexRef.current + 1;
    const outgoing = activeAudio();
    const incoming = idleAudio();

    if (nextIndex >= tracks.length || incoming === null) {
      return;
    }

    if (incoming.dataset.track !== String(nextIndex)) {
      // The next song was not prepared (should not happen): load it now.
      load(incoming, nextIndex);
    }

    incoming.currentTime = 0;
    incoming.play().catch(() => setIsPlaying(false));
    activeSlotRef.current = activeSlotRef.current === 0 ? 1 : 0;
    showTrack(nextIndex, incoming);

    if (outgoing !== null) {
      const prepareFollowing = () => {
        outgoing.removeEventListener("ended", prepareFollowing);
        if (outgoing !== activeAudio()) {
          load(outgoing, indexRef.current + 1);
        }
      };

      outgoing.addEventListener("ended", prepareFollowing);
      // In case it was paused before reaching the end.
      window.setTimeout(prepareFollowing, 3000);
    }
  }, [activeAudio, idleAudio, load, showTrack, tracks.length]);

  const previous = useCallback(() => {
    const audio = activeAudio();

    // Like every music player: "previous" restarts a song already underway.
    if (audio !== null && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }

    goTo(Math.max(indexRef.current - 1, 0));
  }, [activeAudio, goTo]);

  const next = useCallback(() => {
    goTo(indexRef.current + 1);
  }, [goTo]);

  // Events from both elements; only the active one drives the interface.
  useEffect(() => {
    const elements = [slotARef.current, slotBRef.current];
    const cleanups: (() => void)[] = [];

    for (const audio of elements) {
      if (audio === null) {
        continue;
      }

      const isActive = () => audio === activeAudio();

      const listeners: [string, () => void][] = [
        ["play", () => isActive() && setIsPlaying(true)],
        [
          "pause",
          () => {
            if (isActive() && !advancingRef.current) {
              setIsPlaying(false);
            }
          },
        ],
        [
          "timeupdate",
          () => {
            if (!isActive()) {
              return;
            }

            setCurrentTime(audio.currentTime);

            const remaining = audio.duration - audio.currentTime;

            if (
              wantsPlaybackRef.current &&
              Number.isFinite(remaining) &&
              remaining <= HANDOFF_SECONDS
            ) {
              advance();
            }
          },
        ],
        [
          "durationchange",
          () => {
            if (isActive() && Number.isFinite(audio.duration)) {
              setDuration(audio.duration);
            }
          },
        ],
        [
          "ended",
          () => {
            if (!isActive()) {
              return;
            }

            if (indexRef.current < tracks.length - 1) {
              advance();
            } else {
              wantsPlaybackRef.current = false;
              setIsPlaying(false);
            }
          },
        ],
        [
          "error",
          () => {
            if (isActive() && audio.getAttribute("src")) {
              setHasError(true);
              setIsPlaying(false);
            }
          },
        ],
      ];

      for (const [type, handler] of listeners) {
        audio.addEventListener(type, handler);
      }

      cleanups.push(() => {
        for (const [type, handler] of listeners) {
          audio.removeEventListener(type, handler);
        }
      });
    }

    return () => {
      for (const cleanup of cleanups) {
        cleanup();
      }
    };
  }, [activeAudio, advance, tracks.length]);

  // Lock screen and headphone controls.
  useEffect(() => {
    if (!("mediaSession" in navigator) || current === undefined) {
      return;
    }

    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.title,
      artist: current.artist,
      album: "Playlist de cumpleaños",
    });

    const handlers: [MediaSessionAction, MediaSessionActionHandler | null][] = [
      ["play", play],
      ["pause", pause],
      ["previoustrack", index > 0 ? previous : null],
      ["nexttrack", index < tracks.length - 1 ? next : null],
      [
        "seekto",
        (details) => {
          const audio = activeAudio();
          if (audio !== null && details.seekTime !== undefined) {
            audio.currentTime = details.seekTime;
          }
        },
      ],
    ];

    for (const [action, handler] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Not every browser supports every action.
      }
    }
  }, [activeAudio, current, index, next, pause, play, previous, tracks.length]);

  if (current === undefined) {
    return null;
  }

  const progress = duration > 0 ? Math.min(currentTime / duration, 1) : 0;

  return (
    <div className="panel overflow-hidden p-5 sm:p-7">
      <audio ref={slotARef} preload="auto" />
      <audio ref={slotBRef} preload="auto" />

      {/* Now playing */}
      <div className="text-center" aria-live="polite">
        <p className="text-[0.65rem] tracking-[0.3em] text-gold-400/70 uppercase">
          {isPlaying ? "Sonando" : "Canción"} {index + 1} de {tracks.length}
        </p>
        <p className="mt-3 font-display text-2xl text-cream-50 sm:text-3xl">
          {current.title}
        </p>
        <p className="mt-1 text-sm text-blush-200/60">{current.artist}</p>
      </div>

      {/* Progress */}
      <div className="mt-7">
        <input
          type="range"
          min={0}
          max={duration > 0 ? duration : 0}
          step={0.1}
          value={Math.min(currentTime, duration > 0 ? duration : 0)}
          disabled={duration <= 0}
          onChange={(event) => {
            const audio = activeAudio();
            const value = Number(event.currentTarget.value);
            if (audio !== null) {
              audio.currentTime = value;
            }
            setCurrentTime(value);
          }}
          aria-label="Posición en la canción"
          aria-valuetext={`${formatTime(currentTime)} de ${formatTime(duration)}`}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-blush-400 disabled:cursor-default"
          style={{
            background: `linear-gradient(to right, var(--color-blush-400) ${progress * 100}%, rgba(243, 213, 220, 0.12) ${progress * 100}%)`,
          }}
        />
        <div className="mt-2 flex justify-between text-xs tabular-nums text-blush-200/45">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {/* Controls */}
      <div className="mt-4 flex items-center justify-center gap-6">
        <button
          type="button"
          onClick={previous}
          aria-label="Canción anterior"
          className="rounded-full p-3 text-cream-100/80 transition-colors hover:text-gold-300"
        >
          <SkipIcon direction="previous" />
        </button>

        <button
          type="button"
          onClick={isPlaying ? pause : play}
          aria-label={isPlaying ? "Pausar" : "Reproducir"}
          className="flex h-16 w-16 items-center justify-center rounded-full bg-linear-to-br from-blush-600 to-plum-600 text-cream-50 shadow-[0_12px_40px_-18px_rgba(221,155,173,0.7)] transition-all duration-300 hover:from-blush-500 hover:to-plum-500"
        >
          {isPlaying ? <PauseIcon /> : <PlayIcon />}
        </button>

        <button
          type="button"
          onClick={next}
          disabled={index >= tracks.length - 1}
          aria-label="Siguiente canción"
          className="rounded-full p-3 text-cream-100/80 transition-colors hover:text-gold-300 disabled:opacity-30 disabled:hover:text-cream-100/80"
        >
          <SkipIcon direction="next" />
        </button>
      </div>

      <div className="mt-5 flex justify-center">
        <button
          type="button"
          onClick={() => setShowLyrics((shown) => !shown)}
          aria-expanded={showLyrics}
          className={`rounded-full border px-4 py-1.5 text-[0.65rem] tracking-[0.25em] uppercase transition-colors duration-300 ${
            showLyrics
              ? "border-gold-400/40 text-gold-300"
              : "border-blush-300/20 text-cream-100/70 hover:border-gold-400/40 hover:text-gold-300"
          }`}
        >
          {showLyrics ? "Ocultar letra" : "Ver letra"}
        </button>
      </div>

      {showLyrics ? (
        <LyricsPanel
          src={current.lyricsSrc}
          currentTime={currentTime}
          onSeek={(seconds) => {
            const audio = activeAudio();
            if (audio !== null) {
              audio.currentTime = seconds;
              setCurrentTime(seconds);
            }
          }}
        />
      ) : null}

      {hasError ? (
        <p role="alert" className="mt-4 text-center text-sm text-blush-300/80">
          Esta canción no se pudo cargar. Prueba de nuevo en un momento.
        </p>
      ) : null}

      {/* Track list */}
      <ol className="mt-7 border-t border-blush-200/10 pt-4">
        {tracks.map((track, position) => {
          const isCurrent = position === index;

          return (
            <li key={track.src}>
              <button
                type="button"
                onClick={() => {
                  if (isCurrent) {
                    if (isPlaying) {
                      pause();
                    } else {
                      play();
                    }
                    return;
                  }
                  wantsPlaybackRef.current = true;
                  unlockIdle();
                  goTo(position);
                }}
                aria-current={isCurrent ? "true" : undefined}
                className={`flex w-full items-center gap-4 rounded-xl px-3 py-3 text-left transition-colors ${
                  isCurrent ? "bg-blush-200/[0.06]" : "hover:bg-blush-200/[0.04]"
                }`}
              >
                <span
                  className={`w-5 text-right text-xs tabular-nums ${
                    isCurrent ? "text-gold-400" : "text-blush-200/35"
                  }`}
                >
                  {position + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block truncate text-sm ${
                      isCurrent ? "text-cream-50" : "text-cream-100/80"
                    }`}
                  >
                    {track.title}
                  </span>
                  <span className="block truncate text-xs text-blush-200/45">
                    {track.artist}
                  </span>
                </span>
                {isCurrent && isPlaying ? (
                  <span aria-hidden="true" className="flex h-3 items-end gap-0.5">
                    <span className="h-full w-0.5 animate-pulse rounded-full bg-gold-400" />
                    <span className="h-2/3 w-0.5 animate-pulse rounded-full bg-gold-400 [animation-delay:150ms]" />
                    <span className="h-1/2 w-0.5 animate-pulse rounded-full bg-gold-400 [animation-delay:300ms]" />
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
