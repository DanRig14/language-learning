import { useState } from "react";
import type { AudioAssetType } from "../../api/audio";
import { playTulumiJapanese, type PlaybackOutcome } from "../../utils/tulumiAudio";

export interface AudioPlayButtonProps {
  text: string;
  reading?: string;
  audioType?: AudioAssetType;
  label?: string;
  size?: "xs" | "sm" | "md";
  showSlowOption?: boolean;
  showSourceTag?: boolean;
  className?: string;
}

/**
 * Reusable Tulumi pronunciation button.
 *
 * Always prioritizes verified native Japanese human recordings via `/api/v1/audio/resolve`
 * and clearly labels whether playback came from a native speaker or synthesized fallback.
 */
export function AudioPlayButton({
  text,
  reading,
  audioType,
  label = "Listen",
  size = "sm",
  showSlowOption = false,
  showSourceTag = true,
  className = "",
}: AudioPlayButtonProps) {
  const [playing, setPlaying] = useState(false);
  const [outcome, setOutcome] = useState<PlaybackOutcome | null>(null);

  async function handlePlay(rate = 1.0) {
    if (playing) return;
    setPlaying(true);
    try {
      const res = await playTulumiJapanese({
        text,
        reading,
        audioType,
        rate,
      });
      setOutcome(res);
    } finally {
      setPlaying(false);
    }
  }

  const sizeClass =
    size === "xs"
      ? "px-2 py-1 text-[11px]"
      : size === "md"
      ? "px-3.5 py-2 text-sm"
      : "px-2.5 py-1.5 text-xs";

  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void handlePlay(1.0);
        }}
        title={
          outcome?.attribution ??
          "Play Japanese pronunciation (native speaker prioritized)"
        }
        aria-label={`Listen to ${text}`}
        className={`inline-flex items-center gap-1 rounded-lg border border-dusty-blue/45 bg-pale-blue font-semibold text-deep-slate transition hover:bg-soft-blue/75 active:scale-[0.98] ${sizeClass}`}
      >
        <span>{playing ? "🔊" : "▶"}</span>
        <span>{playing ? "Playing…" : label}</span>
      </button>

      {showSlowOption && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void handlePlay(0.75);
          }}
          title="Play at 0.75× slower speed (pitch-preserved)"
          className={`inline-flex items-center gap-1 rounded-lg border border-mist bg-cream font-semibold text-deep-slate transition hover:bg-pale-blue/50 ${sizeClass}`}
        >
          <span>🐢</span>
          <span>0.75×</span>
        </button>
      )}

      {showSourceTag && outcome && (
        <span
          title={outcome.attribution ?? outcome.sourceLabel}
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold text-deep-slate ${
            outcome.isNativeHuman
              ? "border border-sage/60 bg-sage/20"
              : "border border-mist bg-cream"
          }`}
        >
          {outcome.isNativeHuman
            ? `Native${outcome.speakerName ? ` · ${outcome.speakerName}` : ""}`
            : "Synthesized"}
        </span>
      )}
    </span>
  );
}
