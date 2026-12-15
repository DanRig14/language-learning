import { useEffect, useRef, useState } from "react";
import { JapaneseAudioPlayer } from "./JapaneseAudioPlayer";

export interface ShadowingStudioProps {
  japanese: string;
  reading: string;
  english: string;
  segments: string[];
  tip?: string;
  onComplete?: () => void;
}

/**
 * Interactive Shadowing Practice Studio.
 *
 * Lets learners replay full sentences or individual phrase chunks, toggle furigana,
 * and record their own voice via the browser's MediaRecorder API to compare side-by-side
 * with the native Japanese audio. Honestly communicates that automated phonetic scoring
 * is not yet enabled rather than inventing a fake score.
 */
export function ShadowingStudio({
  japanese,
  reading,
  english,
  segments,
  tip,
  onComplete,
}: ShadowingStudioProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [hasPracticed, setHasPracticed] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    return () => {
      if (recordingUrl) URL.revokeObjectURL(recordingUrl);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    };
  }, [recordingUrl]);

  async function startRecording() {
    setMicError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMicError(
        "Microphone recording is not available in this browser. You can still shadow aloud along with the audio!"
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (evt) => {
        if (evt.data.size > 0) chunksRef.current.push(evt.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (recordingUrl) URL.revokeObjectURL(recordingUrl);
        const url = URL.createObjectURL(blob);
        setRecordingUrl(url);
        setHasPracticed(true);
        stream.getTracks().forEach((track) => track.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setMicError(
        "Microphone permission was denied or unavailable. You can still practice shadowing aloud!"
      );
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }

  return (
    <div className="space-y-4">
      <JapaneseAudioPlayer
        text={japanese}
        reading={reading}
        english={english}
        segments={segments}
        defaultShowTranscript
        label="Shadowing Audio · Listen & Repeat Aloud"
        onPlaybackComplete={() => setHasPracticed(true)}
      />

      {tip && (
        <div className="rounded-xl border border-sage/50 bg-sage/15 px-4 py-3 text-sm text-deep-slate">
          <span className="font-semibold">Rhythm tip: </span>
          {tip}
        </div>
      )}

      {/* Self-Recording & Playback Comparison */}
      <div className="rounded-2xl border border-mist bg-ivory p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold text-deep-slate">
              Record & Compare Your Pronunciation
            </h4>
            <p className="mt-0.5 text-xs text-ink-soft">
              Record yourself repeating the sentence, then listen back alongside the native voice.
            </p>
          </div>
          {!isRecording ? (
            <button
              type="button"
              onClick={startRecording}
              className="inline-flex items-center gap-2 rounded-xl border border-tulip/60 bg-tulip/20 px-4 py-2 text-sm font-semibold text-deep-slate transition hover:bg-tulip/35"
            >
              <span>🎙</span>
              <span>{recordingUrl ? "Record Again" : "Start Recording"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center gap-2 rounded-xl border border-tulip bg-tulip/40 px-4 py-2 text-sm font-semibold text-deep-slate animate-pulse"
            >
              <span>⏹</span>
              <span>Stop Recording</span>
            </button>
          )}
        </div>

        {micError && (
          <p className="mt-2.5 rounded-lg bg-cream px-3 py-2 text-xs text-ink-soft">
            {micError}
          </p>
        )}

        {recordingUrl && (
          <div className="mt-3 rounded-xl border border-mist/80 bg-cream p-3">
            <p className="mb-1.5 text-xs font-semibold text-deep-slate">
              Your recording:
            </p>
            <audio controls src={recordingUrl} className="w-full" />
          </div>
        )}

        <p className="mt-3 text-[11px] text-ink-muted">
          Note: Automated pitch-accent and phonetic pronunciation scoring is not yet enabled—use
          side-by-side playback to check your cadence and vowel lengths.
        </p>
      </div>

      {onComplete && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onComplete}
            className="rounded-xl border border-dusty-blue/50 bg-pale-blue px-5 py-2.5 text-sm font-semibold text-deep-slate shadow-xs transition hover:bg-soft-blue/70"
          >
            {hasPracticed ? "Finished Shadowing →" : "Mark Shadowing Complete →"}
          </button>
        </div>
      )}
    </div>
  );
}
