/**
 * Centralized Japanese Audio Playback Engine for Tulumi.
 *
 * Key reliability guarantees (Desktop + iPhone Safari/Chrome + Android):
 * 1. Calls HTMLAudioElement.play() synchronously inside the user's click gesture
 *    using the single-request `/api/v1/audio/play` stream endpoint (never breaking
 *    iOS autoplay activation with a preceding async fetch).
 * 2. Falls back seamlessly to Japanese-only Web Speech Synthesis (`ja-JP` voice,
 *    never English TTS, never sending ASCII romaji like "chi" instead of "ち").
 * 3. Avoids the Chrome/Safari `speechSynthesis.cancel()` + `speak()` race condition.
 * 4. Prevents overlapping audio via monotonic playback tokens and broadcasts live
 *    playing/error state for visible button feedback.
 */

import {
  getDirectPlayAudioUrl,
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
  error?: string | null;
}

export type AudioStatus = "idle" | "loading" | "playing" | "error";

export interface AudioPlaybackState {
  status: AudioStatus;
  isLoading: boolean;
  isPlaying: boolean;
  activeText: string | null;
  error: string | null;
}

import {
  extractSpokenJapanese,
  JAPANESE_CHAR_RE,
} from "./japaneseAudioText";
export { extractSpokenJapanese } from "./japaneseAudioText";

const resolveCache = new Map<string, AudioResolveResponse>();
let sharedAudio: HTMLAudioElement | null = null;
let cachedPreferences: UserAudioPreference | null = null;
let playbackSeq = 0;
let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesPrimed = false;

let currentState: AudioPlaybackState = {
  status: "idle",
  isLoading: false,
  isPlaying: false,
  activeText: null,
  error: null,
};
const stateListeners = new Set<(state: AudioPlaybackState) => void>();

function emitState(next: AudioPlaybackState): void {
  currentState = next;
  stateListeners.forEach((fn) => fn(next));
}

export function getTulumiAudioState(): AudioPlaybackState {
  return currentState;
}

export function subscribeTulumiAudioState(
  listener: (state: AudioPlaybackState) => void
): () => void {
  stateListeners.add(listener);
  listener(currentState);
  return () => {
    stateListeners.delete(listener);
  };
}

function primeVoices(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const load = () => {
    const list = window.speechSynthesis.getVoices();
    if (list.length > 0) cachedVoices = list;
  };
  load();
  if (!voicesPrimed) {
    voicesPrimed = true;
    try {
      window.speechSynthesis.addEventListener("voiceschanged", load);
    } catch {
      window.speechSynthesis.onvoiceschanged = load;
    }
  }
}

// Prime Japanese voices early when module loads in browser
if (typeof window !== "undefined") {
  primeVoices();
}

function getSharedAudioElement(): HTMLAudioElement {
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = "auto";
    // Required for inline playback on iOS Safari
    sharedAudio.setAttribute("playsinline", "true");
  }
  return sharedAudio;
}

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
  playbackSeq += 1;
  if (sharedAudio) {
    sharedAudio.onplaying = null;
    sharedAudio.onended = null;
    sharedAudio.onerror = null;
    try {
      sharedAudio.pause();
      sharedAudio.currentTime = 0;
    } catch {
      // Ignore if uninitialized
    }
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
    }
  }
  if (currentState.status !== "idle" || currentState.activeText) {
    emitState({
      status: "idle",
      isLoading: false,
      isPlaying: false,
      activeText: null,
      error: null,
    });
  }
}

export function pickJapaneseSpeechVoice(
  preferredGender: PreferredGender = "any"
): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  primeVoices();
  const live = window.speechSynthesis.getVoices();
  const voices = live.length > 0 ? live : cachedVoices;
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

function playDirectAudioUrlSync(
  url: string,
  rate: number,
  volume: number,
  token: number,
  activeText: string
): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(false);
      return;
    }
    const audio = getSharedAudioElement();
    let settled = false;
    let started = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      resolve(ok);
    };

    audio.pause();
    audio.src = url;
    audio.playbackRate = Math.max(0.5, Math.min(2.0, rate));
    audio.volume = Math.max(0, Math.min(1, volume));

    const pitchAware = audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
      mozPreservesPitch?: boolean;
    };
    if ("preservesPitch" in pitchAware) pitchAware.preservesPitch = true;
    if ("webkitPreservesPitch" in pitchAware) pitchAware.webkitPreservesPitch = true;
    if ("mozPreservesPitch" in pitchAware) pitchAware.mozPreservesPitch = true;

    audio.onplaying = () => {
      if (token !== playbackSeq) return;
      started = true;
      emitState({
        status: "playing",
        isLoading: false,
        isPlaying: true,
        activeText,
        error: null,
      });
    };
    audio.onended = () =>
      finish(
        token === playbackSeq &&
          (started ||
            audio.currentTime > 0 ||
            (Number.isFinite(audio.duration) && audio.duration > 0))
      );
    audio.onerror = () => finish(false);

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === "function") {
      playPromise
        .then(() => {
          if (token === playbackSeq) started = true;
        })
        .catch(() => finish(false));
    }
  });
}

function speakJapaneseFallback(
  text: string,
  rate: number,
  volume: number,
  preferredGender: PreferredGender,
  token: number,
  hadPriorSpeech: boolean,
  activeText: string
): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      resolve(false);
      return;
    }

    const startSpeak = () => {
      if (token !== playbackSeq) {
        resolve(false);
        return;
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "ja-JP";
      utter.rate = Math.max(0.5, Math.min(1.6, rate));
      utter.volume = Math.max(0, Math.min(1, volume));

      const jpVoice = pickJapaneseSpeechVoice(preferredGender);
      if (jpVoice) {
        utter.voice = jpVoice;
      }

      let settled = false;
      let started = false;

      const startWatchdog = window.setTimeout(() => {
        if (!started && !settled) {
          settled = true;
          resolve(false);
        }
      }, 2000);

      utter.onstart = () => {
        if (token !== playbackSeq) return;
        started = true;
        window.clearTimeout(startWatchdog);
        emitState({
          status: "playing",
          isLoading: false,
          isPlaying: true,
          activeText,
          error: null,
        });
      };

      utter.onend = () => {
        window.clearTimeout(startWatchdog);
        if (!settled) {
          settled = true;
          resolve(started);
        }
      };
      utter.onerror = () => {
        window.clearTimeout(startWatchdog);
        if (!settled) {
          settled = true;
          resolve(false);
        }
      };

      try {
        window.speechSynthesis.resume();
        window.speechSynthesis.speak(utter);
      } catch {
        window.clearTimeout(startWatchdog);
        if (!settled) {
          settled = true;
          resolve(false);
        }
      }
    };

    if (hadPriorSpeech) {
      window.setTimeout(startSpeak, 40);
    } else {
      startSpeak();
    }
  });
}

/**
 * Play Japanese audio synchronously on user tap:
 * 1. Streams verified native Japanese speaker recording via `/api/v1/audio/play` directly.
 * 2. Falls back cleanly to Japanese (`ja-JP`) SpeechSynthesis without breaking user gesture.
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
      error: "No Japanese text to play.",
    };
  }

  const hadPriorSpeech =
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    (window.speechSynthesis.speaking || window.speechSynthesis.pending);

  stopTulumiAudio();
  const token = playbackSeq;

  const rate = options.rate ?? cachedPreferences?.playback_speed ?? 1.0;
  const volume = options.volume ?? 1.0;
  const gender = options.preferredGender ?? cachedPreferences?.preferred_gender ?? "any";
  const speaker = options.preferredSpeaker ?? cachedPreferences?.preferred_speaker ?? null;
  const spokenJapanese = extractSpokenJapanese(cleanText, options.reading);

  emitState({
    status: "loading",
    isLoading: true,
    isPlaying: false,
    activeText: cleanText,
    error: null,
  });

  const directUrl = options.variantOverride
    ? getFullAudioStreamUrl(options.variantOverride.stream_url)
    : getDirectPlayAudioUrl({
        text: spokenJapanese,
        reading: options.reading && JAPANESE_CHAR_RE.test(options.reading) ? options.reading : undefined,
        audioType: options.audioType,
        preferredGender: gender,
        preferredSpeaker: speaker,
      });

  const nativeOk = await playDirectAudioUrlSync(directUrl, rate, volume, token, cleanText);
  if (token !== playbackSeq) {
    return {
      played: false,
      isNativeHuman: false,
      sourceLabel: "Interrupted",
      speakerName: null,
      licenseName: null,
      attribution: null,
      variant: null,
      variants: [],
    };
  }

  if (nativeOk) {
    emitState({
      status: "idle",
      isLoading: false,
      isPlaying: false,
      activeText: null,
      error: null,
    });
    const isKnownNative = Boolean(options.variantOverride?.is_native_human);
    return {
      played: true,
      isNativeHuman: isKnownNative,
      sourceLabel: options.variantOverride?.source_label ?? "Japanese Audio (Native / Neural)",
      speakerName: options.variantOverride?.speaker_name ?? null,
      licenseName: options.variantOverride?.license_name ?? null,
      attribution: options.variantOverride?.attribution ?? null,
      variant: options.variantOverride ?? null,
      variants: options.variantOverride ? [options.variantOverride] : [],
    };
  }

  const synthOk = await speakJapaneseFallback(
    spokenJapanese,
    rate,
    volume,
    gender,
    token,
    hadPriorSpeech,
    cleanText
  );

  if (token === playbackSeq) {
    emitState({
      status: synthOk ? "idle" : "error",
      isLoading: false,
      isPlaying: false,
      activeText: null,
      error: synthOk
        ? null
        : "Audio could not play. Check your device volume/mute switch and tap Listen again.",
    });
  }

  return {
    played: synthOk,
    isNativeHuman: false,
    sourceLabel: synthOk ? "Japanese Speech (ja-JP)" : "Audio Unavailable",
    speakerName: null,
    licenseName: null,
    attribution: null,
    variant: null,
    variants: [],
    error: synthOk
      ? null
      : "Audio playback could not start. Check your device volume or mute switch and try again.",
  };
}
