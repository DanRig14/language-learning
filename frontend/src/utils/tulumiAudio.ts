/**
 * Centralized Japanese Audio Playback Engine for Tulumi.
 *
 * Priority order:
 * 1. Verified native Japanese human speaker recording resolved via `/api/v1/audio/resolve`
 *    and streamed/cached via `/api/v1/audio/stream/{id}` (with pitch-preserving speed control).
 * 2. Japanese-specific speech synthesis fallback (`ja-JP`) — explicitly identified as
 *    synthesized audio, never disguised as a human recording.
 */

import {
  getFullAudioStreamUrl,
  getUserAudioPreferences,
  resolveJapaneseAudio,
  type AudioAssetType,
  type AudioResolveResponse,
  type AudioVariant,
  type PreferredGender,
  type UserAudioPreference,
} from "../api/audio";

export interface PlaybackOutcome {
  played: boolean;
  isNativeHuman: boolean;
  sourceLabel: string;
  speakerName: string | null;
  licenseName: string | null;
  attribution: string | null;
  variant: AudioVariant | null;
  variants: AudioVariant[];
}

const resolveCache = new Map<string, AudioResolveResponse>();
let activeHtmlAudio: HTMLAudioElement | null = null;
let cachedPreferences: UserAudioPreference | null = null;

export function setCachedAudioPreferences(pref: UserAudioPreference): void {
  cachedPreferences = pref;
}

export async function loadCachedAudioPreferences(): Promise<UserAudioPreference> {
  if (cachedPreferences) return cachedPreferences;
  try {
    cachedPreferences = await getUserAudioPreferences();
    return cachedPreferences;
  } catch {
    return {
      preferred_gender: "any",
      preferred_speaker: null,
      playback_speed: 1.0,
      auto_play: false,
      show_source_badge: true,
    };
  }
}

export function stopTulumiAudio(): void {
  if (activeHtmlAudio) {
    activeHtmlAudio.pause();
    activeHtmlAudio.currentTime = 0;
    activeHtmlAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export function pickJapaneseSpeechVoice(preferredGender: PreferredGender = "any"): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  const jpVoices = voices.filter((v) => v.lang.toLowerCase().startsWith("ja"));
  if (jpVoices.length === 0) return null;
  if (preferredGender === "male") {
    const male = jpVoices.find((v) => /otoya|hattori|ichiro|keita|male/i.test(v.name));
    if (male) return male;
  }
  if (preferredGender === "female") {
    const female = jpVoices.find((v) => /kyoko|o-ren|haruka|nanami|sayaka|female/i.test(v.name));
    if (female) return female;
  }
  return (
    jpVoices.find((v) => /kyoko|o-ren|haruka|nanami|google 日本語/i.test(v.name)) ??
    jpVoices[0]
  );
}

export async function resolveCachedAudio(params: {
  text: string;
  reading?: string;
  audioType?: AudioAssetType;
  preferredGender?: PreferredGender;
  preferredSpeaker?: string | null;
}): Promise<AudioResolveResponse | null> {
  const cleanText = params.text.trim();
  if (!cleanText) return null;
  const gender = params.preferredGender ?? cachedPreferences?.preferred_gender ?? "any";
  const speaker = params.preferredSpeaker ?? cachedPreferences?.preferred_speaker ?? null;
  const key = `${cleanText}|${params.reading ?? ""}|${params.audioType ?? ""}|${gender}|${speaker ?? ""}`;
  const hit = resolveCache.get(key);
  if (hit) return hit;

  try {
    const res = await resolveJapaneseAudio({
      text: cleanText,
      reading: params.reading,
      audio_type: params.audioType,
      preferred_gender: gender,
      preferred_speaker: speaker,
    });
    resolveCache.set(key, res);
    return res;
  } catch {
    return null;
  }
}

function playUrlWithPitchPreservation(
  url: string,
  rate: number,
  volume: number
): Promise<boolean> {
  return new Promise((resolve) => {
    const audio = new Audio(url);
    activeHtmlAudio = audio;
    audio.playbackRate = Math.max(0.5, Math.min(2.0, rate));
    audio.volume = Math.max(0, Math.min(1, volume));
    // Preserve natural Japanese pitch when slowing down audio for learners
    const pitchAware = audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
      mozPreservesPitch?: boolean;
    };
    if ("preservesPitch" in pitchAware) pitchAware.preservesPitch = true;
    if ("webkitPreservesPitch" in pitchAware) pitchAware.webkitPreservesPitch = true;
    if ("mozPreservesPitch" in pitchAware) pitchAware.mozPreservesPitch = true;

    audio.onended = () => {
      if (activeHtmlAudio === audio) activeHtmlAudio = null;
      resolve(true);
    };
    audio.onerror = () => {
      if (activeHtmlAudio === audio) activeHtmlAudio = null;
      resolve(false);
    };
    audio.play().catch(() => {
      if (activeHtmlAudio === audio) activeHtmlAudio = null;
      resolve(false);
    });
  });
}

function speakJapaneseFallback(
  text: string,
  rate: number,
  volume: number,
  preferredGender: PreferredGender = "any"
): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      resolve(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "ja-JP";
    utter.rate = Math.max(0.5, Math.min(1.8, rate));
    utter.volume = Math.max(0, Math.min(1, volume));
    const voice = pickJapaneseSpeechVoice(preferredGender);
    if (voice) utter.voice = voice;
    utter.onend = () => resolve(true);
    utter.onerror = () => resolve(false);
    window.speechSynthesis.speak(utter);
  });
}

/**
 * Play Japanese audio using verified native human recordings first,
 * falling back transparently to Japanese-specific speech synthesis.
 */
export async function playTulumiJapanese(options: {
  text: string;
  reading?: string;
  audioType?: AudioAssetType;
  rate?: number;
  volume?: number;
  preferredGender?: PreferredGender;
  preferredSpeaker?: string | null;
  variantOverride?: AudioVariant | null;
}): Promise<PlaybackOutcome> {
  const cleanText = options.text.trim();
  if (!cleanText) {
    return {
      played: false,
      isNativeHuman: false,
      sourceLabel: "Unavailable",
      speakerName: null,
      licenseName: null,
      attribution: null,
      variant: null,
      variants: [],
    };
  }

  stopTulumiAudio();

  const rate = options.rate ?? cachedPreferences?.playback_speed ?? 1.0;
  const volume = options.volume ?? 1.0;
  const gender = options.preferredGender ?? cachedPreferences?.preferred_gender ?? "any";

  let resolved: AudioResolveResponse | null = null;
  let chosen: AudioVariant | null = options.variantOverride ?? null;

  if (!chosen) {
    resolved = await resolveCachedAudio({
      text: cleanText,
      reading: options.reading,
      audioType: options.audioType,
      preferredGender: gender,
      preferredSpeaker: options.preferredSpeaker,
    });
    chosen = resolved?.selected ?? null;
  }

  // Priority 1: Verified native human recording
  if (chosen && chosen.is_native_human) {
    const streamUrl = getFullAudioStreamUrl(chosen.stream_url);
    const ok = await playUrlWithPitchPreservation(streamUrl, rate, volume);
    if (ok) {
      return {
        played: true,
        isNativeHuman: true,
        sourceLabel: chosen.source_label,
        speakerName: chosen.speaker_name,
        licenseName: chosen.license_name,
        attribution: chosen.attribution,
        variant: chosen,
        variants: resolved?.variants ?? [chosen],
      };
    }
  }

  // Priority 4: Transparent Japanese speech synthesis fallback (speak kana reading if provided for accurate lexical reading)
  const spokenText = (options.reading && options.reading.trim()) || cleanText;
  const ok = await speakJapaneseFallback(spokenText, rate, volume, gender);
  return {
    played: ok,
    isNativeHuman: false,
    sourceLabel: "Synthesized Audio (Fallback)",
    speakerName: null,
    licenseName: null,
    attribution: null,
    variant: null,
    variants: resolved?.variants ?? [],
  };
}
