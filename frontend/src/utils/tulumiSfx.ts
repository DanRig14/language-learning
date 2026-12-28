/**
 * Optional, lightweight Web Audio API feedback chimes for Tulumi learning interactions.
 * Zero network requests, respects user mute toggle persisted in localStorage.
 */

const SFX_MUTE_KEY = "tulumi_sfx_muted";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSfxMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SFX_MUTE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setSfxMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SFX_MUTE_KEY, muted ? "true" : "false");
  } catch {
    // ignore storage errors
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = "sine"
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
  gain.gain.linearRampToValueAtTime(gainPeak, ctx.currentTime + startOffset + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

export function playFeedbackChime(kind: "correct" | "incorrect" | "complete"): void {
  if (isSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (kind === "correct") {
      playTone(ctx, 523.25, 0, 0.14, 0.055, "sine"); // C5
      playTone(ctx, 659.25, 0.075, 0.18, 0.05, "sine"); // E5
    } else if (kind === "incorrect") {
      playTone(ctx, 261.63, 0, 0.12, 0.04, "triangle"); // C4
      playTone(ctx, 233.08, 0.08, 0.14, 0.03, "triangle"); // Bb3
    } else if (kind === "complete") {
      playTone(ctx, 523.25, 0, 0.18, 0.055, "sine"); // C5
      playTone(ctx, 659.25, 0.1, 0.2, 0.055, "sine"); // E5
      playTone(ctx, 783.99, 0.2, 0.34, 0.06, "sine"); // G5
    }
  } catch {
    // Non-fatal; never disrupt learning flow
  }
}
