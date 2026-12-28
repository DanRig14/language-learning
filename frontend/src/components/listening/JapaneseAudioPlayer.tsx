import { useCallback, useEffect, useRef, useState } from "react";
import {
  getDirectPlayAudioUrl,
  getFullAudioStreamUrl,
  type AudioVariant,
} from "../../api/audio";
import { type ListeningDialogueLine } from "../../api/listening";
import {
  extractSpokenJapanese,
  pickJapaneseSpeechVoice,
  resolveCachedAudio,
  stopTulumiAudio,
} from "../../utils/tulumiAudio";

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5] as const;

export interface JapaneseAudioPlayerProps {
  /** Single Japanese text to speak (word or sentence). */
  text: string;
  /** Optional hiragana/furigana reading (used for exact lexical reading matching). */
  reading?: string;
  /** Optional English translation. */
  english?: string;
  /** Optional multi-speaker dialogue lines; when provided, plays line by line. */
  dialogue?: ListeningDialogueLine[];
  /** Optional phrase segments for Replay Segment buttons. */
  segments?: string[];
  /** When true (e.g. Blind Listening before answering), hides transcript/furigana/translation toggles. */
  lockTranscript?: boolean;
  /** Default visibility of transcript when unlocked. */
  defaultShowTranscript?: boolean;
  /** Optional label shown at the top of the player. */
  label?: string;
  /** Compact layout for inline exercise cards. */
  compact?: boolean;
  /** Callback fired when audio finishes playing. */
  onPlaybackComplete?: () => void;
}

/**
 * Reusable Tulumi Japanese audio player.
 *
 * Priority order:
 * 1. Verified native Japanese human recordings from `/api/v1/audio/resolve` + `/api/v1/audio/stream/{id}`
 *    with pitch-preserving speed control (`preservesPitch = true`), volume slider, repeat/loop,
 *    and real multi-speaker switching when multiple native recordings exist.
 * 2. Transparent Japanese-specific speech synthesis fallback (`ja-JP`), explicitly labeled
 *    as Synthesized Audio so it is never disguised as a human recording.
 */
export function JapaneseAudioPlayer({
  text,
  reading,
  english,
  dialogue,
  segments,
  lockTranscript = false,
  defaultShowTranscript = false,
  label,
  compact = false,
  onPlaybackComplete,
}: JapaneseAudioPlayerProps) {
  const [speed, setSpeed] = useState<number>(1);
  const [volume, setVolume] = useState<number>(1);
  const [repeatLoop, setRepeatLoop] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [activeLineIndex, setActiveLineIndex] = useState<number | null>(null);
  const [showTranscript, setShowTranscript] = useState(defaultShowTranscript && !lockTranscript);
  const [showFurigana, setShowFurigana] = useState(true);
  const [showTranslation, setShowTranslation] = useState(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);

  // Native audio resolution metadata
  const [nativeVariants, setNativeVariants] = useState<AudioVariant[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [lastSourceBadge, setLastSourceBadge] = useState<{
    isNative: boolean;
    label: string;
    attribution?: string | null;
  } | null>(null);

  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const repeatRef = useRef(repeatLoop);
  repeatRef.current = repeatLoop;

  // Resolve available native recordings for this text/reading up front
  useEffect(() => {
    let active = true;
    setNativeVariants([]);
    setSelectedVariantId(null);
    setLastSourceBadge(null);

    if (!dialogue && text.trim()) {
      resolveCachedAudio({ text, reading }).then((res) => {
        if (!active || !res) return;
        if (res.found_native && res.selected) {
          setNativeVariants(res.variants);
          setSelectedVariantId(res.selected.id);
          setLastSourceBadge({
            isNative: true,
            label: res.selected.speaker_name
              ? `Native Speaker · ${res.selected.speaker_name}`
              : res.selected.source_label,
            attribution: res.selected.attribution,
          });
        } else {
          setLastSourceBadge({
            isNative: false,
            label: "Synthesized Audio (Fallback)",
            attribution: res.fallback_notice,
          });
        }
      });
    }
    return () => {
      active = false;
    };
  }, [text, reading, dialogue]);

  useEffect(() => {
    if (lockTranscript) {
      setShowTranscript(false);
      setShowTranslation(false);
    } else if (defaultShowTranscript) {
      setShowTranscript(true);
    }
  }, [lockTranscript, defaultShowTranscript, text]);

  const stopAll = useCallback(() => {
    cancelledRef.current = true;
    if (progressTimerRef.current !== null) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    if (htmlAudioRef.current) {
      htmlAudioRef.current.pause();
      htmlAudioRef.current.currentTime = 0;
      htmlAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    stopTulumiAudio();
    setIsPlaying(false);
    setIsPaused(false);
    setActiveLineIndex(null);
  }, []);

  useEffect(() => {
    stopAll();
    setProgress(0);
    return () => stopAll();
  }, [text, stopAll]);

  // Apply live volume & speed changes to active HTML audio
  useEffect(() => {
    if (htmlAudioRef.current) {
      htmlAudioRef.current.volume = volume;
      htmlAudioRef.current.playbackRate = speed;
    }
  }, [volume, speed]);

  const speakWithWebSpeech = useCallback(
    (spokenText: string, rate: number, vol: number): Promise<boolean> => {
      return new Promise((resolve) => {
        if (typeof window === "undefined" || !("speechSynthesis" in window)) {
          setAudioNotice("Your browser does not support speech playback.");
          resolve(false);
          return;
        }
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(spokenText);
        utterance.lang = "ja-JP";
        utterance.rate = rate;
        utterance.volume = vol;
        const voice = pickJapaneseSpeechVoice("any");
        if (voice) utterance.voice = voice;

        const estMs = Math.max(900, (spokenText.length * 165) / rate);
        const startedAt = Date.now();
        if (progressTimerRef.current !== null) {
          window.clearInterval(progressTimerRef.current);
        }
        progressTimerRef.current = window.setInterval(() => {
          const pct = Math.min(96, Math.round(((Date.now() - startedAt) / estMs) * 100));
          setProgress(pct);
        }, 80);

        utterance.onend = () => {
          if (progressTimerRef.current !== null) {
            window.clearInterval(progressTimerRef.current);
            progressTimerRef.current = null;
          }
          setProgress(100);
          resolve(true);
        };
        utterance.onerror = () => {
          if (progressTimerRef.current !== null) {
            window.clearInterval(progressTimerRef.current);
            progressTimerRef.current = null;
          }
          resolve(false);
        };

        window.speechSynthesis.speak(utterance);
      });
    },
    []
  );

  const playHtmlStream = useCallback(
    (streamUrl: string, rate: number, vol: number): Promise<boolean> => {
      return new Promise((resolve) => {
        const url = streamUrl.startsWith("http")
          ? streamUrl
          : getFullAudioStreamUrl(streamUrl);
        const audio = new Audio(url);
        audio.preload = "auto";
        audio.setAttribute("playsinline", "true");
        htmlAudioRef.current = audio;
        audio.playbackRate = rate;
        audio.volume = Math.max(0, Math.min(1, vol));
        const pitchAware = audio as HTMLAudioElement & {
          preservesPitch?: boolean;
          webkitPreservesPitch?: boolean;
          mozPreservesPitch?: boolean;
        };
        if ("preservesPitch" in pitchAware) pitchAware.preservesPitch = true;
        if ("webkitPreservesPitch" in pitchAware) pitchAware.webkitPreservesPitch = true;
        if ("mozPreservesPitch" in pitchAware) pitchAware.mozPreservesPitch = true;

        let settled = false;
        let started = false;
        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          audio.onplaying = null;
          audio.ontimeupdate = null;
          audio.onended = null;
          audio.onerror = null;
          resolve(ok);
        };

        audio.onplaying = () => {
          started = true;
        };
        audio.ontimeupdate = () => {
          if (audio.duration > 0) {
            setProgress(Math.round((audio.currentTime / audio.duration) * 100));
          }
        };
        audio.onended = () => {
          setProgress(100);
          finish(
            started ||
              audio.currentTime > 0 ||
              (Number.isFinite(audio.duration) && audio.duration > 0)
          );
        };
        audio.onerror = () => finish(false);
        const p = audio.play();
        if (p && typeof p.then === "function") {
          p.then(() => {
            started = true;
          }).catch(() => finish(false));
        }
      });
    },
    []
  );

  const playSingleText = useCallback(
    async (
      spokenText: string,
      spokenReading: string | undefined,
      rate: number,
      vol: number,
      overrideVariant?: AudioVariant | null
    ): Promise<boolean> => {
      if (!spokenText.trim()) return false;
      setAudioNotice(null);
      const safeJapanese = extractSpokenJapanese(spokenText, spokenReading);

      // Priority 1: Explicit selected native speaker recording
      if (overrideVariant && overrideVariant.is_native_human && !cancelledRef.current) {
        setLastSourceBadge({
          isNative: true,
          label: overrideVariant.speaker_name
            ? `Native Speaker · ${overrideVariant.speaker_name}`
            : overrideVariant.source_label,
          attribution: overrideVariant.attribution,
        });
        const ok = await playHtmlStream(overrideVariant.stream_url, rate, vol);
        if (ok) return true;
      }

      if (cancelledRef.current) return false;

      // Priority 2: Single-request /api/v1/audio/play stream (verified native recording OR cached neural MP3)
      // Keeps iOS Safari user-gesture playback direct without an intervening resolve fetch.
      const directPlayUrl = getDirectPlayAudioUrl({
        text: safeJapanese,
        reading: spokenReading,
      });
      setLastSourceBadge({
        isNative: false,
        label: "Japanese Audio (Native / Neural)",
        attribution: "Streams verified native recording when available, or cached ja-JP neural MP3 audio.",
      });
      const streamOk = await playHtmlStream(directPlayUrl, rate, vol);
      if (streamOk) return true;

      if (cancelledRef.current) return false;

      // Priority 3: Japanese-only Web Speech synthesis fallback (never sends ASCII romaji)
      setLastSourceBadge({
        isNative: false,
        label: "Synthesized Audio (Fallback)",
        attribution: "Browser Japanese speech synthesis fallback.",
      });
      return speakWithWebSpeech(safeJapanese, rate, vol);
    },
    [playHtmlStream, speakWithWebSpeech]
  );

  const handlePlay = useCallback(
    async (overrideText?: string, overrideReading?: string) => {
      if (!overrideText && isPaused) {
        if (htmlAudioRef.current) {
          htmlAudioRef.current.play().catch(() => {});
        } else if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.resume();
        }
        setIsPaused(false);
        setIsPlaying(true);
        return;
      }

      stopAll();
      cancelledRef.current = false;
      setIsPlaying(true);
      setIsPaused(false);
      setProgress(4);

      const activeVariant =
        !overrideText && selectedVariantId
          ? nativeVariants.find((v) => v.id === selectedVariantId) ?? null
          : null;

      const runOnce = async () => {
        if (overrideText) {
          await playSingleText(overrideText, overrideReading, speed, volume, null);
          return;
        }

        if (dialogue && dialogue.length > 0) {
          for (let i = 0; i < dialogue.length; i++) {
            if (cancelledRef.current) break;
            setActiveLineIndex(i);
            setProgress(Math.round((i / dialogue.length) * 100));
            await playSingleText(
              dialogue[i].japanese,
              dialogue[i].reading,
              speed,
              volume,
              null
            );
            if (!cancelledRef.current && i < dialogue.length - 1) {
              await new Promise((r) => window.setTimeout(r, 320));
            }
          }
          setActiveLineIndex(null);
          return;
        }

        await playSingleText(text, reading, speed, volume, activeVariant);
      };

      do {
        await runOnce();
        if (!cancelledRef.current && repeatRef.current) {
          await new Promise((r) => window.setTimeout(r, 450));
        }
      } while (!cancelledRef.current && repeatRef.current);

      if (!cancelledRef.current) {
        setProgress(100);
        setIsPlaying(false);
        onPlaybackComplete?.();
      }
    },
    [
      dialogue,
      isPaused,
      nativeVariants,
      onPlaybackComplete,
      playSingleText,
      reading,
      selectedVariantId,
      speed,
      stopAll,
      text,
      volume,
    ]
  );

  const handlePause = () => {
    if (!isPlaying) return;
    if (htmlAudioRef.current) {
      htmlAudioRef.current.pause();
    } else if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.pause();
    }
    setIsPlaying(false);
    setIsPaused(true);
  };

  return (
    <div
      className={`rounded-2xl border border-mist/90 bg-ivory shadow-card ${
        compact ? "p-4" : "p-5"
      }`}
    >
      {/* Top Label & Transparent Audio Source Badge */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {label && (
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
              {label}
            </span>
          )}
          {lastSourceBadge && (
            <span
              title={lastSourceBadge.attribution ?? lastSourceBadge.label}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-deep-slate ${
                lastSourceBadge.isNative
                  ? "border border-sage/60 bg-sage/20"
                  : "border border-mist bg-cream"
              }`}
            >
              {lastSourceBadge.isNative ? "✓ " : ""}
              {lastSourceBadge.label}
            </span>
          )}
        </div>
        {lockTranscript && (
          <span className="rounded-full bg-pale-blue px-2.5 py-0.5 text-[11px] font-semibold text-deep-slate">
            Audio-only mode · Transcript unlocks after answering
          </span>
        )}
      </div>

      {/* Main Transport Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => (isPlaying ? handlePause() : void handlePlay())}
          aria-label={isPlaying ? "Pause audio" : "Play audio"}
          className="inline-flex items-center gap-2 rounded-xl border border-dusty-blue/50 bg-pale-blue px-4 py-2 text-sm font-semibold text-deep-slate shadow-xs transition hover:bg-soft-blue/70 active:scale-[0.98]"
        >
          <span className="text-base leading-none">{isPlaying ? "⏸" : "▶"}</span>
          <span>{isPlaying ? "Pause" : isPaused ? "Resume" : "Play Audio"}</span>
        </button>

        <button
          type="button"
          onClick={() => void handlePlay()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-mist bg-cream px-3 py-2 text-sm font-semibold text-deep-slate transition hover:bg-pale-blue/50"
        >
          <span>↺</span>
          <span>Replay</span>
        </button>

        <button
          type="button"
          onClick={() => setRepeatLoop((prev) => !prev)}
          aria-pressed={repeatLoop}
          title="Repeat audio continuously"
          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            repeatLoop
              ? "border-sage bg-sage/25 text-deep-slate"
              : "border-mist bg-cream text-ink-soft hover:text-deep-slate"
          }`}
        >
          <span>🔁</span>
          <span>{repeatLoop ? "Loop ON" : "Loop"}</span>
        </button>

        {/* Speed Controls */}
        <div className="ml-auto flex items-center gap-1 rounded-xl border border-mist bg-cream p-1">
          {SPEED_OPTIONS.map((opt) => {
            const active = speed === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => setSpeed(opt)}
                className={`rounded-lg px-2 py-1 text-xs font-semibold transition ${
                  active
                    ? "bg-soft-blue text-deep-slate shadow-xs"
                    : "text-ink-soft hover:bg-ivory hover:text-deep-slate"
                }`}
              >
                {opt}×
              </button>
            );
          })}
        </div>
      </div>

      {/* Volume & Real Multi-Speaker Switcher */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
          <span>🔊 Vol</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Audio volume"
            className="h-1.5 w-24 accent-dusty-blue"
          />
          <span className="w-8 text-[11px] text-deep-slate">
            {Math.round(volume * 100)}%
          </span>
        </label>

        {nativeVariants.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-ink-soft">
              Native Speaker:
            </span>
            {nativeVariants.map((variant, idx) => {
              const active = variant.id === selectedVariantId;
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => {
                    setSelectedVariantId(variant.id);
                    setLastSourceBadge({
                      isNative: true,
                      label: variant.speaker_name
                        ? `Native Speaker · ${variant.speaker_name}`
                        : variant.source_label,
                      attribution: variant.attribution,
                    });
                  }}
                  className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition ${
                    active
                      ? "border-dusty-blue bg-pale-blue text-deep-slate"
                      : "border-mist bg-cream text-ink-soft hover:text-deep-slate"
                  }`}
                >
                  {variant.speaker_name || `Speaker ${idx + 1}`}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Progress Bar */}
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-cream-deep">
        <div
          className="h-full rounded-full bg-dusty-blue transition-all duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Phrase / Segment Replay Buttons */}
      {segments && segments.length > 0 && (
        <div className="mt-3.5">
          <p className="mb-1.5 text-xs font-semibold text-ink-soft">
            Replay by phrase:
          </p>
          <div className="flex flex-wrap gap-2">
            {segments.map((seg, idx) => (
              <button
                key={`${seg}-${idx}`}
                type="button"
                onClick={() => void handlePlay(seg)}
                className="rounded-lg border border-mist bg-cream px-3 py-1.5 text-xs font-medium text-deep-slate transition hover:border-dusty-blue/60 hover:bg-pale-blue/50"
              >
                🔊 {lockTranscript ? `Phrase ${idx + 1}` : seg}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Optional Transcript / Furigana / Translation Controls */}
      {!lockTranscript && (
        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-mist/70 pt-3">
          <button
            type="button"
            onClick={() => setShowTranscript((prev) => !prev)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              showTranscript
                ? "border-dusty-blue/50 bg-pale-blue text-deep-slate"
                : "border-mist bg-cream text-ink-soft hover:text-deep-slate"
            }`}
          >
            {showTranscript ? "Hide Transcript" : "Show Transcript"}
          </button>

          {showTranscript && reading && reading !== text && (
            <button
              type="button"
              onClick={() => setShowFurigana((prev) => !prev)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                showFurigana
                  ? "border-sage/60 bg-sage/20 text-deep-slate"
                  : "border-mist bg-cream text-ink-soft hover:text-deep-slate"
              }`}
            >
              Furigana: {showFurigana ? "ON" : "OFF"}
            </button>
          )}

          {english && (
            <button
              type="button"
              onClick={() => setShowTranslation((prev) => !prev)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                showTranslation
                  ? "border-champagne/70 bg-champagne/25 text-deep-slate"
                  : "border-mist bg-cream text-ink-soft hover:text-deep-slate"
              }`}
            >
              {showTranslation ? "Hide Translation" : "Show Translation"}
            </button>
          )}
        </div>
      )}

      {/* Revealed Transcript / Dialogue Area */}
      {!lockTranscript && showTranscript && (
        <div className="mt-3 rounded-xl border border-mist/80 bg-cream/80 p-3.5">
          {dialogue && dialogue.length > 0 ? (
            <div className="space-y-2.5">
              {dialogue.map((line, idx) => (
                <div
                  key={`${line.speaker}-${idx}`}
                  className={`rounded-lg p-2.5 transition ${
                    activeLineIndex === idx
                      ? "border border-dusty-blue/50 bg-pale-blue/60"
                      : "bg-ivory/70"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-deep-slate">
                      {line.speaker}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handlePlay(line.japanese, line.reading)}
                      className="rounded-md bg-pale-blue/70 px-2 py-0.5 text-[11px] font-semibold text-deep-slate hover:bg-soft-blue/70"
                    >
                      🔊 Replay line
                    </button>
                  </div>
                  <p className="mt-1 font-jp text-base font-medium text-ink">
                    {line.japanese}
                  </p>
                  {showFurigana && line.reading && line.reading !== line.japanese && (
                    <p className="mt-0.5 font-jp text-xs text-ink-soft">
                      {line.reading}
                    </p>
                  )}
                  {showTranslation && (
                    <p className="mt-1 text-xs text-ink-soft">{line.english}</p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div>
              <p className="font-jp text-lg font-medium text-ink">{text}</p>
              {showFurigana && reading && reading !== text && (
                <p className="mt-1 font-jp text-xs text-ink-soft">{reading}</p>
              )}
              {showTranslation && english && (
                <p className="mt-1.5 text-sm text-ink-soft">{english}</p>
              )}
            </div>
          )}
        </div>
      )}

      {!lockTranscript && !showTranscript && showTranslation && english && (
        <div className="mt-3 rounded-xl border border-champagne/60 bg-champagne/15 p-3 text-sm text-deep-slate">
          {english}
        </div>
      )}

      {audioNotice && (
        <p className="mt-2.5 text-xs font-medium text-ink-soft">{audioNotice}</p>
      )}
    </div>
  );
}
