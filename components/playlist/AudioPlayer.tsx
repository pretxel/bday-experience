"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * The self-hosted playlist player.
 *
 * One `<audio>` element plays the songs in order. Each `src` is a same-origin
 * route that checks the session and redirects to a short-lived signed URL, so
 * the player never sees a permanent link to a file.
 */

export interface PlayerTrack {
  title: string;
  artist: string;
  src: string;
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

export function AudioPlayer({ tracks }: { tracks: PlayerTrack[] }) {
  const audioRef = useRef<HTMLAudioElement>(null);

  const [index, setIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hasError, setHasError] = useState(false);

  /*
   * Whether the listener wants music right now. Changing track keeps playing
   * only if they had pressed play: the first sound always comes from a tap,
   * which is also what mobile browsers require before allowing audio.
   */
  const wantsPlaybackRef = useRef(false);

  const current = tracks[index];

  const play = useCallback(() => {
    const audio = audioRef.current;

    if (audio === null) {
      return;
    }

    wantsPlaybackRef.current = true;
    setHasError(false);
    audio.play().catch(() => {
      // Blocked or interrupted (e.g. a fast track change): reflect reality.
      setIsPlaying(false);
    });
  }, []);

  const pause = useCallback(() => {
    wantsPlaybackRef.current = false;
    audioRef.current?.pause();
  }, []);

  const goTo = useCallback(
    (next: number) => {
      if (next < 0 || next >= tracks.length) {
        return;
      }

      setIndex(next);
      setCurrentTime(0);
      setDuration(0);
      setHasError(false);
    },
    [tracks.length],
  );

  const previous = useCallback(() => {
    const audio = audioRef.current;

    // Like every music player: "previous" restarts a song already underway.
    if (audio !== null && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }

    goTo(Math.max(index - 1, 0));
  }, [goTo, index]);

  const next = useCallback(() => {
    goTo(index + 1);
  }, [goTo, index]);

  // A new `src` loads automatically; resume only if music was wanted.
  useEffect(() => {
    const audio = audioRef.current;

    if (audio === null) {
      return;
    }

    audio.load();

    if (wantsPlaybackRef.current) {
      audio.play().catch(() => setIsPlaying(false));
    }
  }, [index]);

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
          const audio = audioRef.current;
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
  }, [current, index, next, pause, play, previous, tracks.length]);

  if (current === undefined) {
    return null;
  }

  const progress = duration > 0 ? Math.min(currentTime / duration, 1) : 0;

  return (
    <div className="panel overflow-hidden p-5 sm:p-7">
      <audio
        ref={audioRef}
        src={current.src}
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
        onDurationChange={(event) => setDuration(event.currentTarget.duration)}
        onEnded={() => {
          if (index < tracks.length - 1) {
            goTo(index + 1);
          } else {
            wantsPlaybackRef.current = false;
            setIsPlaying(false);
          }
        }}
        onError={() => {
          setHasError(true);
          setIsPlaying(false);
        }}
      />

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
            const audio = audioRef.current;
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
