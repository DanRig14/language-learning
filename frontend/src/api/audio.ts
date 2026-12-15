/** Centralized Native Japanese Audio API client for Tulumi. */

const API_BASE =
  import.meta.env.VITE_API_URL ?? "http://localhost:8000/api/v1";

const ORIGIN_BASE = API_BASE.replace(/\/api\/v1\/?$/, "");

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("learning_app_token");
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    let message = "Audio request failed";
    try {
      const data = (await response.json()) as { detail?: string };
      if (data.detail) message = data.detail;
    } catch {
      // Ignore parse failure
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export type AudioAssetType = "character" | "word" | "sentence" | "conversation";
export type PreferredGender = "any" | "female" | "male";

export interface AudioVariant {
  id: string;
  text: string;
  reading: string;
  kanji: string | null;
  audio_type: string;
  source: string;
  source_label: string;
  stream_url: string;
  original_url: string;
  mime_type: string;
  speaker_name: string | null;
  speaker_gender: string;
  speaking_style: string;
  pitch_accent: string | null;
  license_name: string;
  license_url: string | null;
  attribution: string;
  is_native_human: boolean;
  verified: boolean;
}

export interface AudioResolveResponse {
  found_native: boolean;
  is_native_human: boolean;
  quality_tier: "native_human" | "neural_tts_fallback";
  text: string;
  reading: string;
  selected: AudioVariant | null;
  variants: AudioVariant[];
  fallback_notice: string | null;
}

export interface AudioSpeaker {
  speaker_name: string;
  speaker_gender: string;
  source: string;
  clip_count: number;
}

export interface AudioInventoryResponse {
  total_native_assets: number;
  by_type: Record<string, number>;
  by_source: Record<string, number>;
  vocab_covered_count: number;
  kana_covered_count: number;
  sentence_covered_count: number;
  speakers: AudioSpeaker[];
  licenses: string[];
}

export interface UserAudioPreference {
  preferred_gender: PreferredGender;
  preferred_speaker: string | null;
  playback_speed: number;
  auto_play: boolean;
  show_source_badge: boolean;
}

export function getFullAudioStreamUrl(streamPath: string): string {
  if (streamPath.startsWith("http://") || streamPath.startsWith("https://")) {
    return streamPath;
  }
  return `${ORIGIN_BASE}${streamPath}`;
}

export function resolveJapaneseAudio(params: {
  text: string;
  reading?: string;
  audio_type?: AudioAssetType;
  preferred_gender?: PreferredGender;
  preferred_speaker?: string | null;
}): Promise<AudioResolveResponse> {
  const qs = new URLSearchParams({ text: params.text.trim() });
  if (params.reading?.trim()) qs.set("reading", params.reading.trim());
  if (params.audio_type) qs.set("audio_type", params.audio_type);
  if (params.preferred_gender) qs.set("preferred_gender", params.preferred_gender);
  if (params.preferred_speaker) qs.set("preferred_speaker", params.preferred_speaker);
  return apiRequest<AudioResolveResponse>(`/audio/resolve?${qs.toString()}`);
}

export function getAudioInventory(): Promise<AudioInventoryResponse> {
  return apiRequest<AudioInventoryResponse>("/audio/inventory");
}

export function getUserAudioPreferences(): Promise<UserAudioPreference> {
  return apiRequest<UserAudioPreference>("/audio/preferences");
}

export function updateUserAudioPreferences(
  payload: Partial<UserAudioPreference>
): Promise<UserAudioPreference> {
  return apiRequest<UserAudioPreference>("/audio/preferences", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}
