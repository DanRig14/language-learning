import { useEffect, useState } from "react";
import {
  getTulumiAudioState,
  subscribeTulumiAudioState,
  type AudioPlaybackState,
} from "./tulumiAudio";

/** Subscribe to Tulumi's centralized Japanese audio playback state for live button feedback. */
export function useTulumiAudioState(): AudioPlaybackState {
  const [state, setState] = useState<AudioPlaybackState>(() =>
    getTulumiAudioState()
  );

  useEffect(() => subscribeTulumiAudioState(setState), []);

  return state;
}
