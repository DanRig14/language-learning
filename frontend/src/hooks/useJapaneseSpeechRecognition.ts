import { useCallback, useEffect, useRef, useState } from "react";

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string; confidence: number };
  }>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export interface UseJapaneseSpeechResult {
  supported: boolean;
  isListening: boolean;
  transcript: string;
  interimTranscript: string;
  recordingUrl: string | null;
  elapsedSeconds: number;
  error: string | null;
  startListening: () => Promise<void>;
  stopListening: () => void;
  reset: () => void;
}

/**
 * Japanese-specific (`ja-JP`) speech recognition hook paired with MediaRecorder
 * so learners get both live Japanese transcription (kana + kanji) and audio playback
 * of their own voice to compare against native Japanese recordings.
 */
export function useJapaneseSpeechRecognition(): UseJapaneseSpeechResult {
  const supported = Boolean(getSpeechRecognitionCtor());
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startTimeRef = useRef<number>(0);

  const cleanupRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore abort errors
        }
      }
      cleanupRecording();
      if (recordingUrl) URL.revokeObjectURL(recordingUrl);
    };
  }, [cleanupRecording, recordingUrl]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
    }
    cleanupRecording();
    setIsListening(false);
    if (startTimeRef.current > 0) {
      setElapsedSeconds(
        Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000))
      );
    }
  }, [cleanupRecording]);

  const reset = useCallback(() => {
    stopListening();
    setTranscript("");
    setInterimTranscript("");
    setElapsedSeconds(0);
    setError(null);
    if (recordingUrl) {
      URL.revokeObjectURL(recordingUrl);
      setRecordingUrl(null);
    }
  }, [recordingUrl, stopListening]);

  const startListening = useCallback(async () => {
    setError(null);
    setTranscript("");
    setInterimTranscript("");
    setElapsedSeconds(0);
    startTimeRef.current = Date.now();

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError(
        "Japanese voice recognition is not supported in this browser (try Chrome, Edge, or Safari). You can use the Japanese typing fallback below."
      );
      return;
    }

    // Start MediaRecorder in parallel for learner self-playback when available
    if (
      typeof navigator !== "undefined" &&
      navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== "undefined"
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        chunksRef.current = [];
        recorder.ondataavailable = (evt) => {
          if (evt.data.size > 0) chunksRef.current.push(evt.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(chunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });
          if (recordingUrl) URL.revokeObjectURL(recordingUrl);
          if (blob.size > 0) {
            setRecordingUrl(URL.createObjectURL(blob));
          }
          stream.getTracks().forEach((t) => t.stop());
        };
        mediaRecorderRef.current = recorder;
        recorder.start();
      } catch {
        setError(
          "Microphone access was denied. Please allow microphone permission in your browser settings or use the Japanese typing fallback below."
        );
        return;
      }
    }

    try {
      const recognition = new Ctor();
      recognition.lang = "ja-JP"; // Strictly Japanese recognition
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let finalStr = "";
        let interimStr = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) {
            finalStr += res[0].transcript;
          } else {
            interimStr += res[0].transcript;
          }
        }
        if (finalStr) {
          setTranscript((prev) => `${prev}${finalStr}`.trim());
        }
        setInterimTranscript(interimStr);
      };

      recognition.onerror = (evt) => {
        if (evt.error === "not-allowed" || evt.error === "service-not-allowed") {
          setError("Microphone permission denied. Enable microphone access to speak Japanese.");
        } else if (evt.error === "no-speech") {
          setError("No Japanese speech was detected—try speaking a little closer to your microphone.");
        } else if (evt.error === "network") {
          setError("Speech recognition service is temporarily unreachable. You can type Japanese below.");
        } else if (evt.error !== "aborted") {
          setError(`Speech recognition stopped (${evt.error}). Try again or use Japanese typing below.`);
        }
        cleanupRecording();
        setIsListening(false);
      };

      recognition.onend = () => {
        cleanupRecording();
        setIsListening(false);
        setInterimTranscript("");
        if (startTimeRef.current > 0) {
          setElapsedSeconds(
            Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000))
          );
        }
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      cleanupRecording();
      setIsListening(false);
      setError("Could not start Japanese speech recognition. Please try again.");
    }
  }, [cleanupRecording, recordingUrl]);

  return {
    supported,
    isListening,
    transcript,
    interimTranscript,
    recordingUrl,
    elapsedSeconds,
    error,
    startListening,
    stopListening,
    reset,
  };
}
